#!/usr/bin/env python3
"""把標題字體縮成只含畫面上用到的字。改了標題或按鈕文字後重跑一次。

  pip install fonttools brotli
  curl -L -o /tmp/dela.ttf https://raw.githubusercontent.com/google/fonts/main/ofl/delagothicone/DelaGothicOne-Regular.ttf
  python3 tools/subset-font.py /tmp/dela.ttf
"""
import pathlib, sys
from fontTools import subset
from fontTools.ttLib import TTFont

root = pathlib.Path(__file__).resolve().parent.parent
src = sys.argv[1]
text = ''.join(p.read_text('utf-8') for p in [root / 'index.html', *sorted(p for p in (root / 'js').glob('*.js') if p.name != 'taunts.js')])      # 嗆聲泡泡用系統字
chars = {c for c in text if ord(c) > 0x2E80} | {chr(i) for i in range(32, 127)}
missing = sorted(c for c in chars if ord(c) not in TTFont(src).getBestCmap())
print('字體沒有、會改用系統字的：', ''.join(missing))
subset.main([src, '--text=' + ''.join(sorted(chars)), '--flavor=woff2', '--layout-features=kern', f'--output-file={root}/css/display.woff2'])
