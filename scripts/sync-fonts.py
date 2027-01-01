#!/usr/bin/env python3
"""同步自托管字体：从 Google Fonts 拉取切片，生成本主题的 fonts.css。

主题只在标题上使用思源宋体（Noto Serif SC），并只用拉丁切片的 JetBrains Mono；
正文字体走系统字体栈。为了让大陆访客也能看到设计稿的标题效果，这两套字体随主题
自托管，不再请求 fonts.googleapis.com。

用法（需要能访问 Google）：
    python3 scripts/sync-fonts.py            # 重新拉取并写入 templates/assets/fonts/
    python3 scripts/sync-fonts.py --check    # 只校验 fonts.css 里引用的文件是否齐全

两套字体均为 SIL OFL 1.1 许可，许可原文见同目录的 LICENSE-NotoSerifSC.txt、
LICENSE-JetBrainsMono.txt。
"""
import argparse
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, '..', 'templates', 'assets', 'fonts')
CSS_URL = ('https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@700;900'
           '&family=JetBrains+Mono:wght@400;500;700&display=fallback')
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36')
# family -> (目录名, 可变字重范围)
FAMILIES = {
    'Noto Serif SC': ('noto-serif-sc', '200 900'),
    'JetBrains Mono': ('jetbrains-mono', '400 800'),
}


WOFF2_MAGIC = b'wOF2'


def curl(url, dest=None):
    # -f：HTTP 4xx/5xx 直接失败。不加的话 404 页面会被当成字体写进目录，
    # 而 --check 只看文件在不在，照样放行
    cmd = ['curl', '-sS', '-f', '-L', '-m', '60', '--retry', '2', '-A', UA]
    if dest:
        # 先下到临时文件，校验过 woff2 魔数再换名，不留半成品
        tmp = dest + '.part'
        try:
            subprocess.run(cmd + ['-o', tmp, url], capture_output=True, check=True)
        except subprocess.CalledProcessError as e:
            if os.path.exists(tmp):
                os.remove(tmp)
            raise SystemExit('下载失败 %s：%s' % (url, e.stderr.decode('utf-8', 'replace').strip()[:200]))
        if not is_woff2(tmp):
            os.remove(tmp)
            raise SystemExit('不是 woff2 文件（多半是错误页）：%s' % url)
        os.replace(tmp, dest)
        return None
    return subprocess.run(cmd + [url], capture_output=True, check=True).stdout


def is_woff2(path):
    try:
        with open(path, 'rb') as f:
            return f.read(4) == WOFF2_MAGIC
    except OSError:
        return False


def must_search(pattern, text, what):
    m = re.search(pattern, text)
    if not m:
        # Google 改了 CSS 的格式：明确报错并停在这里，fonts.css 保持原样
        raise SystemExit('Google Fonts CSS 里没找到 %s，fonts.css 未改动' % what)
    return m.group(1)


def is_latin_only(unicode_range):
    """JetBrains Mono 只保留基础拉丁切片（含数字与通用标点）。"""
    for part in unicode_range.split(','):
        low = int(part.strip().lstrip('U+').split('-')[0].split('?')[0], 16)
        if low <= 0x00FF:
            return True
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='只校验，不下载')
    args = ap.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    css_path = os.path.join(OUT_DIR, 'fonts.css')

    if not args.check:
        css = curl(CSS_URL).decode('utf-8')
        rules, seen = [], set()
        for body in re.findall(r'@font-face\s*\{([^}]*)\}', css):
            family = must_search(r"font-family:\s*'([^']+)'", body, 'font-family')
            url = must_search(r'url\((https://[^)]+)\)', body, 'url()')
            urange = must_search(r'unicode-range:\s*([^;]+);', body, 'unicode-range').strip()
            # 多个字重共用同一批可变字体文件，同一文件只写一条
            if url in seen or (family == 'JetBrains Mono' and not is_latin_only(urange)):
                continue
            seen.add(url)
            folder, weight = FAMILIES[family]
            rules.append((family, folder, url.rsplit('/', 1)[1], weight, urange, url))

        for _, folder, name, _, _, url in rules:
            os.makedirs(os.path.join(OUT_DIR, folder), exist_ok=True)
            curl(url, os.path.join(OUT_DIR, folder, name))

        lines = [
            '/* 由 scripts/sync-fonts.py 生成，请勿手改。',
            '   Noto Serif SC（SIL OFL 1.1）按 unicode-range 切片：标题用到哪些汉字，才下载对应的片；',
            '   多个字重共用同一批可变字体文件。',
            '   font-display 用 fallback：先等字体 100ms，等得到就用它画首帧（老访客从缓存取，几毫秒就到）；',
            '   等不到先画系统回退字体，字体到了再换上。不用 swap，它每次开页都「先回退、再换一遍」，标题和日期跳一下；',
            '   也不用 optional，它在机器忙、字体超过 100ms 才到时会把整页锁死在回退字体，翻页时刊名忽宽忽窄。 */',
        ]
        for family, folder, name, weight, urange, _ in rules:
            lines += [
                '@font-face {',
                '  font-family: "%s";' % family,
                '  font-style: normal;',
                '  font-weight: %s;' % weight,
                '  font-display: fallback;',
                '  src: url("%s/%s") format("woff2");' % (folder, name),
                '  unicode-range: %s;' % urange,
                '}',
            ]
        # 先写临时文件再换名：中途出错不会留下半截 fonts.css
        tmp_path = css_path + '.tmp'
        with open(tmp_path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
        os.replace(tmp_path, css_path)
        print('写入 %d 个字体切片' % len(rules))

    with open(css_path, encoding='utf-8') as f:
        refs = re.findall(r'url\("([^"]+)"\)', f.read())
    missing = [u for u in refs if not os.path.exists(os.path.join(OUT_DIR, u))]
    if missing:
        sys.exit('缺失字体文件：%s' % missing[:5])
    # 文件在但不是 woff2（以前没加 -f 时可能把错误页存成了 .woff2）
    broken = [u for u in refs if not is_woff2(os.path.join(OUT_DIR, u))]
    if broken:
        sys.exit('不是 woff2 的文件（请重新拉取）：%s' % broken[:5])
    print('校验通过：%d 个字体文件齐全且为 woff2' % len(refs))


if __name__ == '__main__':
    main()
