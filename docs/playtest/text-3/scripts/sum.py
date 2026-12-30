import json,sys,glob
for f in sys.argv[1:]:
    d=json.load(open(f))
    ev=d['ev']; kill=[e for e in ev if e['type']=='bossKill']; get=[e for e in ev if e['type']=='itemGet' and not e.get('debug')]
    cs=[e for e in ev if e['type']=='cutsceneStart' and e['id']!='s0']; ce=[e for e in ev if e['type']=='cutsceneEnd' and e['id']!='s0']
    k=kill[-1]['rt'] if kill else None
    print('==',f.split('res-')[-1], 'lockedFor',d['lockedFor'],'winPress',d.get('winPress'))
    print('  kill',k,kill[-1]['room'] if kill else '', 'get',[(g['rt'],g['room']) for g in get], 'start',[(c['id'],c['rt'],c['room']) for c in cs], 'end',[(c['id'],c.get('dur'),c.get('skipped')) for c in ce], 'postLeft',[e for e in ev if e['type']=='postLeft'])
    for e in ev:
        if e['type']=='captionAdvance': print('   adv',e['id'],'held_full',round(e['tPress']-e['tFull'],2),'quiet',e.get('quiet'),e['input'])
        if e['type']=='nextCardShown': print('   card',e['id'],e['why'],e['rt'])
    print('  log',d['log'], 'errs',d['errs'], 'room',d['end']['room'], 'lesson',d['end']['lesson'])
