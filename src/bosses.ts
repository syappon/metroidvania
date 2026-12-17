// DESIGN §6.2 ボス（今ラウンド: B1 ハミカジリ, B2 澱ナマズ）
import { TILE } from './constants';
import { makeBody, moveBody, overlap } from './physics';
import { Enemy, Proj, makeEnemy } from './enemies';
import { BOSSES } from './items';
import type { Game } from './game';
import type { AreaId } from './rooms/types';

export abstract class Boss extends Enemy {
  isBoss = true;
  phase = 1;
  bossId: string;
  name: string;
  introT = 0.8;
  constructor(id: string, x: number, y: number, area: AreaId, props: Record<string, any>, w: number, h: number) {
    super('boss', x, y, area, props);
    this.bossId = id;
    this.name = BOSSES[id].name;
    this.b = makeBody(x * TILE + 8 - w / 2, (y + 1) * TILE - h, w, h);
    this.hp = this.maxHp = BOSSES[id].hp;
    this.contact = 1;
  }
  hit(g: Game, dmg: number, fromX: number, down: boolean): boolean {
    if (this.introT > 0) return false;
    const r = super.hit(g, dmg, fromX, down);
    if (r && this.phase === 1 && this.hp <= this.maxHp / 2 && this.hp > 0) { this.phase = 2; this.onPhase2(g); }
    return r;
  }
  die(g: Game) { this.dead = true; g.bossDefeated(this); }
  onPhase2(_g: Game) {}
  tick(g: Game, dt: number) {
    if (this.introT > 0) { this.introT -= dt; this.t += dt; return; }
    super.tick(g, dt);
  }
}

// B1 ハミカジリ: ①床を横断突進（予兆: 後ろ足を引く0.6秒）②天井に張り付き頭上へ落下（影で予告）③第2段階でほつれ虫2体召喚・突進1.3倍
export class Hamikajiri extends Boss {
  dropX = 0; ceilY = 0; floorY = 0; count = 0;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B1', x, y, area, props, 40, 28);
    this.st = 'idle';
  }
  onPhase2(g: Game) {
    const r = g.room;
    const ty = Math.max(1, Math.min(r.th - 2, Math.floor((this.b.y + this.b.h) / TILE) - 1));
    for (const dx of [-6, 6]) {
      // 召喚列は部屋の内側に収め、壁の中なら部屋の中央側へずらす（レビュー 軽-2）
      let tx = Math.max(1, Math.min(r.tw - 2, Math.floor(this.cx / TILE) + dx));
      const inward = tx < r.tw / 2 ? 1 : -1;
      for (let k = 0; k < r.tw && r.solidAt(tx, ty); k++) tx += inward;
      if (tx < 1 || tx > r.tw - 2 || r.solidAt(tx, ty)) continue;
      g.enemies.push(makeEnemy('E1', tx, ty, r.def.area));
    }
    g.shake(0.3);
  }
  get speed() { return 230 * (this.phase === 2 ? 1.3 : 1); }
  update(g: Game, dt: number) {
    const p = g.player;
    if (this.floorY === 0) this.floorY = this.b.y;
    switch (this.st) {
      case 'idle':
        this.b.vx = 0;
        this.facing = p.cx > this.cx ? 1 : -1;
        if (this.stT > (this.phase === 2 ? 0.5 : 0.8)) {
          this.count++;
          this.setState(this.count % 3 === 0 ? 'jump' : 'windup');
        }
        this.fall(g, dt);
        break;
      case 'windup': // 後ろ足を引く（0.6秒予兆）
        this.b.vx = -this.facing * 15;
        if (this.stT >= 0.6) this.setState('charge');
        this.fall(g, dt);
        break;
      case 'charge':
        this.b.vx = this.facing * this.speed;
        this.fall(g, dt);
        if (this.b.hitL || this.b.hitR) { g.shake(0.2); this.setState('stun'); }
        break;
      case 'stun':
        this.b.vx = 0; this.fall(g, dt);
        if (this.stT >= 0.8) this.setState('idle');
        break;
      case 'jump': // 天井へ
        this.b.vx = 0; this.b.vy = -500;
        moveBody(this.b, dt, g.room);
        if (this.b.hitU || this.stT > 1.5) { this.ceilY = this.b.y; this.setState('ceiling'); }
        break;
      case 'ceiling': // 頭上へ移動、影で予告（0.9秒）
        this.b.vy = 0;
        this.b.x += Math.max(-200 * dt, Math.min(200 * dt, p.cx - this.cx));
        this.b.x = Math.max(16, Math.min(g.room.pw - 16 - this.b.w, this.b.x));
        if (this.stT >= 0.9) this.setState('hang');
        break;
      case 'hang': // 停止して落下前の最終予告0.4秒
        if (this.stT >= 0.4) { this.setState('drop'); this.b.vy = 200; }
        break;
      case 'drop':
        this.b.vy = Math.min(this.b.vy + 2400 * dt, 700);
        moveBody(this.b, dt, g.room);
        if (this.b.onGround) { g.shake(0.25); this.setState('stun'); }
        break;
    }
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const { x, y, w, h } = this.b; const f = this.facing;
    if (this.st === 'ceiling' || this.st === 'hang') {
      // 影で予告
      const fy = this.floorY + h;
      ctx.fillStyle = this.st === 'hang' && Math.floor(this.stT * 16) % 2 ? 'rgba(255,60,40,0.55)' : 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(x + w / 2, fy - 2, w / 2 + 4, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    const tele = this.st === 'windup';
    ctx.fillStyle = tele && Math.floor(this.stT * 12) % 2 ? '#ff7050' : '#8a7a6a';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2 + 2, w / 2, h / 2 - 2, 0, 0, Math.PI * 2); ctx.fill();
    // 頭
    ctx.beginPath(); ctx.ellipse(x + w / 2 + f * (w / 2 - 2), y + h / 2, 9, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffeeaa'; ctx.fillRect(x + w / 2 + f * (w / 2 + 2) - 1, y + h / 2 - 3, 3, 3);
    // 耳と尾
    ctx.fillStyle = '#c0a090';
    ctx.beginPath(); ctx.arc(x + w / 2 + f * (w / 2 - 6), y + 4, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c0a090'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2 - f * w / 2, y + h / 2); ctx.quadraticCurveTo(x + w / 2 - f * (w / 2 + 14), y, x + w / 2 - f * (w / 2 + 8), y - 8); ctx.stroke();
    ctx.lineWidth = 1;
    // 後ろ足（予兆で引く）
    const back = tele ? -f * 6 : 0;
    ctx.fillStyle = '#6a5a4a'; ctx.fillRect(x + w / 2 - f * 12 + back - 3, y + h - 6, 7, 6);
    ctx.fillRect(x + w / 2 + f * 10 - 3, y + h - 6, 7, 6);
    if (this.st === 'stun') { ctx.fillStyle = '#ffff80'; ctx.font = '10px sans-serif'; ctx.fillText('★', x + w / 2 - 5, y - 4); }
    void g;
  }
}

// B2 澱ナマズ: 3地点のどこかから浮上（泡で予告）→放物線の泡弾3発→2秒後に潜る。第2段階: 尾で水面を薙ぐ、浮上時間短縮
export class OriNamazu extends Boss {
  points: number[];
  pt = 0; surfY = 0; hideY = 0; sweepX = 0; sweepDir = 1; cycles = 0;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B2', x, y, area, props, 52, 36);
    this.points = (props.points as number[] | undefined) ?? [15, 30, 45];
    this.st = 'hidden';
  }
  tangible() { return this.st === 'surface' || this.st === 'rise'; }
  vulnerable() { return this.st === 'surface'; }
  update(g: Game, dt: number) {
    const p = g.player;
    if (this.surfY === 0) { this.surfY = 10 * TILE - 4; this.hideY = 16 * TILE + 4; this.b.y = this.hideY; }
    switch (this.st) {
      case 'hidden':
        this.b.y = this.hideY;
        if (this.stT >= 1.0) {
          if (this.phase === 2 && this.cycles % 2 === 1) { this.setState('sweepWarn'); this.sweepDir = p.cx < g.room.pw / 2 ? 1 : -1; }
          else {
            let i = Math.floor(Math.random() * 3); if (i === this.pt) i = (i + 1) % 3; this.pt = i;
            this.b.x = this.points[i] * TILE + 8 - this.b.w / 2;
            this.setState('bubbles');
          }
          this.cycles++;
        }
        break;
      case 'bubbles': // 泡で予告 0.8秒
        if (this.stT >= 0.8) this.setState('rise');
        break;
      case 'rise':
        this.b.y += (this.surfY - this.b.y) * Math.min(1, dt * 12);
        if (this.stT >= 0.25) { this.b.y = this.surfY; this.setState('surface'); }
        break;
      case 'surface': {
        const stay = this.phase === 2 ? 1.2 : 2.0;
        if (this.stT >= 0.3 && this.stT - dt < 0.3) {
          // 狙った地点（プレイヤーの中心の高さ、横に -40/0/+40px）に T 秒後ちょうど届く放物線（プレイテスト R1 バグ4）
          const G = 600, y0 = this.b.y + 6, ty = p.cy;
          for (let k = 0; k < 3; k++) {
            const tx = p.cx + (k - 1) * 40, dx = tx - this.cx;
            const T = 0.9 + k * 0.1;
            const vy = (ty - y0 - 0.5 * G * T * T) / T;
            g.projs.push(new Proj(this.cx, y0, dx / T, vy, 5, 1, true, 4, G, '#a0e0ff'));
          }
        }
        this.facing = p.cx > this.cx ? 1 : -1;
        if (this.stT >= 0.3 + stay) this.setState('dive');
        break;
      }
      case 'dive':
        this.b.y += 300 * dt;
        if (this.b.y >= this.hideY) this.setState('hidden');
        break;
      case 'sweepWarn': // 水面が点滅 0.7秒
        if (this.stT >= 0.7) { this.setState('sweep'); this.sweepX = this.sweepDir > 0 ? 0 : g.room.pw; }
        break;
      case 'sweep': {
        this.sweepX += this.sweepDir * g.room.pw / 1.2 * dt;
        const hy = 13 * TILE, hh = 3 * TILE;
        if (overlap(this.sweepX - 20, hy, 40, hh, p.b.x, p.b.y, p.b.w, p.b.h)) g.damagePlayer(1, 'B2', this.sweepX - this.sweepDir * 30);
        if (this.stT >= 1.25) this.setState('hidden');
        break;
      }
    }
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const { x, y, w, h } = this.b;
    if (this.st === 'bubbles') {
      ctx.fillStyle = 'rgba(200,240,255,0.8)';
      for (let i = 0; i < 6; i++) {
        const bx = x + w / 2 + Math.sin(i * 2.1 + this.t * 5) * 18, by = 15 * TILE - ((this.t * 60 + i * 9) % 40);
        ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
    }
    if (this.st === 'sweepWarn' && Math.floor(this.stT * 12) % 2) {
      ctx.fillStyle = 'rgba(255,80,60,0.35)'; ctx.fillRect(0, 13 * TILE, g.room.pw, 3 * TILE);
    }
    if (this.st === 'sweep') {
      ctx.fillStyle = '#304a70';
      ctx.beginPath(); ctx.ellipse(this.sweepX, 14 * TILE, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(160,220,255,0.6)'; ctx.fillRect(this.sweepX - 30, 13 * TILE, 60, 4);
    }
    if (this.st === 'surface' || this.st === 'rise' || this.st === 'dive') {
      ctx.fillStyle = '#3a5a80';
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c0d8f0';
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2 + 6, w / 2 - 8, h / 2 - 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffee80'; ctx.fillRect(x + w / 2 + this.facing * 12 - 2, y + 8, 4, 4);
      ctx.strokeStyle = '#a0b8d0';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + w / 2 + this.facing * 18, y + 18); ctx.quadraticCurveTo(x + w / 2 + this.facing * 30, y + 18 + s * 6, x + w / 2 + this.facing * 34, y + 26 + s * 6); ctx.stroke(); }
    }
  }
}

export function makeBoss(id: string, x: number, y: number, area: AreaId, props: Record<string, any>): Boss | null {
  if (id === 'B1') return new Hamikajiri(x, y, area, props);
  if (id === 'B2') return new OriNamazu(x, y, area, props);
  return null;
}
