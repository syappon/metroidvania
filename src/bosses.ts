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

// B3 杼の番人: 巨大な杼が3レーン（高さ別）を横に往復。端で0.8秒停止＝攻撃機会。両壁の張り爪で避ける前提。
// 第2段階: 縦の経糸レーザー（予告線0.6秒→1秒照射）を2〜3本、往復が加速
export class ShuttleWarden extends Boss {
  lanes: number[]; lane = 1; nextLane = 1; dir = -1; inited = false;
  beams: { x: number; t: number }[] = []; stops = 0;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B3', x, y, area, props, 56, 30);
    this.lanes = (props.lanes as number[] | undefined) ?? [14, 10, 6]; // 杼の下端の行（床レーン・中・上）
    this.st = 'stop';
  }
  /** 開幕位置: 右の壁際・中レーン（開始前から描画されるので描画側からも呼ぶ） */
  init(g: Game) { if (this.inited) return; this.inited = true; this.b.x = g.room.pw - TILE - this.b.w; this.b.y = this.laneY(1); this.dir = -1; }
  laneY(i: number) { return (this.lanes[i] + 1) * TILE - this.b.h - 1; }
  vulnerable() { return this.st === 'stop' || this.st === 'warn'; }
  get speed() { return this.phase === 2 ? 340 : 250; }
  onPhase2(g: Game) { g.shake(0.4); }
  update(g: Game, dt: number) {
    const r = g.room, p = g.player;
    const minX = TILE, maxX = r.pw - TILE - this.b.w;
    this.init(g);
    switch (this.st) {
      case 'stop': // 端で停止（攻撃機会）
        if (this.stT >= (this.phase === 2 ? 0.65 : 0.8)) {
          // 次のレーン: 6割はプレイヤーの高さのレーン、残りはランダム
          let best = 0, bd = 1e9;
          this.lanes.forEach((_, i) => { const d = Math.abs(this.laneY(i) + this.b.h / 2 - p.cy); if (d < bd) { bd = d; best = i; } });
          this.nextLane = Math.random() < 0.6 ? best : Math.floor(Math.random() * this.lanes.length);
          this.setState('warn');
          this.stops++;
          if (this.phase === 2 && this.stops % 2 === 0) {
            const n = 2 + (Math.random() < 0.5 ? 1 : 0);
            for (let k = 0; k < n; k++) this.beams.push({ x: (4 + Math.floor(Math.random() * (r.tw - 8))) * TILE + 8, t: 0 });
          }
        }
        break;
      case 'warn': // レーン移動＋予告線（0.55秒）
        this.b.y += (this.laneY(this.nextLane) - this.b.y) * Math.min(1, dt * 10);
        if (this.stT >= 0.55) { this.b.y = this.laneY(this.nextLane); this.lane = this.nextLane; this.setState('charge'); }
        break;
      case 'charge':
        this.b.x += this.dir * this.speed * dt;
        if (this.b.x <= minX || this.b.x >= maxX) {
          this.b.x = Math.max(minX, Math.min(maxX, this.b.x)); this.dir = -this.dir; g.shake(0.15); this.setState('stop');
        }
        break;
    }
    // 経糸レーザー
    for (const bm of this.beams) {
      bm.t += dt;
      if (bm.t >= 0.6 && bm.t < 1.6 && overlap(bm.x - 5, 0, 10, r.ph, p.b.x, p.b.y, p.b.w, p.b.h)) g.damagePlayer(1, 'B3', bm.x);
    }
    this.beams = this.beams.filter((bm) => bm.t < 1.6);
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    this.init(g);
    const { x, y, w, h } = this.b; const r = g.room;
    if (this.st === 'warn' && Math.floor(this.stT * 12) % 2) {
      const ly = this.laneY(this.nextLane);
      ctx.fillStyle = 'rgba(255,90,60,0.28)'; ctx.fillRect(0, ly, r.pw, h);
    }
    for (const bm of this.beams) {
      if (bm.t < 0.6) { ctx.fillStyle = Math.floor(bm.t * 14) % 2 ? 'rgba(255,220,120,0.7)' : 'rgba(255,220,120,0.3)'; ctx.fillRect(bm.x - 1, 0, 2, r.ph); }
      else { ctx.fillStyle = 'rgba(255,240,180,0.9)'; ctx.fillRect(bm.x - 5, 0, 10, r.ph); ctx.fillStyle = '#ffffff'; ctx.fillRect(bm.x - 2, 0, 4, r.ph); }
    }
    // 杼（両端の尖った舟形）
    const open = this.vulnerable();
    ctx.fillStyle = open ? '#e0a050' : '#8a5a30';
    ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.quadraticCurveTo(x + w / 2, y - 6, x + w, y + h / 2); ctx.quadraticCurveTo(x + w / 2, y + h + 6, x, y + h / 2); ctx.fill();
    ctx.fillStyle = '#3a2010'; ctx.fillRect(x + w / 2 - 10, y + h / 2 - 5, 20, 10);
    ctx.fillStyle = '#ffcc66'; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffcc66'; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.lineTo(x + w / 2 - this.dir * 40, y + h / 2 + Math.sin(this.t * 6) * 3); ctx.stroke();
    if (open) { ctx.fillStyle = '#ffff80'; ctx.font = '10px sans-serif'; ctx.fillText('!', x + w / 2 - 2, y - 4); }
  }
}

// B4 繭母: 天井の巨大な繭。綿毛蝿を4秒ごとに2体放出。糸を垂らし、それが3秒間の足場になる。
// 弱点は繭の上部（足場＋二段ジャンプ＋下突き）。第2段階: 降下して床を這い、糸の薙ぎ払い（低・高を予兆色で区別）
export class CocoonMother extends Boss {
  homeY = 0; inited = false; spawnT = 0; threadT = 0; sweepT = 0;
  threads: { tx: number; ty: number; w: number; t: number; set: boolean }[] = [];
  sweep: { high: boolean; t: number } | null = null;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B4', x, y, area, props, 64, 48);
    this.st = 'hang';
  }
  init() { if (this.inited) return; this.inited = true; this.homeY = 5 * TILE; this.b.y = this.homeY; }
  /** 第1段階は上からの下突きだけが効く（横からは弾かれる）。第2段階は全方向 */
  vulnerable(g: Game, fromX: number, down: boolean): boolean {
    if (this.phase === 2 || down) return true;
    g.clank(this.cx + (fromX < this.cx ? -24 : 24), this.cy);
    return false;
  }
  onPhase2(g: Game) { this.clearThreads(g); this.setState('descend'); g.shake(0.4); }
  clearThreads(g: Game) { for (const th of this.threads) if (th.set) for (let i = 0; i < th.w; i++) g.room.set(th.tx + i, th.ty, '.'); this.threads = []; }
  die(g: Game) { this.clearThreads(g); super.die(g); }
  update(g: Game, dt: number) {
    this.init();
    const r = g.room, p = g.player;
    // 綿毛蝿の放出（4秒ごとに2体、同時に最大4体）
    this.spawnT += dt;
    if (this.spawnT >= (this.phase === 2 ? 5 : 4)) {
      this.spawnT = 0;
      const alive = g.enemies.filter((e) => e.kind === 'E2' && !e.dead).length;
      for (let k = 0; k < Math.min(2, 4 - alive); k++) {
        const e = makeEnemy('E2', Math.floor(this.cx / TILE) + (k ? 3 : -3), Math.floor(this.cy / TILE), r.def.area);
        g.enemies.push(e);
      }
    }
    if (this.phase === 1) {
      this.b.x = r.pw / 2 - this.b.w / 2 + Math.sin(this.t * 0.7) * 24;
      this.b.y = this.homeY + Math.sin(this.t * 1.3) * 3;
      // 糸の足場: 垂れ始め（0.6秒の予兆）→ 3秒間 片道足場 → 消える
      this.threadT += dt;
      if (this.threadT >= 2.2) {
        this.threadT = 0;
        const cols = (this.props.threadCols as number[] | undefined) ?? [5, 23];
        const free = cols.filter((c) => !this.threads.some((t) => t.tx === c));
        if (free.length) this.threads.push({ tx: free[Math.floor(Math.random() * free.length)], ty: (this.props.threadRow as number | undefined) ?? 10, w: 3, t: 0, set: false });
      }
      for (const th of this.threads) {
        th.t += dt;
        if (!th.set && th.t >= 0.6) { th.set = true; for (let i = 0; i < th.w; i++) if (r.raw(th.tx + i, th.ty) === '.') r.set(th.tx + i, th.ty, '='); }
        if (th.set && th.t >= 3.6) { for (let i = 0; i < th.w; i++) if (r.raw(th.tx + i, th.ty) === '=') r.set(th.tx + i, th.ty, '.'); th.set = false; }
      }
      this.threads = this.threads.filter((th) => th.t < 3.6);
      return;
    }
    // 第2段階
    const floorY = r.ph - 2 * TILE - this.b.h;
    switch (this.st) {
      case 'descend':
        this.b.y = Math.min(floorY, this.b.y + 240 * dt);
        if (this.b.y >= floorY) this.setState('crawl');
        break;
      case 'crawl': {
        const dir = p.cx > this.cx ? 1 : -1; this.facing = dir;
        this.b.x = Math.max(TILE, Math.min(r.pw - TILE - this.b.w, this.b.x + dir * 45 * dt));
        this.sweepT += dt;
        if (this.sweepT >= 2.6) { this.sweepT = 0; this.sweep = { high: Math.random() < 0.5, t: 0 }; this.setState('sweepWarn'); }
        break;
      }
      case 'sweepWarn': // 予兆 0.6秒（低=赤: 跳んで避ける / 高=青: 地面にいれば当たらない）
        if (this.stT >= 0.6) this.setState('sweep');
        break;
      case 'sweep': {
        const sw = this.sweep!;
        const y = sw.high ? r.ph - 2 * TILE - 64 : r.ph - 2 * TILE - 20;
        if (overlap(0, y, r.pw, 16, p.b.x, p.b.y, p.b.w, p.b.h)) g.damagePlayer(1, 'B4', this.cx);
        if (this.stT >= 0.25) { this.sweep = null; this.setState('crawl'); }
        break;
      }
    }
  }
  sweepY(g: Game) { const r = g.room; return this.sweep?.high ? r.ph - 2 * TILE - 64 : r.ph - 2 * TILE - 20; }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    this.init();
    const { x, y, w, h } = this.b; const r = g.room;
    // 吊り糸
    if (this.phase === 1 || this.st === 'descend') { ctx.strokeStyle = '#e8f0c8'; ctx.beginPath(); ctx.moveTo(x + w / 2, 2 * TILE); ctx.lineTo(x + w / 2, y); ctx.stroke(); }
    // 糸の足場の予兆と本体
    for (const th of this.threads) {
      const X = th.tx * TILE, Y = th.ty * TILE;
      ctx.strokeStyle = th.set ? '#f0f8d0' : 'rgba(240,248,208,0.5)';
      for (let i = 0; i <= th.w; i += th.w) { ctx.beginPath(); ctx.moveTo(X + i * TILE, 2 * TILE); ctx.lineTo(X + i * TILE, Y + (th.set ? 0 : (th.t / 0.6) * 0)); ctx.stroke(); }
      if (!th.set) { ctx.fillStyle = Math.floor(th.t * 12) % 2 ? 'rgba(240,248,208,0.6)' : 'rgba(240,248,208,0.25)'; ctx.fillRect(X, Y, th.w * TILE, 3); }
      else if (th.t > 3.0 && Math.floor(th.t * 12) % 2) { ctx.fillStyle = 'rgba(255,120,80,0.6)'; ctx.fillRect(X, Y, th.w * TILE, 3); }
    }
    if (this.st === 'sweepWarn' || this.st === 'sweep') {
      const sy = this.sweepY(g); const hi = this.sweep?.high;
      ctx.fillStyle = this.st === 'sweep' ? (hi ? 'rgba(120,160,255,0.85)' : 'rgba(255,110,80,0.85)') : (Math.floor(this.stT * 12) % 2 ? (hi ? 'rgba(120,160,255,0.45)' : 'rgba(255,110,80,0.45)') : 'rgba(0,0,0,0)');
      ctx.fillRect(0, sy, r.pw, this.st === 'sweep' ? 16 : 4);
    }
    // 繭
    ctx.fillStyle = this.phase === 1 ? '#c8d0a0' : '#a8b080';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a9a60';
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2 - 2, h / 2 * i / 5, 0, 0, Math.PI * 2); ctx.stroke(); }
    // 弱点（上部）
    ctx.fillStyle = '#d6f070'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + 5, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
    if (this.phase === 2) { ctx.fillStyle = '#3a4020'; ctx.fillRect(x + w / 2 + this.facing * 18 - 2, y + h / 2 - 4, 4, 4); }
  }
}


// B5 二色の仕立て人: 朱/藍の体色。自分の色と逆色のブロックが実体（= 部屋の色が自分と違う）の時だけ被ダメージ。
// 鋏の十字斬り（X字の予告線 0.6秒 → 斬撃）、反物を床に広げる（床が 0.7秒点滅 → 2秒間 床に触れると1ダメージ）。
// 体色の切替: 第1段階 8秒ごと、第2段階 4秒ごと（どちらも 0.6秒前から体が点滅して予告）。
// 部屋は「仕立て場」: 戦闘中だけ、A07 未所持でも F で染め替えができる（IMPL_NOTES 参照）
export class TwoColorTailor extends Boss {
  color: 'r' | 'b' = 'r';
  colorT = 0; cycle = 0;
  xc = { x: 0, y: 0 };
  clothY = 0;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B5', x, y, area, props, 26, 40);
    this.st = 'walk';
  }
  get switchPeriod() { return this.phase === 2 ? 4 : 8; }
  vulnerable(g: Game, fromX: number): boolean {
    if (g.room.color !== this.color) return true;
    g.clank(this.cx + (fromX < this.cx ? -14 : 14), this.cy);
    return false;
  }
  onPhase2(g: Game) { this.colorT = Math.max(this.colorT, this.switchPeriod - 1.2); g.shake(0.3); }
  update(g: Game, dt: number) {
    const p = g.player, r = g.room;
    if (this.clothY === 0) this.clothY = this.b.y + this.b.h; // 床の上面（px）
    // 体色の切替
    this.colorT += dt;
    if (this.colorT >= this.switchPeriod) { this.colorT = 0; this.color = this.color === 'r' ? 'b' : 'r'; g.burst(this.cx, this.cy, this.color === 'r' ? '#e04a3a' : '#3a5ae0', 14); }
    switch (this.st) {
      case 'walk': {
        const dx = p.cx - this.cx; this.facing = dx > 0 ? 1 : -1;
        this.b.vx = Math.abs(dx) > 20 ? this.facing * (this.phase === 2 ? 70 : 50) : 0;
        if (this.stT >= (this.phase === 2 ? 1.0 : 1.4)) {
          this.cycle++; this.b.vx = 0;
          if (this.cycle % 3 === 0) this.setState('clothWarn');
          else { this.xc = { x: p.cx, y: p.cy }; this.setState('xWarn'); }
        }
        break;
      }
      case 'xWarn': this.b.vx = 0; if (this.stT >= 0.6) this.setState('xSlash'); break;
      case 'xSlash':
        if (this.stT < 0.18 && this.onX(p.cx, p.cy, p.b.w / 2 + 5)) g.damagePlayer(1, 'B5', this.cx);
        if (this.stT >= 0.3) this.setState('walk');
        break;
      case 'clothWarn': this.b.vx = 0; if (this.stT >= 0.7) this.setState('cloth'); break;
      case 'cloth':
        this.b.vx = 0;
        if (p.b.onGround && Math.abs(p.feet - this.clothY) < 2) g.damagePlayer(1, 'B5cloth', p.cx + (p.cx < r.pw / 2 ? -1 : 1));
        if (this.stT >= 2.0) this.setState('walk');
        break;
    }
    this.fall(g, dt);
  }
  /** X字の斬撃線（中心 xc、半径 96px の2本の対角線）から d 以内か */
  onX(px: number, py: number, d: number) {
    const dx = px - this.xc.x, dy = py - this.xc.y;
    if (Math.abs(dx) > 96 + d || Math.abs(dy) > 96 + d) return false;
    return Math.abs(dx - dy) / Math.SQRT2 < d || Math.abs(dx + dy) / Math.SQRT2 < d;
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const { x, y, w, h } = this.b;
    const warn = this.colorT > this.switchPeriod - 0.6 && Math.floor(this.t * 12) % 2 === 0;
    const col = (warn ? (this.color === 'r' ? 'b' : 'r') : this.color) === 'r' ? '#e04a3a' : '#3a5ae0';
    // 反物
    if (this.st === 'clothWarn' && Math.floor(this.stT * 12) % 2) { ctx.fillStyle = 'rgba(240,220,200,0.5)'; ctx.fillRect(0, this.clothY - 3, g.room.pw, 3); }
    if (this.st === 'cloth') { ctx.fillStyle = 'rgba(230,210,190,0.85)'; ctx.fillRect(16, this.clothY - 5, g.room.pw - 32, 5); ctx.fillStyle = 'rgba(160,120,100,0.8)'; for (let k = 16; k < g.room.pw - 16; k += 12) ctx.fillRect(k, this.clothY - 5, 2, 5); }
    // 胴（反物を巻いた人形）・頭・鋏
    ctx.fillStyle = col; ctx.fillRect(x + 2, y + 12, w - 4, h - 12);
    ctx.fillStyle = '#d8d0e0'; ctx.fillRect(x + 2, y + 22, w - 4, 3); ctx.fillRect(x + 2, y + 31, w - 4, 3);
    ctx.fillStyle = '#c8c0b0'; ctx.beginPath(); ctx.arc(x + w / 2, y + 7, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(x + w / 2 - 7, y, 14, 3);
    ctx.strokeStyle = '#e0e0f0'; ctx.beginPath();
    const hx = x + w / 2 + this.facing * 12; ctx.moveTo(hx, y + 16); ctx.lineTo(hx + this.facing * 12, y + 10); ctx.moveTo(hx, y + 16); ctx.lineTo(hx + this.facing * 12, y + 22); ctx.stroke();
    // 十字斬りの予告線・斬撃
    if (this.st === 'xWarn' || (this.st === 'xSlash' && this.stT < 0.18)) {
      const R = 96, { x: cx, y: cy } = this.xc;
      ctx.strokeStyle = this.st === 'xSlash' ? 'rgba(255,255,255,0.95)' : (Math.floor(this.stT * 12) % 2 ? 'rgba(255,120,120,0.8)' : 'rgba(255,120,120,0.3)');
      ctx.lineWidth = this.st === 'xSlash' ? 4 : 1;
      ctx.beginPath(); ctx.moveTo(cx - R, cy - R); ctx.lineTo(cx + R, cy + R); ctx.moveTo(cx + R, cy - R); ctx.lineTo(cx - R, cy + R); ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
}

// B6 風切り凧: 縦長（2画面高）の部屋。上昇気流 3 本。凧は上空を 8 の字に飛び、羽根ダーツを扇状に 5 発（0.5 秒の予告）。
// 尾の付け根の杭（動く杭）に鉤糸を掛けると 0.8 秒、凧が引き寄せられて止まる＝攻撃の機会。
// 第 2 段階: 気流が 1 本ずつ交互に止まる（止まる 0.6 秒前から点滅）。
// 部屋は「風切りの塔」: 戦闘中だけ A08 未所持でも滑空・気流に乗れる（IMPL_NOTES 参照）
export class WindKite extends Boss {
  inited = false; ox = 0; oy = 0; ax = 0; ay = 0; ph = 0;
  dartT = 0; pullT = 0;
  winds: { x0: number; x1: number; cells: [number, number][] }[] = [];
  windIdx = -1; windT = 0; windOff = -1;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B6', x, y, area, props, 40, 26);
    this.st = 'fly';
  }
  init(g: Game) {
    if (this.inited) return; this.inited = true;
    const r = g.room;
    this.ox = r.pw / 2; this.oy = ((this.props.flyY as number | undefined) ?? 8) * TILE; this.ax = r.pw / 2 - 4 * TILE; this.ay = 3 * TILE;
    // 気流の列（連結した w のかたまり）を左から順に
    const seen = new Set<number>();
    for (let tx = 0; tx < r.tw; tx++) for (let ty = 0; ty < r.th; ty++) {
      if (r.raw(tx, ty) !== 'w' || seen.has(ty * r.tw + tx)) continue;
      const cells = r.component(tx, ty, 'w'); for (const [x, y] of cells) seen.add(y * r.tw + x);
      this.winds.push({ x0: Math.min(...cells.map((c) => c[0])), x1: Math.max(...cells.map((c) => c[0])), cells });
    }
  }
  pathPos(): { x: number; y: number } {
    return { x: this.ox + Math.sin(this.ph) * this.ax, y: this.oy + Math.sin(this.ph * 2) * this.ay };
  }
  /** 尾の付け根の杭（凧の下端のすぐ下） */
  pegPos() { if (this.dead) return null; return { x: this.cx + Math.sin(this.t * 3) * 3, y: this.b.y + this.b.h + 7 }; }
  onHooked(g: Game) { this.setState('pulled'); this.pullT = 0.8; g.burst(this.cx, this.b.y + this.b.h + 30, '#fff2b0', 8); }
  onPhase2(g: Game) { g.shake(0.4); this.windT = 0; }
  setWind(g: Game, idx: number, on: boolean) {
    const w = this.winds[idx]; if (!w) return;
    for (const [x, y] of w.cells) g.room.set(x, y, on ? 'w' : '.');
  }
  die(g: Game) { if (this.windOff >= 0) this.setWind(g, this.windOff, true); this.windOff = -1; super.die(g); }
  update(g: Game, dt: number) {
    this.init(g);
    const p = g.player;
    const spd = this.phase === 2 ? 0.75 : 0.55;
    switch (this.st) {
      case 'fly': case 'dartWarn': {
        this.ph += spd * dt;
        const q = this.pathPos();
        const nx = q.x - this.b.w / 2, ny = q.y - this.b.h / 2;
        // 引き寄せ後は経路へなめらかに戻る
        const k = Math.min(1, dt * 3);
        this.facing = nx > this.b.x ? 1 : -1;
        this.b.x += (nx - this.b.x) * k; this.b.y += (ny - this.b.y) * k;
        if (this.st === 'fly') {
          this.dartT += dt;
          if (this.dartT >= (this.phase === 2 ? 2.0 : 2.8)) { this.dartT = 0; this.setState('dartWarn'); }
        } else if (this.stT >= 0.5) {
          const a = Math.atan2(p.cy - this.cy, p.cx - this.cx);
          for (let i = -2; i <= 2; i++) g.projs.push(new Proj(this.cx, this.cy, Math.cos(a + i * 0.26) * 150, Math.sin(a + i * 0.26) * 150, 4, 1, true, 4, 0, '#fff2b0'));
          this.setState('fly');
        }
        break;
      }
      case 'pulled': {
        // 鉤糸に引かれて失速し、少し沈んで止まる（この間は体当たりの判定なし＝跳んで斬る・上から下突き）
        this.pullT -= dt;
        this.b.y += 30 * dt;
        if (this.pullT <= 0) this.setState('fly');
        break;
      }
    }
    // 第 2 段階: 気流を 1 本ずつ止める（3 秒ごとに次の 1 本へ。0.6 秒前から点滅で予告）
    if (this.phase === 2 && this.winds.length) {
      this.windT += dt;
      if (this.windT >= 3) {
        this.windT = 0;
        if (this.windOff >= 0) this.setWind(g, this.windOff, true);
        this.windIdx = (this.windIdx + 1) % this.winds.length; this.windOff = this.windIdx; this.setWind(g, this.windOff, false);
      }
    }
    this.contact = this.st === 'pulled' ? 0 : 1;
    const r = g.room;
    this.b.x = Math.max(TILE, Math.min(r.pw - TILE - this.b.w, this.b.x)); this.b.y = Math.max(2 * TILE, Math.min(r.ph - 4 * TILE, this.b.y));
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const { x, y, w, h } = this.b; const cx = x + w / 2, cy = y + h / 2;
    // 次に止まる気流の予告
    if (this.phase === 2 && this.winds.length && this.windT > 2.4 && Math.floor(this.t * 12) % 2) {
      const nw = this.winds[(this.windIdx + 1) % this.winds.length];
      ctx.fillStyle = 'rgba(255,140,90,0.25)'; ctx.fillRect(nw.x0 * TILE, 2 * TILE, (nw.x1 - nw.x0 + 1) * TILE, g.room.ph - 4 * TILE);
    }
    // 尾と杭
    const pg = this.pegPos();
    ctx.strokeStyle = '#ffe0a0'; ctx.beginPath(); ctx.moveTo(cx, y + h);
    ctx.quadraticCurveTo(cx - 14 * this.facing, y + h + 20, cx - 6 * this.facing + Math.sin(this.t * 4) * 6, y + h + 40); ctx.stroke();
    for (let k = 1; k <= 3; k++) { ctx.fillStyle = '#c8a040'; ctx.fillRect(cx - 4 - 12 * this.facing * k / 4, y + h + k * 10, 8, 3); }
    if (pg) { ctx.fillStyle = '#e8d8a0'; ctx.beginPath(); ctx.arc(pg.x, pg.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#5a4010'; ctx.stroke(); }
    // 凧（菱形の帆と骨）
    const warn = this.st === 'dartWarn' && Math.floor(this.stT * 12) % 2 === 0;
    ctx.fillStyle = this.st === 'pulled' ? '#e8c870' : warn ? '#fff2b0' : (this.phase === 2 ? '#d07030' : '#c8a040');
    ctx.beginPath(); ctx.moveTo(cx, y - 4); ctx.lineTo(x + w + 4, cy); ctx.lineTo(cx, y + h + 2); ctx.lineTo(x - 4, cy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a4010'; ctx.beginPath(); ctx.moveTo(cx, y - 4); ctx.lineTo(cx, y + h + 2); ctx.moveTo(x - 4, cy); ctx.lineTo(x + w + 4, cy); ctx.stroke();
    ctx.fillStyle = '#1e1608'; ctx.fillRect(cx - 8, cy - 6, 4, 4); ctx.fillRect(cx + 4, cy - 6, 4, 4);
  }
}


// B7 霜縫いの鷺: 高い止まり木を移動。①氷針の雨（落下地点に影で予告）②床の一部を凍結（凍結床は摩擦 0.2、2 秒で溶ける）
// ③滑空で接近して嘴突き。第 2 段階: 止まり木が高くなる（杭＋滑空で近づく）。止まり木は部屋データの perches1 / perches2（足元のタイル）
export class FrostHeron extends Boss {
  perch: [number, number] = [0, 0];
  cycle = 0;
  rainX: number[] = [];
  iceX0 = 0; iceX1 = 0;
  swoopTo = { x: 0, y: 0 };
  from = { x: 0, y: 0 };
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B7', x, y, area, props, 28, 30);
    this.st = 'perch';
    this.perch = [x, y];
  }
  get perches(): [number, number][] {
    const p = (this.phase === 2 ? this.props.perches2 : this.props.perches1) as [number, number][] | undefined;
    return p && p.length ? p : [[Math.floor(this.cx / TILE), Math.floor((this.b.y + this.b.h - 1) / TILE)]];
  }
  /** 床の上面（px）: 部屋の床の行（縁の 2 行の上）*/
  floorTop(g: Game) { return (g.room.th - 2) * TILE; }
  perchPos(p: [number, number]) { return { x: p[0] * TILE + 8 - this.b.w / 2, y: (p[1] + 1) * TILE - this.b.h }; }
  onPhase2(g: Game) { g.shake(0.4); this.goPerch(g); }
  goPerch(g: Game) {
    const ps = this.perches; const p = g.player;
    // プレイヤーから遠い方の止まり木を優先（同じ所には留まらない）
    const cand = ps.filter((q) => q[0] !== this.perch[0] || q[1] !== this.perch[1]);
    const list = cand.length ? cand : ps;
    list.sort((a, b) => Math.abs(b[0] * TILE - p.cx) - Math.abs(a[0] * TILE - p.cx));
    this.perch = list[Math.random() < 0.65 ? 0 : Math.floor(Math.random() * list.length)];
    this.from = { x: this.b.x, y: this.b.y };
    this.setState('fly');
  }
  update(g: Game, dt: number) {
    const p = g.player, r = g.room;
    const fl = this.floorTop(g);
    this.b.vx = 0; this.b.vy = 0;
    switch (this.st) {
      case 'perch': {
        const q = this.perchPos(this.perch); this.b.x = q.x; this.b.y = q.y;
        this.facing = p.cx > this.cx ? 1 : -1;
        if (this.stT >= (this.phase === 2 ? 1.0 : 1.4)) {
          this.cycle++;
          const k = this.cycle % 3;
          if (k === 1) {
            // 氷針の雨: プレイヤーの位置を中心に 5 本（第 2 段階は 7 本）、落下地点に影
            const n = this.phase === 2 ? 3 : 2; this.rainX = [];
            for (let i = -n; i <= n; i++) { const x = p.cx + i * 40 + (Math.random() - 0.5) * 10; if (x > TILE && x < r.pw - TILE) this.rainX.push(x); }
            this.setState('rainWarn');
          } else if (k === 2) {
            const cx = Math.floor(p.cx / TILE);
            this.iceX0 = Math.max(1, cx - 4); this.iceX1 = Math.min(r.tw - 2, cx + 4);
            this.setState('freezeWarn');
          } else {
            this.setState('swoopWarn');
          }
        }
        break;
      }
      case 'rainWarn':
        if (this.stT >= 0.7) {
          for (const x of this.rainX) g.projs.push(new Proj(x, 2 * TILE + 4, 0, 330, 3, 1, true, 2.5, 0, '#e8f8ff'));
          this.setState('rainDone');
        }
        break;
      case 'rainDone': if (this.stT >= 0.5) this.setState(this.cycle % 2 ? 'perch' : 'perch'); break;
      case 'freezeWarn':
        if (this.stT >= 0.6) { g.addIce(this.iceX0, this.iceX1, g.room.th - 2, 2.0); this.setState('freezeDone'); }
        break;
      case 'freezeDone': if (this.stT >= 0.4) this.setState('perch'); break;
      case 'swoopWarn':
        this.facing = p.cx > this.cx ? 1 : -1;
        if (this.stT >= 0.5) {
          this.swoopTo = { x: Math.max(TILE, Math.min(r.pw - TILE - this.b.w, p.cx - this.b.w / 2)), y: fl - this.b.h };
          this.setState('swoop');
        }
        break;
      case 'swoop': {
        const sp = this.phase === 2 ? 320 : 270;
        const dx = this.swoopTo.x - this.b.x, dy = this.swoopTo.y - this.b.y, d = Math.hypot(dx, dy);
        if (d < sp * dt + 1) { this.b.x = this.swoopTo.x; this.b.y = this.swoopTo.y; g.shake(0.15); this.setState('recover'); }
        else { this.b.x += dx / d * sp * dt; this.b.y += dy / d * sp * dt; this.facing = dx > 0 ? 1 : -1; }
        break;
      }
      case 'recover': if (this.stT >= 0.8) this.goPerch(g); break;
      case 'fly': {
        const q = this.perchPos(this.perch);
        const dx = q.x - this.b.x, dy = q.y - this.b.y, d = Math.hypot(dx, dy), sp = 220;
        if (d < sp * dt + 1) { this.b.x = q.x; this.b.y = q.y; this.setState('perch'); }
        else { this.b.x += dx / d * sp * dt; this.b.y += dy / d * sp * dt; this.facing = dx > 0 ? 1 : -1; }
        break;
      }
    }
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const { x, y, w, h } = this.b; const f = this.facing;
    const fl = this.floorTop(g);
    // 予告: 氷針の影 / 凍結する床
    if (this.st === 'rainWarn') { ctx.fillStyle = Math.floor(this.stT * 12) % 2 ? 'rgba(40,60,90,0.55)' : 'rgba(40,60,90,0.3)'; for (const rx of this.rainX) { ctx.beginPath(); ctx.ellipse(rx, fl - 1, 7, 2.5, 0, 0, Math.PI * 2); ctx.fill(); } }
    if (this.st === 'freezeWarn' && Math.floor(this.stT * 12) % 2) { ctx.fillStyle = 'rgba(200,240,255,0.55)'; ctx.fillRect(this.iceX0 * TILE, fl - 3, (this.iceX1 - this.iceX0 + 1) * TILE, 5); }
    const cx = x + w / 2;
    const warn = (this.st === 'swoopWarn' || this.st === 'rainWarn' || this.st === 'freezeWarn') && Math.floor(this.stT * 12) % 2 === 0;
    // 脚
    ctx.strokeStyle = '#506070'; ctx.lineWidth = 1.5;
    if (this.st === 'perch' || this.st === 'recover' || this.st.endsWith('Warn') || this.st.endsWith('Done')) { ctx.beginPath(); ctx.moveTo(cx - 3, y + h - 8); ctx.lineTo(cx - 3, y + h); ctx.moveTo(cx + 3, y + h - 8); ctx.lineTo(cx + 3, y + h); ctx.stroke(); }
    // 胴と翼
    ctx.fillStyle = this.phase === 2 ? '#d8f0ff' : '#f4f8fa';
    ctx.beginPath(); ctx.ellipse(cx, y + h - 13, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
    const flap = this.st === 'fly' || this.st === 'swoop' ? Math.sin(this.t * 14) * 8 : 0;
    ctx.fillStyle = '#c8dce8'; ctx.beginPath(); ctx.moveTo(cx - f * 4, y + h - 16); ctx.lineTo(cx - f * 20, y + h - 22 - flap); ctx.lineTo(cx - f * 14, y + h - 8); ctx.closePath(); ctx.fill();
    // 首と頭・嘴
    ctx.strokeStyle = '#f4f8fa'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + f * 6, y + h - 16); ctx.quadraticCurveTo(cx + f * 2, y + 6, cx + f * 8, y + 4); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#f4f8fa'; ctx.beginPath(); ctx.arc(cx + f * 8, y + 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = warn ? '#ffffff' : '#e0b040'; ctx.beginPath(); ctx.moveTo(cx + f * 11, y + 2); ctx.lineTo(cx + f * (this.st === 'swoop' ? 26 : 20), y + 5); ctx.lineTo(cx + f * 11, y + 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a2630'; ctx.fillRect(cx + f * 8 - 1, y + 2, 2, 2);
    if (warn) { ctx.strokeStyle = 'rgba(180,230,255,0.9)'; ctx.beginPath(); ctx.arc(cx, y + h / 2, 20, 0, Math.PI * 2); ctx.stroke(); }
  }
}

// B8 ほどく者（DESIGN §6.2）: 150 = 50 × 3 段。部屋は「芯」(60×34)。床（props.floorY の 2 行）の下は棘の穴、柱 3 本（props.pillars）は最後まで残る。
// 第 1 段階: 床を両端から 1 列ずつ崩す（崩れる列が 0.6 秒点滅。外側の柱まで）＋色影の召喚（props.summoned＝召喚直後も 0.4 秒の実体化中）。
// 第 2 段階: 床を朱/藍 4 列ずつの交互に張り替え、5 秒ごとに部屋の色を切り替える（0.6 秒前から次に消える色が点滅）。本体は高く、杭（鉤糸）か急降下の隙に斬る。
// 第 3 段階: 床が消える（1.2 秒点滅の予告）。柱の上と上昇気流（props.winds）だけ。核は柱の真上の高所（props.coreY）を渡り歩き、天上糸で届く。
// 段階の切替の間（1.2 秒）は無敵。棘から戻す先が崩れていれば、最寄りの柱の上（safeSpot）へ
export class Unraveler extends Boss {
  stage = 1;
  transT = 0;
  inited = false;
  floorY = 26;
  pillars: [number, number][] = [];
  crumbleK = 0; crumbleT = 0; crumbling: { x: number; t: number }[] = [];
  summonT = 2; atkT = 0; aim: { x: number; y: number } | null = null;
  colorT = 0; diveT = 0;
  coreIdx = 1; moveT = 0; from = { x: 0, y: 0 };
  hx = 0; hy = 0;
  constructor(x: number, y: number, area: AreaId, props: Record<string, any>) {
    super('B8', x, y, area, props, 36, 36);
    this.st = 'hover';
  }
  init(g: Game) {
    if (this.inited) return; this.inited = true;
    this.floorY = (this.props.floorY as number) ?? 26;
    this.pillars = (this.props.pillars as [number, number][]) ?? [[9, 10], [29, 30], [49, 50]];
    this.hx = this.cx; this.hy = this.cy;
    void g;
  }
  isPillar(tx: number) { return this.pillars.some(([a, b]) => tx >= a && tx <= b); }
  pillarCx(i: number) { const [a, b] = this.pillars[i]; return (a + b + 1) / 2 * TILE; }
  /** 棘からの戻し先: 叩かれた位置に最も近い柱の上 */
  safeSpot(g: Game, x: number) {
    this.init(g); // 導入 0.8 秒中（init 前）でも柱を持つ
    if (!this.pillars.length) return { x, y: this.floorY * TILE };
    let best = 0;
    for (let i = 1; i < this.pillars.length; i++) if (Math.abs(this.pillarCx(i) - x) < Math.abs(this.pillarCx(best) - x)) best = i;
    return { x: this.pillarCx(best), y: this.floorY * TILE };
  }
  hit(g: Game, dmg: number, fromX: number, down: boolean): boolean {
    if (this.introT > 0 || this.transT > 0) return false;
    const before = this.hp;
    const ok = Enemy.prototype.hit.call(this, g, dmg, fromX, down);
    if (ok && this.hp > 0) {
      const third = this.maxHp / 3;
      if (this.stage === 1 && this.hp <= third * 2 && before > third * 2) this.beginStage(g, 2);
      else if (this.stage === 2 && this.hp <= third && before > third) this.beginStage(g, 3);
    }
    return ok;
  }
  beginStage(g: Game, n: number) {
    this.stage = n; this.phase = n >= 2 ? 2 : 1; this.transT = 1.2; this.aim = null;
    g.shake(0.5); g.burst(this.cx, this.cy, '#ff3ad0', 30);
    g.tele.emit('bossPhase', { boss: 'B8', stage: n });
    // 召喚した色影は段階の切替で消える
    for (const e of g.enemies) if (e.kind === 'E8' && e.props.summoned) { e.dead = true; g.burst(e.cx, e.cy, '#ff3ad0', 8); }
    if (n === 2) {
      const r = g.room;
      for (let tx = 1; tx < r.tw - 1; tx++) {
        if (this.isPillar(tx)) continue;
        const c = Math.floor((tx - 1) / 4) % 2 === 0 ? 'r' : 'b';
        for (let k = 0; k < 2; k++) r.set(tx, this.floorY + k, c);
      }
      this.crumbling = [];
      g.pushOutOfSolid();
      this.colorT = 0; this.diveT = 0;
    }
  }
  /** 第 3 段階の床消し・気流（予告が終わった瞬間） */
  applyStage3(g: Game) {
    const r = g.room;
    for (let tx = 1; tx < r.tw - 1; tx++) if (!this.isPillar(tx)) for (let k = 0; k < 2; k++) r.set(tx, this.floorY + k, '.');
    const top = (this.props.windTop as number) ?? 6;
    for (const [a, b] of (this.props.winds as [number, number][]) ?? []) for (let tx = a; tx <= b; tx++) for (let ty = top; ty < r.th - 3; ty++) if (r.raw(tx, ty) === '.') r.set(tx, ty, 'w');
    this.coreIdx = 1; this.from = { x: this.b.x, y: this.b.y }; this.moveT = 0; this.setState('coreMove');
  }
  update(g: Game, dt: number) {
    this.init(g);
    const p = g.player, r = g.room;
    if (this.transT > 0) {
      this.transT -= dt;
      if (this.transT <= 0 && this.stage === 3) this.applyStage3(g);
      this.contact = 0;
      return;
    }
    // 崩れる列（第 1 段階）
    for (const c of this.crumbling) {
      c.t -= dt;
      if (c.t <= 0) { for (let k = 0; k < 2; k++) r.set(c.x, this.floorY + k, '.'); g.burst(c.x * TILE + 8, this.floorY * TILE + 8, '#5a1a50', 6); }
    }
    this.crumbling = this.crumbling.filter((c) => c.t > 0);
    if (this.stage <= 2) {
      // 色影の召喚（最大 2 体）
      this.summonT -= dt;
      // 床より下（棘の穴）へ落ちた召喚色影は消す（上限を埋めたまま残らない）
      for (const e of g.enemies) if (e.kind === 'E8' && e.props.summoned && !e.dead && e.b.y > (this.floorY + 1) * TILE) { e.dead = true; g.burst(e.cx, e.cy, '#ff3ad0', 8); }
      const shades = g.enemies.filter((e) => e.kind === 'E8' && !e.dead).length;
      if (this.summonT <= 0) {
        this.summonT = this.stage === 1 ? 5 : 7;
        if (shades < 2) {
          let tx = 0;
          for (let n = 0; n < 12; n++) { const c = 12 + Math.floor(Math.random() * (r.tw - 24)); if (Math.abs(c * TILE - p.cx) > 5 * TILE && !this.isPillar(c)) { tx = c; break; } }
          if (tx) {
            // 第 2 段階は足元の列の床と同じ色で召喚する（反対色の床を抜けて穴へ落ちない）
            const under = r.raw(tx, this.floorY);
            const col = this.stage === 2 && (under === 'r' || under === 'b') ? under : (Math.random() < 0.5 ? 'r' : 'b');
            g.enemies.push(makeEnemy('E8', tx, this.floorY - 1, this.props.area ?? 'A8', { color: col, summoned: true }));
            g.burst(tx * TILE + 8, (this.floorY - 1) * TILE, col === 'r' ? '#e04a3a' : '#3a5ae0', 12);
            g.tele.emit('shadeSummon', { boss: 'B8', color: col });
          }
        }
      }
    }
    if (this.stage === 1) {
      // 床を端から崩す
      this.crumbleT += dt;
      if (this.crumbleT >= 1.6 && this.crumbleK < this.pillars[0][0] - 1) {
        this.crumbleT = 0;
        const L = 1 + this.crumbleK, R = r.tw - 2 - this.crumbleK; this.crumbleK++;
        this.crumbling.push({ x: L, t: 0.6 }, { x: R, t: 0.6 });
      }
      // 本体: 中央の上空を左右に漂い、3 秒ごとに狙い撃ち（0.5 秒の予告）
      this.hx = r.pw / 2 + Math.sin(this.t * 0.45) * 14 * TILE; this.hy = ((this.props.hoverY1 as number) ?? 20) * TILE;
      this.shoot(g, dt, 3.0, 3);
      this.contact = 2;
    } else if (this.stage === 2) {
      // 部屋の色の切替（5 秒ごと、0.6 秒前から予告）
      this.colorT += dt;
      if (this.colorT >= 5) { this.colorT = 0; g.forceRoomColor(r.color === 'r' ? 'b' : 'r'); }
      // 本体: 高い所（杭から届く）を漂い、6.4 秒ごとに降りてくる（0.6 秒点滅で予告 → 2 秒低空に留まる＝床から跳んで斬れる）
      this.diveT += dt;
      if (this.diveT >= 6.4) this.diveT = 0;
      const low = this.diveT >= 4.4, warnDive = this.diveT >= 3.8 && !low;
      this.hx = r.pw / 2 + Math.sin(this.t * 0.6) * 16 * TILE;
      this.hy = (low ? ((this.props.hoverY1 as number) ?? 20) + 1 : (this.props.hoverY2 as number) ?? 16) * TILE;
      if (!low && !warnDive) this.shoot(g, dt, 2.6, 5);
      this.contact = 2;
    } else {
      // 第 3 段階: 核は柱の真上を渡り歩く（5 秒ごと、0.8 秒前から次の柱が光る）。8 方向の針（予告 0.5 秒）
      const coreY = ((this.props.coreY as number) ?? 12) * TILE;
      if (this.st === 'coreMove') {
        this.moveT += dt;
        const k = Math.min(1, this.moveT / 1.0);
        this.hx = this.from.x + this.b.w / 2 + (this.pillarCx(this.coreIdx) - this.from.x - this.b.w / 2) * k;
        this.hy = this.from.y + this.b.h / 2 + (coreY - this.from.y - this.b.h / 2) * k;
        if (k >= 1) this.setState('core');
      } else {
        this.hx = this.pillarCx(this.coreIdx); this.hy = coreY + Math.sin(this.t * 2) * 4;
        if (this.stT >= 5) {
          const opts = [0, 1, 2].filter((i) => i !== this.coreIdx);
          this.coreIdx = opts[Math.floor(Math.random() * opts.length)];
          this.from = { x: this.b.x, y: this.b.y }; this.moveT = 0; this.setState('coreMove');
        }
        this.atkT += dt;
        if (this.atkT >= 3.2) {
          this.atkT = 0;
          for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g.projs.push(new Proj(this.cx, this.cy, Math.cos(a) * 120, Math.sin(a) * 120, 4, 2, true, 4, 0, '#ff9ae8')); }
        }
      }
      this.contact = 0;
    }
    // 位置（なめらかに目標へ）
    const k = Math.min(1, dt * (this.stage === 3 ? 20 : this.stage === 2 ? 4 : 2.5));
    this.b.x += (this.hx - this.b.w / 2 - this.b.x) * k; this.b.y += (this.hy - this.b.h / 2 - this.b.y) * k;
    this.facing = p.cx > this.cx ? 1 : -1;
  }
  /** 狙い撃ち: 周期 per 秒、0.5 秒前にプレイヤーの位置を記憶して予告線、n 発の扇 */
  shoot(g: Game, dt: number, per: number, n: number) {
    const p = g.player;
    this.atkT += dt;
    if (!this.aim && this.atkT >= per - 0.5) this.aim = { x: p.cx, y: p.cy };
    if (this.aim && this.atkT >= per) {
      const a = Math.atan2(this.aim.y - this.cy, this.aim.x - this.cx);
      for (let i = 0; i < n; i++) { const da = (i - (n - 1) / 2) * 0.22; g.projs.push(new Proj(this.cx, this.cy, Math.cos(a + da) * 150, Math.sin(a + da) * 150, 4, 2, true, 4, 0, '#ff9ae8')); }
      this.atkT = 0; this.aim = null;
    }
  }
  drawBody(ctx: CanvasRenderingContext2D, g: Game) {
    const r = g.room; const T = TILE;
    const blink = Math.floor(this.t * 12) % 2 === 0;
    // 崩れる列の予告
    for (const c of this.crumbling) if (blink) { ctx.fillStyle = 'rgba(255,58,208,0.55)'; ctx.fillRect(c.x * T, this.floorY * T, T, 2 * T); }
    // 第 2 段階: 次に消える色の床が点滅
    if (this.stage === 2 && this.transT <= 0 && this.colorT >= 4.4 && blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let tx = 1; tx < r.tw - 1; tx++) if (r.raw(tx, this.floorY) === r.color) ctx.fillRect(tx * T, this.floorY * T, T, 2 * T);
    }
    // 第 3 段階の予告（床が消える）
    if (this.stage === 3 && this.transT > 0 && blink) {
      ctx.fillStyle = 'rgba(255,58,208,0.5)';
      for (let tx = 1; tx < r.tw - 1; tx++) if (!this.isPillar(tx) && r.raw(tx, this.floorY) !== '.') ctx.fillRect(tx * T, this.floorY * T, T, 2 * T);
    }
    // 第 3 段階: 次の柱が光る
    if (this.stage === 3 && this.st === 'core' && this.stT >= 4.2 && blink) {
      for (let i = 0; i < 3; i++) if (i !== this.coreIdx) { ctx.fillStyle = 'rgba(255,58,208,0.35)'; ctx.fillRect(this.pillars[i][0] * T, this.floorY * T - 4, 2 * T, 4); }
    }
    // 狙い撃ちの予告線
    if (this.aim) { ctx.strokeStyle = blink ? 'rgba(255,154,232,0.8)' : 'rgba(255,154,232,0.3)'; ctx.beginPath(); ctx.moveTo(this.cx, this.cy); ctx.lineTo(this.aim.x, this.aim.y); ctx.stroke(); }
    // 本体: ほどけた糸の塊（第 3 段階は核だけ）
    const { x, y, w, h } = this.b; const cx = x + w / 2, cy = y + h / 2;
    const n = this.stage === 3 ? 6 : 14;
    for (let i = 0; i < n; i++) {
      const a = this.t * (0.8 + i * 0.07) + i * 2.1, rr = (this.stage === 3 ? 14 : 22) + Math.sin(this.t * 2 + i) * 4;
      ctx.strokeStyle = i % 3 === 0 ? '#e04a3a' : i % 3 === 1 ? '#3a5ae0' : '#ff3ad0';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a * 1.3) * rr, cx + Math.cos(a + 1) * rr * 1.8, cy + Math.sin(a + 1) * rr * 1.6); ctx.stroke();
    }
    const flash = (this.transT > 0 || (this.stage === 2 && this.diveT >= 3.8 && this.diveT < 4.4)) && blink;
    ctx.fillStyle = flash ? '#ffffff' : this.stage === 2 ? (r.color === 'r' ? '#c03a70' : '#5a3ad0') : '#ff3ad0';
    ctx.beginPath(); ctx.arc(cx, cy, this.stage === 3 ? 12 : 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0a020a'; ctx.beginPath(); ctx.arc(cx, cy, this.stage === 3 ? 5 : 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }
}

export function makeBoss(id: string, x: number, y: number, area: AreaId, props: Record<string, any>): Boss | null {
  if (id === 'B1') return new Hamikajiri(x, y, area, props);
  if (id === 'B2') return new OriNamazu(x, y, area, props);
  if (id === 'B3') return new ShuttleWarden(x, y, area, props);
  if (id === 'B4') return new CocoonMother(x, y, area, props);
  if (id === 'B5') return new TwoColorTailor(x, y, area, props);
  if (id === 'B6') return new WindKite(x, y, area, props);
  if (id === 'B7') return new FrostHeron(x, y, area, props);
  if (id === 'B8') return new Unraveler(x, y, area, { ...props, area });
  return null;
}
