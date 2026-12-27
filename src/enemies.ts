// DESIGN §6.1 雑魚敵10種 — 種別ごとの小さなステートマシン
import { TILE } from './constants';
import { Body, makeBody, moveBody, overlap } from './physics';
import type { Game } from './game';
import { AREAS } from './rooms';
import type { AreaId } from './rooms/types';

export interface EnemySpec { name: string; hp: number; w: number; h: number }
export const ENEMY_SPECS: Record<string, EnemySpec> = {
  E1: { name: 'ほつれ虫', hp: 2, w: 16, h: 10 },
  E2: { name: '綿毛蝿', hp: 1, w: 12, h: 12 },
  E3: { name: '針鼠', hp: 4, w: 16, h: 12 },
  E4: { name: '糸吐き蜘蛛', hp: 3, w: 14, h: 14 },
  E5: { name: '水泡魚', hp: 2, w: 14, h: 10 },
  E6: { name: '機織り兵', hp: 6, w: 16, h: 24 },
  E7: { name: '胞子嚢', hp: 3, w: 16, h: 16 },
  E8: { name: '色影', hp: 4, w: 12, h: 24 },
  E9: { name: '凧鳥', hp: 3, w: 16, h: 12 },
  E10: { name: '霜糸の亡霊', hp: 5, w: 14, h: 18 },
};

export class Proj {
  dead = false;
  constructor(public x: number, public y: number, public vx: number, public vy: number, public r: number,
    public dmg: number, public hostile: boolean, public life: number, public grav = 0, public color = '#ffd0a0') {}
  update(g: Game, dt: number) {
    this.vy += this.grav * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
    if (g.room.solidAt(Math.floor(this.x / TILE), Math.floor(this.y / TILE))) this.dead = true;
    if (this.x < -32 || this.y < -64 || this.x > g.room.pw + 32 || this.y > g.room.ph + 32) this.dead = true;
  }
  draw(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = this.color;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill();
  }
}

export abstract class Enemy {
  b: Body;
  hp: number; maxHp: number;
  dead = false;
  facing = -1;
  t = 0; st = 'idle'; stT = 0;
  flash = 0;
  contact: number;
  isBoss = false;
  constructor(public kind: string, x: number, y: number, area: AreaId, public props: Record<string, any> = {}) {
    const s = ENEMY_SPECS[kind] ?? { hp: 3, w: 16, h: 16, name: kind };
    // x,y はタイル座標。足元をタイル下端、横はタイル中央に合わせる
    this.b = makeBody(x * TILE + 8 - s.w / 2, (y + 1) * TILE - s.h, s.w, s.h);
    this.hp = this.maxHp = Math.ceil(s.hp * AREAS[area].factor);
    this.contact = ['A5', 'A6', 'A7', 'A8'].includes(area) ? 2 : 1;
  }
  get cx() { return this.b.x + this.b.w / 2; }
  get cy() { return this.b.y + this.b.h / 2; }
  setState(s: string) { this.st = s; this.stT = 0; }
  /** 攻撃が通るか（盾・非実体） */
  vulnerable(_g: Game, _fromX: number, _down: boolean): boolean { return true; }
  /** 接触ダメージ・当たり判定が有効か */
  tangible(_g: Game): boolean { return true; }
  /** 接触ダメージだけを一時的に止める（E8 の実体化中。攻撃・下突きバウンドは tangible で当たる） */
  contactActive(_g: Game): boolean { return true; }
  hit(g: Game, dmg: number, fromX: number, down: boolean): boolean {
    if (!this.vulnerable(g, fromX, down)) return false;
    this.hp -= dmg; this.flash = 0.12;
    if (!this.isBoss) this.b.vx += (this.cx < fromX ? -1 : 1) * 60;
    if (this.hp <= 0) this.die(g);
    return true;
  }
  die(g: Game) {
    this.dead = true;
    if (!this.isBoss) g.onEnemyKilled();
    g.burst(this.cx, this.cy, '#ffffff', 10);
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) g.spawnGrain(this.cx, this.cy);
  }
  abstract update(g: Game, dt: number): void;
  abstract drawBody(ctx: CanvasRenderingContext2D, g: Game): void;
  draw(ctx: CanvasRenderingContext2D, g: Game) {
    ctx.save();
    if (this.flash > 0) ctx.globalAlpha = 0.6;
    this.drawBody(ctx, g);
    ctx.restore();
  }
  tick(g: Game, dt: number) { this.t += dt; this.stT += dt; this.flash -= dt; this.update(g, dt); }
  groundAhead(g: Game, dir: number): boolean {
    const fx = dir > 0 ? this.b.x + this.b.w + 1 : this.b.x - 1;
    if (fx < 0 || fx >= g.room.pw) return false; // 部屋の外（出口の開口部）は床なし扱い
    const ty = Math.floor((this.b.y + this.b.h + 1) / TILE);
    const tx = Math.floor(fx / TILE);
    return g.room.solidAt(tx, ty) || g.room.platformAt(tx, ty);
  }
  wallAhead(g: Game, dir: number): boolean {
    const fx = dir > 0 ? this.b.x + this.b.w + 1 : this.b.x - 1;
    if (fx < 0 || fx >= g.room.pw) return true; // 部屋の外は壁扱い（レビュー 軽-1）
    const tx = Math.floor(fx / TILE);
    return g.room.solidAt(tx, Math.floor((this.b.y + 2) / TILE)) || g.room.solidAt(tx, Math.floor((this.b.y + this.b.h - 2) / TILE));
  }
  fall(g: Game, dt: number) {
    this.b.vy = Math.min(this.b.vy + 1800 * dt, 600);
    moveBody(this.b, dt, g.room);
    this.clampToRoom(g);
  }
  /** 敵は部屋の外へ出ない（出口の開口部から歩き去らない。レビュー 軽-1） */
  clampToRoom(g: Game) {
    const b = this.b;
    if (b.x < 0) { b.x = 0; if (b.vx < 0) b.vx = 0; b.hitL = true; }
    if (b.x + b.w > g.room.pw) { b.x = g.room.pw - b.w; if (b.vx > 0) b.vx = 0; b.hitR = true; }
    if (b.y + b.h > g.room.ph) { b.y = g.room.ph - b.h; b.vy = 0; b.onGround = true; }
  }
}

// E1 ほつれ虫: 床を往復、段差の端で反転
class Crawler extends Enemy {
  update(g: Game, dt: number) {
    if (this.b.onGround && (this.wallAhead(g, this.facing) || !this.groundAhead(g, this.facing))) this.facing *= -1;
    this.b.vx = this.facing * 40;
    this.fall(g, dt);
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const { x, y, w, h } = this.b;
    ctx.fillStyle = '#b89060';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2 - 1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a4030';
    for (let i = 0; i < 3; i++) {
      const lx = x + 3 + i * 5, ph = Math.sin(this.t * 12 + i) * 2;
      ctx.beginPath(); ctx.moveTo(lx, y + h - 2); ctx.lineTo(lx + ph, y + h + 1); ctx.stroke();
    }
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(this.facing > 0 ? x + w - 4 : x + 2, y + 3, 2, 2);
  }
}

// E2 綿毛蝿: 正弦波で浮遊（振幅1タイル、周期2秒）。下突きバウンド台
class Fluff extends Enemy {
  baseY: number; baseX: number;
  constructor(kind: string, x: number, y: number, area: AreaId, props: Record<string, any>) {
    super(kind, x, y, area, props);
    this.b.y = y * TILE + 8 - this.b.h / 2;
    this.baseY = this.b.y; this.baseX = this.b.x;
    this.t = Math.random() * 2;
  }
  update(_g: Game, _dt: number) {
    this.b.y = this.baseY + Math.sin(this.t * Math.PI) * TILE;
    const range = (this.props.range ?? 0) * TILE;
    if (range > 0) this.b.x = this.baseX + Math.sin(this.t * 0.6) * range;
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const cx = this.cx, cy = this.cy;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    const f = Math.sin(this.t * 30) * 2;
    ctx.beginPath(); ctx.ellipse(cx - 6, cy - 4 + f, 5, 3, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 6, cy - 4 - f, 5, 3, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8f8f0'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
  }
}

// E3 針鼠: 同じ高さ(±1タイル)で0.5秒溜め→突進240px/s、壁で気絶1秒
class Hedgehog extends Enemy {
  update(g: Game, dt: number) {
    const p = g.player;
    const sameH = Math.abs(p.feet - (this.b.y + this.b.h)) <= TILE;
    const dx = p.cx - this.cx;
    switch (this.st) {
      case 'idle':
        this.b.vx = this.facing * 20;
        if (this.b.onGround && (this.wallAhead(g, this.facing) || !this.groundAhead(g, this.facing))) this.facing *= -1;
        if (sameH && Math.abs(dx) < 10 * TILE) { this.facing = dx > 0 ? 1 : -1; this.setState('windup'); }
        break;
      case 'windup':
        this.b.vx = 0;
        if (this.stT >= 0.5) this.setState('charge');
        break;
      case 'charge':
        this.b.vx = this.facing * 240;
        if (this.b.hitL || this.b.hitR) { this.setState('stun'); g.shake(0.1); }
        else if (this.b.onGround && !this.groundAhead(g, this.facing)) { this.b.vx = 0; this.setState('stun'); }
        break;
      case 'stun':
        this.b.vx = 0;
        if (this.stT >= 1) { this.facing *= -1; this.setState('idle'); }
        break;
    }
    this.fall(g, dt);
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const { x, y, w, h } = this.b;
    const shake = this.st === 'windup' ? Math.sin(this.t * 60) * 1.5 : 0;
    ctx.fillStyle = this.st === 'windup' ? '#e06040' : '#8a6a5a';
    ctx.beginPath(); ctx.arc(x + w / 2 + shake, y + h, w / 2, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#d0c0b0';
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i + 0.5) / 6 * Math.PI;
      ctx.beginPath(); ctx.moveTo(x + w / 2 + Math.cos(a) * 6, y + h + Math.sin(a) * 6); ctx.lineTo(x + w / 2 + Math.cos(a) * 11, y + h + Math.sin(a) * 11); ctx.stroke();
    }
    if (this.st === 'stun') { ctx.fillStyle = '#ffff80'; ctx.fillText('*', x + w / 2 - 3, y - 2); }
  }
}

// E4 糸吐き蜘蛛: 天井で待機→真下に来たら降下→着地後3方向へ糸弾
class Spider extends Enemy {
  ceilY = 0; threadTop = 0;
  constructor(kind: string, x: number, y: number, area: AreaId, props: Record<string, any>) {
    super(kind, x, y, area, props);
    this.st = 'wait';
  }
  init(g: Game) {
    let ty = Math.floor(this.b.y / TILE);
    while (ty > 0 && !g.room.solidAt(Math.floor(this.cx / TILE), ty - 1)) ty--;
    this.b.y = ty * TILE; this.threadTop = ty * TILE;
  }
  update(g: Game, dt: number) {
    if (this.threadTop === 0 && this.st === 'wait') this.init(g);
    const p = g.player;
    switch (this.st) {
      case 'wait':
        if (Math.abs(p.cx - this.cx) < 20 && p.cy > this.cy) this.setState('drop');
        break;
      case 'drop':
        this.b.vy = 200; moveBody(this.b, dt, g.room);
        if (this.b.onGround) this.setState('ground');
        break;
      case 'ground':
        if (this.stT >= 0.6) {
          for (const a of [-150, -90, -30]) {
            const r = a * Math.PI / 180;
            g.projs.push(new Proj(this.cx, this.cy, Math.cos(r) * 120, Math.sin(r) * 120, 3, this.contact, true, 3, 0, '#e8e8ff'));
          }
          this.stT = -1.4;
        }
        this.fall(g, dt);
        break;
    }
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const cx = this.cx, cy = this.cy;
    if (this.st !== 'ground') { ctx.strokeStyle = 'rgba(230,230,255,0.6)'; ctx.beginPath(); ctx.moveTo(cx, this.threadTop); ctx.lineTo(cx, cy); ctx.stroke(); }
    ctx.strokeStyle = '#302840';
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + s * 9, cy - 4 + i * 3); ctx.stroke();
    }
    ctx.fillStyle = '#504060'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff4040'; ctx.fillRect(cx - 3, cy - 2, 2, 2); ctx.fillRect(cx + 1, cy - 2, 2, 2);
  }
}

// E5 水泡魚: ほつれ水中のみ。60px/sで追尾
class Fish extends Enemy {
  constructor(kind: string, x: number, y: number, area: AreaId, props: Record<string, any>) {
    super(kind, x, y, area, props);
    this.b.y = y * TILE + 8 - this.b.h / 2;
  }
  update(g: Game, dt: number) {
    const p = g.player;
    const dx = p.cx - this.cx, dy = p.cy - this.cy, d = Math.hypot(dx, dy) || 1;
    if (d < 12 * TILE) {
      const nx = this.b.x + dx / d * 60 * dt, ny = this.b.y + dy / d * 60 * dt;
      const water = (x: number, y: number) => g.room.raw(Math.floor((x + this.b.w / 2) / TILE), Math.floor((y + this.b.h / 2) / TILE)) === '~';
      if (water(nx, this.b.y)) this.b.x = nx;
      if (water(this.b.x, ny)) this.b.y = ny;
      this.facing = dx > 0 ? 1 : -1;
    }
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const { x, y, w, h } = this.b; const f = this.facing;
    ctx.fillStyle = '#80c0ff';
    ctx.beginPath();
    ctx.moveTo(x + w / 2 + f * w / 2, y + h / 2);
    ctx.quadraticCurveTo(x + w / 2, y - 2, x + w / 2 - f * w / 2, y + h / 2);
    ctx.quadraticCurveTo(x + w / 2, y + h + 2, x + w / 2 + f * w / 2, y + h / 2);
    ctx.fill();
    ctx.fillStyle = '#102040'; ctx.fillRect(x + w / 2 + f * 3 - 1, y + 3, 2, 2);
  }
}

// E6 機織り兵: 前方攻撃は盾で無効。背後・頭上（下突き）から有効。1.5秒ごとに前方突き
class LoomSoldier extends Enemy {
  thrustT = 0;
  vulnerable(g: Game, fromX: number, down: boolean): boolean {
    if (down) return true;
    const front = (fromX - this.cx) * this.facing > 0;
    if (front) { g.clank(this.cx + this.facing * 10, this.cy); return false; }
    return true;
  }
  update(g: Game, dt: number) {
    const p = g.player; const dx = p.cx - this.cx;
    this.thrustT += dt;
    if (this.st === 'idle') {
      if (Math.abs(dx) < 8 * TILE && Math.abs(p.cy - this.cy) < 3 * TILE) this.facing = dx > 0 ? 1 : -1;
      this.b.vx = this.facing * 30;
      if (this.b.onGround && (this.wallAhead(g, this.facing) || !this.groundAhead(g, this.facing))) { this.facing *= -1; }
      if (this.thrustT >= 1.5) { this.thrustT = 0; this.setState('tele'); }
    } else if (this.st === 'tele') {
      this.b.vx = 0; if (this.stT >= 0.4) this.setState('thrust');
    } else if (this.st === 'thrust') {
      this.b.vx = 0;
      const hx = this.facing > 0 ? this.b.x + this.b.w : this.b.x - 20;
      if (overlap(hx, this.b.y + 8, 20, 8, p.b.x, p.b.y, p.b.w, p.b.h)) g.damagePlayer(this.contact, 'E6', this.cx);
      if (this.stT >= 0.15) this.setState('idle');
    }
    this.fall(g, dt);
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const { x, y, w, h } = this.b; const f = this.facing;
    ctx.fillStyle = '#7a6a8a'; ctx.fillRect(x, y + 4, w, h - 4);
    ctx.fillStyle = '#a090b0'; ctx.fillRect(x + 3, y, w - 6, 6);
    ctx.fillStyle = '#c0b080'; ctx.fillRect(f > 0 ? x + w - 2 : x - 3, y + 4, 5, h - 6); // 盾
    if (this.st === 'tele') { ctx.fillStyle = '#ff8060'; ctx.fillRect(x + w / 2 - 2, y + 1, 4, 3); }
    if (this.st === 'thrust') { ctx.strokeStyle = '#e0e0e0'; ctx.beginPath(); ctx.moveTo(x + w / 2, y + 12); ctx.lineTo(x + w / 2 + f * 30, y + 12); ctx.stroke(); }
  }
}

// E7 胞子嚢: 固定。2.5秒ごとに膨張→4方向に弾
class Spore extends Enemy {
  update(g: Game, _dt: number) {
    if (this.stT >= 2.5) {
      this.stT = 0;
      for (const [vx, vy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.projs.push(new Proj(this.cx, this.cy, vx * 100, vy * 100, 3, this.contact, true, 3, 0, '#d0f080'));
    }
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const s = 6 + Math.max(0, this.stT - 2.0) * 8;
    ctx.fillStyle = this.stT > 2.0 ? '#e0ff90' : '#8aaa50';
    ctx.beginPath(); ctx.arc(this.cx, this.cy, s, 0, Math.PI * 2); ctx.fill();
  }
}

// E8 色影: 自分と同じ色のブロックが実体の時だけ実体化。
// 実体化の猶予（DESIGN §6.1 Round 3 変更）: 非実体→実体に切り替わってから 0.4 秒は「実体化中」。白く点滅（8Hz）し、
// 接触判定なし・移動なし。プレイヤーの攻撃・下突きバウンドは当たる。きっかけ（染め替え・dyeField・ボスの色切替）は問わない
export const SHADE_GRACE = 0.4;
export class ColorShade extends Enemy {
  /** 実体化中の残り時間（秒） */
  matT = 0;
  private wasSolid: boolean | null = null;
  constructor(kind: string, x: number, y: number, area: AreaId, props: Record<string, any> = {}) {
    super(kind, x, y, area, props);
    if (props.summoned) this.matT = SHADE_GRACE; // B8 の召喚色影: 召喚直後も実体化中（実体の時だけ意味を持つ）
  }
  get color(): 'r' | 'b' { return this.props.color === 'b' ? 'b' : 'r'; }
  tangible(g: Game) { return g.room.color === this.color; }
  vulnerable(g: Game) { return this.tangible(g); }
  contactActive(_g: Game) { return this.matT <= 0; }
  /** 実体の切替を毎フレーム見る（接触判定より前に Game.step から tick 経由で呼ばれる） */
  tick(g: Game, dt: number) {
    const solid = this.tangible(g);
    if (this.matT > 0) this.matT = Math.max(0, this.matT - dt);
    if (this.wasSolid === false && solid) { this.matT = SHADE_GRACE; g.tele.emit('shadeMaterialize', { room: g.room.def.id, color: this.color }); }
    if (!solid && this.wasSolid !== null) this.matT = 0;
    this.wasSolid = solid;
    super.tick(g, dt);
  }
  hit(g: Game, dmg: number, fromX: number, down: boolean): boolean {
    const grace = this.matT > 0;
    const ok = super.hit(g, dmg, fromX, down);
    if (ok) g.tele.emit('shadeHit', { room: g.room.def.id, grace, down, killed: this.dead });
    return ok;
  }
  update(g: Game, dt: number) {
    if (this.tangible(g) && this.matT <= 0) {
      const dx = g.player.cx - this.cx; this.facing = dx > 0 ? 1 : -1;
      this.b.vx = Math.abs(dx) < 10 * TILE ? this.facing * 50 : 0;
      if (this.b.onGround && !this.groundAhead(g, this.facing)) this.b.vx = 0;
      this.fall(g, dt);
    } else { this.b.vx = 0; this.b.vy = 0; } // 非実体の間・実体化中はその場に留まる（同じ色の足場が消えても落ちない）
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const { x, y, w, h } = this.b;
    ctx.globalAlpha *= this.tangible(g) ? 1 : 0.3;
    const blink = this.matT > 0 && Math.floor(this.matT * 16) % 2 === 0; // 8Hz の白点滅
    ctx.fillStyle = blink ? '#ffffff' : this.color === 'r' ? '#e04a3a' : '#3a5ae0';
    ctx.beginPath(); ctx.arc(x + w / 2, y + 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x + 1, y + 9, w - 2, h - 9);
    if (!this.tangible(g)) {
      // 非実体: 明るい破線の輪郭（暗い背景に藍の色影が溶けないように: PT R4 §8-4）
      const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 / 0.3 * 0.75;
      ctx.strokeStyle = this.color === 'r' ? '#ffa090' : '#a0b8ff'; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.arc(x + w / 2, y + 5, 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeRect(x + 0.5, y + 9.5, w - 1, h - 10); ctx.setLineDash([]);
      ctx.globalAlpha = a0;
    }
  }
}

// E9 凧鳥: 上部を巡回し、プレイヤー上空から放物線で急降下
class KiteBird extends Enemy {
  homeY: number; homeX: number;
  constructor(kind: string, x: number, y: number, area: AreaId, props: Record<string, any>) {
    super(kind, x, y, area, props);
    this.homeY = this.b.y = y * TILE; this.homeX = this.b.x;
  }
  update(g: Game, dt: number) {
    const p = g.player;
    if (this.st === 'idle') {
      this.b.x += this.facing * 60 * dt;
      if (Math.abs(this.b.x - this.homeX) > 6 * TILE) this.facing = this.b.x > this.homeX ? -1 : 1;
      this.b.y += (this.homeY - this.b.y) * Math.min(1, dt * 2);
      if (Math.abs(p.cx - this.cx) < 40 && p.cy > this.cy + TILE && this.stT > 1) { this.setState('dive'); this.b.vx = (p.cx - this.cx) / 0.7; this.b.vy = 320; }
    } else {
      this.b.vy -= 700 * dt;
      this.b.x += this.b.vx * dt; this.b.y += this.b.vy * dt;
      if (this.stT > 1.4 || this.b.y < this.homeY) this.setState('idle');
    }
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const cx = this.cx, cy = this.cy;
    ctx.fillStyle = '#e0a040';
    ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 9, cy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffe0a0'; ctx.beginPath(); ctx.moveTo(cx, cy + 7); ctx.quadraticCurveTo(cx - 6, cy + 14, cx + Math.sin(this.t * 8) * 4, cy + 20); ctx.stroke();
  }
}

// E10 霜糸の亡霊: 3秒ごとにプレイヤーから5タイル離れた地点へ瞬間移動→扇状3連弾
class FrostGhost extends Enemy {
  update(g: Game, _dt: number) {
    const p = g.player;
    if (this.st === 'idle' && this.stT >= 3) {
      for (const side of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
        const nx = p.cx + side * 5 * TILE - this.b.w / 2, ny = p.cy - this.b.h / 2 - TILE;
        if (nx > 0 && nx < g.room.pw - this.b.w && !g.room.rectSolid(nx, ny, this.b.w, this.b.h)) { this.b.x = nx; this.b.y = ny; break; }
      }
      this.setState('tele');
    } else if (this.st === 'tele' && this.stT >= 0.4) {
      const a = Math.atan2(p.cy - this.cy, p.cx - this.cx);
      for (const da of [-0.26, 0, 0.26]) g.projs.push(new Proj(this.cx, this.cy, Math.cos(a + da) * 140, Math.sin(a + da) * 140, 3, this.contact, true, 3, 0, '#e0f8ff'));
      this.setState('idle');
    }
  }
  drawBody(ctx: CanvasRenderingContext2D) {
    const cx = this.cx, y = this.b.y; const wob = Math.sin(this.t * 6) * 2;
    ctx.fillStyle = this.st === 'tele' ? '#ffffff' : 'rgba(200,230,240,0.8)';
    ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + 7 + wob, y + 18); ctx.lineTo(cx - 7 - wob, y + 18); ctx.closePath(); ctx.fill();
  }
}

const CTORS: Record<string, new (k: string, x: number, y: number, a: AreaId, p: Record<string, any>) => Enemy> = {
  E1: Crawler, E2: Fluff, E3: Hedgehog, E4: Spider, E5: Fish, E6: LoomSoldier, E7: Spore, E8: ColorShade, E9: KiteBird, E10: FrostGhost,
} as any;

export function isEnemyKind(k: string) { return k in CTORS; }
export function makeEnemy(kind: string, x: number, y: number, area: AreaId, props: Record<string, any> = {}): Enemy {
  const C = CTORS[kind];
  return new C(kind, x, y, area, props);
}
