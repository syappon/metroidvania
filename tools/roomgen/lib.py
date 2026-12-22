"""部屋データ作成補助（A3 以降）。出力は A1/A2 と同じ ASCII タイル形式の TS。
使い方: python3 tools/roomgen/a3.py > src/rooms/a3.ts
- Room(id, name, area, gx, gy, w, h): 縁を壁（上下2行・左右1列）、中を空で作る
- r.rect(x0,y0,x1,y1,c) / r.row(y,x0,x1,c) / r.col(x,y0,y1,c) / r.stamp(x,y,lines)
- link(a, side, b, at, n): a の side 側の at 行(列)から n タイルの開口部を作り、両部屋に出口を足す（at は a のローカル）
- stub(a, side, at, n, to, toAt): 未実装エリアへの出口
"""
import json, sys

SCREEN_W, SCREEN_H = 30, 17

class Room:
    def __init__(self, id, name, area, gx, gy, w=1, h=1):
        self.id, self.name, self.area, self.gx, self.gy, self.w, self.h = id, name, area, gx, gy, w, h
        self.tw, self.th = w * SCREEN_W, h * SCREEN_H
        self.t = [['#'] * self.tw for _ in range(self.th)]
        self.rect(1, 2, self.tw - 2, self.th - 3, '.')
        self.exits = []
        self.ents = []
        self.decos = []
    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                assert 0 <= x < self.tw and 0 <= y < self.th, (self.id, x, y)
                self.t[y][x] = c
        return self
    def row(self, y, x0, x1, c): return self.rect(x0, y, x1, y, c)
    def col(self, x, y0, y1, c): return self.rect(x, y0, x, y1, c)
    def stamp(self, x, y, lines):
        for dy, ln in enumerate(lines):
            for dx, c in enumerate(ln):
                if c != ' ': self.t[y + dy][x + dx] = c
        return self
    def e(self, kind, x, y, **props):
        d = {'kind': kind, 'x': x, 'y': y}
        if props: d['props'] = props
        self.ents.append(d); return self
    def d(self, k, x, y, **props):
        """装飾（タイル以外の図形, src/deco.ts）。x, y, w, h はタイル単位"""
        dd = {'k': k, 'x': x, 'y': y}; dd.update(props); self.decos.append(dd); return self
    def redo(self, lines):
        """部屋のタイルを丸ごと差し替える。縁（出口の開口部）は既存と一致すること"""
        assert len(lines) == self.th, (self.id, len(lines))
        for y, ln in enumerate(lines):
            assert len(ln) == self.tw, (self.id, y, len(ln))
            for x, c in enumerate(ln):
                edge = x == 0 or y == 0 or x == self.tw - 1 or y == self.th - 1
                if edge: assert self.t[y][x] == c, (self.id, 'edge', x, y, self.t[y][x], c)
        self.t = [list(ln) for ln in lines]
        return self
    def clear(self):
        """中身（縁の内側, 行 2..th-3）を空に戻す。縁と開口部はそのまま"""
        return self.rect(1, 2, self.tw - 2, self.th - 3, '.')
    def ent(self, kind, x, y):
        for d in self.ents:
            if d['kind'] == kind and d['x'] == x and d['y'] == y: return d
        raise KeyError((self.id, kind, x, y))
    def move(self, kind, x, y, nx, ny):
        d = self.ent(kind, x, y); d['x'], d['y'] = nx, ny; return self
    def ts(self):
        out = []
        out.append('  {')
        out.append(f"    id: '{self.id}', name: '{self.name}', area: '{self.area}', gx: {self.gx}, gy: {self.gy}, w: {self.w}, h: {self.h},")
        out.append('    tiles: [')
        for r in self.t: out.append(f"      '{''.join(r)}',")
        out.append('    ],')
        out.append('    exits: [')
        for e in self.exits: out.append(f"      {{ side: '{e[0]}', at: {e[1]}, to: '{e[2]}', toAt: {e[3]} }},")
        out.append('    ],')
        out.append('    entities: [')
        for d in self.ents:
            s = f"      {{kind: {json.dumps(d['kind'])}, x: {d['x']}, y: {d['y']}"
            if 'props' in d: s += ', props: {' + ', '.join(f'{k}: {json.dumps(v, ensure_ascii=False)}' for k, v in d['props'].items()) + '}'
            out.append(s + '},')
        out.append('    ],')
        if self.decos:
            out.append('    deco: [')
            for dd in self.decos: out.append('      {' + ', '.join(f'{k}: {json.dumps(v, ensure_ascii=False)}' for k, v in dd.items()) + '},')
            out.append('    ],')
        out.append('  },')
        return '\n'.join(out)

OPP = {'L': 'R', 'R': 'L', 'U': 'D', 'D': 'U'}

def carve(r, side, at, n, depth):
    for i in range(at, at + n):
        for d in range(depth):
            if side == 'L': r.t[i][d] = '.'
            elif side == 'R': r.t[i][r.tw - 1 - d] = '.'
            elif side == 'U': r.t[d][i] = '.'
            else: r.t[r.th - 1 - d][i] = '.'

def link(a, side, b, at, n, da=None, db=None):
    if side in 'LR':
        g = a.gy * SCREEN_H + at; bt = g - b.gy * SCREEN_H
        assert (side == 'R' and b.gx == a.gx + a.w) or (side == 'L' and b.gx + b.w == a.gx), (a.id, b.id)
    else:
        g = a.gx * SCREEN_W + at; bt = g - b.gx * SCREEN_W
        assert (side == 'D' and b.gy == a.gy + a.h) or (side == 'U' and b.gy + b.h == a.gy), (a.id, b.id)
    dep = 1 if side in 'LR' else 2
    carve(a, side, at, n, dep if da is None else da)
    carve(b, OPP[side], bt, n, dep if db is None else db)
    a.exits.append((side, at, b.id, bt))
    b.exits.append((OPP[side], bt, a.id, at))

def stub(a, side, at, n, to, toAt, depth=None):
    carve(a, side, at, n, depth or (1 if side in 'LR' else 2))
    a.exits.append((side, at, to, toAt))

def emit(rooms, const, header):
    print(header)
    print("import type { RoomDef } from './types';\n")
    print(f'export const {const}: RoomDef[] = [')
    for r in rooms: print(r.ts())
    print('];')
