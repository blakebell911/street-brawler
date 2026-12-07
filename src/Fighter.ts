import Phaser from 'phaser';

// ─── Color helpers ────────────────────────────────────────────────────────────
function dk(c: number, t: number): number {
  const r = ((c >> 16) & 0xff) * (1 - t);
  const gv = ((c >> 8) & 0xff) * (1 - t);
  const b = (c & 0xff) * (1 - t);
  return (Math.round(r) << 16) | (Math.round(gv) << 8) | Math.round(b);
}
function lt(c: number, t: number): number {
  const r = Math.min(255, ((c >> 16) & 0xff) + 255 * t);
  const gv = Math.min(255, ((c >> 8) & 0xff) + 255 * t);
  const b = Math.min(255, (c & 0xff) + 255 * t);
  return (Math.round(r) << 16) | (Math.round(gv) << 8) | Math.round(b);
}
// CSS string helpers for Canvas2D
function css(c: number, a = 1): string {
  const r = (c >> 16) & 0xff;
  const g = (c >> 8) & 0xff;
  const b = c & 0xff;
  return a < 1 ? `rgba(${r},${g},${b},${a.toFixed(3)})` : `rgb(${r},${g},${b})`;
}
function cssDk(c: number, t: number, a = 1): string { return css(dk(c, t), a); }
function cssLt(c: number, t: number, a = 1): string { return css(lt(c, t), a); }

// ─── Constants ────────────────────────────────────────────────────────────────
export const GRAVITY = 1500;
export const GROUND_Y = 458;
export const WALK_SPEED = 210;
export const JUMP_VEL = -780;

const STAGE_LEFT = 55;
const STAGE_RIGHT = 905;

// ─── Types ────────────────────────────────────────────────────────────────────
export type FState =
  | 'idle' | 'walk'
  | 'jump' | 'crouch' | 'block'
  | 'jab' | 'cross' | 'kick' | 'uppercut'
  | 'hurt' | 'knockdown' | 'getup' | 'ko';

export type AttackType = 'jab' | 'cross' | 'kick' | 'uppercut';

// Joint position in fighter-local space: [forward, up]
// forward = in facing direction, up = positive upward
type JP = [number, number];

interface Pose {
  pelvis: JP; spine: JP; neck: JP; head: JP;
  bkShoulder: JP; bkElbow: JP; bkWrist: JP;   // back arm
  ftShoulder: JP; ftElbow: JP; ftWrist: JP;   // front arm
  bkHip: JP; bkKnee: JP; bkFoot: JP;          // back leg
  ftHip: JP; ftKnee: JP; ftFoot: JP;          // front leg
}

interface AttackDef {
  totalTime: number;   // seconds
  activeStart: number; // fraction
  activeEnd: number;
  damage: number;
  kbX: number; kbY: number;  // knockback
  hitY: number; hitH: number; // hitbox vertical range (local up coords)
  hitFwd: number;             // how far forward the hitbox is
}

// ─── Pose Definitions (facing right = forward is +x) ─────────────────────────
const IDLE: Pose = {
  pelvis:     [2,  58], spine:      [4,  95], neck:       [4, 118], head:      [4, 138],
  bkShoulder: [-14,112], bkElbow:   [-18, 80], bkWrist:   [-14, 58],
  ftShoulder: [18, 112], ftElbow:   [26,  88], ftWrist:   [20, 70],
  bkHip:      [-13, 58], bkKnee:    [-18, 25], bkFoot:    [-15, 2],
  ftHip:      [13,  58], ftKnee:    [20,  28], ftFoot:    [18, 2],
};

const WALK_A: Pose = {
  pelvis:     [2,  56], spine:      [3,  93], neck:       [3, 116], head:      [3, 136],
  bkShoulder: [-14,110], bkElbow:   [-22, 78], bkWrist:   [-26, 58],
  ftShoulder: [18, 110], ftElbow:   [30,  84], ftWrist:   [34, 68],
  bkHip:      [-13, 56], bkKnee:    [-10, 20], bkFoot:    [-4, 2],
  ftHip:      [13,  56], ftKnee:    [24,  22], ftFoot:    [28, 2],
};

const WALK_B: Pose = {
  pelvis:     [2,  56], spine:      [5,  93], neck:       [5, 116], head:      [5, 136],
  bkShoulder: [-14,110], bkElbow:   [-10, 80], bkWrist:   [-6, 62],
  ftShoulder: [18, 110], ftElbow:   [14,  86], ftWrist:   [10, 70],
  bkHip:      [-13, 56], bkKnee:    [-22, 22], bkFoot:    [-28, 2],
  ftHip:      [13,  56], ftKnee:    [8,  22],  ftFoot:    [2, 2],
};

const JAB_WIND: Pose = {
  pelvis:     [2,  58], spine:      [2,  95], neck:       [2, 118], head:      [2, 138],
  bkShoulder: [-14,112], bkElbow:   [-18, 80], bkWrist:   [-14, 58],
  ftShoulder: [14, 112], ftElbow:   [18,  96], ftWrist:   [14, 80],
  bkHip:      [-13, 58], bkKnee:    [-18, 25], bkFoot:    [-15, 2],
  ftHip:      [13,  58], ftKnee:    [20,  28], ftFoot:    [18, 2],
};

const JAB_EXTEND: Pose = {
  pelvis:     [4,  56], spine:      [8,  93], neck:       [8, 116], head:      [8, 136],
  bkShoulder: [-10,110], bkElbow:   [-14, 80], bkWrist:   [-12, 60],
  ftShoulder: [18, 112], ftElbow:   [38, 106], ftWrist:   [58, 100],
  bkHip:      [-13, 56], bkKnee:    [-18, 25], bkFoot:    [-15, 2],
  ftHip:      [13,  56], ftKnee:    [20,  28], ftFoot:    [18, 2],
};

const CROSS_WIND: Pose = {
  pelvis:     [-2, 58], spine:      [-4, 95], neck:       [-4, 118], head:      [-4, 138],
  bkShoulder: [-16,112], bkElbow:   [-22, 82], bkWrist:   [-18, 62],
  ftShoulder: [20, 112], ftElbow:   [28,  90], ftWrist:   [24, 74],
  bkHip:      [-13, 58], bkKnee:    [-18, 25], bkFoot:    [-15, 2],
  ftHip:      [13,  58], ftKnee:    [20,  28], ftFoot:    [18, 2],
};

const CROSS_EXTEND: Pose = {
  pelvis:     [6,  56], spine:      [12, 93], neck:       [12, 116], head:      [12, 136],
  bkShoulder: [-10,110], bkElbow:   [8,  100], bkWrist:   [50, 100],
  ftShoulder: [22, 110], ftElbow:   [10,  94], ftWrist:   [6,  78],
  bkHip:      [-13, 56], bkKnee:    [-18, 25], bkFoot:    [-15, 2],
  ftHip:      [13,  56], ftKnee:    [20,  28], ftFoot:    [18, 2],
};

const KICK_CHAMBER: Pose = {
  pelvis:     [0,  60], spine:      [4,  97], neck:       [4, 120], head:      [4, 140],
  bkShoulder: [-14,114], bkElbow:   [-20, 82], bkWrist:   [-16, 60],
  ftShoulder: [18, 114], ftElbow:   [26,  90], ftWrist:   [22, 72],
  bkHip:      [-13, 60], bkKnee:    [-18, 26], bkFoot:    [-15, 2],
  ftHip:      [13,  60], ftKnee:    [24,  36], ftFoot:    [22, 52],
};

const KICK_EXTEND: Pose = {
  pelvis:     [4,  58], spine:      [8,  95], neck:       [8, 118], head:      [8, 138],
  bkShoulder: [-10,112], bkElbow:   [-8,  80], bkWrist:   [-22, 62],
  ftShoulder: [20, 112], ftElbow:   [18,  90], ftWrist:   [4,  72],
  bkHip:      [-13, 58], bkKnee:    [-18, 26], bkFoot:    [-15, 2],
  ftHip:      [13,  58], ftKnee:    [40,  62], ftFoot:    [64, 70],
};

const UPPERCUT_CROUCH: Pose = {
  pelvis:     [2,  40], spine:      [4,  70], neck:       [4,  88], head:      [4, 106],
  bkShoulder: [-14, 84], bkElbow:   [-18, 56], bkWrist:   [-14, 36],
  ftShoulder: [16,  84], ftElbow:   [20,  58], ftWrist:   [16, 38],
  bkHip:      [-13, 40], bkKnee:    [-20, 14], bkFoot:    [-15, 2],
  ftHip:      [13,  40], ftKnee:    [22,  14], ftFoot:    [18, 2],
};

const UPPERCUT_SWING: Pose = {
  pelvis:     [4,  55], spine:      [8,  92], neck:       [8, 115], head:      [8, 135],
  bkShoulder: [-12,109], bkElbow:   [-16, 78], bkWrist:   [-14, 56],
  ftShoulder: [18, 109], ftElbow:   [14, 126], ftWrist:   [10, 148],
  bkHip:      [-13, 55], bkKnee:    [-18, 24], bkFoot:    [-15, 2],
  ftHip:      [13,  55], ftKnee:    [20,  26], ftFoot:    [18, 2],
};

const BLOCK_POSE: Pose = {
  pelvis:     [0,  52], spine:      [2,  86], neck:       [2, 108], head:      [2, 126],
  bkShoulder: [-12,104], bkElbow:   [-6, 118], bkWrist:   [4, 126],
  ftShoulder: [14, 104], ftElbow:   [8,  118], ftWrist:   [0, 126],
  bkHip:      [-13, 52], bkKnee:    [-18, 22], bkFoot:    [-15, 2],
  ftHip:      [13,  52], ftKnee:    [20,  24], ftFoot:    [18, 2],
};

const JUMP_POSE: Pose = {
  pelvis:     [2,  50], spine:      [4,  82], neck:       [4, 102], head:      [4, 122],
  bkShoulder: [-16,100], bkElbow:   [-22, 72], bkWrist:   [-18, 52],
  ftShoulder: [20, 100], ftElbow:   [28,  72], ftWrist:   [24, 52],
  bkHip:      [-13, 50], bkKnee:    [-26, 24], bkFoot:    [-20, 40],
  ftHip:      [13,  50], ftKnee:    [26,  24], ftFoot:    [20, 40],
};

const HURT_POSE: Pose = {
  pelvis:     [-2, 56], spine:      [-6, 92], neck:       [-6, 114], head:      [-6, 133],
  bkShoulder: [-16,110], bkElbow:   [-24, 80], bkWrist:   [-22, 60],
  ftShoulder: [14, 110], ftElbow:   [6,   88], ftWrist:   [2,  68],
  bkHip:      [-13, 56], bkKnee:    [-20, 24], bkFoot:    [-16, 2],
  ftHip:      [13,  56], ftKnee:    [18,  28], ftFoot:    [16, 2],
};

const KO_POSE: Pose = {
  pelvis:     [4,  16], spine:      [20,  8], neck:       [34,  6], head:      [48, 10],
  bkShoulder: [6,  20], bkElbow:   [2,   4], bkWrist:   [4,   2],
  ftShoulder: [16, 18], ftElbow:   [30,  8], ftWrist:   [40,  4],
  bkHip:      [-6, 12], bkKnee:    [12,  8], bkFoot:    [20,  4],
  ftHip:      [10, 14], ftKnee:    [28, 10], ftFoot:    [42,  6],
};

// ─── Lerp helpers ─────────────────────────────────────────────────────────────
function lerpJP(a: JP, b: JP, t: number): JP {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const l = lerpJP;
  return {
    pelvis:     l(a.pelvis, b.pelvis, t),
    spine:      l(a.spine, b.spine, t),
    neck:       l(a.neck, b.neck, t),
    head:       l(a.head, b.head, t),
    bkShoulder: l(a.bkShoulder, b.bkShoulder, t),
    bkElbow:    l(a.bkElbow, b.bkElbow, t),
    bkWrist:    l(a.bkWrist, b.bkWrist, t),
    ftShoulder: l(a.ftShoulder, b.ftShoulder, t),
    ftElbow:    l(a.ftElbow, b.ftElbow, t),
    ftWrist:    l(a.ftWrist, b.ftWrist, t),
    bkHip:      l(a.bkHip, b.bkHip, t),
    bkKnee:     l(a.bkKnee, b.bkKnee, t),
    bkFoot:     l(a.bkFoot, b.bkFoot, t),
    ftHip:      l(a.ftHip, b.ftHip, t),
    ftKnee:     l(a.ftKnee, b.ftKnee, t),
    ftFoot:     l(a.ftFoot, b.ftFoot, t),
  };
}

function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }
function easeIn(t: number): number { return t * t; }

// ─── Attack definitions ───────────────────────────────────────────────────────
const ATTACKS: Record<AttackType, AttackDef> = {
  jab:      { totalTime: 0.38, activeStart: 0.30, activeEnd: 0.58, damage: 6,  kbX: 120, kbY:  0,   hitY: 90, hitH: 40, hitFwd: 55 },
  cross:    { totalTime: 0.55, activeStart: 0.30, activeEnd: 0.55, damage: 11, kbX: 200, kbY: -80,  hitY: 90, hitH: 40, hitFwd: 55 },
  kick:     { totalTime: 0.65, activeStart: 0.32, activeEnd: 0.58, damage: 14, kbX: 280, kbY: -60,  hitY: 50, hitH: 50, hitFwd: 65 },
  uppercut: { totalTime: 0.70, activeStart: 0.28, activeEnd: 0.52, damage: 18, kbX: 100, kbY: -550, hitY: 100,hitH: 60, hitFwd: 30 },
};

// ─── Fighter class ────────────────────────────────────────────────────────────
export class Fighter {
  scene: Phaser.Scene;
  sprite!: Phaser.GameObjects.Image;
  private canvasTex!: Phaser.Textures.CanvasTexture;
  private ctx!: CanvasRenderingContext2D;

  // Canvas dimensions
  private readonly CW = 220;
  private readonly CH = 256;
  private readonly FOOT_X = 110;  // foot center x in canvas
  private readonly FOOT_Y = 248;  // foot y in canvas

  x: number;
  y: number;
  vx = 0;
  vy = 0;

  facing: 1 | -1 = 1;
  isAI = false;
  playerNum: 1 | 2;

  state: FState = 'idle';
  attackType: AttackType | null = null;
  stateTimer = 0;
  stateDuration = 0;

  hp = 100;
  maxHp = 100;
  onGround = true;
  hitLanded = false;
  invincibleTimer = 0;

  // AI
  aiDecideTimer = 0;
  aiAction: 'idle' | 'approach' | 'retreat' | 'attack' | 'block' = 'approach';
  aiAttackType: AttackType = 'jab';

  // Colors (hex)
  skinColor: number;
  hairColor: number;
  topColor: number;
  pantColor: number;
  beltColor: number;

  // Walk cycle
  walkPhase = 0;
  bobTime = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, playerNum: 1 | 2) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.playerNum = playerNum;

    if (playerNum === 1) {
      this.skinColor  = 0xC47B3A;
      this.hairColor  = 0x1a0800;
      this.topColor   = 0x1a3acc;
      this.pantColor  = 0x111a2a;
      this.beltColor  = 0xdd2222;
    } else {
      this.skinColor  = 0xE8C4A0;
      this.hairColor  = 0x3d2010;
      this.topColor   = 0xcc2211;
      this.pantColor  = 0x1a1a1a;
      this.beltColor  = 0x222222;
    }

    const key = `fighter_canvas_${playerNum}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.canvasTex = scene.textures.createCanvas(key, this.CW, this.CH)!;
    this.ctx = this.canvasTex.context;
    this.sprite = scene.add.image(x, y, key).setOrigin(0.5, 1).setDepth(5);
  }

  // ── Public commands ──────────────────────────────────────────────────────────
  walk(dir: number) {
    if (this.isAttacking() || this.state === 'hurt' || this.state === 'ko' || this.state === 'knockdown') return;
    if (this.state !== 'jump') {
      this.state = 'walk';
      this.vx = dir * WALK_SPEED;
    } else {
      this.vx = dir * WALK_SPEED * 0.7;
    }
  }

  stopWalk() {
    if (this.state === 'walk') {
      this.state = 'idle';
      this.vx *= 0.3;
    }
  }

  doJump() {
    if (!this.onGround || this.isAttacking() || this.state === 'hurt') return;
    this.vy = JUMP_VEL;
    this.vx = this.vx * 0.8;
    this.state = 'jump';
    this.onGround = false;
  }

  doBlock() {
    if (this.isAttacking() || this.state === 'hurt' || this.state === 'ko' || this.state === 'knockdown') return;
    this.state = 'block';
    this.vx *= 0.5;
  }

  doAttack(type: AttackType) {
    if (!this.canAttack()) return;
    this.state = type as unknown as FState;
    this.attackType = type;
    this.stateTimer = 0;
    this.stateDuration = ATTACKS[type].totalTime;
    this.hitLanded = false;
    this.vx *= 0.4;
  }

  takeHit(dmg: number, kbX: number, kbY: number) {
    if (this.state === 'ko' || this.state === 'knockdown') return;
    if (this.invincibleTimer > 0) return;
    if (this.state === 'block') {
      this.hp = Math.max(0, this.hp - Math.ceil(dmg * 0.2));
      this.vx = -this.facing * kbX * 0.15;
      return;
    }
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      this.state = 'knockdown';
      this.stateTimer = 0;
      this.stateDuration = 2.5;
      this.vx = -this.facing * kbX * 0.8;
      this.vy = kbY;
      return;
    }
    this.state = 'hurt';
    this.stateTimer = 0;
    this.stateDuration = 0.32;
    this.invincibleTimer = 0.55;
    this.vx = -this.facing * kbX * 0.5;
    this.vy = kbY * 0.5;
  }

  // ── State queries ────────────────────────────────────────────────────────────
  isAttacking(): boolean {
    return this.state === 'jab' || this.state === 'cross' || this.state === 'kick' || this.state === 'uppercut';
  }

  canAttack(): boolean {
    return this.onGround &&
      this.state !== 'hurt' && this.state !== 'ko' &&
      this.state !== 'knockdown' && this.state !== 'getup';
  }

  getHitbox(): { x: number; y: number; w: number; h: number } | null {
    if (!this.attackType || !this.isAttacking()) return null;
    const atk = ATTACKS[this.attackType];
    const frac = this.stateTimer / this.stateDuration;
    if (frac < atk.activeStart || frac > atk.activeEnd) return null;
    const fw = this.facing;
    const hx = this.x + fw * atk.hitFwd;
    const hy = this.y - atk.hitY - atk.hitH;
    return { x: hx - 20, y: hy, w: 40, h: atk.hitH };
  }

  // ── Update ───────────────────────────────────────────────────────────────────
  update(dt: number, opponent: Fighter) {
    this.bobTime += dt;
    if (this.state === 'walk') this.walkPhase += dt * 6;
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;

    if (!this.onGround) {
      this.vy += GRAVITY * dt;
    } else {
      this.vx *= 0.82;
      if (Math.abs(this.vx) < 2) this.vx = 0;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.y >= GROUND_Y) {
      this.y = GROUND_Y;
      if (this.vy > 0) this.vy = 0;
      if (!this.onGround) {
        this.onGround = true;
        if (this.state === 'jump') this.state = 'idle';
        if (this.state === 'knockdown') {
          this.stateTimer = 0;
          this.stateDuration = 1.6;
        }
      }
    } else {
      this.onGround = false;
    }

    this.x = Phaser.Math.Clamp(this.x, STAGE_LEFT + 18, STAGE_RIGHT - 18);

    if (this.stateDuration > 0) {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.finishState(opponent);
      }
    }

    if (this.isAttacking() && !this.hitLanded) {
      const hb = this.getHitbox();
      if (hb) {
        const ox = opponent.x;
        const oy = opponent.y;
        const atk = ATTACKS[this.attackType!];
        const inX = ox > hb.x && ox < hb.x + hb.w;
        const inY = oy - atk.hitY - atk.hitH < oy && oy > hb.y;
        const dist = Math.abs(ox - this.x);
        if (dist < atk.hitFwd + 30 && dist > 15) {
          const oTop = opponent.y - 160;
          const hTop = this.y - atk.hitY - atk.hitH;
          const hBot = this.y - atk.hitY;
          if (oTop < hBot && opponent.y > hTop) {
            opponent.takeHit(atk.damage, atk.kbX, atk.kbY);
            this.hitLanded = true;
            this.scene.cameras.main.shake(60, 0.006);
          }
        }
        void inX; void inY;
      }
    }
  }

  private finishState(_opponent: Fighter) {
    this.stateTimer = 0;
    this.stateDuration = 0;
    switch (this.state) {
      case 'hurt':
        this.state = 'idle'; break;
      case 'knockdown':
        this.state = 'getup';
        this.stateTimer = 0;
        this.stateDuration = 0.8;
        break;
      case 'getup':
        this.state = 'idle'; break;
      case 'jab': case 'cross': case 'kick': case 'uppercut':
        this.attackType = null;
        this.state = 'idle'; break;
    }
  }

  // ── AI ───────────────────────────────────────────────────────────────────────
  updateAI(dt: number, player: Fighter) {
    if (this.state === 'ko' || this.state === 'knockdown' || this.state === 'getup' || this.state === 'hurt') return;

    this.aiDecideTimer -= dt;
    if (this.aiDecideTimer > 0) {
      this.executeAIAction(dt, player);
      return;
    }

    const dist = Math.abs(this.x - player.x);
    const r = Math.random();

    if (dist < 85) {
      if (r < 0.20) {
        this.aiAction = 'block';
        this.aiDecideTimer = 0.4 + Math.random() * 0.3;
      } else if (r < 0.55) {
        this.aiAction = 'attack';
        this.aiAttackType = r < 0.35 ? 'jab' : 'cross';
        this.aiDecideTimer = 0.5 + Math.random() * 0.3;
      } else {
        this.aiAction = 'retreat';
        this.aiDecideTimer = 0.35 + Math.random() * 0.25;
      }
    } else if (dist < 300) {
      if (r < 0.75) {
        this.aiAction = 'approach';
        this.aiDecideTimer = 0.25 + Math.random() * 0.2;
      } else {
        this.aiAction = 'idle';
        this.aiDecideTimer = 0.3;
      }
    } else {
      this.aiAction = 'approach';
      this.aiDecideTimer = 0.3;
    }

    this.executeAIAction(dt, player);
  }

  private executeAIAction(dt: number, player: Fighter) {
    void dt;
    if (this.isAttacking() || this.state === 'hurt') return;

    switch (this.aiAction) {
      case 'approach':
        this.walk(this.facing);
        break;
      case 'retreat':
        this.walk(-this.facing);
        break;
      case 'block':
        this.doBlock();
        break;
      case 'attack': {
        const dist = Math.abs(this.x - player.x);
        if (dist < 130 && this.canAttack()) {
          this.doAttack(this.aiAttackType);
        } else if (dist >= 130) {
          this.walk(this.facing);
        }
        break;
      }
      case 'idle':
        this.stopWalk();
        break;
    }
  }

  // ── Draw ─────────────────────────────────────────────────────────────────────
  draw() {
    const ctx = this.ctx;
    const pose = this.computePose();
    ctx.clearRect(0, 0, this.CW, this.CH);

    // Convert pose joint [forward, up] to canvas px (always drawn facing right)
    const jc = (jp: JP) => ({ x: this.FOOT_X + jp[0], y: this.FOOT_Y - jp[1] });

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(this.FOOT_X, this.FOOT_Y + 5, 38, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const bkH  = jc(pose.bkHip),   ftH  = jc(pose.ftHip);
    const bkK  = jc(pose.bkKnee),  ftK  = jc(pose.ftKnee);
    const bkF  = jc(pose.bkFoot),  ftF  = jc(pose.ftFoot);
    const bkS  = jc(pose.bkShoulder), ftS = jc(pose.ftShoulder);
    const bkE  = jc(pose.bkElbow), ftE  = jc(pose.ftElbow);
    const bkW  = jc(pose.bkWrist), ftW  = jc(pose.ftWrist);
    const pel  = jc(pose.pelvis),  spn  = jc(pose.spine);
    const nck  = jc(pose.neck),    hd   = jc(pose.head);

    const sk = this.skinColor;
    const pc = this.pantColor;
    const tc = this.topColor;

    // ─ Back leg ─
    this.capsule(ctx, bkH, bkK, 13, pc, 0.75);
    this.capsule(ctx, bkK, bkF, 10, pc, 0.72);
    this.drawShoe(ctx, bkF, 0.72);

    // ─ Back arm ─
    this.capsule(ctx, bkS, bkE, 9, tc, 0.80);
    this.capsule(ctx, bkE, bkW, 7, sk, 0.80);
    this.drawFist(ctx, bkW, sk, 0.80);

    // ─ Torso ─
    this.drawTorso(ctx, bkS, ftS, bkH, ftH, pel, spn);

    // ─ Front leg ─
    this.capsule(ctx, ftH, ftK, 14, pc, 1.0);
    this.capsule(ctx, ftK, ftF, 11, pc, 1.0);
    this.drawShoe(ctx, ftF, 1.0);

    // ─ Front arm ─
    this.capsule(ctx, ftS, ftE, 10, tc, 1.0);
    this.capsule(ctx, ftE, ftW, 8, sk, 1.0);
    this.drawFist(ctx, ftW, sk, 1.0);

    // ─ Head ─
    this.drawNeck(ctx, nck, hd);
    this.drawHead(ctx, hd);

    // Hit flash
    if (this.state === 'hurt') {
      const pulse = (Math.sin(this.stateTimer * 14) + 1) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.20 * pulse;
      ctx.fillStyle = 'rgb(255,40,0)';
      ctx.beginPath();
      ctx.ellipse(this.FOOT_X, this.FOOT_Y - 80, 86, 86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.invincibleTimer > 0 && this.state !== 'hurt') {
      const sh = Math.sin(this.invincibleTimer * 25) * 0.5 + 0.5;
      ctx.save();
      ctx.globalAlpha = 0.13 * sh;
      ctx.fillStyle = 'white';
      ctx.beginPath();
      ctx.ellipse(this.FOOT_X, this.FOOT_Y - 80, 82, 82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.sprite.setPosition(this.x, this.y);
    this.sprite.setFlipX(this.facing === -1);
    this.canvasTex.refresh();
  }

  // ── Rendering helpers (Canvas2D) ──────────────────────────────────────────────

  /**
   * Gradient-filled capsule limb — the workhorse of realistic body rendering.
   * Light comes from upper-left; highlight/shadow computed from limb orientation.
   */
  private capsule(
    ctx: CanvasRenderingContext2D,
    a: { x: number; y: number },
    b: { x: number; y: number },
    r: number,
    color: number,
    alpha: number
  ) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;

    // Normal perpendicular to limb
    const nx = -dy / len, ny = dx / len;

    // Determine which side is lit (light from upper-left: direction ~(-0.6, -0.8))
    const lit = (-0.6 * nx + -0.8 * ny) > 0;
    const hnx = lit ? nx : -nx;
    const hny = lit ? ny : -ny;

    const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    const grad = ctx.createLinearGradient(
      midX + hnx * r * 1.1, midY + hny * r * 1.1,
      midX - hnx * r * 1.1, midY - hny * r * 1.1
    );
    grad.addColorStop(0,    cssLt(color, 0.28));
    grad.addColorStop(0.35, cssLt(color, 0.10));
    grad.addColorStop(0.6,  css(color));
    grad.addColorStop(1,    cssDk(color, 0.38));

    const angle = Math.atan2(ny, nx);
    ctx.save();
    ctx.globalAlpha = alpha;

    // Outline (slightly wider capsule)
    ctx.beginPath();
    ctx.moveTo(a.x + nx * (r + 1.5), a.y + ny * (r + 1.5));
    ctx.lineTo(b.x + nx * (r + 1.5), b.y + ny * (r + 1.5));
    ctx.arc(b.x, b.y, r + 1.5, angle, angle + Math.PI, false);
    ctx.lineTo(a.x - nx * (r + 1.5), a.y - ny * (r + 1.5));
    ctx.arc(a.x, a.y, r + 1.5, angle + Math.PI, angle + Math.PI * 2, false);
    ctx.closePath();
    ctx.fillStyle = cssDk(color, 0.48);
    ctx.fill();

    // Gradient filled capsule
    ctx.beginPath();
    ctx.moveTo(a.x + nx * r, a.y + ny * r);
    ctx.lineTo(b.x + nx * r, b.y + ny * r);
    ctx.arc(b.x, b.y, r, angle, angle + Math.PI, false);
    ctx.lineTo(a.x - nx * r, a.y - ny * r);
    ctx.arc(a.x, a.y, r, angle + Math.PI, angle + Math.PI * 2, false);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Specular shine strip
    const shW = r * 0.28;
    const grad2 = ctx.createLinearGradient(
      midX + hnx * (r - shW * 0.5), midY + hny * (r - shW * 0.5),
      midX + hnx * (r - shW * 2.5), midY + hny * (r - shW * 2.5)
    );
    grad2.addColorStop(0, cssLt(color, 0.5, 0.55));
    grad2.addColorStop(1, cssLt(color, 0.2, 0));
    ctx.beginPath();
    ctx.moveTo(a.x + hnx * (r - shW * 0.5), a.y + hny * (r - shW * 0.5));
    ctx.lineTo(b.x + hnx * (r - shW * 0.5), b.y + hny * (r - shW * 0.5));
    ctx.lineTo(b.x + hnx * (r - shW * 2.5), b.y + hny * (r - shW * 2.5));
    ctx.lineTo(a.x + hnx * (r - shW * 2.5), a.y + hny * (r - shW * 2.5));
    ctx.closePath();
    ctx.fillStyle = grad2;
    ctx.fill();

    ctx.restore();
  }

  private drawShoe(ctx: CanvasRenderingContext2D, pos: { x: number; y: number }, alpha: number) {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Rubber sole
    ctx.beginPath();
    ctx.ellipse(pos.x + 10, pos.y + 6, 20, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#111';
    ctx.fill();

    // Sole edge highlight
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pos.x - 8, pos.y + 5);
    ctx.lineTo(pos.x + 24, pos.y + 5);
    ctx.stroke();

    // Upper shoe
    const shoeGrad = ctx.createRadialGradient(pos.x + 8, pos.y - 1, 2, pos.x + 10, pos.y + 1, 18);
    shoeGrad.addColorStop(0, '#4a4a4a');
    shoeGrad.addColorStop(1, '#1a1a1a');
    ctx.beginPath();
    ctx.ellipse(pos.x + 8, pos.y, 19, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = shoeGrad;
    ctx.fill();

    // Toe box highlight
    ctx.fillStyle = 'rgba(80,80,80,0.6)';
    ctx.beginPath();
    ctx.ellipse(pos.x + 16, pos.y - 2, 9, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Lace area
    ctx.fillStyle = 'rgba(140,140,140,0.35)';
    ctx.fillRect(pos.x + 1, pos.y - 4, 11, 4);

    ctx.restore();
  }

  private drawFist(
    ctx: CanvasRenderingContext2D,
    pos: { x: number; y: number },
    skinColor: number,
    alpha: number
  ) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const sk = skinColor;

    // Fist outline
    ctx.beginPath();
    const rr = 4;
    ctx.roundRect(pos.x - 9, pos.y - 8, 18, 16, rr);
    ctx.fillStyle = cssDk(sk, 0.42);
    ctx.fill();

    // Gradient fill for 3D roundness
    const fg = ctx.createLinearGradient(pos.x - 8, pos.y - 7, pos.x + 8, pos.y + 7);
    fg.addColorStop(0, cssLt(sk, 0.3));
    fg.addColorStop(0.4, css(sk));
    fg.addColorStop(1, cssDk(sk, 0.3));
    ctx.beginPath();
    ctx.roundRect(pos.x - 8, pos.y - 7, 16, 14, rr - 1);
    ctx.fillStyle = fg;
    ctx.fill();

    // Knuckle highlights
    ctx.strokeStyle = cssDk(sk, 0.25);
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(pos.x - 4 + i * 5, pos.y - 4);
      ctx.lineTo(pos.x - 4 + i * 5, pos.y + 4);
      ctx.stroke();
    }

    // Thumb
    ctx.beginPath();
    ctx.ellipse(pos.x - 9, pos.y - 2, 5, 4, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = css(sk);
    ctx.fill();

    ctx.restore();
  }

  private drawTorso(
    ctx: CanvasRenderingContext2D,
    bkS: { x: number; y: number }, ftS: { x: number; y: number },
    bkH: { x: number; y: number }, ftH: { x: number; y: number },
    pel: { x: number; y: number }, spn: { x: number; y: number }
  ) {
    const tc = this.topColor;
    const bc = this.beltColor;
    ctx.save();

    // Main torso shape with gradient
    const torsoGrad = ctx.createLinearGradient(bkS.x, bkS.y, ftS.x, ftS.y);
    torsoGrad.addColorStop(0,   cssDk(tc, 0.22));  // back in shadow
    torsoGrad.addColorStop(0.5, css(tc));
    torsoGrad.addColorStop(1,   cssLt(tc, 0.15));  // front edge lit

    ctx.beginPath();
    ctx.moveTo(bkS.x - 2, bkS.y);
    ctx.quadraticCurveTo(
      (bkS.x + ftS.x) / 2, bkS.y - 3,
      ftS.x + 2, ftS.y
    );
    ctx.lineTo(ftH.x + 2, ftH.y);
    ctx.quadraticCurveTo(
      (bkH.x + ftH.x) / 2, ftH.y + 2,
      bkH.x - 2, bkH.y
    );
    ctx.closePath();
    ctx.fillStyle = torsoGrad;
    ctx.fill();
    ctx.strokeStyle = cssDk(tc, 0.35);
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Clothing fold shadows (give fabric depth)
    ctx.beginPath();
    ctx.moveTo(bkS.x, bkS.y);
    ctx.quadraticCurveTo(spn.x - 6, spn.y, bkH.x, bkH.y);
    ctx.strokeStyle = cssDk(tc, 0.28);
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // V-neck collar
    const neckX = (bkS.x + ftS.x) / 2 + (ftS.x - bkS.x) * 0.1;
    ctx.beginPath();
    ctx.moveTo(bkS.x + (ftS.x - bkS.x) * 0.28, bkS.y + (ftS.y - bkS.y) * 0.28);
    ctx.lineTo(spn.x, spn.y + 6);
    ctx.lineTo(ftS.x + (bkS.x - ftS.x) * 0.28, ftS.y + (bkS.y - ftS.y) * 0.28);
    ctx.strokeStyle = cssDk(tc, 0.50);
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    void neckX;

    // Belt
    const beltY = pel.y - 2;
    const beltH = 8;
    const beltX1 = bkH.x - 1, beltW = ftH.x - bkH.x + 2;

    // Belt shadow
    ctx.fillStyle = cssDk(bc, 0.15);
    ctx.fillRect(beltX1 - 1, beltY - beltH / 2 - 1, beltW + 2, beltH + 2);

    // Belt body
    const beltGrad = ctx.createLinearGradient(beltX1, beltY - beltH / 2, beltX1, beltY + beltH / 2);
    beltGrad.addColorStop(0, cssLt(bc, 0.12));
    beltGrad.addColorStop(0.5, css(bc));
    beltGrad.addColorStop(1, cssDk(bc, 0.22));
    ctx.fillStyle = beltGrad;
    ctx.fillRect(beltX1, beltY - beltH / 2, beltW, beltH);

    // Belt buckle
    const buckX = (bkH.x + ftH.x) / 2;
    ctx.fillStyle = '#c8a020';
    ctx.fillRect(buckX - 6, beltY - 5, 12, 9);
    const buckGrad = ctx.createLinearGradient(buckX - 6, beltY - 5, buckX + 6, beltY + 4);
    buckGrad.addColorStop(0, '#f0d050');
    buckGrad.addColorStop(1, '#8a6010');
    ctx.fillStyle = buckGrad;
    ctx.fillRect(buckX - 5, beltY - 4, 10, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(buckX - 2, beltY - 2, 4, 3);

    ctx.restore();
  }

  private drawNeck(
    ctx: CanvasRenderingContext2D,
    nck: { x: number; y: number },
    hd: { x: number; y: number }
  ) {
    const sk = this.skinColor;
    const neckGrad = ctx.createLinearGradient(nck.x - 6, nck.y, nck.x + 6, nck.y);
    neckGrad.addColorStop(0,   cssDk(sk, 0.28));
    neckGrad.addColorStop(0.4, css(sk));
    neckGrad.addColorStop(1,   cssDk(sk, 0.18));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(nck.x - 7, nck.y);
    ctx.lineTo(hd.x + 4 - 7, hd.y + 18);
    ctx.lineTo(hd.x + 4 + 7, hd.y + 18);
    ctx.lineTo(nck.x + 7, nck.y);
    ctx.closePath();
    ctx.fillStyle = neckGrad;
    ctx.fill();
    ctx.restore();
  }

  private drawHead(ctx: CanvasRenderingContext2D, hd: { x: number; y: number }) {
    const sk = this.skinColor;
    const hr = this.hairColor;
    const hx = hd.x, hy = hd.y;

    ctx.save();

    // ─ Head skull shape (slightly oval, taller than wide) ─
    const headGrad = ctx.createRadialGradient(hx - 4, hy - 6, 4, hx, hy, 22);
    headGrad.addColorStop(0,   cssLt(sk, 0.30));
    headGrad.addColorStop(0.35, cssLt(sk, 0.12));
    headGrad.addColorStop(0.7,  css(sk));
    headGrad.addColorStop(1,   cssDk(sk, 0.30));

    // Shadow under chin / jaw
    ctx.beginPath();
    ctx.ellipse(hx + 1, hy + 2, 21, 23, 0, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.30);
    ctx.fill();

    // Main face oval
    ctx.beginPath();
    ctx.ellipse(hx, hy, 20, 22, 0, 0, Math.PI * 2);
    ctx.fillStyle = headGrad;
    ctx.fill();

    // Cheekbone highlight
    ctx.beginPath();
    ctx.ellipse(hx + 8, hy + 4, 9, 7, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = cssLt(sk, 0.12, 0.40);
    ctx.fill();

    // Temporal shadow (side of head near ear)
    ctx.beginPath();
    ctx.ellipse(hx - 14, hy - 2, 7, 12, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.20, 0.50);
    ctx.fill();

    // ─ Hair ─
    // Main hair mass on top/back
    ctx.beginPath();
    ctx.ellipse(hx - 3, hy - 14, 18, 13, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = css(hr);
    ctx.fill();

    // Side hair
    ctx.beginPath();
    ctx.ellipse(hx - 16, hy - 3, 8, 17, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = css(hr);
    ctx.fill();

    // Hairline fringe
    ctx.beginPath();
    ctx.ellipse(hx + 6, hy - 16, 13, 8, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = css(hr);
    ctx.fill();

    // Hair highlights (gloss strands)
    const hl1 = ctx.createLinearGradient(hx - 8, hy - 20, hx - 2, hy - 10);
    hl1.addColorStop(0, cssLt(hr, 0.45, 0.7));
    hl1.addColorStop(1, cssLt(hr, 0.10, 0));
    ctx.beginPath();
    ctx.ellipse(hx - 5, hy - 15, 7, 4, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = hl1;
    ctx.fill();

    // Fine hair strands (drawn as thin bezier lines)
    ctx.strokeStyle = cssLt(hr, 0.18, 0.5);
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 6; i++) {
      const sx = hx - 12 + i * 4;
      ctx.beginPath();
      ctx.moveTo(sx, hy - 20);
      ctx.bezierCurveTo(sx + 2, hy - 14, sx + 4, hy - 10, sx + 3, hy - 6);
      ctx.stroke();
    }
    ctx.strokeStyle = cssDk(hr, 0.05, 0.4);
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 4; i++) {
      const sx = hx - 18 + i * 2;
      ctx.beginPath();
      ctx.moveTo(sx, hy - 8);
      ctx.bezierCurveTo(sx - 2, hy, sx - 1, hy + 8, sx + 2, hy + 16);
      ctx.stroke();
    }

    // ─ Ear ─
    ctx.beginPath();
    ctx.ellipse(hx - 18, hy + 2, 5, 8, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.06);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx - 18, hy + 3, 3, 5, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.22);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx - 18, hy + 4, 1.5, 3, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.40);
    ctx.fill();

    // ─ Brow ridge shadow ─
    ctx.beginPath();
    ctx.ellipse(hx + 5, hy - 7, 15, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.10, 0.35);
    ctx.fill();

    // ─ Eyebrow ─
    const browDark = css(dk(hr, 0.05));
    ctx.strokeStyle = browDark;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 1, hy - 8);
    ctx.bezierCurveTo(hx + 4, hy - 11, hx + 9, hy - 10, hx + 13, hy - 7);
    ctx.stroke();
    // Second layer for thickness
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cssDk(hr, 0.10, 0.6);
    ctx.beginPath();
    ctx.moveTo(hx, hy - 7);
    ctx.bezierCurveTo(hx + 4, hy - 10, hx + 9, hy - 9, hx + 12, hy - 7);
    ctx.stroke();

    // ─ Eye socket shading ─
    ctx.beginPath();
    ctx.ellipse(hx + 7, hy - 1, 11, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = cssDk(sk, 0.12, 0.55);
    ctx.fill();

    // ─ Eye white ─
    ctx.beginPath();
    ctx.ellipse(hx + 8, hy - 1, 8, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f0ece8';
    ctx.fill();

    // ─ Iris ─
    const irisColor = this.playerNum === 1 ? 0x4a2c10 : 0x2a4c7a;
    const irisGrad = ctx.createRadialGradient(hx + 7, hy - 2, 1, hx + 8, hy - 1, 4);
    irisGrad.addColorStop(0, cssLt(irisColor, 0.4));
    irisGrad.addColorStop(1, cssDk(irisColor, 0.2));
    ctx.beginPath();
    ctx.arc(hx + 8, hy - 1, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = irisGrad;
    ctx.fill();

    // ─ Pupil ─
    ctx.beginPath();
    ctx.arc(hx + 8, hy - 1, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a0a';
    ctx.fill();

    // ─ Catchlight ─
    ctx.beginPath();
    ctx.arc(hx + 9.5, hy - 2.5, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx + 6.5, hy + 0.5, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();

    // ─ Eyelids ─
    ctx.strokeStyle = cssDk(sk, 0.35, 0.75);
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    // Upper lid
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy - 4);
    ctx.bezierCurveTo(hx + 5, hy - 6, hx + 12, hy - 5, hx + 15, hy - 3);
    ctx.stroke();
    // Lower lid
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy + 3);
    ctx.bezierCurveTo(hx + 5, hy + 4, hx + 12, hy + 3, hx + 15, hy + 1);
    ctx.stroke();
    // Eyelash hint at outer corner
    ctx.strokeStyle = cssDk(sk, 0.55, 0.65);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(hx + 14, hy - 3);
    ctx.lineTo(hx + 16, hy - 5);
    ctx.stroke();

    // ─ Nose ─
    // Bridge (subtle shadow)
    ctx.strokeStyle = cssDk(sk, 0.22, 0.50);
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx + 5, hy + 1);
    ctx.bezierCurveTo(hx + 5, hy + 4, hx + 6, hy + 6, hx + 7, hy + 8);
    ctx.stroke();

    // Nose tip
    const noseTip = ctx.createRadialGradient(hx + 6, hy + 8, 1, hx + 7, hy + 9, 6);
    noseTip.addColorStop(0, cssLt(sk, 0.08));
    noseTip.addColorStop(1, cssDk(sk, 0.12));
    ctx.beginPath();
    ctx.ellipse(hx + 7, hy + 9, 6, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = noseTip;
    ctx.fill();

    // Nostrils
    ctx.fillStyle = cssDk(sk, 0.40);
    ctx.beginPath();
    ctx.ellipse(hx + 4, hy + 10, 2, 1.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx + 10, hy + 10, 2, 1.5, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // ─ Philtrum ─
    ctx.strokeStyle = cssDk(sk, 0.16, 0.40);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx + 5, hy + 11);
    ctx.lineTo(hx + 6, hy + 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx + 9, hy + 11);
    ctx.lineTo(hx + 8, hy + 14);
    ctx.stroke();

    // ─ Lips ─
    const lipBase = this.playerNum === 1 ? 0xb06050 : 0xc07868;
    const isExerting = this.isAttacking() || this.state === 'hurt';

    // Lip shape using bezier
    const lipGrad = ctx.createLinearGradient(hx + 1, hy + 13, hx + 1, hy + 18);
    lipGrad.addColorStop(0, css(lipBase));
    lipGrad.addColorStop(1, cssDk(lipBase, 0.20));

    // Upper lip
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy + 14);
    ctx.bezierCurveTo(hx + 3, hy + 12, hx + 6, isExerting ? hy + 14 : hy + 13, hx + 7, hy + 14);
    ctx.bezierCurveTo(hx + 8, isExerting ? hy + 14 : hy + 13, hx + 11, hy + 12, hx + 13, hy + 14);
    ctx.fillStyle = css(lipBase);
    ctx.fill();

    // Lower lip (fuller, lighter)
    const llGrad = ctx.createLinearGradient(hx + 1, hy + 14, hx + 1, hy + 18);
    llGrad.addColorStop(0, cssLt(lipBase, 0.12));
    llGrad.addColorStop(1, cssDk(lipBase, 0.10));
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy + 14);
    ctx.bezierCurveTo(hx + 4, isExerting ? hy + 16 : hy + 18, hx + 10, isExerting ? hy + 16 : hy + 18, hx + 13, hy + 14);
    ctx.fillStyle = llGrad;
    ctx.fill();

    // Lip line
    ctx.strokeStyle = cssDk(lipBase, 0.28);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy + 14);
    if (isExerting) {
      ctx.lineTo(hx + 5, hy + 13.5);
      ctx.lineTo(hx + 9, hy + 14.5);
      ctx.lineTo(hx + 13, hy + 14);
    } else {
      ctx.bezierCurveTo(hx + 4, hy + 13.5, hx + 10, hy + 13.5, hx + 13, hy + 14);
    }
    ctx.stroke();

    // ─ Nasolabial fold ─
    ctx.strokeStyle = cssDk(sk, 0.16, 0.38);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx + 3, hy + 9);
    ctx.bezierCurveTo(hx + 2, hy + 11, hx + 1, hy + 13, hx + 1, hy + 14);
    ctx.stroke();

    // ─ Chin definition ─
    ctx.strokeStyle = cssDk(sk, 0.18, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx - 10, hy + 14);
    ctx.bezierCurveTo(hx + 2, hy + 22, hx + 10, hy + 22, hx + 14, hy + 14);
    ctx.stroke();

    ctx.restore();
  }

  private computePose(): Pose {
    const t = this.stateDuration > 0 ? this.stateTimer / this.stateDuration : 0;
    const bob: JP = [0, Math.sin(this.bobTime * 2.5) * 2.5];
    const addBob = (p: Pose): Pose => {
      const b = bob;
      return { ...p, head: [p.head[0] + b[0], p.head[1] + b[1]], neck: [p.neck[0], p.neck[1] + b[1] * 0.5] };
    };

    switch (this.state) {
      case 'idle':
        return addBob(IDLE);

      case 'walk': {
        const wt = (Math.sin(this.walkPhase) + 1) * 0.5;
        return lerpPose(WALK_A, WALK_B, wt);
      }

      case 'jump':
        return JUMP_POSE;

      case 'block':
        return BLOCK_POSE;

      case 'jab': {
        if (t < 0.3) return lerpPose(IDLE, JAB_WIND, easeIn(t / 0.3));
        if (t < 0.6) return lerpPose(JAB_WIND, JAB_EXTEND, easeOut((t - 0.3) / 0.3));
        return lerpPose(JAB_EXTEND, IDLE, (t - 0.6) / 0.4);
      }

      case 'cross': {
        if (t < 0.3) return lerpPose(IDLE, CROSS_WIND, easeIn(t / 0.3));
        if (t < 0.55) return lerpPose(CROSS_WIND, CROSS_EXTEND, easeOut((t - 0.3) / 0.25));
        return lerpPose(CROSS_EXTEND, IDLE, (t - 0.55) / 0.45);
      }

      case 'kick': {
        if (t < 0.32) return lerpPose(IDLE, KICK_CHAMBER, easeIn(t / 0.32));
        if (t < 0.58) return lerpPose(KICK_CHAMBER, KICK_EXTEND, easeOut((t - 0.32) / 0.26));
        return lerpPose(KICK_EXTEND, IDLE, (t - 0.58) / 0.42);
      }

      case 'uppercut': {
        if (t < 0.28) return lerpPose(IDLE, UPPERCUT_CROUCH, easeIn(t / 0.28));
        if (t < 0.52) return lerpPose(UPPERCUT_CROUCH, UPPERCUT_SWING, easeOut((t - 0.28) / 0.24));
        return lerpPose(UPPERCUT_SWING, IDLE, (t - 0.52) / 0.48);
      }

      case 'hurt':
        return lerpPose(HURT_POSE, IDLE, easeOut(t));

      case 'knockdown': {
        if (!this.onGround) return lerpPose(HURT_POSE, KO_POSE, Math.min(t * 2, 1));
        return KO_POSE;
      }

      case 'getup':
        return lerpPose(KO_POSE, IDLE, easeOut(t));

      case 'ko':
        return KO_POSE;

      default:
        return IDLE;
    }
  }

}
