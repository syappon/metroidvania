# Round 3 作り直し（A1/A2 の手書き部屋のうち、片道足場が縦に 4 段以上の階段状に並ぶ部屋）
# python3 tools/roomgen/a12_r3.py で src/rooms/a1.ts / a2.ts を直接書き換える（冪等: 何度流しても同じ結果）。
# 序盤（能力なし〜跳ね糸）で通る部屋なので、段差は 3 以下・横の隙間は 4 以下に保つ
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from patch_ts import edit, move_entity

A1 = 'src/rooms/a1.ts'; A2 = 'src/rooms/a2.ts'

def a1_03(r):  # 物見櫓: 櫓の柱の中を梯子（片道足場 3 段）で登り、窓から張り出しの梁・壁の腕木を経て櫓の上の見張り台へ
    r.unplat()
    for y in range(4, 32):
        for x in range(1, 29): r.t[y][x] = '.' if r.t[y][x] in '#' else r.t[y][x]
    r.row(29, 5, 9, '#')                       # 柵の横木（櫓の足元へ）
    r.row(27, 11, 18, '#')                     # 櫓の床
    r.col(11, 10, 23, '#'); r.col(18, 10, 26, '#')   # 櫓の柱（左は戸口 行24〜26、右は窓 行12〜14）
    for y in (12, 13, 14): r.t[y][18] = '.'
    r.row(24, 15, 17, '='); r.row(21, 12, 14, '='); r.row(18, 15, 17, '=')   # 櫓の中の梯子
    r.row(15, 12, 14, '#')                     # 二階の床（右に梯子の穴）
    r.row(15, 19, 22, '#')                     # 窓の外の張り出し
    r.row(12, 24, 28, '#')                     # 壁の腕木（見張り台との隙間は 2 列）
    r.row(9, 9, 21, '#')                       # 見張り台（右へ張り出す）
    r.row(6, 8, 21, '#'); r.row(5, 10, 19, '#'); r.row(4, 12, 17, '#')     # 屋根
    r.d('flag', 14, 3, h=3, c='#f0a040'); r.d('banner', 12.2, 16, w=1.6, h=4, c='#c06040'); r.d('lantern', 15, 9.6, h=1)
    r.d('window', 3, 10, w=3, h=4, c='rgba(255,230,180,0.10)'); r.d('post', 6, 30, h=2); r.d('post', 8, 30, h=2); r.d('keys', 24.5, 13, w=4)
edit(A1, 'A1_03', a1_03)
try: move_entity(A1, 'A1_03', 'item', 14, 4, 14, 8)
except AssertionError: pass

def a1_06(r):  # 地下の抜け道: 崩れた土砂の山を登り、坑木の梁と足場を折り返して上の広場へ
    r.unplat()
    r.rect(8, 30, 9, 31, '#'); r.rect(6, 27, 7, 31, '#'); r.rect(4, 24, 5, 31, '#'); r.rect(1, 21, 3, 31, '#')   # 土砂の山
    r.row(18, 5, 10, '#')                      # 坑木の梁
    r.row(15, 13, 17, '=')                     # 足場
    r.row(12, 20, 25, '#')                     # 坑木の梁
    r.row(9, 13, 17, '=')                      # 足場
    r.row(6, 5, 9, '#'); r.row(3, 10, 12, '#') # 出口の下の梁
    r.d('post', 10, 19, h=13); r.d('post', 20, 13, h=19); r.d('post', 25, 13, h=19); r.d('beam', 19.5, 11.6, w=7)
    r.d('cart', 13, 30, w=3, h=2); r.d('lantern', 22, 1, h=3); r.d('roots', 1, 1, w=28, h=2); r.d('crate', 26, 30, w=2, h=2)
edit(A1, 'A1_06', a1_06)

def a1_12(r):  # 東の林: 根元にうろのある大樹。切り株→枝→幹の上→葉の茂み（片道足場）から上の段へ
    r.unplat()
    r.rect(18, 12, 20, 14, '#')                # 切り株
    r.rect(12, 7, 13, 10, '#'); r.row(11, 11, 14, '#')   # 幹と根の張り出し（下はうろ）
    r.row(9, 14, 17, '#')                      # 枝
    r.row(4, 5, 16, '=')                       # 葉の茂み
    r.d('tree', 12.5, 10, h=8, c='#7a9a50'); r.d('tree', 33, 14, h=9); r.d('tree', 47, 14, h=7); r.d('roots', 10, 12, w=6, h=2)
    r.d('flag', 56, 14, h=3, c='#f0a040')
edit(A1, 'A1_12', a1_12)

def a2_03(r):  # 落ちた橋の下: 崩れた橋の欠片が引っかかった足場をたどる
    r.unplat()
    r.row(12, 3, 6, '=')                       # 橋板
    r.rect(8, 9, 10, 10, '#')                  # 引っかかった橋桁
    r.row(6, 1, 6, '#')                        # 崩れ落ちた床版
    r.row(3, 9, 13, '=')                       # 吊り下がった橋板
    r.d('chain', 9, 0, h=3); r.d('chain', 13, 0, h=3); r.d('beam', 7.5, 8.5, w=4); r.d('waterfall', 16, 1, w=1, h=14)
edit(A2, 'A2_03', a2_03)

def a2_07(r):  # 下水路: 排水管・縦管・格子・管の曲がりを伝って上へ
    r.unplat()
    r.row(12, 1, 8, '#')                       # 排水管（壁から）
    r.rect(14, 12, 16, 14, '#')                # 弁の箱
    r.rect(10, 9, 11, 14, '#')                 # 縦管
    r.row(6, 4, 8, '=')                        # 格子
    r.row(3, 11, 15, '#')                      # 管の曲がり
    r.d('pipe', 1, 12, w=8, h=1, a=1); r.d('pipe', 10, 9, w=2, h=6, a=1); r.d('pipe', 11, 3, w=5, h=1, a=1)
    r.d('waterfall', 1.2, 13, w=1, h=2); r.d('pipe', 20, 2, w=38, h=0.6)
edit(A2, 'A2_07', a2_07)

def a2_10(r):  # 滝壺: 上の滝口から落ちる滝。滝壺の岩・流木・岩棚を伝って上の段と滝口へ
    r.unplat()
    r.rect(9, 27, 11, 30, '#'); r.rect(15, 24, 17, 30, '#')   # 滝壺の岩
    r.row(21, 19, 24, '=')                     # 流木
    r.row(18, 12, 16, '#')                     # 岩棚
    r.row(12, 12, 16, '=')                     # 流木
    r.row(9, 4, 8, '#')                        # 岩
    r.row(6, 10, 14, '#')                      # 滝口
    r.row(3, 12, 15, '=')                      # 滝口の上に張り出した根（ここから真上の出口へ）
    r.d('waterfall', 11, 7, w=2, h=24); r.d('roots', 11, 1, w=6, h=2.4); r.d('tree', 25, 14, h=4, c='#3a6a8a')
edit(A2, 'A2_10', a2_10)

def a2_16(r):  # 下層通路: 崩れた列柱（折れた柱・まぐさ石・柱頭）
    r.unplat()
    r.rect(18, 12, 19, 14, '#')                # 折れた柱
    r.row(9, 11, 15, '#')                      # まぐさ石
    r.row(6, 17, 21, '=')                      # 渡し板
    r.row(3, 10, 13, '#')                      # 柱頭
    r.d('arch', 30, 4, w=6, h=11); r.d('arch', 42, 4, w=6, h=11); r.d('post', 11, 10, h=5); r.d('post', 14, 10, h=5)
edit(A2, 'A2_16', a2_16)

def a2_21(r):  # 帰り水路の糸車: 木箱の山、水門の梁、桟橋の板
    r.unplat()
    r.rect(47, 12, 49, 14, '#')                # 木箱の山
    r.row(9, 40, 44, '=')                      # 桟橋の板
    r.row(6, 47, 52, '#')                      # 水門の梁
    r.row(3, 40, 44, '=')                      # 吊り板
    r.d('crate', 47, 12, w=3, h=3, a=1); r.d('beam', 46.5, 5.5, w=7); r.d('chain', 52, 0, h=6); r.d('chain', 47, 0, h=6)
    r.d('lantern', 30, 1, h=8); r.d('waterfall', 20, 1, w=2, h=14)
edit(A2, 'A2_21', a2_21)

def a2_23(r):  # 暗渠の出口: 流れ着いた瓦礫、暗渠の口の縁、格子、上の縁
    r.unplat()
    r.rect(10, 12, 13, 14, '#')                # 瓦礫
    r.row(9, 1, 6, '#')                        # 暗渠の口の縁
    r.row(6, 9, 13, '=')                       # 格子
    r.row(3, 6, 7, '#')                        # 上の縁
    r.d('pipe', 1, 10, w=6, h=5, c='#2a3a5a'); r.d('waterfall', 3, 10, w=2, h=5); r.d('crate', 11, 11, w=2, h=1)
edit(A2, 'A2_23', a2_23)

def a2_25(r):  # 古い樋: 樋の支柱と、斜めにかかる古い樋（二本）
    r.unplat()
    r.rect(48, 12, 49, 14, '#')                # 樋の支柱
    r.row(9, 39, 44, '#')                      # 下の樋
    r.row(6, 45, 49, '=')                      # 継ぎ板
    r.row(3, 38, 42, '#')                      # 上の樋
    r.d('post', 48, 6, h=6); r.d('waterfall', 38.3, 4, w=1, h=5); r.d('waterfall', 39.3, 10, w=1, h=5); r.d('post', 40, 4, h=5)
edit(A2, 'A2_25', a2_25)

def a2_26(r):  # 水底の回廊: 左の岩場（岩・張り出し）を登って上の樋へ。水の上の飛び石はそのまま
    for y, x0, x1 in ((3, 1, 6), (6, 8, 11), (9, 2, 5), (12, 8, 11)): r.row(y, x0, x1, '.')
    r.rect(7, 12, 10, 14, '#')                 # 岩
    r.row(9, 2, 5, '=')                        # 根の足場
    r.row(6, 8, 11, '#')                       # 岩の張り出し
    r.row(3, 1, 5, '=')                        # 根の足場
    r.d('roots', 1, 1, w=12, h=3); r.d('arch', 60, 3, w=8, h=10); r.d('waterfall', 14, 1, w=1, h=14)
edit(A2, 'A2_26', a2_26)

# ---------------------------------------------------------------- 各エリアの主要部屋の装飾（タイルは変えない）
def deco_only(path, id, items):
    def fn(r):
        for k, x, y, p in items: r.d(k, x, y, **p)
    edit(path, id, fn)

deco_only(A1, 'A1_01', [('roof', 7, 3.6, dict(w=13, h=3.4, c='#8a5a30')), ('window', 10, 8.5, dict(w=2, h=2.5)), ('window', 15, 8.5, dict(w=2, h=2.5)),
                        ('lantern', 13, 8, dict(h=1)), ('flag', 22, 14, dict(h=4, c='#f0a040')), ('barrel', 24, 13, dict(w=1.6, h=2))])
deco_only(A1, 'A1_04', [('tree', 8, 14, dict(h=8)), ('tree', 52, 14, dict(h=9)), ('flag', 30, 14, dict(h=6, c='#f0a040')), ('flag', 20, 14, dict(h=4, c='#c06040')),
                        ('banner', 36, 3, dict(w=2, h=5, c='#c06040')), ('crate', 40, 13, dict(w=2, h=2)), ('barrel', 43, 13, dict(w=1.6, h=2))])
deco_only(A1, 'A1_09', [('roof', 9, 4.6, dict(w=12, h=2.4, c='#8a5a30')), ('window', 13, 8, dict(w=2, h=2)), ('lantern', 19, 10, dict(h=0.8)),
                        ('tree', 4, 14, dict(h=7)), ('crate', 23, 11, dict(w=2, h=2))])
deco_only(A1, 'A1_16', [('arch', 8.5, 2.5, dict(w=13, h=3.5, c='#a89870')), ('flag', 5, 14, dict(h=5, c='#c06040')), ('flag', 24, 14, dict(h=5, c='#c06040')),
                        ('lantern', 11, 10, dict(h=0.8)), ('lantern', 18, 10, dict(h=0.8))])
deco_only(A1, 'A1_17', [('roots', 1, 2, dict(w=28, h=3)), ('banner', 4, 3, dict(w=2, h=6, c='#802020')), ('banner', 22, 3, dict(w=2, h=6, c='#802020')),
                        ('crate', 2, 13, dict(w=2, h=2)), ('cloth', 9, 2.2, dict(w=12, h=2))])
deco_only(A2, 'A2_04', [('pipe', 7, 10, dict(w=3, h=1, a=1)), ('chain', 7, 10, dict(h=4)), ('chain', 9, 10, dict(h=4)), ('waterfall', 12, 13, dict(w=4, h=2)),
                        ('lantern', 22, 2, dict(h=6)), ('window', 15, 4, dict(w=3, h=4, c='rgba(150,200,255,0.12)'))])
deco_only(A2, 'A2_13', [('post', 18, 13, dict(h=2)), ('post', 27, 13, dict(h=2)), ('rope', 18, 2, dict(h=10)), ('rope', 27, 2, dict(h=10)),
                        ('lantern', 22, 2, dict(h=6)), ('banner', 4, 3, dict(w=2, h=5, c='#3a6aaa')), ('waterfall', 12, 13, dict(w=4, h=2))])
deco_only(A2, 'A2_18', [('waterfall', 3, 2, dict(w=2, h=12)), ('lantern', 12, 2, dict(h=7)), ('arch', 24, 3, dict(w=5, h=8)), ('post', 9, 12, dict(h=2)), ('post', 15, 12, dict(h=2))])
deco_only(A2, 'A2_19', [('waterfall', 10, 2, dict(w=2, h=9)), ('waterfall', 48, 2, dict(w=2, h=9)), ('roots', 14, 2, dict(w=32, h=3)),
                        ('chain', 16, 2, dict(h=6)), ('chain', 30, 2, dict(h=6)), ('chain', 44, 2, dict(h=6))])
