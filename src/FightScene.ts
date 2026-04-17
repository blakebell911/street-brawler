import Phaser from 'phaser';
import { Fighter, GROUND_Y, AttackType } from './Fighter';

const W = 960;
const H = 540;
const HP_BAR_W = 360;

type GameState = 'countdown' | 'fighting' | 'over';

// Button state tracked by pointer events
interface BtnState {
  held: boolean;
  justPressed: boolean;
}

export class FightScene extends Phaser.Scene {
  p1!: Fighter;
  p2!: Fighter;

  // On-screen button states
  btns: Record<string, BtnState> = {};

  // UI
  p1HpBar!: Phaser.GameObjects.Rectangle;
  p2HpBar!: Phaser.GameObjects.Rectangle;
  p1HpBg!: Phaser.GameObjects.Rectangle;
  p2HpBg!: Phaser.GameObjects.Rectangle;
  timerText!: Phaser.GameObjects.Text;
  centerText!: Phaser.GameObjects.Text;
  damageTexts: { text: Phaser.GameObjects.Text; life: number }[] = [];

  bgGfx!: Phaser.GameObjects.Graphics;

  roundTimer = 45;
  gameState: GameState = 'countdown';

  constructor() { super('FightScene'); }

  create() {
    this.roundTimer = 45;
    this.gameState = 'countdown';
    this.damageTexts = [];
    this.btns = {};

    this.drawBackground();
    this.createUI();

    this.p1 = new Fighter(this, 220, GROUND_Y, 1);
    this.p2 = new Fighter(this, 740, GROUND_Y, 2);
    this.p2.facing = -1;
    this.p2.isAI = true;
    this.p2.hp = 70;
    this.p2.maxHp = 70;

    this.createButtons();

    // "FIGHT!" intro
    this.centerText.setText('FIGHT!');
    this.centerText.setVisible(true);
    this.centerText.setAlpha(1);
    this.tweens.add({
      targets: this.centerText,
      alpha: 0,
      delay: 900,
      duration: 600,
      onComplete: () => {
        this.centerText.setVisible(false);
        this.gameState = 'fighting';
      },
    });
  }

  // ── Button creation ──────────────────────────────────────────────────────────
  private makeBtn(
    id: string,
    x: number, y: number,
    w: number, h: number,
    label: string,
    color: number,
    r: number = 10
  ) {
    this.btns[id] = { held: false, justPressed: false };

    const bg = this.add.graphics().setDepth(15);
    const drawBtn = (pressed: boolean) => {
      bg.clear();
      bg.fillStyle(pressed ? 0xffffff : color, pressed ? 0.35 : 0.82);
      bg.fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
      bg.lineStyle(2, 0xffffff, pressed ? 0.8 : 0.3);
      bg.strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
    };
    drawBtn(false);

    const txt = this.add.text(x, y, label, {
      fontSize: '13px',
      fontFamily: 'monospace',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5, 0.5).setDepth(16);

    // Hit area
    const zone = this.add.zone(x, y, w, h).setInteractive().setDepth(17);

    zone.on('pointerdown', () => {
      this.btns[id].held = true;
      this.btns[id].justPressed = true;
      drawBtn(true);
      txt.setAlpha(0.7);
    });
    zone.on('pointerup', () => {
      this.btns[id].held = false;
      drawBtn(false);
      txt.setAlpha(1);
    });
    zone.on('pointerout', () => {
      this.btns[id].held = false;
      drawBtn(false);
      txt.setAlpha(1);
    });
  }

  private createButtons() {
    this.input.addPointer(3); // support multi-touch

    // ── Left side: D-pad ─────────────────────────────────────────────────────
    const lx = 90;
    const ly = H - 60;
    const btnSz = 52;
    const gap = 56;

    this.makeBtn('left',  lx - gap,  ly,       btnSz, btnSz, '◀',  0x224488);
    this.makeBtn('right', lx + gap,  ly,       btnSz, btnSz, '▶',  0x224488);
    this.makeBtn('up',    lx,        ly - gap, btnSz, btnSz, '▲',  0x224488);
    this.makeBtn('block', lx,        ly,       btnSz, btnSz, 'BLK', 0x664400);

    // ── Right side: attack buttons ───────────────────────────────────────────
    const rx = W - 90;
    const ry = H - 60;

    this.makeBtn('jab',      rx - gap, ry,       btnSz, btnSz, 'JAB',  0x226633);
    this.makeBtn('cross',    rx + gap, ry,       btnSz, btnSz, 'CRSS', 0x226633);
    this.makeBtn('kick',     rx,       ry - gap, btnSz, btnSz, 'KICK', 0x662266);
    this.makeBtn('uppercut', rx,       ry,       btnSz, btnSz, 'UPPR', 0x883300);

    // Keyboard still works too
    const kb = this.input.keyboard!;
    const map: [string, number][] = [
      ['left',  Phaser.Input.Keyboard.KeyCodes.A],
      ['right', Phaser.Input.Keyboard.KeyCodes.D],
      ['up',    Phaser.Input.Keyboard.KeyCodes.W],
      ['block', Phaser.Input.Keyboard.KeyCodes.S],
      ['jab',      Phaser.Input.Keyboard.KeyCodes.J],
      ['cross',    Phaser.Input.Keyboard.KeyCodes.K],
      ['kick',     Phaser.Input.Keyboard.KeyCodes.L],
      ['uppercut', Phaser.Input.Keyboard.KeyCodes.U],
    ];
    for (const [id, code] of map) {
      const key = kb.addKey(code);
      key.on('down', () => { this.btns[id].held = true;  this.btns[id].justPressed = true; });
      key.on('up',   () => { this.btns[id].held = false; });
    }
  }

  private drawBackground() {
    const g = this.add.graphics();
    this.bgGfx = g;

    for (let i = 0; i < H; i++) {
      const t = i / H;
      const r = Math.round(Phaser.Math.Linear(18, 42, t));
      const gv = Math.round(Phaser.Math.Linear(18, 35, t));
      const b = Math.round(Phaser.Math.Linear(55, 70, t));
      g.fillStyle((r << 16) | (gv << 8) | b);
      g.fillRect(0, i, W, 1);
    }

    g.fillStyle(0x2a1a0a);
    g.fillRect(0, 80, W, GROUND_Y - 80);

    g.lineStyle(1, 0x3d2a12, 0.5);
    for (let x = 40; x < W; x += 80) g.strokeLineShape(new Phaser.Geom.Line(x, 80, x, GROUND_Y));
    for (let y = 100; y < GROUND_Y; y += 60) g.strokeLineShape(new Phaser.Geom.Line(0, y, W, y));

    g.fillStyle(0x0d0808, 0.9);
    for (let i = 0; i < 32; i++) {
      const cx = 12 + i * 30 + Math.sin(i * 3.7) * 4;
      const baseY = 98 + Math.sin(i * 2.1) * 12;
      g.fillCircle(cx, baseY, 11);
      g.fillTriangle(cx - 12, baseY + 10, cx + 12, baseY + 10, cx, baseY + 28);
    }
    g.fillStyle(0x120c0c, 0.9);
    for (let i = 0; i < 28; i++) {
      const cx = 20 + i * 34 + Math.cos(i * 2.9) * 6;
      const baseY = 130 + Math.sin(i * 1.4) * 8;
      g.fillCircle(cx, baseY, 13);
      g.fillTriangle(cx - 14, baseY + 12, cx + 14, baseY + 12, cx, baseY + 32);
    }

    g.fillStyle(0xffffdd, 0.04);
    g.fillTriangle(120, 0, 80, GROUND_Y, 200, GROUND_Y);
    g.fillStyle(0xffffdd, 0.04);
    g.fillTriangle(480, 0, 380, GROUND_Y, 580, GROUND_Y);
    g.fillStyle(0xffffdd, 0.04);
    g.fillTriangle(840, 0, 760, GROUND_Y, 880, GROUND_Y);

    for (let i = 0; i < H - GROUND_Y + 2; i++) {
      const t = i / (H - GROUND_Y);
      const r = Math.round(Phaser.Math.Linear(100, 60, t));
      const gv = Math.round(Phaser.Math.Linear(72, 44, t));
      const b = Math.round(Phaser.Math.Linear(30, 18, t));
      g.fillStyle((r << 16) | (gv << 8) | b);
      g.fillRect(0, GROUND_Y + i, W, 1);
    }

    g.lineStyle(1, 0x4a2a0a, 0.3);
    for (let x = 0; x < W; x += 48) g.strokeLineShape(new Phaser.Geom.Line(x, GROUND_Y, x + 24, H));
    g.fillStyle(0xffffff, 0.07);
    g.fillRect(0, GROUND_Y, W, 3);
    g.lineStyle(3, 0xffcc44, 0.8);
    g.strokeLineShape(new Phaser.Geom.Line(55, GROUND_Y + 2, 905, GROUND_Y + 2));
    g.fillStyle(0xffcc44, 0.6);
    g.fillRect(52, GROUND_Y - 20, 6, 22);
    g.fillRect(902, GROUND_Y - 20, 6, 22);
    g.lineStyle(1, 0xffcc44, 0.2);
    g.strokeLineShape(new Phaser.Geom.Line(W / 2, GROUND_Y, W / 2, H));
  }

  private createUI() {
    const barY = 26;
    const pad = 24;

    this.add.rectangle(pad + HP_BAR_W / 2, barY, HP_BAR_W + 6, 30, 0x000000, 0.8);
    this.p1HpBg = this.add.rectangle(pad + HP_BAR_W / 2, barY, HP_BAR_W, 24, 0x550000);
    this.p1HpBar = this.add.rectangle(pad, barY, HP_BAR_W, 24, 0x22cc55).setOrigin(0, 0.5);
    this.add.text(pad, barY - 16, 'PLAYER 1', {
      fontSize: '11px', fontFamily: 'monospace', color: '#cccccc', fontStyle: 'bold',
    });
    this.add.rectangle(pad + HP_BAR_W / 2, barY - 6, HP_BAR_W, 4, 0xffffff, 0.08);

    this.add.rectangle(W - pad - HP_BAR_W / 2, barY, HP_BAR_W + 6, 30, 0x000000, 0.8);
    this.p2HpBg = this.add.rectangle(W - pad - HP_BAR_W / 2, barY, HP_BAR_W, 24, 0x550000);
    this.p2HpBar = this.add.rectangle(W - pad, barY, HP_BAR_W, 24, 0xff5522).setOrigin(1, 0.5);
    this.add.text(W - pad, barY - 16, 'CPU', {
      fontSize: '11px', fontFamily: 'monospace', color: '#cccccc', fontStyle: 'bold',
    }).setOrigin(1, 0);
    this.add.rectangle(W - pad - HP_BAR_W / 2, barY - 6, HP_BAR_W, 4, 0xffffff, 0.08);

    this.add.rectangle(W / 2, barY, 60, 40, 0x000000, 0.85);
    this.timerText = this.add.text(W / 2, barY + 1, '45', {
      fontSize: '28px', fontFamily: 'monospace', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5, 0.5);

    this.centerText = this.add.text(W / 2, H / 2 - 30, '', {
      fontSize: '72px', fontFamily: 'monospace', fontStyle: 'bold',
      color: '#ffee00', stroke: '#000000', strokeThickness: 10,
    }).setOrigin(0.5, 0.5).setDepth(20).setVisible(false);
  }

  update(_time: number, delta: number) {
    const dt = delta / 1000;

    if (this.gameState === 'fighting') {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) this.roundTimer = 0;

      const secs = Math.ceil(this.roundTimer);
      this.timerText.setText(secs.toString());
      this.timerText.setColor(secs <= 15 ? '#ff4400' : '#ffffff');

      this.handlePlayerInput();
      this.p2.updateAI(dt, this.p1);
      this.p1.update(dt, this.p2);
      this.p2.update(dt, this.p1);

      if (Math.abs(this.p1.x - this.p2.x) > 30) {
        this.p1.facing = this.p1.x < this.p2.x ? 1 : -1;
        this.p2.facing = this.p2.x < this.p1.x ? 1 : -1;
      }

      const minDist = 65;
      const dx = this.p2.x - this.p1.x;
      if (Math.abs(dx) < minDist) {
        const overlap = minDist - Math.abs(dx);
        const dir = dx >= 0 ? 1 : -1;
        // Push both apart, but clamp to stage so wall doesn't absorb push
        const WALL_L = 73, WALL_R = 887;
        const p1AtWall = this.p1.x <= WALL_L + 2 || this.p1.x >= WALL_R - 2;
        const p2AtWall = this.p2.x <= WALL_L + 2 || this.p2.x >= WALL_R - 2;
        if (p1AtWall) {
          this.p2.x += dir * overlap;
        } else if (p2AtWall) {
          this.p1.x -= dir * overlap;
        } else {
          this.p1.x -= dir * overlap * 0.5;
          this.p2.x += dir * overlap * 0.5;
        }
      }

      this.p1HpBar.width = HP_BAR_W * Math.max(0, this.p1.hp / this.p1.maxHp);
      this.p2HpBar.width = HP_BAR_W * Math.max(0, this.p2.hp / this.p2.maxHp);

      const p1Ratio = this.p1.hp / this.p1.maxHp;
      const p2Ratio = this.p2.hp / this.p2.maxHp;
      this.p1HpBar.fillColor = p1Ratio > 0.5 ? 0x22cc55 : p1Ratio > 0.25 ? 0xddcc00 : 0xff2200;
      this.p2HpBar.fillColor = p2Ratio > 0.5 ? 0xff5522 : p2Ratio > 0.25 ? 0xddcc00 : 0xff2200;

      if (this.p1.hp <= 0 || this.p2.hp <= 0 || this.roundTimer <= 0) {
        this.endRound();
      }
    }

    this.p1.draw();
    this.p2.draw();

    // Clear justPressed after each frame
    for (const id in this.btns) this.btns[id].justPressed = false;

    this.damageTexts = this.damageTexts.filter(dt2 => {
      dt2.life -= dt;
      dt2.text.y -= 60 * dt;
      dt2.text.setAlpha(dt2.life / 0.7);
      if (dt2.life <= 0) { dt2.text.destroy(); return false; }
      return true;
    });
  }

  private btn(id: string): BtnState {
    return this.btns[id] ?? { held: false, justPressed: false };
  }

  private handlePlayerInput() {
    const p = this.p1;
    if (p.state === 'ko' || p.state === 'knockdown' || p.state === 'getup') return;

    // Exit block when button released
    if (p.state === 'block' && !this.btn('block').held) {
      p.state = 'idle';
    }

    if (this.btn('block').held && p.onGround) {
      p.doBlock();
      return;
    }

    if (!p.isAttacking()) {
      const attacks: [string, AttackType][] = [
        ['jab', 'jab'], ['cross', 'cross'], ['kick', 'kick'], ['uppercut', 'uppercut'],
      ];
      for (const [id, type] of attacks) {
        if (this.btn(id).justPressed) { p.doAttack(type); break; }
      }
    }

    if (this.btn('left').held)       p.walk(-1);
    else if (this.btn('right').held) p.walk(1);
    else                             p.stopWalk();

    if (this.btn('up').justPressed) p.doJump();
  }

  private endRound() {
    this.gameState = 'over';

    let msg: string;
    if (this.p1.hp <= 0 && this.p2.hp <= 0) msg = 'DRAW!';
    else if (this.p1.hp <= 0) msg = 'K.O. — CPU WINS!';
    else if (this.p2.hp <= 0) msg = 'K.O. — YOU WIN!';
    else if (this.p1.hp >= this.p2.hp) msg = 'TIME — YOU WIN!';
    else msg = 'TIME — CPU WINS!';

    this.centerText.setText(msg);
    this.centerText.setVisible(true);
    this.centerText.setAlpha(1);
    this.centerText.setScale(0.1);
    this.tweens.add({ targets: this.centerText, scale: 1, duration: 400, ease: 'Back.Out' });
    this.time.delayedCall(3200, () => {
      this.cameras.main.fade(600, 0, 0, 0);
      this.time.delayedCall(620, () => this.scene.restart());
    });
  }
}
