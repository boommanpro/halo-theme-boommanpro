// 首页「关于」：可交互的 3D 作者像。
// 人物会朝着鼠标的方向转头，按住可以拖着转，点一下会跳一下。
// 右上角有一个「3D / 头像」切换，访客可以换成静态作者像；点过之后记住选择。
// three.js 和模型加起来有两兆多，所以都是按需加载：要看人物、而且滚到「关于」附近才开始下载，在那之前显示原来的静态作者像；
// 不支持 WebGL 或者访客开着省流量时不下载任何东西，静态图一直留着。

const MODEL_REV = 1; // 模型文件换过就加一：本地缓存按这个版本号区分
const CACHE_KEY = 'avatar-v' + MODEL_REV;
const DB_NAME = 'bp-theme';
const STORE = 'files';
const FOV = 30; // 镜头的垂直视角（度）
const DEPTH = 20; // 人物离镜头的距离
const NEAR = '1600px 0px'; // 「关于」离视野还差这么远时就开始准备人物
const MAX_YAW = 0.52; // 跟着指针转头时最多转多少（弧度，约 30 度）
const MODE_KEY = 'bp-about-figure'; // 访客在「3D / 头像」之间点过的选择

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

// 先探一下能不能建 WebGL 上下文：建不了就直接保留静态图，不让渲染器在控制台里报错
function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch (e) {
    return false;
  }
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('load failed: ' + src));
    document.head.appendChild(script);
  });
}

// 页面加载完以后才 resolve。load 可能被第三方资源拖住，所以最多等 timeout 毫秒
function whenLoaded(timeout) {
  if (document.readyState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('load', done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeout);
    window.addEventListener('load', done);
  });
}

// 元素进入（或快进入）视野时 resolve
function whenNear(el) {
  if (!('IntersectionObserver' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          resolve();
        }
      },
      { rootMargin: NEAR }
    );
    io.observe(el);
  });
}

// 模型第一次下载完存进 IndexedDB，之后打开直接从本地取。
// 存取都包在 try 里：隐私模式或者空间不够时只是退回每次都下载。
// 打开数据库也可能一直没有回音，等太久就当没有缓存
function openCache() {
  return new Promise((resolve) => {
    let settled = false;
    const done = (db) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(db);
    };
    const timer = setTimeout(() => done(null), 1200);
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => done(request.result);
      request.onerror = request.onblocked = () => done(null);
    } catch (e) {
      done(null);
    }
  });
}

function cacheGet() {
  return openCache().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) {
          resolve(null);
          return;
        }
        let request;
        try {
          request = db.transaction(STORE).objectStore(STORE).get(CACHE_KEY);
        } catch (e) {
          db.close();
          resolve(null);
          return;
        }
        request.onsuccess = () => resolve(request.result instanceof ArrayBuffer ? request.result : null);
        request.onerror = () => resolve(null);
        db.close(); // 要等手上的事务做完才会真的关掉
      })
  );
}

// 只留当前这一个版本：buf 为 null 表示把缓存清掉
function cachePut(buf) {
  return openCache().then((db) => {
    if (!db) return;
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      store.clear();
      if (buf) store.put(buf, CACHE_KEY);
    } catch (e) {
      /* ignore */
    }
    db.close();
  });
}

function downloadModel(url) {
  return fetch(url, { credentials: 'same-origin' }).then((res) => {
    if (!res.ok) throw new Error('model http ' + res.status);
    return res.arrayBuffer();
  });
}

// 当前展示哪一个：访客点过的选择优先，没点过用主题设置的默认值（没填按 3D 处理）
function readMode(host) {
  let saved = null;
  try {
    saved = localStorage.getItem(MODE_KEY);
  } catch (e) {}
  if (saved === 'still' || saved === '3d') return saved;
  return host.dataset.default === 'still' ? 'still' : '3d';
}

export function initAvatar() {
  const host = document.getElementById('aboutAvatar');
  if (!host || !host.dataset.model) return;

  // 画不出人物的两种情况：没有 WebGL，或者访客开着省流量。这时什么都不下载，版面保持只有静态图的样子
  const saveData = navigator.connection && navigator.connection.saveData;
  if (!supportsWebGL() || saveData) return;

  let mode = readMode(host);
  let stage = null; // 场景建好以后是 createStage 的返回值
  let loading = null; // 进行中的加载；重复调用共用同一次

  // 「3D / 头像」切换。主题设置里关掉开关（data-toggle="false"）时不出这个控件
  function createSwitch() {
    if (host.dataset.toggle === 'false') return null;
    const group = document.createElement('div');
    group.className = 'about-figure__switch';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', '作者像的显示方式');
    const buttons = [
      ['3d', '3D'],
      ['still', '头像']
    ].map(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (mode === value) return;
        mode = value;
        try {
          localStorage.setItem(MODE_KEY, value);
        } catch (e) {}
        applyMode();
      });
      group.appendChild(button);
      return [value, button];
    });
    host.appendChild(group);
    return {
      sync() {
        buttons.forEach(([value, button]) => button.setAttribute('aria-pressed', String(mode === value)));
      }
    };
  }

  const toggle = createSwitch();

  function applyMode() {
    const is3d = mode === '3d';
    // 人物比静态图高，要先把位置留出来，人物到场时下面的内容才不会被顶开。
    // 这个框只在「要展示人物」或者「还能切回去看人物」时才留；只展示头像时版面和没有 3D 时一样
    host.classList.toggle('is-3d', is3d || !!toggle || !!stage);
    host.classList.toggle('is-still', !is3d);
    if (stage) stage.setSuspended(!is3d);
    if (is3d) load();
    if (toggle) toggle.sync();
  }

  // 等两件事都发生再去下载：页面加载完（不和首屏抢带宽），以及「关于」快进入视野（不看到这一屏的访客不用付这个流量）。
  // 任何一步失败都只是让静态图继续留着；之后访客再切回 3D 时重试
  function load() {
    if (!loading) {
      const data = host.dataset;
      loading = Promise.all([whenLoaded(3000), whenNear(host)])
        .then(() => loadScript(data.three))
        .then(() => Promise.all([loadScript(data.loader), loadScript(data.meshopt)]))
        .then(() => createStage(host, window.THREE))
        .then((created) => {
          stage = created;
          stage.setSuspended(mode !== '3d');
          return readModel(stage, data.model);
        })
        .catch(() => {
          loading = null;
        });
    }
    return loading;
  }

  applyMode();
}

// 模型先查本地缓存，没有再下载。缓存里的数据解析不了就当它坏了：清掉重下；下载来的也解析不了，就让静态图留着
function readModel(stage, url) {
  const THREE = window.THREE;
  const loader = new THREE.GLTFLoader();
  // 模型的网格数据是压缩过的，解压靠模板里一并加载的 meshopt 解码器
  if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder);

  function download() {
    downloadModel(url)
      .then((buf) => {
        cachePut(buf);
        parse(buf, false);
      })
      .catch(() => {});
  }

  function parse(buf, fromCache) {
    const onParsed = (gltf) => stage.setModel(gltf.scene);
    const onBroken = () => (fromCache ? (cachePut(null), download()) : undefined);
    try {
      loader.parse(buf, '', onParsed, onBroken);
    } catch (e) {
      onBroken();
    }
  }

  cacheGet().then((cached) => (cached ? parse(cached, true) : download()));
}

// 搭场景、接指针事件、跑动画。在人物所在的那个组里 1 个单位就是框里的 1 个像素，位置都可以按像素直接写
function createStage(host, THREE) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // 画布放进一个按钮里：键盘也能操作（空格或回车让它跳一下，左右方向键转动）
  const stage = document.createElement('button');
  stage.type = 'button';
  stage.className = 'about-figure__stage';
  stage.setAttribute('aria-label', '3D 形象：拖动可以转动，点一下或者按空格让它跳一下');
  stage.appendChild(renderer.domElement);
  host.appendChild(stage);

  // 人物身后的一圈淡色：用主题的强调色，人物像盖在纸面上的一枚印
  const halo = document.createElement('span');
  halo.className = 'about-figure__halo';
  halo.setAttribute('aria-hidden', 'true');
  host.insertBefore(halo, stage);

  // 提示只在人物出来的时候露一次脸
  const hint = document.createElement('figcaption');
  hint.className = 'about-figure__hint';
  hint.textContent = '拖动可以转动 · 点一下试试';
  host.appendChild(hint);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  // root：框的中心是原点，y 向上。按框的高度定缩放，1 个单位正好是 1 个像素
  const root = new THREE.Group();
  scene.add(root);
  // ground：脚底，影子放这里；body：整个人（起跳、压扁拉长）；pivot：人物的中心，转身绕着它转
  const ground = new THREE.Group();
  const body = new THREE.Group();
  const pivot = new THREE.Group();
  // figure：模型放这里，脚底在原点，按框的大小放大
  const figure = new THREE.Group();
  root.add(ground);
  root.add(body);
  body.add(pivot);
  pivot.add(figure);

  // 圆形面片：边缘渐隐，当影子用
  function disc(color, opacity) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uColor, pow(max(0.0, 1.0 - r), 2.4) * uOpacity); }',
        transparent: true,
        depthWrite: false
      })
    );
    mesh.frustumCulled = false;
    ground.add(mesh);
    return mesh;
  }
  const shadow = disc(0x2b2d31, 0.2);
  const core = disc(0x2b2d31, 0.3);

  // 环境光：一个上亮下暗的"摄影棚"，加三块柔光板，预滤波后给材质做反射。
  // 球面用顶点色做渐变——这里只能用内置材质：自定义着色器的物体在这版 three 的烘焙里不会被画进去
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = new THREE.Scene();
  const ball = new THREE.SphereGeometry(50, 32, 16);
  const pos = ball.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0xfffaf0).convertSRGBToLinear();
  const bottom = new THREE.Color(0x6f6a62).convertSRGBToLinear();
  const mix = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    mix.copy(bottom).lerp(top, Math.pow((pos.getY(i) / 50) * 0.5 + 0.5, 0.8));
    colors[i * 3] = mix.r;
    colors[i * 3 + 1] = mix.g;
    colors[i * 3 + 2] = mix.b;
  }
  ball.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  studio.add(new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  [
    [-6, 9, 8, 9, 5.5],
    [11, 3, 5, 10, 1.2],
    [0, 8, -10, 10, 1.5]
  ].forEach((b) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(b[3], b[3]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(b[4]) })
    );
    panel.position.set(b[0], b[1], b[2]);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  });
  scene.environment = pmrem.fromScene(studio, 0.045).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff3e2, 1.1);
  key.position.set(-5, 9, 8);
  scene.add(key);

  // 深色纸面上把人物压暗一点，不然像贴了一块发光的贴纸
  function applyTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    renderer.toneMappingExposure = dark ? 0.86 : 1.0;
    key.intensity = dark ? 0.9 : 1.1;
    if (model) renderer.render(scene, camera);
  }
  new MutationObserver(applyTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });

  let W = 1;
  let H = 1; // 框的大小（CSS 像素）
  let figH = 1; // 人物的身高
  let fx = 0; // 人物中轴离框左边的距离
  let cy = 0; // 人物中心离框顶边的距离
  let rect = host.getBoundingClientRect();

  function layout() {
    rect = host.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    root.position.z = -DEPTH;
    root.scale.setScalar((2 * DEPTH * Math.tan((FOV * Math.PI) / 360)) / H);

    figH = H * 0.84;
    // 人物偏左站，和下面的姓名对齐；框很窄（手机上）就居中
    fx = Math.min(W * 0.5, H * 0.44);
    cy = H - H * 0.04 - figH / 2;
    ground.position.set(fx - W / 2, -H / 2 + H * 0.04, 0);
    body.position.copy(ground.position);
    pivot.position.set(0, figH / 2, 0);
    figure.position.set(0, -figH / 2, 0);
    figure.scale.setScalar(figH);
    shadow.position.set(0, -0.004 * figH, 0.02);
    core.position.set(0, -0.004 * figH, 0.03);

    host.style.setProperty('--halo-x', fx.toFixed(1) + 'px');
    host.style.setProperty('--halo-y', cy.toFixed(1) + 'px');
    host.style.setProperty('--halo-r', (figH * 0.47).toFixed(1) + 'px');
    if (model) renderer.render(scene, camera);
  }

  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(host);
  window.addEventListener('resize', layout);

  const pointer = { x: 0, y: 0, on: false };
  const drag = { on: false, x: 0, y: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0 };
  const rot = { x: 0, y: 0 };
  const follow = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  const tap = { at: 0, moved: 0 };
  const poke = { at: -1, count: 0, roll: 0, spin: 0 };
  let model = null;
  let readyAt = -1;
  let time = 0;
  let last = 0;
  let raf = null;
  let visible = false;
  let suspended = false; // 访客切到「头像」时为 true：不画、不能拖
  let frames = 0;
  let touchTimer = 0;

  // 人物的点击范围：以人物中心为圆心的一个椭圆（够到头和脚，也够到伸出的手臂）
  function hit(x, y) {
    return Math.hypot(x - fx, (y - cy) * 0.62) < figH * 0.61;
  }

  function start() {
    if (raf !== null || !visible || !model || suspended) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf === null) return;
    cancelAnimationFrame(raf);
    raf = null;
  }

  // 静态图只是替身：人物到场以后不再让读屏软件读出第二遍。原来的 alt 记在 data-alt 里，切回头像时还回去
  function hideStill() {
    const still = host.querySelector('.about-figure__still');
    if (!still) return;
    if (still.dataset.alt === undefined) still.dataset.alt = still.getAttribute('alt') || '';
    still.setAttribute('alt', '');
    still.setAttribute('aria-hidden', 'true');
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    frames += 1;
    // 滚动只改变框在屏幕上的位置，不改变框的大小：跟着指针转头要用到它
    rect = host.getBoundingClientRect();
    step(dt);
    renderer.render(scene, camera);
  }

  function step(dt) {
    // 平时朝指针那一侧转；指针不在页面上时（或者触屏松手以后）偶尔看看两边；开了"减少动态效果"就安静地站正
    if (pointer.on) {
      target.x = clamp((pointer.x - (rect.left + fx)) / (window.innerWidth * 0.5), -1, 1);
      target.y = clamp((pointer.y - (rect.top + cy)) / (window.innerHeight * 0.58), -1, 1);
    } else {
      target.x = reducedMotion ? 0 : 0.5 * Math.sin(time * 0.37) * Math.sin(time * 0.83 + 0.6);
      target.y = reducedMotion ? 0 : 0.2 * Math.sin(time * 0.29 + 2);
    }
    const e = Math.min(1, dt * 3.4);
    follow.x += (target.x - follow.x) * e;
    follow.y += (target.y - follow.y) * e;

    // 松手后带一点惯性，再慢慢转回正面
    if (!drag.on) {
      drag.yaw += drag.vyaw;
      drag.pitch = clamp(drag.pitch + drag.vpitch, -0.7, 0.7);
      drag.vyaw *= Math.exp(-dt * 4);
      drag.vpitch *= Math.exp(-dt * 4);
      const decay = Math.exp(-dt * 1.5);
      drag.yaw *= decay;
      drag.pitch *= decay;
    }
    // 点一下：先压扁，再跳起来，落地晃两下；每第三次顺便转一个圈
    let hop = 0;
    let squash = 1;
    poke.roll = 0;
    poke.spin = 0;
    if (poke.at >= 0) {
      const k = clamp((time - poke.at) / 0.95, 0, 1);
      if (k >= 1) {
        poke.at = -1;
        // 转满一圈后把角度折回同一圈，免得收尾时往回晃一下
        if (rot.y > Math.PI) rot.y -= Math.PI * 2;
      } else {
        const u = clamp((k - 0.1) / 0.75, 0, 1);
        hop = Math.sin(Math.PI * u) * figH * 0.08;
        squash = 1 + 0.14 * Math.sin(k * Math.PI * 2.5 - Math.PI / 2) * Math.exp(-2.2 * k);
        poke.roll = 0.12 * Math.sin(k * Math.PI * 2.5) * (1 - k);
        if (poke.count % 3 === 0) poke.spin = Math.PI * 2 * (1 - Math.pow(1 - k, 3));
      }
    }

    const sway = reducedMotion ? 0 : Math.sin(time * 0.5) * 0.035;
    rot.y += (follow.x * MAX_YAW + sway + drag.yaw + poke.spin - rot.y) * Math.min(1, dt * 7);
    rot.x += (follow.y * 0.12 + drag.pitch - rot.x) * Math.min(1, dt * 7);

    // 入场：从背面转过来，弹一下站定
    let enter = 1;
    if (!reducedMotion) enter = 1 - Math.pow(1 - clamp((time - readyAt) / 1.9, 0, 1), 3);
    pivot.rotation.set(rot.x, rot.y + (1 - enter) * Math.PI * 1.15, poke.roll);
    body.position.y = ground.position.y + hop;
    body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

    if (enter < 1) {
      pivot.scale.setScalar(Math.max(0.001, enter * (1 + 0.05 * Math.sin(enter * Math.PI))));
    } else if (reducedMotion) {
      pivot.scale.setScalar(1);
    } else {
      const br = 1 + 0.004 * Math.sin(time * 1.5); // 站定以后轻轻地呼吸
      pivot.scale.set(1 / br, br, 1 / br);
    }

    // 影子跟着入场一起长出来；跳起来时缩小变淡
    const lift = hop / (figH * 0.08);
    shadow.scale.set(figH * 0.56 * enter * (1 - 0.3 * lift), figH * 0.08 * enter * (1 - 0.3 * lift), 1);
    core.scale.set(figH * 0.3 * enter * (1 - 0.3 * lift), figH * 0.039 * enter * (1 - 0.3 * lift), 1);
    shadow.material.uniforms.uOpacity.value = 0.2 * (1 - 0.5 * lift);
    core.material.uniforms.uOpacity.value = 0.3 * (1 - 0.5 * lift);

    // 身后那圈往指针相反的方向轻轻让开一点：人物在前、它在后的前后关系更明显
    const shift = reducedMotion ? 0 : 1;
    halo.style.transform =
      'translate3d(' +
      (-follow.x * 10 * shift).toFixed(1) +
      'px,' +
      (follow.y * 6 * shift).toFixed(1) +
      'px,0)';
  }

  function pokeNow() {
    poke.at = time;
    poke.count += 1;
    start();
  }

  // ---------- 指针 ----------
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      // 触屏只在手指按着的时候有"指针"，松手过一会儿人物转回正面
      if (e.pointerType === 'mouse') {
        pointer.on = true;
      } else {
        clearTimeout(touchTimer);
        touchTimer = 0;
        pointer.on = true;
      }
      if (drag.on) {
        // 拖动：水平方向转圈，垂直方向俯仰
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        drag.x = e.clientX;
        drag.y = e.clientY;
        drag.yaw += dx * 0.011;
        drag.pitch = clamp(drag.pitch + dy * 0.006, -0.7, 0.7);
        drag.vyaw = dx * 0.011;
        drag.vpitch = dy * 0.006;
        tap.moved += Math.hypot(dx, dy);
      }
    },
    { passive: true }
  );

  // 触屏松手后过一会儿，人物转回正面
  function touchOff() {
    clearTimeout(touchTimer);
    touchTimer = setTimeout(() => {
      touchTimer = 0;
      pointer.on = false;
    }, 1500);
  }
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') touchOff();
  });
  window.addEventListener('pointercancel', (e) => {
    if (e.pointerType !== 'mouse') touchOff();
  });
  window.addEventListener('blur', () => {
    pointer.on = false;
    endDrag();
  });

  function endDrag() {
    if (!drag.on) return;
    drag.on = false;
    host.classList.remove('is-grabbing');
    // 转过好几圈的话，按最短的路转回正面（角度对齐到同一圈上，画面上看不出这一下）
    const turns = Math.round(drag.yaw / (Math.PI * 2));
    drag.yaw -= turns * Math.PI * 2;
    rot.y -= turns * Math.PI * 2;
  }

  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.on = true;
    if (!model || !hit(e.clientX - rect.left, e.clientY - rect.top)) return; // 只有按在人物身上才开始拖
    e.preventDefault(); // 不选中旁边的文字，也不让按钮抢走焦点
    drag.on = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.vyaw = drag.vpitch = 0;
    tap.at = performance.now();
    tap.moved = 0;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    host.classList.add('is-grabbing');
  });

  function onRelease(e) {
    if (!drag.on) return;
    endDrag();
    // 按住没多久、也没拖远：算点了一下
    if (performance.now() - tap.at < 350 && tap.moved < 8 && e.type !== 'pointercancel') pokeNow();
  }
  stage.addEventListener('pointerup', onRelease);
  stage.addEventListener('pointercancel', onRelease);
  stage.addEventListener('lostpointercapture', endDrag);

  document.documentElement.addEventListener('mouseleave', () => {
    pointer.on = false;
  });

  stage.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      pokeNow();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      drag.vyaw = dir * 0.09;
      start();
    }
  });

  // 不在视野里就不画：滚走以后不占电
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) start();
        else stop();
      },
      { rootMargin: '80px 0px' }
    ).observe(host);
  }
  visible = true;

  // 画布的上下文丢了（显卡资源紧张时会发生）：收起人物，静态图顶上
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stop();
    host.classList.remove('is-live');
  });

  applyTheme();
  layout();

  // 排查问题用：地址后带 ?debug 时把内部状态挂到 window.__avatar 上，平时没有任何影响
  if (/(?:^|[?&])debug(?:&|=|$)/.test(location.search)) {
    window.__avatar = {
      state() {
        const c = new THREE.Vector3();
        let ndc = null;
        if (model) {
          c.setFromMatrixPosition(figure.matrixWorld);
          c.project(camera);
          ndc = [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(3)];
        }
        return {
          time: +time.toFixed(2),
          readyAt: +readyAt.toFixed(2),
          visible,
          running: raf !== null,
          frames,
          yaw: +rot.y.toFixed(3),
          pitch: +rot.x.toFixed(3),
          dragging: drag.on,
          poking: poke.at >= 0,
          W: +W.toFixed(1),
          H: +H.toFixed(1),
          figH: +figH.toFixed(1),
          pivotScale: +pivot.scale.x.toFixed(3),
          ndc
        };
      }
    };
  }

  return {
    setModel(object) {
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const k = 1 / size.y;
      // 统一成身高 1、脚底在原点、水平居中；显示时再按框的大小放大
      object.scale.setScalar(k);
      object.position.set(-center.x * k, -box.min.y * k, -center.z * k);
      figure.add(object);
      model = object;
      layout();
      readyAt = time;
      host.classList.add('is-live');
      hint.classList.add('is-show');
      setTimeout(() => hint.classList.remove('is-show'), 6000);
      // 人物是在访客看着头像的时候到的：静态图不收（它就是现在显示的那张），等切回 3D 再让位
      if (!suspended) hideStill();
      start();
    },

    // 切到「头像」（value 为 true）：画布收起，不能再拖、也不能用 Tab 选到——它铺满整个框；
    // 静态图重新成为读屏软件读到的作者像。切回 3D 则反过来
    setSuspended(value) {
      suspended = value;
      stage.tabIndex = value ? -1 : 0;
      const still = host.querySelector('.about-figure__still');
      if (value) {
        stop();
        if (still && still.dataset.alt !== undefined) {
          still.setAttribute('alt', still.dataset.alt);
          still.removeAttribute('aria-hidden');
        }
      } else {
        if (model) hideStill();
        start();
      }
    }
  };
}
