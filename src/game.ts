import { PHYS, SCREEN_TH, SCREEN_TW, TILE, VIEW_H, VIEW_W } from './constants';
import { Input } from './input';
import { hintText, tutorialText, itemDesc, HintKey, fillKeys } from './hints';
import { GameState } from './state';
import { RoomRT } from './world';
import { Player } from './player';
import { Enemy, Proj, isEnemyKind, makeEnemy } from './enemies';
import { Boss, makeBoss } from './bosses';
import { ITEM_BY_ID, ITEMS, BOSSES } from './items';
import { ROOMS, ROOM_LIST, START_ROOM } from './rooms';
import type { EntityDef, ExitDef, RoomDef, Side } from './rooms/types';
import { Telemetry } from './telemetry';
import { writeSave, loadSave } from './save';
import { overlap, Body } from './physics';
import { sfx } from './audio';
import { Story } from './story';
import { TextQueue, TItem, T_PRIO, charCount } from './textq';

export type Mode = 'title' | 'play' | 'pause' | 'map' | 'dying' | 'lore' | 'ending';

/** ゲート種別（タイル由来）と必要能力（DESIGN §3.4） */
export const TILE_GATES: Record<string, { type: string; req: string }> = {
  x: { type: 'brittle', req: 'A04' }, '|': { type: 'curtain', req: 'A02' }, '~': { type: 'water', req: 'A05' },
  o: { type: 'pegs', req: 'A06' }, r: { type: 'color', req: 'A07' }, b: { type: 'color', req: 'A07' },
  w: { type: 'updraft', req: 'A08' }, I: { type: 'slick', req: 'A09' },
};

export interface GateRT { id: string; type: string; req: string; x: number; y: number; w: number; h: number; char?: string; explicit: boolean; passed: boolean; cells?: Set<number>; up?: boolean; inside?: boolean; fromBelow?: boolean }
export interface RtEnt { def: EntityDef; kind: string; x: number; y: number; w: number; h: number; id: string; open?: boolean; taken?: boolean; ext?: number }

/** 圧搾機（A3 H05 の罠）の周期。t は位相込みの経過時間。戻り値 0..1 = 下りている割合 */
export const CRUSHER = { period: 1.6, rise: 0.15, open: 0.3, slam: 0.08 };
export function crusherExt(t: number): number {
  const c = CRUSHER, u = ((t % c.period) + c.period) % c.period;
  if (u < c.rise) return 1 - u / c.rise;                 // 持ち上がる（予兆）
  if (u < c.rise + c.open) return 0;                     // 開いている
  if (u < c.rise + c.open + c.slam) return (u - c.rise - c.open) / c.slam; // 落ちる
  return 1;                                              // 下りている
}
interface Grain { x: number; y: number; vx: number; vy: number; rest: boolean; t: number }
interface Particle { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string }
interface ExitRT extends ExitDef { from: number; to2: number }

export class Game {
  st = new GameState();
  input: Input;
  room!: RoomRT;
  player = new Player(0, 0);
  enemies: Enemy[] = [];
  projs: Proj[] = [];
  grains: Grain[] = [];
  particles: Particle[] = [];
  ents: RtEnt[] = [];
  gates: GateRT[] = [];
  exits: ExitRT[] = [];
  boss: Boss | null = null;
  bossActive = false;
  /** ボス名の帯の出てからの秒（0 = 出ていない。キューが出している間だけ > 0）と H（bossBannerHold） */
  get bossBannerT(): number { const c = this.textQ?.cur; return c && c.kind === 'boss' ? c.t + 1e-4 : 0; }
  cam = { x: 0, y: 0 };
  shakeT = 0;
  mode: Mode = 'title';
  /** エンディング（B8 撃破後）の経過秒と、撃破の瞬間の記録 */
  endingT = 0;
  endingStats = { time: 0, collected: 0, deaths: 0 };
  fadeT = 0;
  freezeT = 0;
  /** 下突きの跳ね返りのヒットストップ（残りフレーム数。CB-1 §3.5.2） */
  hitStopF = 0;
  /** 反応のトースト（TEXT §3: 時間で消える文のキューから 1 本だけ）。t は出てからの秒、hold は H */
  toast: { text: string; t: number; hold: number } | null = null;
  /** 取得帯（名＋説明の 2 行。tutorial は帯が消えた直後に手ほどきの短冊へ: TEXT §3.4）。t は停止の後からの秒、hold は H */
  banner: { title: string; desc: string; t: number; hold: number; tutorial?: string; tutT: number; low?: boolean; id?: string; wait?: { waitT: number; next: string | null } | null } | null = null;
  /** ボス名の帯の出てからの秒（0 は出ていない）と H */
  bossBannerHold = 0;
  /** 時間で消える文の 1 本のキュー（TEXT §3.2） */
  textQ: TextQueue;
  /** 手ほどきの短冊（TEXT §4）: できるまで残す。t は操作時間、done は「できた」の光り（0.4 秒） */
  lesson: { key: string; text: string; t: number; done: number } | null = null;
  lessonQ: string[] = [];
  loreText: string | null = null;
  tele: Telemetry;
  speed = 1;
  passedSession = new Set<string>();
  mapWarp = false; mapSel = 0;
  dyingT = 0;
  idleT = 0;
  blockedToastRoom = '';
  /** 凍結床（B7 の②）: 列 x0..x1・床の行 y（タイル）、残り秒 t。摩擦 0.2 */
  ice: { x0: number; x1: number; y: number; t: number }[] = [];

  /** 導入演出（OPENING.md OP-1）: スクリプト・フラグ・NPC・目的・詞書 */
  story: Story;

  constructor(input: Input) {
    this.input = input;
    this.tele = new Telemetry(() => this.st.playTimeSec);
    this.story = new Story(this);
    this.textQ = new TextQueue((it) => this.mode === 'play' && !this.story.locked && (!this.story.talkOpen() || T_PRIO[it.kind] <= 3));
    this.textQ.onSuspend = (it) => this.tele.emit('captionSuspend', { id: it.key });
  }

  // ---------------------------------------------------------------- 開始・ロード
  /** 周回ごとの一時状態を初期化（レビュー 重-2 / 軽-4） */
  private resetRun() {
    this.player = new Player(0, 0);
    this.dyingT = 0; this.freezeT = 0; this.fadeT = 0; this.hitStopF = 0;
    this.textQ.clear(); this.lesson = null; this.lessonQ = [];
    this.banner = null; this.loreText = null; this.toast = null;
    this.passedSession.clear();
    this.tele.run++;
  }
  /** はじめから。opening: false で導入演出を即座に終わりの状態へ進める（ボット・テスト用。__mv.newGame() の既定） */
  newGame(opts: { opening?: boolean } = {}) {
    this.resetRun();
    this.st = new GameState();
    this.story.reset(true, opts.opening === false);
    this.tele.emit('newGame', { opening: opts.opening !== false });
    this.spawnAtSave(START_ROOM);
    writeSave(this.st);
    this.mode = 'play';
  }
  continueGame(opts: { opening?: boolean } = {}): boolean {
    const st = loadSave();
    if (!st) return false;
    this.resetRun();
    this.st = st;
    this.story.reset(false, opts.opening === false);
    this.tele.emit('continue', { room: st.saveRoom });
    this.spawnAtSave(st.saveRoom);
    this.mode = 'play';
    return true;
  }
  spawnAtSave(roomId: string) {
    const def = ROOMS[roomId] ?? ROOMS[START_ROOM];
    const save = def.entities.find((e) => e.kind === 'save') ?? def.entities.find((e) => e.kind === 'warp');
    const tx = save ? save.x : 2, ty = save ? save.y : 13;
    this.enterRoom(def.id, tx * TILE + 8 - this.player.b.w / 2, (ty + 1) * TILE - this.player.b.h, 'spawn');
    this.st.hp = this.st.maxHp; this.st.energy = this.st.maxEnergy;
  }

  // ---------------------------------------------------------------- 部屋
  enterRoom(id: string, px: number, py: number, how: string) {
    const def = ROOMS[id];
    const first = !this.st.visited.has(id);
    if (this.room) this.story.onLeaveRoom();
    this.room = new RoomRT(def, this.st.brokenWalls);
    // 染め替え（A07）未所持なら色は常に朱。仕立て場（B5 の部屋）で戦闘中に切り替えた色は持ち出さない
    if (!this.st.has('A07')) this.st.color = 'r';
    this.room.color = this.st.color;
    this.enemies = []; this.projs = []; this.grains = []; this.particles = [];
    this.ents = []; this.boss = null; this.bossActive = false; this.ice = [];
    this.buildExits(def);
    for (const e of def.entities) this.spawnEntity(def, e);
    this.buildGates(def);
    this.player.place(px, py);
    this.player.holdBlock = 0;
    // 取得帯・トーストは部屋をまたいで残りの H のまま出し続け、住人の一言は捨てる（TEXT §3.3）。染め台・風の塔の短冊は部屋を出たら消す
    this.textQ.leaveRoom();
    if (this.lesson && (this.lesson.key === 'dyeField' || this.lesson.key === 'windField')) this.finishLesson(false);
    this.lessonQ = this.lessonQ.filter((k) => k !== 'dyeField' && k !== 'windField');
    this.st.visited.add(id);
    this.tele.emit('roomEnter', { room: id, area: def.area, first, how });
    if (first) writeSave(this.st);
    this.story.onEnterRoom(def, first);
    // 染め台・風の塔の手ほどきの短冊は B5・B6 の部屋に入った時（ボス名より前。TEXT §4）
    const bp = def.entities.find((e) => e.kind === 'boss')?.props;
    if (bp && !this.st.bosses.has(bp.id)) {
      if (bp.dyeField && !this.st.has('A07')) this.addLesson('dyeField');
      if (bp.windField && !this.st.has('A08')) this.addLesson('windField');
    }
    this.snapCamera();
    this.fadeT = how === 'spawn' ? 0.4 : 0.2;
  }

  private buildExits(def: RoomDef) {
    const r = this.room;
    this.exits = def.exits.map((e) => {
      let from = e.at, to2 = e.at;
      const edge = (i: number) => {
        if (e.side === 'L') return r.raw(0, i); if (e.side === 'R') return r.raw(r.tw - 1, i);
        if (e.side === 'U') return r.raw(i, 0); return r.raw(i, r.th - 1);
      };
      const max = e.side === 'L' || e.side === 'R' ? r.th : r.tw;
      const open = (c: string) => !'#Ixh'.includes(c);
      while (to2 + 1 < max && open(edge(to2 + 1))) to2++;
      return { ...e, from, to2 };
    });
  }

  /** props.after のフラグ待ちで出していなかった敵を出す（OPENING W10: A1_02 の敵は S2 の中で出る） */
  spawnDeferred(e: EntityDef, force = false) { this.spawnEntity(this.room.def, e, force); }
  private spawnEntity(def: RoomDef, e: EntityDef, force = false) {
    const p = e.props ?? {};
    const area = def.area;
    if (isEnemyKind(e.kind)) { if (!force && this.story.deferSpawn(def.id, e)) return; this.enemies.push(makeEnemy(e.kind, e.x, e.y, area, p)); return; }
    const base: RtEnt = { def: e, kind: e.kind, x: e.x * TILE, y: e.y * TILE, w: TILE, h: TILE, id: `${def.id}:${e.x},${e.y}` };
    switch (e.kind) {
      case 'item':
        if (this.st.has(p.id)) return;
        base.id = p.id; this.ents.push(base); return;
      case 'crusher':
        base.w = (p.w ?? 3) * TILE; base.h = (p.h ?? 4) * TILE; base.ext = 1;
        this.ents.push(base); return;
      case 'save': case 'warp': case 'lore': case 'gate':
        if (e.kind === 'gate') { base.w = (p.w ?? 1) * TILE; base.h = (p.h ?? 1) * TILE; }
        this.ents.push(base); return;
      case 'shortcut':
        base.id = p.id; base.w = (p.w ?? 1) * TILE; base.h = (p.h ?? 1) * TILE; base.open = this.st.shortcuts.has(p.id);
        this.ents.push(base); return;
      case 'door': {
        base.id = p.id; base.h = (p.h ?? 3) * TILE; base.open = this.st.shortcuts.has(p.id);
        this.ents.push(base);
        if (!base.open) this.setDoorCells(base, true);
        return;
      }
      case 'grains': {
        const key = `${def.id}:grains${e.x},${e.y}`;
        if (this.st.shortcuts.has(key)) return;
        const n = p.n ?? 5;
        for (let i = 0; i < n; i++) this.grains.push({ x: base.x + 8 + (i - n / 2) * 3, y: base.y + 8, vx: 0, vy: 0, rest: false, t: 0 });
        return;
      }
      case 'boss': {
        if (this.st.bosses.has(p.id)) {
          const reward = BOSSES[p.id]?.reward;
          if (reward && !this.st.has(reward)) this.ents.push({ ...base, kind: 'item', id: reward });
          return;
        }
        const b = makeBoss(p.id, e.x, e.y, area, p);
        if (b) { this.boss = b; this.enemies.push(b); }
        return;
      }
    }
  }

  private setDoorCells(d: RtEnt, solid: boolean) {
    const tx = Math.floor(d.x / TILE), ty = Math.floor(d.y / TILE);
    for (let i = 0; i < d.h / TILE; i++) {
      const k = (ty + i) * this.room.tw + tx;
      if (solid) this.room.override.add(k); else this.room.override.delete(k);
    }
  }

  private buildGates(def: RoomDef) {
    this.gates = [];
    const r = this.room; const seen = new Set<number>();
    // 仕立て場（B5, dyeField）の足場の色ブロックは戦闘用で A07 のゲートではない（PT R3 バグ2）
    const dyeRoom = !!def.entities.find((e) => e.kind === 'boss')?.props?.dyeField;
    for (let ty = 0; ty < r.th; ty++) for (let tx = 0; tx < r.tw; tx++) {
      const c = r.tiles[ty][tx]; const tg = TILE_GATES[c];
      if (!tg || seen.has(ty * r.tw + tx)) continue;
      if (dyeRoom && tg.type === 'color') continue;
      const comp = r.component(tx, ty, c);
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const cells = new Set<number>();
      for (const [x, y] of comp) { seen.add(y * r.tw + x); cells.add(y * r.tw + x); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      this.gates.push({ id: `${def.id}:${c}${x0},${y0}`, type: tg.type, req: tg.req, char: c, x: x0 * TILE, y: y0 * TILE, w: (x1 - x0 + 1) * TILE, h: (y1 - y0 + 1) * TILE, explicit: false, passed: false, cells });
    }
    for (const e of this.ents) {
      if (e.kind === 'gate') {
        const p = e.def.props ?? {};
        this.gates.push({ id: e.id, type: p.type ?? 'gate', req: p.req ?? '', x: e.x, y: e.y, w: e.w, h: e.h, explicit: true, passed: false, up: !!p.up });
      } else if (e.kind === 'door' && e.def.props?.key) {
        this.gates.push({ id: `${def.id}:door:${e.id}`, type: 'lock', req: e.def.props.key, x: e.x, y: e.y, w: e.w, h: e.h, explicit: false, passed: !!e.open });
      }
    }
  }

  // ---------------------------------------------------------------- 更新
  step(dt: number) {
    const inp = this.input;
    this.tele.rt += dt;
    this.story.notePress(inp); // 送りの入力の押下の時刻（ロックの前から数える: TEXT §TX-2.2）
    if (this.mode === 'lore') {
      if (inp.pressed('up') || inp.pressed('jump') || inp.pressed('attack') || inp.pressed('pause')) { this.loreText = null; this.mode = 'play'; inp.clearAll(); }
      return;
    }
    if (this.mode === 'dying') {
      this.dyingT -= dt;
      this.player.anim += dt;
      if (this.dyingT <= 0) this.respawn();
      return;
    }
    if (this.mode === 'ending') {
      if (this.story.endingPre) { this.story.stepEnding(dt, inp); return; }
      this.endingT += dt;
      if (this.endingT > 7 && (inp.pressed('jump') || inp.pressed('attack') || inp.pressed('ok') || inp.pressed('pause'))) { this.mode = 'title'; inp.clearAll(); }
      return;
    }
    if (this.mode !== 'play') return;
    // 演出のロック中（OPENING W2）: 中断は開かず「飛ばす」に使う。地図も開かない
    if (this.story.locked) this.story.lockedInput(inp);
    else {
      if (inp.pressed('pause')) { this.mode = 'pause'; sfx('select'); return; }
      if (inp.pressed('map')) { this.openMap(false); return; }
    }

    this.st.playTimeSec += dt;
    // 罠戻しの入力無効（holdBlock）は、フェード・停止中でもキーを離した瞬間に解く（review R3 軽-1）
    { const p0 = this.player;
      if (p0.holdBlock < 0 && !inp.held('left')) p0.holdBlock = 0;
      if (p0.holdBlock > 0 && !inp.held('right')) p0.holdBlock = 0; }
    // 取得の停止の間も、場面の送り待ちの時計は進める（停止の 0.8 秒は送り待ちに数える: TEXT §TX-2.1）
    if (this.freezeT > 0) { this.freezeT -= dt; if (this.story.locked) this.story.update(dt); return; }
    // ヒットストップ: ゲーム全体を止める。止まっている間の押下は明けた最初のフレームへ持ち越す
    if (this.hitStopF > 0) { this.hitStopF--; inp.carryOver(); return; }
    if (this.fadeT > 0) { this.fadeT -= dt; if (this.fadeT > 0.1) return; }
    // 時間で消える文の時計（TEXT §3.1: プレイ中・ロックなし・フェード中でない間）。ロック中は出ている文を中断する（§3.3）
    if (this.story.locked) this.textQ.suspend();
    else { this.textQ.tick(dt); this.textQ.pump(); this.tickLesson(dt); }
    this.shakeT -= dt;

    const p = this.player;
    this.story.update(dt);
    if (this.story.locked) {
      // ロック中: 入力は読むが Player には渡さない（重力・着地は動かす）。敵・弾・圧搾機は止め、ツムギは無敵（W2）
      const real = this.input; this.input = this.story.nullInput;
      try { p.update(this, dt); } finally { this.input = real; }
      this.updateParticles(dt);
      this.updateCamera(dt);
      return;
    }
    p.update(this, dt);
    if (this.mode !== 'play') return;
    this.checkTransition();
    if (this.mode !== 'play') return;
    this.checkColorPass();

    // 攻撃判定
    this.resolveAttack();
    // 敵
    for (const e of this.enemies) if (!e.dead && !(e.isBoss && !this.bossActive)) e.tick(this, dt);
    for (const e of this.enemies) {
      if (e.dead || !e.tangible(this) || !e.contactActive(this) || e.contact <= 0) continue;
      if (e.isBoss && (!this.bossActive || (e as Boss).introT > 0)) continue;
      if (p.pogoSafe > 0) continue; // 跳ね返り直後 0.10 秒は敵・ボスの体の接触なし（CB-1 §3.5.2）
      if (overlap(e.b.x + 1, e.b.y + 1, e.b.w - 2, e.b.h - 2, p.b.x, p.b.y, p.b.w, p.b.h)) this.damagePlayer(e.contact, e.kind, e.cx);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    // 弾
    for (const pr of this.projs) {
      pr.update(this, dt);
      if (pr.dead) continue;
      if (pr.hostile) {
        if (overlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, p.b.x, p.b.y, p.b.w, p.b.h)) { pr.dead = true; this.damagePlayer(pr.dmg, 'proj', pr.x); }
      } else {
        for (const e of this.enemies) {
          if (e.dead || !e.tangible(this)) continue;
          if (e.isBoss && (!this.bossActive || (e as Boss).introT > 0)) continue;
          if (overlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, e.b.x, e.b.y, e.b.w, e.b.h)) {
            pr.dead = true; if (e.hit(this, this.st.atk + 1, pr.x, false)) { sfx('hit'); this.gainEnergy(this.st.hitEnergy); } break;
          }
        }
      }
    }
    this.projs = this.projs.filter((x) => !x.dead);
    this.updateGrains(dt);
    this.updateParticles(dt);
    for (const ic of this.ice) ic.t -= dt;
    if (this.ice.length) this.ice = this.ice.filter((ic) => ic.t > 0);
    this.updateCrushers();
    if (this.mode !== 'play') return;
    this.updateEntities();
    this.updateBoss();
    this.settleDyeField();
    this.updateSeen();
    this.updateCamera(dt);
  }

  private resolveAttack() {
    const p = this.player, box = p.attackBox(this);
    if (!box) return;
    const st = this.st;
    const dmg = st.atk * (box.down && st.has('W05') ? 2 : 1);
    for (const e of this.enemies) {
      if (e.dead || p.attackHits.has(e) || !e.tangible(this)) continue;
      if (e.isBoss && (!this.bossActive || (e as Boss).introT > 0)) continue;
      if (!overlap(box.x, box.y, box.w, box.h, e.b.x, e.b.y, e.b.w, e.b.h)) continue;
      p.attackHits.add(e);
      const target = e.isBoss ? (e as Boss).bossId : e.kind;
      const ok = e.hit(this, dmg, p.cx, box.down);
      if (ok) { sfx('hit'); this.gainEnergy(st.hitEnergy); this.burst(e.cx, e.cy, '#fff8e0', 4); }
      this.tele.emit('attackHit', ok ? { dir: box.dir, target, room: this.room.def.id } : { dir: box.dir, target, room: this.room.def.id, blocked: true });
      // 下突きの跳ね返り（CB-1 §3.5.2）: 敵・ボスのみ（ダメージが通らなくても跳ねる）。棘では跳ねない
      if (box.down && p.pogo(this, e.b.y)) {
        this.hitStopF = PHYS.pogoStopFrames; this.shake(0.06); sfx('pogo');
        this.pogoFx = { x: p.cx, y: Math.max(e.b.y, box.y), t: 0 };
        this.tele.emit('pogo', { target, room: this.room.def.id, vy: Math.round(p.b.vy) });
      }
    }
    this.story.onAttackBox(box); // NPC は斬られても身をすくめるだけ（当たり判定なし）
    // 隠し壁
    const r = this.room;
    const x0 = Math.floor(box.x / TILE), x1 = Math.floor((box.x + box.w - 0.01) / TILE);
    const y0 = Math.floor(box.y / TILE), y1 = Math.floor((box.y + box.h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (r.raw(tx, ty) !== 'h') continue;
      const comp = r.component(tx, ty, 'h');
      for (const [cx, cy] of comp) { r.set(cx, cy, '.'); st.brokenWalls.add(`${r.def.id}:${cx},${cy}`); this.burst(cx * TILE + 8, cy * TILE + 8, '#d8c8a0', 6); }
      this.tele.emit('hiddenWallBreak', { room: r.def.id, x: tx, y: ty, tiles: comp.length });
      sfx('break'); writeSave(st);
    }
  }

  private checkTransition() {
    const p = this.player, r = this.room;
    const cx = p.cx, cy = p.cy;
    let side: Side | null = null;
    if (cx < 0) side = 'L'; else if (cx > r.pw) side = 'R'; else if (cy < 0) side = 'U'; else if (cy > r.ph) side = 'D';
    if (!side) return;
    // 被弾のノックバック中（hurtLock）は左右の出口を抜けない（PT R4 §8-3: A8_07 で E10 の弾に押されて隣室へ出る）
    if ((side === 'L' || side === 'R') && p.hurtLock > 0) {
      const b = p.b;
      b.x = side === 'L' ? -b.w / 2 + 1 : r.pw - b.w / 2 - 1; b.vx = 0;
      return;
    }
    const coord = side === 'L' || side === 'R' ? Math.floor(cy / TILE) : Math.floor(cx / TILE);
    const cands = this.exits.filter((e) => e.side === side);
    let ex = cands.find((e) => coord >= e.from && coord <= e.to2);
    if (!ex && cands.length) ex = cands.reduce((a, b) => (Math.abs(a.from - coord) < Math.abs(b.from - coord) ? a : b));
    const target = ex ? ROOMS[ex.to] : undefined;
    if (!ex || !target) {
      // 未実装エリアへの出口: 通れない
      const b = p.b;
      if (side === 'L') b.x = -b.w / 2 + 1; if (side === 'R') b.x = r.pw - b.w / 2 - 1;
      if (side === 'U') { b.y = -b.h / 2 + 1; b.vy = 0; } if (side === 'D') { b.y = r.ph - b.h / 2 - 1; b.vy = 0; }
      b.vx = 0;
      this.showToast('この先の布地はまだ織られていない（未実装エリア）', 2);
      if (this.blockedToastRoom !== r.def.id && ex) { this.blockedToastRoom = r.def.id; this.tele.emit('blockedExit', { room: r.def.id, to: ex.to }); }
      return;
    }
    const gx = r.def.gx * SCREEN_TW * TILE + p.b.x, gy = r.def.gy * SCREEN_TH * TILE + p.b.y;
    const nx = gx - target.gx * SCREEN_TW * TILE, ny = gy - target.gy * SCREEN_TH * TILE;
    // 部屋はグリッド上に置かれ、出口の at/toAt はグローバル座標で一致する（tools/validate で検証）ので座標変換のみ
    void SCREEN_TH;
    const vx = p.b.vx, vy = p.b.vy;
    const keep = { dashT: p.dashT, dashDir: p.dashDir, canDouble: p.canDouble, airDashLeft: p.airDashLeft, glide: p.glide, combo: p.combo, airborne: p.airborne, inv: p.inv, slam: p.slam };
    this.checkShortcutOnExit(ex);
    this.enterRoom(target.id, nx, ny, side);
    p.b.vx = vx; p.b.vy = vy;
    Object.assign(p, keep);
    if (side === 'U') p.b.vy = Math.min(vy, -PHYS.upExitBoost);
  }
  private checkShortcutOnExit(_ex: ExitRT) { /* 落下穴ショートカットは shortcut エンティティとの重なりで判定 */ }

  crushT = 0;
  private updateCrushers() {
    this.crushT += 1 / 60;
    const p = this.player;
    for (const e of this.ents) {
      if (e.kind !== 'crusher') continue;
      e.ext = crusherExt(this.crushT + (e.def.props?.phase ?? 0));
      const hh = e.h * (e.ext ?? 0);
      if (hh > 2 && overlap(e.x + 1, e.y, e.w - 2, hh, p.b.x, p.b.y, p.b.w, p.b.h)) { this.hazardHit('crusher'); return; }
    }
  }
  /** 立っても安全地点にしない場所（圧搾機の真下） */
  unsafeAt(b: Body): boolean {
    for (const e of this.ents) if (e.kind === 'crusher' && b.x < e.x + e.w && b.x + b.w > e.x) return true;
    return false;
  }

  private updateEntities() {
    const p = this.player, st = this.st, inp = this.input;
    for (const e of this.ents) {
      if (e.kind === 'item' && !e.taken) {
        if (overlap(e.x + 2, e.y + 2, 12, 12, p.b.x, p.b.y, p.b.w, p.b.h)) { e.taken = true; this.collectItem(e.id, false); }
      } else if (e.kind === 'door' && !e.open) {
        if (!overlap(e.x - 3, e.y, e.w + 6, e.h, p.b.x, p.b.y, p.b.w, p.b.h)) continue;
        const pr = e.def.props ?? {};
        if (pr.key) {
          if (st.has(pr.key)) { this.openDoor(e); this.passGate(this.gates.find((g) => g.id === `${this.room.def.id}:door:${e.id}`)); }
          else this.showToast(`錠がかかっている（${ITEM_BY_ID[pr.key]?.name ?? pr.key}が必要）`, 1.5);
        } else if (pr.knots) {
          // 芯の門（DESIGN §4.2）: 結び目（B1〜B7 の撃破フラグ）が揃うと開く。アイテムではない
          const n = this.knotCount();
          if (n >= pr.knots) this.openDoor(e);
          else this.showToast(`芯の門は固く結ばれている（結び目 ${n}/${pr.knots}）`, 1.8);
        } else if (pr.oneWay) {
          const fromRight = p.cx > e.x + e.w / 2;
          if ((pr.oneWay === 'R') === fromRight) this.openDoor(e);
          else this.showToast('こちら側からは開かない', 1.2);
        }
      } else if (e.kind === 'shortcut' && !e.open) {
        if (overlap(e.x, e.y, e.w, e.h, p.b.x, p.b.y, p.b.w, p.b.h)) {
          e.open = true; st.shortcuts.add(e.id);
          this.tele.emit('shortcutOpen', { id: e.id, room: this.room.def.id, kind: 'drop' }); writeSave(st);
        }
      }
    }
    // 糸車に触れたら復活地点として登録（DESIGN §8.1 Round 1 変更: 横±2タイル・同じ床面。回復・セーブは ↑ のみ）
    if (p.b.onGround) {
      for (const e of this.ents) {
        if (e.kind !== 'save') continue;
        if (Math.abs(p.cx - (e.x + 8)) <= 2 * TILE && Math.abs(p.feet - (e.y + TILE)) < 1) this.registerCheckpoint(e);
      }
    }
    // 明示ゲート通過
    for (const g of this.gates) {
      if (!g.explicit || g.passed) continue;
      const ov = overlap(g.x, g.y, g.w, g.h, p.b.x, p.b.y, p.b.w, p.b.h);
      if (!g.up) { if (ov) this.passGate(g); continue; }
      // up: 下（D 出口側）から矩形に入り、上向きに動いている時だけ通過（A09 の I シャフト）。
      // 上の部屋から穴へ落ちた後に二段ジャンプしても、入った時の足元がゲート下端より上なので数えない（review art-1 重-1）
      if (ov && !g.inside) g.fromBelow = p.b.y + p.b.h > g.y + g.h;
      g.inside = ov;
      if (ov && g.fromBelow && p.b.vy < 0) this.passGate(g);
    }
    // 調べる（↑）: 話しかけた吹き出しが開いていれば送り・閉じるだけ。無ければ住人優先（物に重なって立てば物）（TEXT §5.2）
    if (inp.pressed('up')) {
      if (this.story.talkOpen()) this.story.talkAdvance('up');
      else if (p.b.onGround) {
        const t = this.upTarget();
        if (t?.npc) this.story.talk(t.npc);
        else if (t?.ent) this.interact(t.ent);
      }
    }
    // 糸粒
    for (const gr of this.grains) {
      const mag = st.has('P02') ? PHYS.magnetRadius : 0;
      const dx = p.cx - gr.x, dy = p.cy - gr.y, d = Math.hypot(dx, dy);
      if (mag > 0 && d < mag && d > 1) { gr.x += dx / d * 200 / 60; gr.y += dy / d * 200 / 60; gr.rest = false; }
      if (Math.abs(dx) < 10 && Math.abs(dy) < 16) { gr.t = -1; this.gainEnergy(PHYS.grainEnergy); sfx('grain'); }
    }
    const before = this.grains.length;
    this.grains = this.grains.filter((g) => g.t >= 0);
    if (before && !this.grains.length) {
      for (const e of this.room.def.entities) if (e.kind === 'grains') st.shortcuts.add(`${this.room.def.id}:grains${e.x},${e.y}`);
    }
  }

  /** ↑ で調べられる物（糸車・渡し機・刺繍文）のうち最寄り（横 20px・縦 20px 以内） */
  private examineEnt(): { best: RtEnt | null; bd: number } {
    const p = this.player;
    let best: RtEnt | null = null; let bd = 1e9;
    for (const e of this.ents) {
      if (e.kind !== 'save' && e.kind !== 'warp' && e.kind !== 'lore') continue;
      const dx = Math.abs(p.cx - (e.x + 8)), dy = Math.abs(p.feet - (e.y + 16));
      if (dx < 20 && dy < 20 && dx < bd) { bd = dx; best = e; }
    }
    return { best, bd };
  }
  /** ↑ が働く相手（TEXT §5.2）: 住人と物の両方が候補なら住人。ただしツムギの中心が物の中心から 8px 以内なら物。頭上の印もこの相手だけ */
  upTarget(): { npc?: NonNullable<ReturnType<Story['nearestNpc']>>['n']; ent?: RtEnt } | null {
    const { best } = this.examineEnt(), npc = this.story.nearestNpc();
    if (npc && best) return Math.abs(this.player.cx - (best.x + 8)) <= 8 ? { ent: best } : { npc: npc.n };
    if (npc) return { npc: npc.n };
    if (best) return { ent: best };
    return null;
  }
  /** いま ↑ を押せば調べ（話し）になるか。上切りより「調べる」を優先するのに使う（CB-1 §3.5） */
  canExamine(): boolean {
    if (this.story.talkOpen()) return true;
    if (!this.player.b.onGround) return false;
    return !!this.upTarget();
  }
  /** 雑魚を倒した（Enemy.die）。初めての撃破で一度だけ上切り（→ 下突き）の手ほどきの短冊（CB-1 §3.5.2・TEXT §4。導入演出のロック中は出さない） */
  onEnemyKilled() {
    const st = this.st;
    if (st.flags.has('strikeTaught') || this.story.locked || this.mode !== 'play') return;
    st.flags.add('strikeTaught');
    this.addLesson('strikeUp');
    writeSave(st);
  }
  // ---------------------------------------------------------------- 手ほどきの短冊（TEXT §4）
  /** 短冊の文（今の表記で。雛形は key） */
  lessonText(key: string): string {
    if (key.startsWith('tut:')) return tutorialText(key.slice(4), this.input) ?? '';
    return hintText(key as HintKey, this.input);
  }
  addLesson(key: string) {
    if (this.lesson?.key === key || this.lessonQ.includes(key)) return;
    if (this.lesson) { this.lessonQ.push(key); return; }
    this.startLesson(key);
  }
  private startLesson(key: string) {
    const g = this; // 文は読むたびに今の表記で
    this.lesson = { key, get text() { return g.lessonText(key); }, t: 0, done: 0 };
    this.story.logAdd({ id: 'lesson:' + key, kind: 'lesson' });
    this.tele.emit('lessonShown', { key });
  }
  /** できた（done: 金の縁で 0.4 秒光って消える）か、上限・場面の終わりで消える */
  finishLesson(done: boolean) {
    const l = this.lesson; if (!l || l.done > 0) return;
    this.tele.emit('lessonDone', { key: l.key, done, t: Math.round(l.t * 10) / 10 });
    if (done) { l.done = 0.0001; return; }
    this.lesson = null; this.nextLesson(l.key);
  }
  private nextLesson(prev: string) {
    if (prev === 'strikeUp') this.lessonQ.unshift('strikeDown'); // 下突きは上切りの短冊が消えた時
    const k = this.lessonQ.shift(); if (k) this.startLesson(k);
  }
  private tickLesson(dt: number) {
    const l = this.lesson; if (!l) return;
    if (l.done > 0) { l.done += dt; if (l.done >= 0.4) { this.lesson = null; this.nextLesson(l.key); } return; }
    l.t += dt;
    if (l.t >= 90) this.finishLesson(false); // 共通の上限: 操作時間 90 秒
  }
  /** その操作をした（能力 id・strikeUp・strikeDown）: 該当する短冊を「できた」に。待っている短冊からも外す */
  lessonUse(what: string) {
    const match = (k: string) => k === what || k === 'tut:' + what || (what === 'A07' && k === 'dyeField') || (what === 'A08' && k === 'windField');
    this.lessonQ = this.lessonQ.filter((k) => !match(k) || k === 'strikeDown' && what !== 'strikeDown');
    if (this.lesson && match(this.lesson.key)) this.finishLesson(true);
  }
  /** 跳ね返りの演出（当たった点に白い輪）。描画専用 */
  pogoFx: { x: number; y: number; t: number } | null = null;

  /** 縫い留めた結び目の数（B1〜B7。B8 は数えない） */
  knotCount(): number { let n = 0; for (const b of ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7']) if (this.st.bosses.has(b)) n++; return n; }
  addIce(x0: number, x1: number, y: number, t: number) { this.ice.push({ x0, x1, y, t }); }
  /** 足元が凍結床か */
  onIce(b: Body): boolean {
    if (!this.ice.length || !b.onGround) return false;
    const ty = Math.round((b.y + b.h) / TILE), x0 = Math.floor(b.x / TILE), x1 = Math.floor((b.x + b.w - 0.01) / TILE);
    return this.ice.some((ic) => ic.y === ty && x1 >= ic.x0 && x0 <= ic.x1);
  }
  private openDoor(e: RtEnt) {
    e.open = true; this.setDoorCells(e, false);
    this.st.shortcuts.add(e.id); sfx('door');
    const pr = e.def.props ?? {};
    this.tele.emit('shortcutOpen', { id: e.id, room: this.room.def.id, kind: pr.key ? 'lock' : pr.knots ? 'knots' : 'oneWay' });
    writeSave(this.st);
  }

  /** 復活地点の登録。同じ糸車の連続登録ではイベント・演出を出さない */
  registerCheckpoint(e: RtEnt) {
    const st = this.st, room = this.room.def.id;
    if (st.checkRoom === room) return;
    st.checkRoom = room;
    this.checkFlashT = 0.35; sfx('check');
    this.tele.emit('checkpoint', { room });
  }
  checkFlashT = 0;

  interact(e: RtEnt) {
    const st = this.st;
    if (e.kind === 'save') {
      this.registerCheckpoint(e);
      st.hp = st.maxHp; st.energy = st.maxEnergy; st.saveRoom = this.room.def.id; st.spawn = 'save';
      writeSave(st); sfx('save');
      this.tele.emit('save', { room: this.room.def.id });
      this.showToast('糸を巻き直した（セーブ）', 1.5);
      this.saveSpinT = 0.5;
    } else if (e.kind === 'warp') {
      const area = this.room.def.area;
      if (!st.warps.has(area)) { st.warps.add(area); writeSave(st); this.showToast('渡し機を結んだ', 1.5); sfx('save'); this.tele.emit('warpActivate', { area, room: this.room.def.id }); }
      this.openMap(true);
    } else if (e.kind === 'lore') {
      this.loreText = fillKeys(e.def.props?.text ?? '', this.input); // 刺繍文の操作名も今の表記で（TEXT §12）
      this.mode = 'lore'; // 取得の帯は刺繍文の間は時計が止まる（TEXT §3.1）。帯は刺繍文の枠の下に隠れる
      this.textQ.suspend();
      this.tele.emit('loreRead', { room: this.room.def.id, id: e.id });
    }
  }
  saveSpinT = 0;

  openMap(warp: boolean) {
    this.mode = 'map';
    this.mapWarp = warp || this.st.has('P09');
    const list = this.warpList();
    this.mapSel = Math.max(0, list.findIndex((w) => w.area === this.room.def.area));
    this.input.clearAll();
  }
  warpList(): { area: string; room: string; x: number; y: number }[] {
    const out: { area: string; room: string; x: number; y: number }[] = [];
    for (const r of ROOM_LIST) for (const e of r.entities) if (e.kind === 'warp' && this.st.warps.has(r.area)) out.push({ area: r.area, room: r.id, x: e.x, y: e.y });
    return out;
  }
  warpTo(room: string, tx: number, ty: number) {
    this.enterRoom(room, tx * TILE + 8 - this.player.b.w / 2, (ty + 1) * TILE - this.player.b.h, 'warp');
    this.tele.emit('warp', { room });
    this.mode = 'play';
  }

  collectItem(id: string, debug: boolean) {
    const it = ITEM_BY_ID[id];
    if (!it || this.st.items.has(id)) return;
    const st = this.st;
    st.items.add(id);
    if (it.kind === 'hp') st.hp = Math.min(st.maxHp, st.hp + 1);
    if (it.kind === 'energy') st.energy = Math.min(st.maxEnergy, st.energy + 10);
    this.tele.emit('itemGet', { item: id, kind: it.kind, room: this.room?.def.id ?? null, debug });
    writeSave(st);
    if (debug) return;
    sfx(it.kind === 'major' ? 'major' : it.kind === 'hp' ? 'hp' : 'item');
    this.freezeT = 0.8;
    // 帯はツムギと重ならない側に出す（取得時の画面上の位置で決めて固定。PT R3 バグ5）
    const low = this.player.cy - this.cam.y < VIEW_H / 2;
    // 説明文・案内文は表記が変わったら次のフレームから描き直す（DESIGN §3.1.4）ので、読むたびに今の表記で作る
    const inp = this.input, hasTut = !!tutorialText(it.id, inp);
    const data = { title: it.name, id: it.id, get desc() { return itemDesc(it.id, inp); }, t: 0, hold: 3.2, get tutorial() { return hasTut ? tutorialText(it.id, inp) : undefined; }, tutT: 0, low };
    const g = this;
    // 撃破した部屋で報酬を拾った: 取得帯をキューに積まず、撃破後の三段・S10 の 1 枚目の送り待ちにして今のフレームで始める（TEXT §TX-2.1）
    if (this.story.startPostAt(it.id, data, hasTut)) { this.burst(this.player.cx, this.player.cy, '#ffe080', 16); return; }
    const item: TItem = { kind: 'banner', key: 'banner:' + it.id, def: 3.2, hold: 3.2, t: 0, carry: true,
      count: () => charCount(data.title + data.desc),
      onShow: (x) => { data.hold = x.hold; data.t = 0; g.banner = data; Object.defineProperty(data, 't', { get: () => x.t, configurable: true }); },
      onHide: (_x, why) => {
        if (g.banner === data) g.banner = null;
        if (why === 'suspend') return;
        g.story.logAdd({ id: 'item:' + it.id, kind: 'item' });
        if (hasTut) g.addLesson('tut:' + it.id); // 主要能力の操作の字幕は帯が消えた直後に手ほどきの短冊へ（TEXT §3.4）
      } };
    this.textQ.push(item);
    this.burst(this.player.cx, this.player.cy, '#ffe080', 16);
  }

  private updateBoss() {
    const b = this.boss; if (!b) return;
    const p = this.player, r = this.room;
    if (!this.bossActive && !b.dead) {
      if (p.cx > 4 * TILE && p.cx < r.pw - 4 * TILE && p.b.onGround) {
        this.bossActive = true; b.introT = 0.8;
        const name = `結び目 ― ${b.name}`, g = this;
        this.textQ.push({ kind: 'boss', key: 'boss:' + b.bossId, def: 1.6, hold: 1.6, t: 0, carry: true, count: () => charCount(name),
          onShow: (x) => { g.bossBannerHold = x.hold; }, onHide: () => { /* bossBannerT はキューから読む */ } });
        for (const k of this.arenaSeal()) r.override.add(k);
        this.tele.emit('bossStart', { boss: b.bossId, room: r.def.id }); sfx('boss');
      }
    }
  }
  /** ボス戦中に塞ぐセル: 左右の縁の列と、上下の縁の行（上下の出口から抜けられないように） */
  private arenaSeal(): number[] {
    const r = this.room, out: number[] = [];
    for (let ty = 0; ty < r.th; ty++) out.push(ty * r.tw, ty * r.tw + r.tw - 1);
    for (let tx = 1; tx < r.tw - 1; tx++) out.push(tx, (r.th - 1) * r.tw + tx);
    return out;
  }
  /** 体が固体に重なっていれば、最寄り（4px 刻み・最大 8 タイル）の空き位置へ移す。封鎖中のセルも固体として扱う */
  pushOutOfSolid(): boolean {
    const b = this.player.b, r = this.room;
    if (!r.rectSolid(b.x, b.y, b.w, b.h)) return true;
    let best: { x: number; y: number } | null = null, bd = 1e9;
    for (let dy = -128; dy <= 128; dy += 4) for (let dx = -128; dx <= 128; dx += 4) {
      const d = Math.hypot(dx, dy); if (d >= bd) continue;
      const x = b.x + dx, y = b.y + dy;
      if (x < 16 || x + b.w > r.pw - 16 || y < 0 || y + b.h > r.ph) continue;
      if (!r.rectSolid(x, y, b.w, b.h)) { bd = d; best = { x, y }; }
    }
    if (!best) return false;
    b.x = best.x; b.y = best.y; b.vx = 0; b.vy = 0;
    return true;
  }
  bossDefeated(b: Boss) {
    const st = this.st, r = this.room;
    st.bosses.add(b.bossId);
    this.bossActive = false;
    // 仕立て場で藍のまま朱ブロックの中にいて撃破すると、A07 なしで藍のまま封鎖の外へ出られた（review R3 重-1）。
    // 撃破の瞬間に朱へ戻し、埋まるなら最寄りの空きへ押し出す
    if (!st.has('A07') && st.color === 'b') {
      r.color = 'r';
      this.pushOutOfSolid();
      st.color = 'r';
    }
    for (const k of this.arenaSeal()) r.override.delete(k);
    // 扉セルを戻す
    for (const e of this.ents) if (e.kind === 'door' && !e.open) this.setDoorCells(e, true);
    this.tele.emit('bossKill', { boss: b.bossId, room: r.def.id });
    this.shake(0.6); sfx('major'); this.burst(b.cx, b.cy, '#ffffff', 40);
    const reward = BOSSES[b.bossId]?.reward;
    if (reward && !st.has(reward)) {
      // 報酬: ボス中心の列で、真下の床の1段上（壁の中なら上へずらす）。部屋データに rewardX/rewardY があればそこ
      const bp = this.room.def.entities.find((en) => en.kind === 'boss')?.props ?? {};
      let tx = Math.max(1, Math.min(r.tw - 2, Math.floor(b.cx / TILE)));
      let ty = Math.max(1, Math.min(r.th - 2, Math.floor(b.cy / TILE)));
      if (typeof bp.rewardX === 'number' && typeof bp.rewardY === 'number') { tx = bp.rewardX; ty = bp.rewardY; }
      else {
        while (ty > 1 && r.solidAt(tx, ty)) ty--;
        while (ty < r.th - 2 && !r.solidAt(tx, ty + 1) && !r.platformAt(tx, ty + 1)) ty++;
      }
      this.ents.push({ def: { kind: 'item', x: tx, y: ty, props: { id: reward } }, kind: 'item', x: tx * TILE, y: ty * TILE, w: TILE, h: TILE, id: reward });
    }
    for (const e of this.enemies) if (!e.isBoss) e.dead = true;
    // 染め台・風の塔の短冊はボス戦が終わったら消す
    if (this.lesson && (this.lesson.key === 'dyeField' || this.lesson.key === 'windField')) this.finishLesson(false);
    if (b.bossId === 'B8') { this.beginEnding(); return; }
    // 撃破のトーストは出さない（目的の短冊の更新と撃破後の三段で伝え、文は帳に記録する: TEXT §3.2）
    this.story.logAdd({ id: 'kill:' + b.bossId, kind: 'kill' });
    writeSave(st);
    this.story.onBossKilled(b.bossId);
  }
  /** B8 撃破 → エンディング。クリアの印（初回の記録）をセーブに残す。位置は最後の糸車のまま（つづきからは収集の続き） */
  beginEnding() {
    const st = this.st;
    this.endingStats = { time: st.playTimeSec, collected: st.collected, deaths: st.deaths };
    if (!st.cleared) { st.cleared = true; st.clearTimeSec = Math.floor(st.playTimeSec); st.clearCollected = st.collected; st.clearDeaths = st.deaths; }
    this.projs = [];
    this.mode = 'ending'; this.endingT = 0;
    this.story.beginEnding(); // エンディングの前の一段（OPENING §5.5）
    writeSave(st);
    this.tele.emit('ending', { playTimeSec: Math.round(st.playTimeSec), collected: st.collected, total: ITEMS.length, deaths: st.deaths });
  }
  /** ボスが部屋の色を切り替える（B8 第 2 段階）。埋まるなら最寄りの空きへ押し出す */
  forceRoomColor(c: 'r' | 'b') {
    const r = this.room; if (r.color === c) return;
    r.color = c; this.st.color = c;
    this.pushOutOfSolid();
    sfx('dye'); this.shake(0.1);
    this.tele.emit('roomColor', { room: r.def.id, color: c });
  }

  private updateSeen() {
    const c = this.cam, st = this.st;
    for (const e of this.ents) {
      if (e.kind === 'item' && !e.taken && !st.seenItems.has(e.id) && overlap(c.x, c.y, VIEW_W, VIEW_H, e.x, e.y, 16, 16)) {
        st.seenItems.add(e.id); this.tele.emit('itemSeen', { item: e.id, room: this.room.def.id });
      }
    }
    for (const g of this.gates) {
      if (st.seenGates.has(g.id)) continue;
      if (overlap(c.x, c.y, VIEW_W, VIEW_H, g.x, g.y, g.w, g.h)) {
        st.seenGates.add(g.id);
        this.tele.emit('gateSeen', { gate: g.id, gateType: g.type, req: g.req, room: this.room.def.id, hasReq: g.req ? st.has(g.req) : true });
      }
    }
  }
  passGate(g: GateRT | undefined) {
    if (!g || g.passed) return;
    g.passed = true;
    if (this.passedSession.has(g.id)) return;
    this.passedSession.add(g.id);
    this.tele.emit('gatePassed', { gate: g.id, gateType: g.type, req: g.req, room: this.room.def.id });
  }
  tilePass(c: string, tx: number, ty: number) {
    const k = ty * this.room.tw + tx;
    for (const g of this.gates) if (g.char === c && g.cells?.has(k)) this.passGate(g);
  }
  tilePassRect(c: string, x: number, y: number, w: number, h: number) {
    const r = this.room;
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + w - 0.01) / TILE), y0 = Math.floor(y / TILE), y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (r.raw(tx, ty) === c) { this.tilePass(c, tx, ty); return; }
  }

  // ---------------------------------------------------------------- 能力ヘルパー
  findPeg(cx: number, cy: number, facing: number, exclude?: { tx: number; ty: number } | null): { x: number; y: number; tx: number; ty: number; dyn?: boolean } | null {
    const r = this.room; const R = PHYS.hookRange;
    const dirx = facing * Math.SQRT1_2, diry = -Math.SQRT1_2; const cosMax = Math.cos(PHYS.hookFanHalf * Math.PI / 180);
    let best: { x: number; y: number; tx: number; ty: number; dyn?: boolean } | null = null; let bd = 1e9;
    // ボスの動く杭（B6 の尾の付け根）。タイルの杭と同じ射程・扇で選ぶ
    const bp = this.bossPegPos();
    if (bp) {
      const dx = bp.x - cx, dy = bp.y - cy, d = Math.hypot(dx, dy);
      if (d <= R && d >= 1 && (dx * dirx + dy * diry) / d >= cosMax) { bd = d; best = { x: bp.x, y: bp.y, tx: -1, ty: -1, dyn: true }; }
    }
    const tx0 = Math.floor((cx - R) / TILE), tx1 = Math.floor((cx + R) / TILE), ty0 = Math.floor((cy - R) / TILE), ty1 = Math.floor((cy + R) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (r.raw(tx, ty) !== 'o') continue;
      if (exclude && exclude.tx === tx && exclude.ty === ty) continue; // いま掛かっていた杭は次の候補にしない（連鎖できるように）
      const px = tx * TILE + 8, py = ty * TILE + 8; const dx = px - cx, dy = py - cy; const d = Math.hypot(dx, dy);
      if (d > R || d < 1) continue;
      if ((dx * dirx + dy * diry) / d < cosMax) continue;
      if (d < bd) { bd = d; best = { x: px, y: py, tx, ty }; }
    }
    return best;
  }
  /** B5 の部屋（仕立て場, boss props.dyeField）では、戦闘中だけ A07 未所持でも染め替えできる */
  dyeFieldActive(): boolean {
    return this.bossActive && !!this.boss && !this.boss.dead && !!this.room.def.entities.find((e) => e.kind === 'boss')?.props?.dyeField;
  }
  canDye(): boolean { return this.st.has('A07') || this.dyeFieldActive(); }
  /** B6 の部屋（風切りの塔, boss props.windField）では、戦闘中だけ A08 未所持でも滑空・上昇気流に乗れる */
  windFieldActive(): boolean {
    return this.bossActive && !!this.boss && !this.boss.dead && !!this.room.def.entities.find((e) => e.kind === 'boss')?.props?.windField;
  }
  canGlide(): boolean { return this.st.has('A08') || this.windFieldActive(); }
  /** 戦闘中のボスが持つ動く杭（鉤糸を掛けられる点, px） */
  bossPegPos(): { x: number; y: number } | null {
    const b = this.boss as (Boss & { pegPos?: () => { x: number; y: number } | null }) | null;
    if (!b || b.dead || !this.bossActive || b.introT > 0 || !b.pegPos) return null;
    return b.pegPos();
  }
  hookBossPeg() { const b = this.boss as (Boss & { onHooked?: (g: Game) => void }) | null; b?.onHooked?.(this); }
  /** 仕立て場の戦闘が終わったのに A07 未所持で藍のままなら、埋まらない時に朱へ戻す */
  private settleDyeField() {
    const st = this.st, r = this.room, b = this.player.b;
    if (st.has('A07') || st.color === 'r' || this.dyeFieldActive()) return;
    r.color = 'r';
    if (r.rectSolid(b.x, b.y, b.w, b.h)) { r.color = 'b'; return; }
    st.color = 'r';
  }
  toggleColor() {
    const st = this.st, r = this.room, b = this.player.b;
    const next = st.color === 'r' ? 'b' : 'r';
    const prev = r.color; r.color = next;
    if (r.rectSolid(b.x, b.y, b.w, b.h)) { r.color = prev; sfx('deny'); return; }
    st.color = next; sfx('dye');
    this.player.use(this, 'A07');
  }
  /** 色ゲートの通過（PT R3 バグ2）: 非実体の色ブロックを体が通り抜けた時か、藍の実体ブロックの上に立った時だけ。
   *  F を押しただけでは出さない（朱の実体ブロックは A07 なしでも乗れるので通過扱いにしない） */
  private checkColorPass() {
    const b = this.player.b, r = this.room;
    const x0 = Math.floor(b.x / TILE), x1 = Math.floor((b.x + b.w - 0.01) / TILE);
    const y0 = Math.floor(b.y / TILE), y1 = Math.floor((b.y + b.h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = r.raw(tx, ty);
      if ((c === 'r' || c === 'b') && c !== r.color) this.tilePass(c, tx, ty);
    }
    if (b.onGround && r.color === 'b') {
      const fy = Math.round((b.y + b.h) / TILE);
      for (let tx = x0; tx <= x1; tx++) if (r.raw(tx, fy) === 'b') this.tilePass('b', tx, fy);
    }
  }
  onPlatform(b: Body): boolean {
    const ty = Math.round((b.y + b.h) / TILE);
    for (let tx = Math.floor(b.x / TILE); tx <= Math.floor((b.x + b.w - 0.01) / TILE); tx++) if (this.room.platformAt(tx, ty)) return true;
    return false;
  }
  slamBreak(b: Body): boolean {
    const r = this.room; const ty = Math.round((b.y + b.h) / TILE); let broke = false;
    for (let tx = Math.floor(b.x / TILE); tx <= Math.floor((b.x + b.w - 0.01) / TILE); tx++) {
      if (r.raw(tx, ty) !== 'x') continue;
      this.tilePass('x', tx, ty);
      for (const [cx, cy] of r.component(tx, ty, 'x')) { r.set(cx, cy, '.'); this.st.brokenWalls.add(`${r.def.id}:${cx},${cy}`); this.burst(cx * TILE + 8, cy * TILE + 8, '#c0b090', 6); }
      broke = true;
    }
    if (broke) { sfx('break'); this.shake(0.2); writeSave(this.st); }
    return broke;
  }
  slamImpact(x: number, y: number) {
    sfx('slam'); this.shake(0.25); this.burst(x, y, '#e0d0b0', 12);
    for (const e of this.enemies) {
      if (e.dead || !e.tangible(this)) continue;
      if (e.isBoss && (!this.bossActive || (e as Boss).introT > 0)) continue;
      const dx = Math.max(0, Math.abs(e.cx - x) - e.b.w / 2), dy = Math.max(0, Math.abs(e.cy - y) - e.b.h / 2);
      if (Math.hypot(dx, dy) <= PHYS.slamRadius) e.hit(this, PHYS.slamDamage, x, true);
    }
  }
  spawnNeedle(x: number, y: number, dir: number) {
    this.projs.push(new Proj(x, y, dir * PHYS.throwSpeed, 0, 3, this.st.atk + 1, false, PHYS.throwRange / PHYS.throwSpeed, 0, '#e8f0ff'));
    this.player.use(this, 'W03');
  }
  gainEnergy(n: number) { this.st.energy = Math.min(this.st.maxEnergy, this.st.energy + n); }

  // ---------------------------------------------------------------- ダメージ・死亡
  damagePlayer(dmg: number, src: string, fromX?: number) {
    const p = this.player, st = this.st;
    if (this.mode !== 'play' || p.dead) return;
    if (src !== 'water' && src !== 'spike' && src !== 'crusher' && p.inv > 0) return;
    st.hp -= dmg;
    this.tele.emit('hurt', { src, dmg, room: this.room.def.id, hp: st.hp });
    if (src !== 'water') {
      p.inv = st.iframes; p.hurtLock = 0.2;
      p.dashT = 0; p.hook = null; p.slam = false; p.healT = 0; p.cling = 0; p.glide = false;
      if (fromX !== undefined) { p.b.vx = (p.cx < fromX ? -1 : 1) * PHYS.knockVx; p.b.vy = -PHYS.knockVy; }
    }
    sfx('hurt'); this.shake(0.15);
    if (st.hp <= 0) this.die(src);
  }
  spikeHit() { this.hazardHit('spike'); }
  /** 棘・圧搾機: 1ダメージ＋その部屋で最後に立った地面へ戻す */
  hazardHit(src: string) {
    const p = this.player, st = this.st;
    // 無敵時間中はダメージなし（安全地点へ戻すだけ）。無敵時間は延長しない（プレイテスト R1 バグ2）
    const blunt = src === 'spike' && st.has('P04');
    if (!blunt && p.inv <= 0) this.damagePlayer(1, src);
    else this.tele.emit('spikeReturn', { room: this.room.def.id, hp: st.hp, src });
    if (this.mode !== 'play') return;
    const hitCx = p.cx;
    // 色ブロック上の安全地点（PT R3 バグ1）: いまの色で立てない・埋まるなら、色に関わらない最後の地点へ
    const saved = { s: { ...p.lastSafe }, c: p.lastSafeColored, f: { ...p.lastSafeFixed } };
    let useFixed = false;
    if (saved.c) {
      const q = this.safeReturnPos(saved.s.x, saved.s.y, p.b.w, p.b.h), r = this.room;
      const fty = Math.round((q.y + p.b.h) / TILE);
      const stand = r.solidAt(Math.floor(q.x / TILE), fty) || r.solidAt(Math.floor((q.x + p.b.w - 0.01) / TILE), fty);
      if (!stand || r.rectSolid(q.x, q.y, p.b.w, p.b.h)) useFixed = true;
    }
    const src0 = useFixed ? saved.f : saved.s;
    let pos = this.safeReturnPos(src0.x, src0.y, p.b.w, p.b.h);
    // ボス戦で床が崩れる・消える（B8）: 戻し先に立てなければ、ボスが示す安全地点（残っている柱の上）へ
    const bs = this.boss as (Boss & { safeSpot?: (g: Game, x: number) => { x: number; y: number } | null }) | null;
    if (this.bossActive && bs?.safeSpot) {
      const r = this.room, fty = Math.round((pos.y + p.b.h) / TILE);
      const stand = r.solidAt(Math.floor(pos.x / TILE), fty) || r.solidAt(Math.floor((pos.x + p.b.w - 0.01) / TILE), fty);
      if (!stand || r.rectSolid(pos.x, pos.y, p.b.w, p.b.h)) { const q = bs.safeSpot(this, hitCx); if (q) pos = { x: q.x - p.b.w / 2, y: q.y - p.b.h }; }
    }
    // 最終確認（PT R4 §8-1）: 戻し先にいまの色で立てない・埋まるなら、部屋の中の色に関わらない最寄りの床へ
    // （lastSafeFixed 自体が色ブロックの上になる経路〈place() 直後など〉でも、非実体の足場へ戻して落下を繰り返さない）
    if (!this.canStandAt(pos.x, pos.y, p.b.w, p.b.h)) {
      const alt = this.findFixedStand(src0.x + p.b.w / 2, src0.y + p.b.h, p.b.w, p.b.h);
      if (alt) { pos = alt; useFixed = true; }
    }
    p.place(pos.x, pos.y);
    p.lastSafeColored = saved.c && !useFixed;
    if (p.lastSafeColored) p.lastSafeFixed = saved.f;
    // 戻した直後に罠の方向へキーを押しっぱなしでも再被弾しないよう、その方向の入力は一度離すまで無効（PT R2 §1-4 / バグ6）。
    // 横入力のロック（hurtLock）も解除する（PT R2 バグ7: フェード中に横入力が効かない）
    const toward = hitCx > p.cx + 1 ? 1 : hitCx < p.cx - 1 ? -1 : 0;
    p.holdBlock = toward; if (toward) p.facing = -toward;
    p.hurtLock = 0;
    this.fadeT = 0.2;
  }
  /** その位置（px, 体の左上）に、いまの色で立てて体が埋まらないか */
  canStandAt(x: number, y: number, w: number, h: number): boolean {
    const r = this.room, fty = Math.round((y + h) / TILE);
    const stand = r.solidAt(Math.floor(x / TILE), fty) || r.solidAt(Math.floor((x + w - 0.01) / TILE), fty);
    return stand && !r.rectSolid(x, y, w, h);
  }
  /** 色ブロック・罠に関わらない床のうち (fx, fy)〈足元の px〉に最も近い立てる位置。なければ null */
  findFixedStand(fx: number, fy: number, w: number, h: number): { x: number; y: number } | null {
    const r = this.room, hh = Math.ceil(h / TILE);
    const fixed = (c: string) => c === '#' || c === 'I';
    const bad = (c: string) => c === '^' || c === '~' || c === 'r' || c === 'b';
    let best: { x: number; y: number } | null = null, bd = 1e18;
    for (let ty = hh; ty < r.th; ty++) for (let tx = 1; tx < r.tw - 1; tx++) {
      if (!fixed(r.raw(tx, ty))) continue;
      let ok = true;
      for (let k = 1; k <= hh && ok; k++) { const c = r.raw(tx, ty - k); if (r.solidAt(tx, ty - k) || bad(c)) ok = false; }
      for (const nx of [tx - 1, tx + 1]) if (bad(r.raw(nx, ty)) || bad(r.raw(nx, ty - 1))) ok = false;
      if (!ok) continue;
      const x = tx * TILE + (TILE - w) / 2, y = ty * TILE - h;
      if (this.unsafeAt({ x, y, w, h } as Body) || r.rectSolid(x, y, w, h)) continue;
      const d = (x + w / 2 - fx) ** 2 + (ty * TILE - fy) ** 2;
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best ? this.safeReturnPos(best.x, best.y, w, h) : null;
  }
  /** 罠からの戻し位置: 記録した安全地点を、同じ床の「罠・穴の縁」から 1.5 タイル以上内側へ寄せる（床が狭ければ中央） */
  safeReturnPos(x: number, y: number, w: number, h: number): { x: number; y: number } {
    const r = this.room;
    const ty = Math.round((y + h) / TILE); // 足元の床の行
    const bad = (c: string) => c === '^' || c === '~';
    const body = (tx: number) => { for (let k = 1; k <= Math.ceil(h / TILE); k++) if (r.solidAt(tx, ty - k) || bad(r.raw(tx, ty - k))) return false; return true; };
    const good = (tx: number) => tx >= 0 && tx < r.tw && r.solidAt(tx, ty) && !bad(r.raw(tx, ty)) && body(tx)
      && !this.unsafeAt({ x: tx * TILE, y: 0, w: TILE, h: 1 } as Body);
    const c0 = Math.floor((x + w / 2) / TILE);
    if (!good(c0)) return { x, y };
    let a = c0, b = c0;
    while (good(a - 1)) a--;
    while (good(b + 1)) b++;
    const wallL = a - 1 < 0 || r.solidAt(a - 1, ty - 1), wallR = b + 1 >= r.tw || r.solidAt(b + 1, ty - 1);
    const runW = (b - a + 1) * TILE;
    const margin = Math.max(0, Math.min(24, (runW - w) / 2));
    let lo = a * TILE + (wallL ? 0 : margin), hi = (b + 1) * TILE - w - (wallR ? 0 : margin);
    if (lo > hi) lo = hi = a * TILE + (runW - w) / 2;
    return { x: Math.max(lo, Math.min(hi, x)), y: ty * TILE - h };
  }
  die(src: string) {
    const p = this.player;
    p.dead = true; this.mode = 'dying'; this.dyingT = 0.6;
    p.combo.clear(); p.airborne = false;
    this.st.deaths++;
    this.textQ.clear(); // 死亡: キューを空にする（TEXT §3.3）
    this.tele.emit('death', { room: this.room.def.id, src, x: Math.round(p.cx), y: Math.round(p.feet) });
    sfx('death');
    writeSave(this.st);
  }
  respawn() {
    const p = this.player; p.dead = false; p.inv = 0;
    this.spawnAtSave(this.st.checkRoom);
    this.mode = 'play';
    this.tele.emit('respawn', { room: this.room.def.id });
  }

  // ---------------------------------------------------------------- 演出
  /** 反応のトースト（TEXT §3: キューの順 3・割り込む・同じ文は積まない。t は既定の秒） */
  showToast(text: string, t: number) { this.pushToast('toast:' + text, () => text, t); }
  /** 操作の案内を含むトースト。文は読むたびに今の入力源・表記で作る（§3.1.4） */
  showHint(key: HintKey, t: number) { const inp = this.input; this.pushToast('hint:' + key, () => hintText(key, inp), t); }
  private pushToast(key: string, text: () => string, def: number) {
    const g = this, data = { get text() { return text(); }, t: 0, hold: def };
    this.textQ.push({ kind: 'toast', key, def, hold: def, t: 0, carry: true, count: () => charCount(text()),
      onShow: (x) => { data.hold = x.hold; Object.defineProperty(data, 't', { get: () => x.t, configurable: true }); g.toast = data; },
      onHide: () => { if (g.toast === data) g.toast = null; } });
  }
  shake(t: number) { this.shakeT = Math.max(this.shakeT, t); }
  clank(x: number, y: number) { sfx('deny'); this.burst(x, y, '#ffffa0', 4); }
  burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 90;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, t: 0, life: 0.3 + Math.random() * 0.4, color });
    }
  }
  spawnGrain(x: number, y: number) {
    this.grains.push({ x, y, vx: (Math.random() - 0.5) * 120, vy: -120 - Math.random() * 80, rest: false, t: 0 });
  }
  private updateGrains(dt: number) {
    const r = this.room;
    for (const g of this.grains) {
      g.t += dt;
      if (g.rest) continue;
      g.vy = Math.min(g.vy + 900 * dt, 300);
      const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
      if (r.solidAt(Math.floor(nx / TILE), Math.floor(g.y / TILE))) g.vx = 0; else g.x = nx;
      if (r.solidAt(Math.floor(g.x / TILE), Math.floor((ny + 2) / TILE)) || r.platformAt(Math.floor(g.x / TILE), Math.floor((ny + 2) / TILE))) {
        g.vy = 0; g.vx = 0; g.rest = true; g.y = Math.floor((ny + 2) / TILE) * TILE - 2;
      } else g.y = ny;
    }
  }
  private updateParticles(dt: number) {
    if (this.pogoFx) { this.pogoFx.t += dt; if (this.pogoFx.t > 0.25) this.pogoFx = null; }
    for (const p of this.particles) { p.t += dt; p.vy += 300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.particles = this.particles.filter((p) => p.t < p.life);
    if (this.saveSpinT > 0) this.saveSpinT -= dt;
    if (this.checkFlashT > 0) this.checkFlashT -= dt;
  }
  snapCamera() { this.updateCamera(1); }
  private updateCamera(dt: number) {
    const ov = this.story.camOv; // 演出カメラ（OPENING W3）
    if (ov) { this.cam.x = ov.x; this.cam.y = ov.y; return; }
    const p = this.player, r = this.room;
    const tx = Math.max(0, Math.min(r.pw - VIEW_W, p.cx - VIEW_W / 2));
    const ty = Math.max(0, Math.min(r.ph - VIEW_H, p.cy - VIEW_H / 2 - 16));
    const k = dt >= 1 ? 1 : Math.min(1, dt * 12);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    if (Math.abs(tx - this.cam.x) < 0.3) this.cam.x = tx;
    if (Math.abs(ty - this.cam.y) < 0.3) this.cam.y = ty;
  }

  // ---------------------------------------------------------------- デバッグ
  debugWarp(roomId: string, tx?: number, ty?: number) {
    const def = ROOMS[roomId]; if (!def) return false;
    let x = tx, y = ty;
    if (x === undefined || y === undefined) {
      const sp = def.entities.find((e) => e.kind === 'save' || e.kind === 'warp');
      if (sp) { x = sp.x; y = sp.y; }
      else {
        const pos = findStand(def);
        x = pos[0]; y = pos[1];
      }
    }
    const p = this.player;
    p.dead = false; p.inv = 0; p.hurtLock = 0; p.combo.clear(); p.airborne = false;
    this.dyingT = 0; this.loreText = null;
    if (this.st.hp <= 0) { this.st.hp = this.st.maxHp; this.st.energy = this.st.maxEnergy; }
    this.enterRoom(roomId, x * TILE + 8 - p.b.w / 2, (y + 1) * TILE - p.b.h, 'debug');
    this.mode = 'play';
    return true;
  }
}

/** 立てる場所を探す（デバッグワープ用）: 出口の内側優先 */
export function findStand(def: RoomDef): [number, number] {
  const tw = def.w * 30, th = def.h * 17;
  const doorCells = new Set<number>();
  for (const e of def.entities) if (e.kind === 'door') for (let i = 0; i < (e.props?.h ?? 3); i++) doorCells.add((e.y + i) * tw + e.x);
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < tw && y < th && !'#Ixhrb|^~'.includes(def.tiles[y][x]) && !doorCells.has(y * tw + x);
  const support = (x: number, y: number) => y + 1 < th && '#Ix=hr'.includes(def.tiles[y + 1][x]);
  const cands: [number, number][] = [];
  for (const e of def.exits) {
    if (e.side === 'L') cands.push([1, e.at + 3]); if (e.side === 'R') cands.push([tw - 2, e.at + 3]);
  }
  for (const [x, y] of cands) if (free(x, y) && free(x, y - 1) && support(x, y)) return [x, y];
  for (let y = th - 2; y > 0; y--) for (let x = 1; x < tw - 1; x++) if (free(x, y) && free(x, y - 1) && support(x, y)) return [x, y];
  // 全面が水の部屋など: 水も可として縦2マス空いている最初のセル（review R2 軽-1）
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < tw && y < th && !'#Ixhrb|^'.includes(def.tiles[y][x]) && !doorCells.has(y * tw + x);
  for (let y = th - 2; y > 0; y--) for (let x = 1; x < tw - 1; x++) if (open(x, y) && open(x, y - 1)) return [x, y];
  return [2, 2];
}
