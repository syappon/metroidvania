import { CLING_MIN_RUN, PHYS, PLAYER_H, PLAYER_W, TILE } from './constants';
import { Body, makeBody, moveBody, wallTouch } from './physics';
import { sfx } from './audio';
import type { Game } from './game';
import { coyoteFor } from './input';

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const CLING = (c: string) => c === '#' || c === 'h' || c === 'x';

export type AttackDir = 'side' | 'up' | 'down';
export interface AttackBox { x: number; y: number; w: number; h: number; down: boolean; dir: AttackDir }

/** 下突きの跳ね返りの初速（DESIGN §3.5.2）: 足元から rise px 上が頂点になる初速。
 *  離散の積分（毎フレーム 重力→移動）で頂点が rise ちょうどに来るように逆算する */
export function pogoSpeed(rise: number, dt = 1 / 60): number {
  const a = PHYS.gravity * dt;
  const apex = (v: number) => { let y = 0, vy = v, best = 0; for (let i = 0; i < 200 && vy > 0; i++) { vy -= a; if (vy > 0) y += vy * dt; best = Math.max(best, y); } return best; };
  let lo = Math.sqrt(2 * PHYS.gravity * rise), hi = lo + a * 2;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (apex(m) < rise) lo = m; else hi = m; }
  return hi;
}

export class Player {
  b: Body;
  facing = 1;
  coyote = 0;
  buffer = 0;
  cutable = false;
  canDouble = true;
  airDashLeft = 1;
  dashT = 0; dashCd = 0; dashDir = 1;
  cling = 0; wallLock = 0;
  slam = false;
  hook: { x: number; y: number; t: number; dyn?: boolean } | null = null;
  /** 直前に掛けた杭（着地するまで再選択しない） */
  lastPeg: { tx: number; ty: number } | null = null;
  glide = false;
  downHold = 0;
  attackT = 0; attackCd = 0; attackDown = false; attackUp = false; attackH = 24;
  attackHits = new Set<object>();
  pogoDone = false;
  /** 跳ね返り直後の、敵・ボスの体の接触ダメージを受けない残り秒（DESIGN §3.5.2） */
  pogoSafe = 0;
  get attackDir(): AttackDir { return this.attackDown ? 'down' : this.attackUp ? 'up' : 'side'; }
  holdX = 0; thrown = false;
  healT = 0;
  inv = 0; hurtLock = 0;
  waterT = 0;
  dropT = 0;
  combo = new Set<string>();
  airborne = false;
  lastSafe = { x: 0, y: 0 };
  /** lastSafe が色ブロックに関わる地点か */
  lastSafeColored = false;
  /** 色ブロックに関わらない最後の安全地点 */
  lastSafeFixed = { x: 0, y: 0 };
  /** 罠から戻された直後、罠の方向（-1/1）の横入力を一度離すまで無効にする */
  holdBlock = 0;
  dead = false;
  anim = 0;
  wasGround = false;

  constructor(x: number, y: number) {
    this.b = makeBody(x, y, PLAYER_W, PLAYER_H);
    this.lastSafe = { x, y }; this.lastSafeFixed = { x, y };
  }
  get cx() { return this.b.x + this.b.w / 2; }
  get cy() { return this.b.y + this.b.h / 2; }
  get feet() { return this.b.y + this.b.h; }

  place(x: number, y: number) {
    this.b.x = x; this.b.y = y; this.b.vx = 0; this.b.vy = 0;
    this.hook = null; this.dashT = 0; this.slam = false; this.cling = 0; this.glide = false;
    this.lastSafe = { x, y }; this.lastSafeFixed = { x, y }; this.lastSafeColored = false;
    this.lastPeg = null; // 部屋をまたいで前の部屋の杭座標が残らないように（review R2 軽-2）
  }

  use(g: Game, id: string) {
    g.tele.emit('abilityUse', { ability: id });
    g.lessonUse(id); // 手ほどきの短冊（TEXT §4）
    if (!this.b.onGround) this.combo.add(id);
  }

  attackBox(g: Game): AttackBox | null {
    if (this.attackT <= 0) return null;
    const b = this.b;
    const aw = g.st.attackW;
    if (this.attackDown) return { x: this.cx - 8, y: b.y + b.h - 4, w: 16, h: aw, down: true, dir: 'down' };
    // 上切り（CB-1 §3.5.1）: 幅 20 × 高さ aw、下端は頭に 4px 重なる
    if (this.attackUp) return { x: this.cx - PHYS.upSlashW / 2, y: b.y + 4 - aw, w: PHYS.upSlashW, h: aw, down: false, dir: 'up' };
    return { x: this.facing > 0 ? b.x + b.w : b.x - aw, y: b.y + 4, w: aw, h: PHYS.attackH, down: false, dir: 'side' };
  }

  /** 下突きの跳ね返り（CB-1 §3.5.2）。頂点 = max(敵の上端, 足元) − H（W05 で 3.75 タイル）、足元から最低 1.5 タイル。
   *  跳ねたら true（1 振りにつき 1 回） */
  pogo(g: Game, enemyTop: number): boolean {
    if (this.pogoDone) return false;
    this.pogoDone = true;
    const H = g.st.has('W05') ? PHYS.pogoApex2 : PHYS.pogoApex;
    const ref = Math.max(enemyTop, this.feet);
    const rise = Math.max(this.feet - (ref - H), PHYS.pogoMinRise);
    this.b.vy = -pogoSpeed(rise);
    this.canDouble = true; this.airDashLeft = g.st.airDashes; this.cutable = false; this.coyote = 0;
    this.slam = false; this.dashT = 0; this.cling = 0; this.glide = false;
    this.pogoSafe = PHYS.pogoSafe;
    this.combo.add('pogo');
    return true;
  }

  update(g: Game, dt: number) {
    const st = g.st, inp = g.input, room = g.room, b = this.b;
    this.anim += dt;
    if (this.dead) return;
    // timers
    this.coyote -= dt; this.buffer -= dt; this.dashCd -= dt; this.wallLock -= dt;
    this.attackT -= dt; this.attackCd -= dt; this.pogoSafe -= dt; this.inv -= dt; this.hurtLock -= dt; this.dropT -= dt;

    const L = inp.held('left'), R = inp.held('right'), U = inp.held('up'), D = inp.held('down');
    if (this.holdBlock < 0 && !L) this.holdBlock = 0;
    if (this.holdBlock > 0 && !R) this.holdBlock = 0;
    let dir = (R && this.holdBlock <= 0 ? 1 : 0) - (L && this.holdBlock >= 0 ? 1 : 0);
    if (this.hurtLock > 0) dir = 0;
    const inWater = room.overlapsChar(b.x, b.y + 6, b.w, b.h - 6, '~');
    const headUnder = room.overlapsChar(b.x + 2, b.y, b.w - 4, 4, '~');
    const swim = inWater && st.has('A05');
    const grounded = b.onGround;
    if (grounded) this.lastPeg = null;

    if (inp.pressed('jump')) this.buffer = PHYS.buffer;
    if (dir !== 0 && this.dashT <= 0 && !this.hook && this.wallLock <= 0) this.facing = dir;

    // --- 縫い直し（回復）
    let healing = false;
    if (inp.held('heal') && grounded && dir === 0 && st.energy >= PHYS.healCost && st.hp < st.maxHp && !this.hook && this.dashT <= 0) {
      healing = true;
      this.healT += dt;
      if (this.healT >= st.healTime) {
        this.healT = 0; st.hp++; st.energy -= PHYS.healCost; sfx('heal'); g.burst(this.cx, this.cy, '#ffeedd', 10);
      }
    } else this.healT = 0;

    // --- 攻撃
    // 向きは押したフレームの入力で決める（CB-1 §3.5）: 空中↓=下突き > ↑=上切り > 横切り。
    // 地上で ↑ を押した瞬間に調べられる物が近ければ「調べる」を優先して振らない
    const examine = grounded && inp.pressed('up') && g.canExamine();
    if (inp.pressed('attack') && this.attackCd <= 0 && !this.hook && !healing && !examine) {
      this.attackT = PHYS.attackTime; this.attackCd = st.attackCd;
      this.attackDown = !grounded && D && !swim;
      this.attackUp = !this.attackDown && U;
      if (this.attackDown || this.attackUp) g.lessonUse(this.attackDown ? 'strikeDown' : 'strikeUp');
      this.attackH = st.attackW; // 描画用（旧描画の上切りの弧）
      this.attackHits.clear(); this.pogoDone = false;
      sfx(this.attackUp ? 'attackUp' : 'attack');
    }
    if (inp.held('attack')) {
      this.holdX += dt;
      if (st.has('W03') && this.holdX >= PHYS.throwHold && !this.thrown) {
        this.thrown = true;
        if (st.energy >= PHYS.throwCost) {
          st.energy -= PHYS.throwCost;
          g.spawnNeedle(this.cx, b.y + 10, this.facing);
        } else sfx('deny');
      }
    } else { this.holdX = 0; this.thrown = false; }

    // --- ダッシュ開始
    if (inp.pressed('dash') && st.has('A02') && this.dashCd <= 0 && this.dashT <= 0 && !this.hook && !this.slam && !swim) {
      if (grounded || this.airDashLeft > 0) {
        if (!grounded) this.airDashLeft--;
        this.dashT = PHYS.dashTime; this.dashDir = dir || this.facing; this.facing = this.dashDir;
        this.cling = 0; this.glide = false;
        this.use(g, 'A02'); sfx('dash');
      }
    }
    // --- 鉤糸
    if (inp.pressed('hook') && st.has('A06') && !this.hook && !this.slam) {
      const peg = g.findPeg(this.cx, this.cy, this.facing, this.lastPeg);
      if (peg) {
        this.hook = { x: peg.x, y: peg.y, t: 0, dyn: peg.dyn }; this.lastPeg = { tx: peg.tx, ty: peg.ty }; this.dashT = 0; this.cling = 0; this.glide = false;
        this.use(g, 'A06'); sfx('hook');
        if (peg.dyn) g.hookBossPeg(); else g.tilePass('o', peg.tx, peg.ty);
      } else sfx('deny');
    }
    // --- 染め替え
    if (inp.pressed('dye') && g.canDye()) g.toggleColor();

    let opts = { passCurtain: this.dashT > 0, dropThrough: this.dropT > 0 };

    if (this.hook) {
      const h = this.hook; h.t += dt;
      if (h.dyn) { const pp = g.bossPegPos(); if (pp) { h.x = pp.x; h.y = pp.y; } else this.hook = null; }
      const tx = h.x - this.cx, ty = (h.y + 4) - b.y;
      const d = Math.hypot(tx, ty);
      if (inp.pressed('jump')) {
        this.hook = null; b.vy = -PHYS.jump; this.cutable = true; this.canDouble = true; this.buffer = 0; sfx('jump');
      } else if (d < 8 || h.t > 1.2) {
        this.hook = null; // 慣性保持
        this.canDouble = true; this.airDashLeft = st.airDashes;
      } else {
        b.vx = tx / d * PHYS.hookSpeed; b.vy = ty / d * PHYS.hookSpeed;
      }
      moveBody(b, dt, room, opts);
      if (this.hook && (b.hitL || b.hitR || b.hitU)) this.hook = null;
    } else if (this.dashT > 0) {
      b.vx = this.dashDir * PHYS.dashSpeed; b.vy = 0;
      this.dashT -= dt;
      moveBody(b, dt, room, opts);
      if (room.overlapsChar(b.x, b.y, b.w, b.h, '|')) {
        g.tilePassRect('|', b.x, b.y, b.w, b.h);
        if (this.dashT <= 0) this.dashT = 0.01; // 幕の中では止まらない
      }
      if (this.dashT <= 0) { this.dashCd = PHYS.dashCooldown; b.vx = this.dashDir * PHYS.run; }
    } else if (this.slam) {
      b.vx = 0; b.vy = PHYS.slam;
      moveBody(b, dt, room, opts);
      if (b.onGround) {
        if (g.slamBreak(b)) { b.onGround = false; }
        else { this.slam = false; g.slamImpact(this.cx, b.y + b.h); }
      }
      if (inWater) this.slam = false;
    } else if (swim) {
      const dy = (D ? 1 : 0) - (U ? 1 : 0);
      b.vx = approach(b.vx, dir * PHYS.swim, 900 * dt);
      b.vy = approach(b.vy, dy * PHYS.swim, 900 * dt);
      if (this.buffer > 0 && !headUnder) { b.vy = -PHYS.jump; this.buffer = 0; this.cutable = true; }
      this.canDouble = true; this.airDashLeft = st.airDashes;
      if (!this._swimLogged) { this._swimLogged = true; g.tilePassRect('~', b.x, b.y, b.w, b.h); g.lessonUse('A05'); }
      moveBody(b, dt, room, opts);
    } else {
      this._swimLogged = false;
      // 横移動
      let target = dir * (this.glide ? PHYS.glideVx : PHYS.run);
      if (healing) target = 0;
      if (this.wallLock > 0) target = b.vx;
      if (this.hurtLock > 0) target = b.vx;
      b.vx = approach(b.vx, target, PHYS.run / PHYS.accelTime * dt * (g.onIce(b) ? PHYS.iceFriction : 1)); // 凍結床（B7）は摩擦 0.2

      if (grounded) { this.coyote = coyoteFor(inp.source); this.canDouble = true; this.airDashLeft = st.airDashes; }
      if (grounded && D) this.downHold += dt; else this.downHold = 0;

      const canJumpWater = !(inWater && headUnder);
      let jumped = false;
      if (this.buffer > 0) {
        if ((grounded || this.coyote > 0) && canJumpWater) {
          if (D && st.has('A09') && this.downHold >= PHYS.skyCharge) {
            b.vy = -PHYS.skyJump; this.cutable = false; this.use(g, 'A09'); this.combo.add('A09'); sfx('jump');
            g.tilePassRect('I', b.x - 32, b.y - 200, b.w + 64, 220);
          } else if (D && grounded && g.onPlatform(b)) {
            this.dropT = 0.25;
          } else {
            b.vy = -PHYS.jump; this.cutable = true; sfx('jump');
          }
          jumped = true;
          this.buffer = 0; this.coyote = 0; this.downHold = 0;
        } else if (this.cling !== 0) {
          b.vx = -this.cling * PHYS.wallJumpVx; b.vy = -PHYS.wallJumpVy; this.wallLock = PHYS.wallJumpLock;
          this.facing = -this.cling; this.cling = 0; this.buffer = 0; this.cutable = true; jumped = true;
          this.use(g, 'A03'); sfx('jump');
        } else if (inp.pressed('jump') && D && st.has('A04') && !inWater) {
          this.slam = true; this.buffer = 0; this.glide = false; this.use(g, 'A04');
        } else if (inp.pressed('jump') && st.has('A01') && this.canDouble && !inWater) {
          b.vy = -PHYS.doubleJump; this.canDouble = false; this.cutable = true; this.buffer = 0; jumped = true;
          this.use(g, 'A01'); sfx('jump'); g.burst(this.cx, this.feet, '#efe6d0', 5);
        }
      }
      if (this.cutable && inp.released('jump') && b.vy < 0) { b.vy *= PHYS.jumpCut; this.cutable = false; }
      if (b.vy >= 0) this.cutable = false;

      // 重力・滑空・張り付き
      const wasGlide = this.glide;
      // 上昇気流の中で滑空中は上向きでも滑空を続ける（気流で持ち上がる間に解けて上下に揺れないように）
      const inWind = room.overlapsChar(b.x, b.y, b.w, b.h, 'w');
      this.glide = g.canGlide() && !grounded && inp.held('jump') && (b.vy >= 0 || (wasGlide && inWind)) && !inWater && this.cling === 0;
      if (this.glide && !wasGlide) this.use(g, 'A08');
      if (this.glide) {
        if (inWind) { b.vy = -PHYS.updraft; g.tilePassRect('w', b.x, b.y, b.w, b.h); }
        else b.vy = Math.min(b.vy + PHYS.gravity * dt, PHYS.glideFall);
      } else if (this.cling !== 0) {
        b.vy = Math.min(b.vy + PHYS.gravity * dt, PHYS.wallSlide);
      } else if (inWater) {
        b.vy = Math.min(b.vy + PHYS.gravity * dt, PHYS.waterSink);
      } else if (!jumped) {
        b.vy = Math.min(b.vy + PHYS.gravity * dt, PHYS.maxFall); // 踏切フレームは重力をかけない（離散化で到達高さが減るのを防ぐ）
      }
      moveBody(b, dt, room, opts);

      // 壁張り付き（縦に CLING_MIN_RUN タイル以上続く壁だけ。箱や低い段の側面には張り付かない: PT R3 バグ3）
      const clingC = (c: string) => CLING(c) || (c === 'r' && room.color === 'r') || (c === 'b' && room.color === 'b');
      const clingAt = (tx: number, ty: number) => {
        if (!clingC(room.get(tx, ty))) return false;
        let n = 1;
        for (let y = ty - 1; n < CLING_MIN_RUN && y >= ty - CLING_MIN_RUN && clingC(room.get(tx, y)); y--) n++;
        for (let y = ty + 1; n < CLING_MIN_RUN && y <= ty + CLING_MIN_RUN && clingC(room.get(tx, y)); y++) n++;
        return n >= CLING_MIN_RUN;
      };
      if (st.has('A03') && !b.onGround && b.vy > 0 && dir !== 0 && this.wallLock <= 0 && !inWater && wallTouch(b, dir, clingAt)) {
        if (this.cling === 0) { this.canDouble = true; this.airDashLeft = st.airDashes; }
        this.cling = dir;
      } else if (this.cling !== 0) {
        if (b.onGround || dir !== this.cling || !wallTouch(b, this.cling, clingAt)) this.cling = 0;
      }
    }

    // ほつれ水（未所持）: 1ダメージ/秒、浮上不能
    if (inWater && !st.has('A05')) {
      this.waterT += dt;
      if (this.waterT >= PHYS.waterDps) { this.waterT -= PHYS.waterDps; g.damagePlayer(1, 'water'); }
    } else this.waterT = 0;

    // 棘
    if (room.overlapsChar(b.x + 2, b.y + 6, b.w - 4, b.h - 6, '^') && !this.dead) g.spikeHit();

    // 安全地点の記録（最後に立った地面）。色ブロックの上も記録する（PT R3 バグ1）。
    // ただし色ブロックに関わる地点は、戻すときに色が変わっていて立てない／埋まる場合があるので、
    // 色に関わらない地点を lastSafeFixed として別に持つ（Game.hazardHit で使い分ける）
    if (b.onGround && !inWater && this.hurtLock <= 0) {
      const ty = Math.round((b.y + b.h) / TILE);
      const lx = Math.floor(b.x / TILE), rx = Math.floor((b.x + b.w - 0.01) / TILE);
      const bad = (c: string) => c === '^' || c === '~' || c === 'x';
      const col = (c: string) => c === 'r' || c === 'b';
      let ok = true, colored = false;
      for (let tx = lx - 1; tx <= rx + 1; tx++) {
        const a = room.raw(tx, ty), u = room.raw(tx, ty - 1);
        if (bad(a) || bad(u)) ok = false;
        if (col(a) || col(u)) colored = true;
      }
      if (ok && room.solidAt(lx, ty) && room.solidAt(rx, ty) && !g.unsafeAt(b)) {
        this.lastSafe = { x: b.x, y: b.y };
        this.lastSafeColored = colored;
        if (!colored) this.lastSafeFixed = { x: b.x, y: b.y };
      }
    }

    // 空中コンボ記録
    const air = !b.onGround && !swim;
    if (air) this.airborne = true;
    else if (this.airborne) {
      if (this.combo.size > 0) g.tele.emit('airborneCombo', { abilities: [...this.combo], count: this.combo.size });
      this.combo.clear(); this.airborne = false;
    }
    if (b.onGround && !this.wasGround) g.burst(this.cx, this.feet, '#a89878', 3);
    this.wasGround = b.onGround;
  }
  private _swimLogged = false;

  draw(ctx: CanvasRenderingContext2D, flashOn: boolean) {
    const b = this.b; const x = Math.round(b.x), y = Math.round(b.y);
    if (this.inv > 0 && Math.floor(this.inv * 20) % 2 === 0) { if (!flashOn) return; }
    const white = this.inv > 0 && Math.floor(this.inv * 10) % 2 === 0;
    ctx.save();
    ctx.translate(x + b.w / 2, y);
    ctx.scale(this.facing, 1);
    // 胴（角丸矩形）
    ctx.fillStyle = white ? '#ffffff' : '#efe6d0';
    roundRect(ctx, -6, 10, 12, 14, 3); ctx.fill();
    // 頭（円＋横縞）
    ctx.beginPath(); ctx.arc(0, 6, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = white ? '#ffffff' : '#c06040'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-5, 3 + i * 3); ctx.lineTo(5, 3 + i * 3); ctx.stroke(); }
    // 目
    ctx.fillStyle = '#2a2018'; ctx.fillRect(2, 5, 2, 2);
    // 針
    ctx.strokeStyle = '#c8d0d8'; ctx.lineWidth = 1;
    ctx.beginPath();
    if (this.attackT > 0 && this.attackDown) { ctx.moveTo(0, 20); ctx.lineTo(0, 34); }
    else if (this.attackT > 0 && this.attackUp) { ctx.moveTo(2, 12); ctx.lineTo(2, -12); }
    else if (this.attackT > 0) { ctx.moveTo(6, 14); ctx.lineTo(22, 14); }
    else { ctx.moveTo(5, 18); ctx.lineTo(9, 6); }
    ctx.stroke();
    if (this.attackT > 0 && this.attackUp) { // 上切りの弧（頭上 120°、0.10 秒）
      const aw = this.attackH; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(0, 4, 10, aw, 0, Math.PI * 7 / 6, Math.PI * 11 / 6); ctx.stroke();
    }
    if (this.glide) { ctx.fillStyle = 'rgba(240,220,180,0.7)'; ctx.fillRect(-12, 0, 24, 3); }
    ctx.restore();
    if (this.hook) {
      ctx.strokeStyle = '#e8e0c8'; ctx.beginPath(); ctx.moveTo(x + b.w / 2, y + 8); ctx.lineTo(this.hook.x, this.hook.y); ctx.stroke();
    }
    if (this.healT > 0) {
      ctx.strokeStyle = '#fff0c0'; ctx.beginPath(); ctx.arc(x + b.w / 2, y + 12, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.healT)); ctx.stroke();
    }
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
