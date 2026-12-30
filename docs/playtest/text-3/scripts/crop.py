import json,sys
from PIL import Image
OUT='/home/user/metroidvania/docs/playtest/text-3/'
def inter(a,b):
    if not a or not b: return 0
    w=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']); h=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y'])
    return max(0,w)*max(0,h)
for st in sys.argv[1:]:
    R=json.load(open(f'/tmp/claude-0/s/400865414725/scratchpad/t3/cards-{st}.json'))
    for r in R:
        items=[]
        for c in r['caps']:
            if c.get('nextRect'): items.append((c['kind'],c))
        if r.get('banner') and r['banner'].get('nextRect'): items.append(('banner',r['banner']))
        if r.get('ending') and r['ending'].get('nextRect'): items.append(('ending',r['ending']))
        for kind,c in items:
            nr=c['nextRect']; ov_text=inter(nr,c.get('textRect')); ov_rect=inter(nr,c.get('rect')); ov_mark=inter(c.get('markRect'),c.get('textRect'))
            edge=min(nr['x'],nr['y'],480-(nr['x']+nr['w']),272-(nr['y']+nr['h']))
            print(f"{st:4} {r['tag']:9} {kind:7} next={c.get('next')!s:14} card={nr} text∩card={ov_text} rect∩card={ov_rect} mark∩text={ov_mark} edge={edge}")
            # crop: union of rect and nextRect, scaled
            a=c['rect']; x0=min(a['x'],nr['x'])-6; y0=min(a['y'],nr['y'])-6; x1=max(a['x']+a['w'],nr['x']+nr['w'])+6; y1=max(a['y']+a['h'],nr['y']+nr['h'])+6
            cv=r['cv']; s=cv['s']; im=Image.open(OUT+f"cards-{st}-{r['tag']}.png")
            box=(int(cv['x']+x0*s),int(cv['y']+y0*s),int(cv['x']+x1*s),int(cv['y']+y1*s))
            cr=im.crop(box); cr=cr.resize((cr.width*2,cr.height*2),Image.NEAREST); cr.save(OUT+f"zoom-{st}-{r['tag']}.png")
