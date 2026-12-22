"""A1/A2（手書きの TS 部屋データ）を部屋単位で書き換える補助。
使い方: python3 tools/roomgen/a12_r3.py （中で edit() を呼ぶ）
- edit(path, id, fn): fn(R) で R.t（2次元リスト）と R.deco を編集し、tiles / deco を TS に書き戻す。縁（出口）は変えないこと（assert）
"""
import json, re

class TR:
    def __init__(self, id, lines, ents):
        self.id = id; self.t = [list(l) for l in lines]; self.deco = []; self.ents = ents
        self.th, self.tw = len(lines), len(lines[0])
    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                assert 0 < x < self.tw - 1 and 0 < y < self.th - 1, (self.id, x, y)
                self.t[y][x] = c
        return self
    def row(self, y, x0, x1, c): return self.rect(x0, y, x1, y, c)
    def col(self, x, y0, y1, c): return self.rect(x, y0, x, y1, c)
    def unplat(self):
        """片道足場 = をすべて消す"""
        for y in range(self.th):
            for x in range(self.tw):
                if self.t[y][x] == '=': self.t[y][x] = '.'
        return self
    def d(self, k, x, y, **props):
        dd = {'k': k, 'x': x, 'y': y}; dd.update(props); self.deco.append(dd); return self

def edit(path, id, fn):
    src = open(path, encoding='utf-8').read()
    i = src.index(f"id: '{id}'")
    j = src.index('tiles: [', i); k = src.index('],', j)
    body = src[j + len('tiles: ['):k]
    lines = re.findall(r"'([^']*)'", body)
    ent_end = src.index('entities: [', k)
    R = TR(id, lines, None)
    edges = [(x, y, R.t[y][x]) for y in range(R.th) for x in range(R.tw) if x in (0, R.tw - 1) or y in (0, R.th - 1)]
    fn(R)
    for x, y, c in edges: assert R.t[y][x] == c, (id, 'edge', x, y)
    ind = '      '
    new_tiles = 'tiles: [\n' + ''.join(f"{ind}'{''.join(r)}',\n" for r in R.t) + '    '
    src = src[:j] + new_tiles + src[k:]
    # 装飾: entities 配列の閉じ（"    ],\n  }," の最初）の後に deco を入れる（既にあれば置き換え）
    i = src.index(f"id: '{id}'"); e0 = src.index('entities: [', i); e1 = src.index('\n    ],', e0) + len('\n    ],')
    rest = src[e1:]
    if rest.startswith('\n    deco: ['):
        d1 = rest.index('\n    ],', 1) + len('\n    ],'); rest = rest[d1:]
    deco = ''
    if R.deco:
        deco = '\n    deco: [\n' + ''.join('      {' + ', '.join(f'{k}: {json.dumps(v, ensure_ascii=False)}' for k, v in dd.items()) + '},\n' for dd in R.deco) + '    ],'
    src = src[:e1] + deco + rest
    open(path, 'w', encoding='utf-8').write(src)

def move_entity(path, id, kind, x, y, nx, ny):
    src = open(path, encoding='utf-8').read()
    i = src.index(f"id: '{id}'"); e0 = src.index('entities: [', i); e1 = src.index('\n    ],', e0)
    seg = src[e0:e1]
    pat = re.compile(r"(kind: ['\"]" + kind + r"['\"], x: )" + str(x) + r"(, y: )" + str(y) + r"\b")
    assert pat.search(seg), (id, kind, x, y)
    seg = pat.sub(lambda m: f"{m.group(1)}{nx}{m.group(2)}{ny}", seg, count=1)
    open(path, 'w', encoding='utf-8').write(src[:e0] + seg + src[e1:])
