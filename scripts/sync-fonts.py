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
           '&family=JetBrains+Mono:wght@400;500;700&display=optional')
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36')
# family -> (目录名, 可变字重范围)
FAMILIES = {
    'Noto Serif SC': ('noto-serif-sc', '200 900'),
    'JetBrains Mono': ('jetbrains-mono', '400 800'),
}


def curl(url, dest=None):
    cmd = ['curl', '-sS', '-L', '-m', '60', '--retry', '2', '-A', UA]
    if dest:
        cmd += ['-o', dest]
    return subprocess.run(cmd + [url], capture_output=True, check=True).stdout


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
            family = re.search(r"font-family:\s*'([^']+)'", body).group(1)
            url = re.search(r'url\((https://[^)]+)\)', body).group(1)
            urange = re.search(r'unicode-range:\s*([^;]+);', body).group(1).strip()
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
            '   font-display 用 optional：字体在首帧前就绪才用，否则本页一直用系统回退字体，不再「先画回退、',
            '   到货后再换一遍」——swap 在多页站点里等于每次开页标题和日期都跳一下。 */',
        ]
        for family, folder, name, weight, urange, _ in rules:
            lines += [
                '@font-face {',
                '  font-family: "%s";' % family,
                '  font-style: normal;',
                '  font-weight: %s;' % weight,
                '  font-display: optional;',
                '  src: url("%s/%s") format("woff2");' % (folder, name),
                '  unicode-range: %s;' % urange,
                '}',
            ]
        with open(css_path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
        print('写入 %d 个字体切片' % len(rules))

    with open(css_path, encoding='utf-8') as f:
        refs = re.findall(r'url\("([^"]+)"\)', f.read())
    missing = [u for u in refs if not os.path.exists(os.path.join(OUT_DIR, u))]
    if missing:
        sys.exit('缺失字体文件：%s' % missing[:5])
    print('校验通过：%d 个字体文件齐全' % len(refs))


if __name__ == '__main__':
    main()
