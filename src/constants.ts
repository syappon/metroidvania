// DESIGN §3.2 / §3.3 — 物理パラメータはすべてここに定数として持つ
export const TILE = 16;
export const SCREEN_TW = 30;
export const SCREEN_TH = 17;
export const VIEW_W = 480;
export const VIEW_H = 272;
export const SCALE = 2;
export const DT = 1 / 60;

export const PLAYER_W = 12;
export const PLAYER_H = 24;
/** 張り爪（A03）で張り付ける壁の最小の縦の長さ（タイル）。これ未満の箱・段には自動で張り付かない（PT R3 バグ3） */
export const CLING_MIN_RUN = 4;

export const PHYS = {
  gravity: 1800,
  maxFall: 600,
  run: 150,
  accelTime: 0.06,
  jump: 430,
  jumpCut: 0.4,
  doubleJump: 356,
  coyote: 0.10,
  buffer: 0.10,
  dashSpeed: 360,
  dashTime: 0.18,
  dashCooldown: 0.35,
  wallSlide: 60,
  wallJumpVx: 150,
  wallJumpVy: 390,
  wallJumpLock: 0.15,
  // 下突きの跳ね返り（CB-1 §3.5.2）: 頂点固定。基準 = max(敵の上端, 足元) から H 上、足元から最低 pogoMinRise
  pogoApex: 48,
  pogoApex2: 60,
  pogoMinRise: 24,
  pogoSafe: 0.10,
  pogoStopFrames: 3,
  upSlashW: 20,
  slam: 720,
  slamRadius: 24,
  slamDamage: 3,
  glideFall: 50,
  glideVx: 130,
  updraft: 120,
  hookRange: 7 * 16,
  hookSpeed: 420,
  hookFanHalf: 60, // 度
  skyJump: 831,
  skyCharge: 0.6,
  attackW: 24,
  attackW2: 36,
  attackH: 16,
  attackTime: 0.10,
  attackCd: 0.30,
  attackCd2: 0.22,
  baseAtk: 2,
  iframes: 1.0,
  iframes2: 1.5,
  knockVx: 180,
  knockVy: 200,
  swim: 100,
  waterSink: 80,
  waterDps: 1,
  healTime: 1.0,
  healTime2: 0.6,
  healCost: 30,
  throwHold: 0.5,
  throwRange: 10 * 16,
  throwCost: 5,
  throwSpeed: 420,
  hitEnergy: 3,
  hitEnergy2: 5,
  grainEnergy: 3,
  magnetRadius: 3 * 16,
  upExitBoost: 430,
  iceFriction: 0.2, // B7 の凍結床: 加減速が 0.2 倍（DESIGN §6.2 摩擦 0.2）
} as const;

export const START_STATS = { hp: 5, energy: 30, atk: 2 };
export const SAVE_KEY = 'tsumugi_save_v1';
