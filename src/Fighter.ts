import Phaser from 'phaser';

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
  gfx: Phaser.GameObjects.Graphics;

  x: number;
  y: number;
  vx = 0;
  vy = 0;

  facing: 1 | -1 = 1;
  isAI = false;
  playerNum: 1 | 2;

  state: FState = 'idle';
  attackType: AttackType | null = null;
  stateTimer = 0;          // time in current state
  stateDuration = 0;       // total duration of timed state

  hp = 100;
  maxHp = 100;
  onGround = true;
  hitLanded = false;       // prevent multi-hit per swing
  invincibleTimer = 0;     // invincibility frames after being hit

  // AI
  aiDecideTimer = 0;
  aiAction: 'idle' | 'approach' | 'retreat' | 'attack' | 'block' = 'approach';
  aiAttackType: AttackType = 'jab';

  // Style
  skinColor: number;
  hairColor: number;
  topColor: number;
  pantColor: number;
  beltColor: number;

  // Walk cycle
  walkPhase = 0;

  // Idle bob
  bobTime = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, playerNum: 1 | 2) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.playerNum = playerNum;
    this.gfx = scene.add.graphics();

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
    if (this.invincibleTimer > 0) return;  // invincibility frames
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
    this.invincibleTimer = 0.55;  // cannot be hit again for 0.55s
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

  // Returns world hitbox if attack is in active window, else null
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

    // Physics
    if (!this.onGround) {
      this.vy += GRAVITY * dt;
    } else {
      this.vx *= 0.82;
      if (Math.abs(this.vx) < 2) this.vx = 0;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Ground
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

    // Stage bounds
    this.x = Phaser.Math.Clamp(this.x, STAGE_LEFT + 18, STAGE_RIGHT - 18);

    // Timed-state countdown
    if (this.stateDuration > 0) {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.finishState(opponent);
      }
    }

    // Hit detection
    if (this.isAttacking() && !this.hitLanded) {
      const hb = this.getHitbox();
      if (hb) {
        const ox = opponent.x;
        const oy = opponent.y;
        const atk = ATTACKS[this.attackType!];
        const inX = ox > hb.x && ox < hb.x + hb.w;
        const inY = oy - atk.hitY - atk.hitH < oy && oy > hb.y;
        // Simple: check opponent center in extended hitbox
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
        void inX; void inY; // suppress unused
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
    const hp_ratio = this.hp / this.maxHp;
    const r = Math.random();

    // Decision making — slow and readable, gives player time to react
    if (dist < 85) {
      if (r < 0.20) {
        this.aiAction = 'block';
        this.aiDecideTimer = 0.4 + Math.random() * 0.3;
      } else if (r < 0.55) {
        this.aiAction = 'attack';
        this.aiAttackType = r < 0.35 ? 'jab' : 'cross';
        this.aiDecideTimer = 0.5 + Math.random() * 0.3; // long pause between attacks
      } else {
        this.aiAction = 'retreat';
        this.aiDecideTimer = 0.35 + Math.random() * 0.25;
      }
    } else if (dist < 300) {
      // Mid-range: always approach to keep the fight going
      if (r < 0.75) {
        this.aiAction = 'approach';
        this.aiDecideTimer = 0.25 + Math.random() * 0.2;
      } else {
        this.aiAction = 'idle';
        this.aiDecideTimer = 0.3;
      }
    } else {
      // Far: always walk toward player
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
    this.gfx.clear();

    const pose = this.computePose();
    const fw = this.facing;
    const rx = this.x;
    const ry = this.y;

    // Convert local [forward, up] to screen [x, y]
    const s = (jp: JP): { x: number; y: number } => ({
      x: rx + jp[0] * fw,
      y: ry - jp[1],
    });

    const g = this.gfx;

    // Shadow
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(rx, ry + 2, 60, 10);

    // Draw back leg
    this.drawLimb(g, s(pose.bkHip), s(pose.bkKnee), 15, this.pantColor);
    this.drawLimb(g, s(pose.bkKnee), s(pose.bkFoot), 13, this.pantColor);
    this.drawFoot(g, s(pose.bkFoot), fw);

    // Draw back arm
    this.drawLimb(g, s(pose.bkShoulder), s(pose.bkElbow), 10, this.topColor);
    this.drawLimb(g, s(pose.bkElbow), s(pose.bkWrist), 9, this.skinColor);
    g.fillStyle(this.skinColor); g.fillCircle(s(pose.bkWrist).x, s(pose.bkWrist).y, 8);

    // Draw torso
    this.drawTorso(g, s(pose.pelvis), s(pose.spine), s(pose.bkShoulder), s(pose.ftShoulder));

    // Belt
    const beltY = s(pose.pelvis).y - 4;
    g.fillStyle(this.beltColor);
    g.fillRect(rx - 18 * Math.abs(fw), beltY - 4, 36, 8);

    // Front leg
    this.drawLimb(g, s(pose.ftHip), s(pose.ftKnee), 15, this.pantColor);
    this.drawLimb(g, s(pose.ftKnee), s(pose.ftFoot), 13, this.pantColor);
    this.drawFoot(g, s(pose.ftFoot), fw);

    // Front arm
    this.drawLimb(g, s(pose.ftShoulder), s(pose.ftElbow), 10, this.topColor);
    this.drawLimb(g, s(pose.ftElbow), s(pose.ftWrist), 9, this.skinColor);
    g.fillStyle(this.skinColor); g.fillCircle(s(pose.ftWrist).x, s(pose.ftWrist).y, 8);

    // Head
    const hc = s(pose.head);
    g.fillStyle(this.skinColor);
    g.fillCircle(hc.x, hc.y, 19);

    // Hair
    g.fillStyle(this.hairColor);
    g.fillEllipse(hc.x - fw * 1, hc.y - 9, 32, 20);

    // Ear
    g.fillStyle(this.skinColor);
    g.fillCircle(hc.x - fw * 14, hc.y, 5);

    // Eye
    const eyeX = hc.x + fw * 7;
    g.fillStyle(0xffffff);
    g.fillEllipse(eyeX, hc.y - 1, 10, 8);
    g.fillStyle(0x1a1a1a);
    g.fillCircle(eyeX + fw * 2, hc.y - 1, 3);

    // Eyebrow
    g.lineStyle(2, this.hairColor);
    g.strokeLineShape(new Phaser.Geom.Line(eyeX - fw * 5, hc.y - 7, eyeX + fw * 5, hc.y - 9));

    // Nose
    g.lineStyle(1.5, this.skinColor * 0.7);
    g.strokeLineShape(new Phaser.Geom.Line(hc.x + fw * 4, hc.y + 1, hc.x + fw * 7, hc.y + 5));

    // Mouth (grimace when attacking/hurt)
    const mouthY = hc.y + 9;
    if (this.isAttacking() || this.state === 'hurt') {
      g.lineStyle(2, 0x6b2020);
      g.strokeLineShape(new Phaser.Geom.Line(hc.x + fw * 2, mouthY + 1, hc.x + fw * 8, mouthY - 2));
    } else {
      g.lineStyle(1.5, 0x8b4040);
      g.strokeLineShape(new Phaser.Geom.Line(hc.x + fw * 2, mouthY, hc.x + fw * 8, mouthY));
    }

    // Neck
    const nc = s(pose.neck);
    g.fillStyle(this.skinColor);
    g.fillRect(nc.x - 4, nc.y, 8, hc.y - nc.y - 10);

    // Hurt flash — slow pulse, not a strobe
    if (this.state === 'hurt') {
      const pulse = (Math.sin(this.stateTimer * 14) + 1) * 0.5;
      g.fillStyle(0xff0000, 0.20 * pulse);
      g.fillCircle(rx, ry - 80, 90);
    }
    // Invincibility shimmer
    if (this.invincibleTimer > 0 && this.state !== 'hurt') {
      const shimmer = Math.sin(this.invincibleTimer * 25) * 0.5 + 0.5;
      g.fillStyle(0xffffff, 0.12 * shimmer);
      g.fillCircle(rx, ry - 80, 85);
    }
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

  private drawLimb(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number },
    width: number,
    color: number
  ) {
    g.lineStyle(width, color, 1);
    g.strokeLineShape(new Phaser.Geom.Line(a.x, a.y, b.x, b.y));
    // Joint circles
    g.fillStyle(color);
    g.fillCircle(a.x, a.y, width * 0.5);
    g.fillCircle(b.x, b.y, width * 0.5);
  }

  private drawTorso(
    g: Phaser.GameObjects.Graphics,
    pelvis: { x: number; y: number },
    spine: { x: number; y: number },
    bkSh: { x: number; y: number },
    ftSh: { x: number; y: number }
  ) {
    // Main torso (as a thick line)
    g.lineStyle(22, this.topColor, 1);
    g.strokeLineShape(new Phaser.Geom.Line(pelvis.x, pelvis.y, spine.x, spine.y));

    // Shoulder line
    g.lineStyle(16, this.topColor, 1);
    g.strokeLineShape(new Phaser.Geom.Line(bkSh.x, bkSh.y, ftSh.x, ftSh.y));

    // Collarbone/chest detail
    g.lineStyle(2, 0xffffff, 0.1);
    g.strokeLineShape(new Phaser.Geom.Line(bkSh.x, bkSh.y, ftSh.x, ftSh.y));
  }

  private drawFoot(g: Phaser.GameObjects.Graphics, pos: { x: number; y: number }, fw: number) {
    g.fillStyle(0x222222);
    g.fillEllipse(pos.x + fw * 8, pos.y, 24, 10);
  }
}
