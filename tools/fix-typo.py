#!/usr/bin/env python3
"""Typographie française des fichiers de langue : une espace insécable (écrite \\u00a0) devant ! ? : ; % et » et après «.
Usage : python3 tools/fix-typo.py   (réécrit js/lang/fr/*.js ; sûr à relancer)"""
import glob, re, sys, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
NB = '\\u00a0'
LINE = re.compile(r"^(\s*'[\w.\-]+': ')(.*)(',\s*)$")
def fix(v):
    v = re.sub(r'(?:\\u00a0| | )([!?:;%»])', lambda m: NB + m.group(1), v)
    v = re.sub(r'(«)(?:\\u00a0| | )', lambda m: m.group(1) + NB, v)
    return v
changed = 0
for path in sorted(glob.glob(os.path.join(ROOT, 'js', 'lang', '*', '*.js'))):
    out = []
    for line in open(path, encoding='utf8').read().split('\n'):
        m = LINE.match(line)
        if m:
            nv = fix(m.group(2))
            if nv != m.group(2): changed += 1
            line = m.group(1) + nv + m.group(3)
        out.append(line)
    open(path, 'w', encoding='utf8').write('\n'.join(out))
print(changed, 'textes corrigés')
