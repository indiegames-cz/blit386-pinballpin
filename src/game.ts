// pinballpin - A minimalist neon cyberpunk pinball game built on BLIT386.
//
// Controls:
//   - Left Flipper: Left Arrow, A, Z, or Touch Left Side of screen.
//   - Right Flipper: Right Arrow, D, X, or Touch Right Side of screen.
//   - Plunger: Down Arrow, S, Space (Hold to charge, release to launch).
//
// Features:
//   - 4x physics sub-stepping for precise collisions.
//   - Bumpers, slingshots, targets, and rollover lanes.
//   - Floating pop-up score texts and screen shake.
//   - Dynamic particle explosions.
//   - Touch support for mobile devices.

import { bootstrap, BT, Color32, Rect2i, Vector2i } from 'blit386';

// Color slots in the 16-color palette
const COLOR_BACKGROUND = 1;
const COLOR_WALL = 2;
const COLOR_FLIPPER = 3;
const COLOR_BALL = 4;
const COLOR_BUMPER = 5;
const COLOR_BUMPER_LIT = 6;
const COLOR_TARGET = 7;
const COLOR_TARGET_LIT = 8;
const COLOR_SLINGSHOT = 9;
const COLOR_TEXT = 10;
const COLOR_TEXT_DIM = 11;
const COLOR_PARTICLE_CYAN = 12;
const COLOR_PARTICLE_PINK = 13;
const COLOR_PARTICLE_ORANGE = 14;
const COLOR_PLUNGER = 15;

// Basic 2D float Vector for physics simulation
class Vec2 {
    constructor(public x: number = 0, public y: number = 0) {}

    add(v: Vec2): Vec2 {
        return new Vec2(this.x + v.x, this.y + v.y);
    }

    sub(v: Vec2): Vec2 {
        return new Vec2(this.x - v.x, this.y - v.y);
    }

    mul(n: number): Vec2 {
        return new Vec2(this.x * n, this.y * n);
    }

    dot(v: Vec2): number {
        return this.x * v.x + this.y * v.y;
    }

    length(): number {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }

    normalize(): Vec2 {
        const len = this.length();
        return len > 0 ? new Vec2(this.x / len, this.y / len) : new Vec2(0, 0);
    }
}

// Particle effect
class Particle {
    constructor(
        public pos: Vec2,
        public vel: Vec2,
        public color: number,
        public life: number,
        public maxLife: number
    ) {}
}

// Floating score / text popups
class PopUpText {
    constructor(
        public pos: Vec2,
        public text: string,
        public color: number,
        public life: number = 40
    ) {}
}

// Bumper target (circle)
class Bumper {
    flashTimer = 0;
    constructor(
        public pos: Vec2,
        public radius: number,
        public scoreValue: number
    ) {}

    update() {
        if (this.flashTimer > 0) {
            this.flashTimer--;
        }
    }
}

// Drop target (rectangle)
class Target {
    lit = false;
    flashTimer = 0;
    constructor(
        public rect: Rect2i,
        public scoreValue: number
    ) {}

    update() {
        if (this.flashTimer > 0) {
            this.flashTimer--;
        }
    }
}

// Flipper (rotating line segment)
class Flipper {
    prevAngle: number;
    angle: number;
    isRight: boolean;

    constructor(
        public pivot: Vec2,
        public length: number,
        public minAngle: number, // Idle angle (radians)
        public maxAngle: number, // Flipped angle (radians)
        public flipSpeed: number,
        public returnSpeed: number,
        isRight: boolean
    ) {
        this.angle = minAngle;
        this.prevAngle = minAngle;
        this.isRight = isRight;
    }

    update(active: boolean) {
        this.prevAngle = this.angle;
        if (active) {
            if (this.isRight) {
                this.angle = Math.min(this.maxAngle, this.angle + this.flipSpeed);
            } else {
                this.angle = Math.max(this.maxAngle, this.angle - this.flipSpeed);
            }
        } else {
            if (this.isRight) {
                this.angle = Math.max(this.minAngle, this.angle - this.returnSpeed);
            } else {
                this.angle = Math.min(this.minAngle, this.angle + this.returnSpeed);
            }
        }
    }

    getTip(): Vec2 {
        return new Vec2(
            this.pivot.x + Math.cos(this.angle) * this.length,
            this.pivot.y + Math.sin(this.angle) * this.length
        );
    }
}

interface Wall {
    p1: Vec2;
    p2: Vec2;
    isSlingshot?: boolean;
}

class Game {
    screen: Vector2i = new Vector2i(320, 240);

    // Game state
    gameState: 'start' | 'playing' | 'gameover' = 'start';
    score = 0;
    highScore = 0;
    lives = 3;
    extraLifeAwarded = false;

    // Ball state
    ballPos: Vec2 = new Vec2(260, 220);
    ballVel: Vec2 = new Vec2(0, 0);
    ballRadius = 3.5;
    inPlungerLane = true;
    prevBallPos: Vec2 = new Vec2(260, 220);

    // Plunger / launcher tube geometry (all inside the tube box x:250-270)
    plungerForce = 0;
    maxPlungerForce = 8.0;
    plungerLocked = false;
    plungerFloorY = 235;   // tube floor (bottom rail) the spring stands on
    plungerRestTopY = 224; // spring top when uncharged; the ball rests on top of it
    plungerBounce = 0;     // damped settle offset after the ball lands (px, + = compressed down)
    plungerBounceVel = 0;

    // Table elements
    leftFlipper!: Flipper;
    rightFlipper!: Flipper;
    bumpers: Bumper[] = [];
    targets: Target[] = [];
    walls: Wall[] = [];

    // Game features / Juice
    shakeTimer = 0;
    shakeOffset: Vec2 = new Vec2(0, 0);
    comboMultiplier = 1;
    comboTimer = 0;
    leftSlingshotFlash = 0;
    rightSlingshotFlash = 0;
    plungerFlashTimer = 0; // Megatresk flash on full-charge auto-launch

    // Rollover lanes
    lanesLit: boolean[] = [false, false, false];

    // FX lists
    particles: Particle[] = [];
    popups: PopUpText[] = [];

    async init(): Promise<boolean> {
        this.screen = BT.displaySize;

        // Custom Cyberpunk Neon Palette
        const palette = BT.paletteCreate(16);
        palette.set(COLOR_BACKGROUND, new Color32(11, 10, 22));      // Deep dark violet
        palette.set(COLOR_WALL, new Color32(0, 230, 255));            // Bright neon cyan
        palette.set(COLOR_FLIPPER, new Color32(255, 0, 127));         // Electric pink
        palette.set(COLOR_BALL, new Color32(245, 250, 255));          // Glowing cool white
        palette.set(COLOR_BUMPER, new Color32(255, 0, 180));          // Hot magenta
        palette.set(COLOR_BUMPER_LIT, new Color32(255, 255, 255));      // Strobe white
        palette.set(COLOR_TARGET, new Color32(0, 255, 120));          // Bright green
        palette.set(COLOR_TARGET_LIT, new Color32(200, 255, 220));      // Pale bright green
        palette.set(COLOR_SLINGSHOT, new Color32(0, 160, 255));        // Deep sky blue
        palette.set(COLOR_TEXT, new Color32(245, 245, 250));          // Crystal white
        palette.set(COLOR_TEXT_DIM, new Color32(110, 110, 140));      // Muted purple-gray
        palette.set(COLOR_PARTICLE_CYAN, new Color32(0, 255, 240));    // Cyan sparks
        palette.set(COLOR_PARTICLE_PINK, new Color32(255, 0, 200));    // Pink sparks
        palette.set(COLOR_PARTICLE_ORANGE, new Color32(255, 128, 0));  // Orange sparks
        palette.set(COLOR_PLUNGER, new Color32(160, 160, 180));        // Metallic gray
        BT.paletteSet(palette);

        // Load High Score from localStorage (safely)
        try {
            const saved = localStorage.getItem('pinball_high_score');
            if (saved) {
                this.highScore = parseInt(saved, 10) || 0;
            }
        } catch (_) {
            this.highScore = 0;
        }

        this.resetTable();

        return true;
    }

    resetTable(): void {
        // Construct Flippers
        // Left Flipper: pivot (95, 215), min angle 20 deg down (0.35 rad), max angle 25 deg up (-0.44 rad)
        this.leftFlipper = new Flipper(
            new Vec2(95, 215),
            34,
            20 * Math.PI / 180,
            -25 * Math.PI / 180,
            0.18,
            0.09,
            false
        );

        // Right Flipper: pivot (205, 215), min angle 160 deg down (2.79 rad), max angle 205 deg up (3.58 rad)
        this.rightFlipper = new Flipper(
            new Vec2(205, 215),
            34,
            160 * Math.PI / 180,
            205 * Math.PI / 180,
            0.18,
            0.09,
            true
        );

        // Bumpers
        this.bumpers = [
            new Bumper(new Vec2(115, 75), 11, 100),
            new Bumper(new Vec2(185, 75), 11, 100),
            new Bumper(new Vec2(150, 115), 13, 150)
        ];

        // Drop Targets
        this.targets = [
            new Target(new Rect2i(53, 95, 4, 14), 200),
            new Target(new Rect2i(53, 115, 4, 14), 200),
            new Target(new Rect2i(243, 95, 4, 14), 200),
            new Target(new Rect2i(243, 115, 4, 14), 200)
        ];

        // Static Walls
        this.walls = [
            // Left outer wall
            { p1: new Vec2(50, 40), p2: new Vec2(50, 190) },
            // Right outer wall
            { p1: new Vec2(270, 40), p2: new Vec2(270, 235) },
            // Launcher lane separator
            { p1: new Vec2(250, 60), p2: new Vec2(250, 235) },
            // Plunger bottom
            { p1: new Vec2(250, 235), p2: new Vec2(270, 235) },
            // Top-right slanted roof
            { p1: new Vec2(270, 40), p2: new Vec2(240, 20) },
            // Top-center ceiling
            { p1: new Vec2(240, 20), p2: new Vec2(150, 10) },
            // Top-left slanted roof
            { p1: new Vec2(150, 10), p2: new Vec2(50, 40) },
            // Bottom inlanes/outlanes slopes
            { p1: new Vec2(50, 190), p2: new Vec2(95, 215) },
            { p1: new Vec2(250, 190), p2: new Vec2(205, 215) },
            
            // Slingshot kickers (slanted lines)
            { p1: new Vec2(70, 150), p2: new Vec2(90, 185), isSlingshot: true },
            { p1: new Vec2(230, 150), p2: new Vec2(210, 185), isSlingshot: true },
            
            // Slingshot backing walls
            { p1: new Vec2(90, 185), p2: new Vec2(70, 185) },
            { p1: new Vec2(70, 185), p2: new Vec2(70, 150) },
            { p1: new Vec2(210, 185), p2: new Vec2(230, 185) },
            { p1: new Vec2(230, 185), p2: new Vec2(230, 150) },

            // Top lane dividers (Rollover lanes A, B, C)
            { p1: new Vec2(115, 20), p2: new Vec2(115, 45) },
            { p1: new Vec2(140, 20), p2: new Vec2(140, 45) },
            { p1: new Vec2(165, 20), p2: new Vec2(165, 45) },
            { p1: new Vec2(190, 20), p2: new Vec2(190, 45) }
        ];

        this.resetBall();
    }

    resetBall(): void {
        this.ballPos = new Vec2(260, this.ballRestY);
        this.ballVel = new Vec2(0, 0);
        this.inPlungerLane = true;
        this.plungerForce = 0;
        this.plungerBounce = 0;
        this.plungerBounceVel = 0;
        this.comboMultiplier = 1;
        this.comboTimer = 0;
        this.plungerLocked = true; // Lock plunger until key is released
    }

    triggerRollover(index: number): void {
        if (!this.lanesLit[index]) {
            this.lanesLit[index] = true;
            this.score += 500;
            const textPos = new Vec2(127 + index * 25, 30);
            this.popups.push(new PopUpText(textPos, "+500", COLOR_WALL));
            this.spawnSparks(textPos, COLOR_PARTICLE_CYAN, 4);
            
            // Check if all rollover lanes are lit
            if (this.lanesLit[0] && this.lanesLit[1] && this.lanesLit[2]) {
                this.score += 5000;
                this.comboMultiplier = Math.min(5, this.comboMultiplier + 2);
                this.popups.push(new PopUpText(new Vec2(150, 60), "SUPER BONUS +5000", COLOR_TARGET));
                this.shakeTimer = 18;
                
                // Spawn a massive burst of particles in center
                this.spawnSparks(new Vec2(150, 40), COLOR_PARTICLE_CYAN, 20);
                this.spawnSparks(new Vec2(150, 40), COLOR_PARTICLE_PINK, 20);
                
                // Reset lanes
                this.lanesLit = [false, false, false];
            }
        }
    }

    checkAllTargetsLit(): void {
        let allLit = true;
        for (const t of this.targets) {
            if (!t.lit) {
                allLit = false;
                break;
            }
        }

        if (allLit) {
            this.score += 3000;
            this.popups.push(new PopUpText(new Vec2(150, 100), "TARGETS CLEAR +3000", COLOR_TARGET));
            this.shakeTimer = 15;
            
            // Spawn sparks at all target positions
            for (const t of this.targets) {
                const center = new Vec2(t.rect.x + t.rect.width / 2, t.rect.y + t.rect.height / 2);
                this.spawnSparks(center, COLOR_PARTICLE_CYAN, 8);
                t.lit = false; // Reset target
            }
        }
    }

    spawnSparks(pos: Vec2, color: number, count: number): void {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 0.5 + Math.random() * 2.5;
            const vel = new Vec2(Math.cos(angle) * speed, Math.sin(angle) * speed - 0.5);
            const life = 15 + Math.floor(Math.random() * 20);
            this.particles.push(new Particle(new Vec2(pos.x, pos.y), vel, color, life, life));
        }
    }

    // Ball center Y resting on top of the uncharged spring (inside the tube, above the floor).
    get ballRestY(): number {
        return this.plungerRestTopY - this.ballRadius;
    }

    // Ball center Y while the spring is compressed by the given charge (ball rides the spring
    // top down toward the floor; it never crosses below the floor, so the launch is never
    // reflected downward by the floor wall).
    ballChargedY(force: number): number {
        // Leave a 2px gap at full charge so the compressed spring stays visible.
        const travel = this.plungerFloorY - 2 - this.plungerRestTopY;
        const compressed = (force / this.maxPlungerForce) * travel;
        return this.ballRestY + compressed;
    }

    launchBall(overcharged: boolean): void {
        // No high floor: weak taps fall short of the roof and drop back into the lane
        // (re-caught on the plunger). Charging past ~60% clears the lane into the playfield.
        const launchSpeed = Math.max(3.0, this.plungerForce * (9.5 / this.maxPlungerForce));
        this.ballVel.y = -launchSpeed;
        this.ballVel.x = 0;
        this.inPlungerLane = false;

        if (overcharged) {
            // Megatresk: overcharged auto-launch erupts at the plunger and the charge gauge
            this.shakeTimer = 24;
            this.plungerFlashTimer = 14;
            this.spawnSparks(new Vec2(260, 230), COLOR_PARTICLE_CYAN, 26);
            this.spawnSparks(new Vec2(260, 230), COLOR_PARTICLE_PINK, 26);
            this.spawnSparks(new Vec2(286, 185), COLOR_PARTICLE_PINK, 20);
            this.spawnSparks(new Vec2(286, 185), COLOR_PARTICLE_CYAN, 20);
            this.popups.push(new PopUpText(new Vec2(260, 150), "MAX POWER!", COLOR_BUMPER_LIT));
        } else {
            this.shakeTimer = 6;
            this.spawnSparks(new Vec2(260, 230), COLOR_PARTICLE_CYAN, 8);
        }
    }

    update(): void {
        // 1. Screenshake
        if (this.shakeTimer > 0) {
            this.shakeTimer--;
            this.shakeOffset.x = (Math.random() - 0.5) * 4;
            this.shakeOffset.y = (Math.random() - 0.5) * 4;
        } else {
            this.shakeOffset.x = 0;
            this.shakeOffset.y = 0;
        }

        // 2. Slingshot/Bumper Visual Flashes
        if (this.leftSlingshotFlash > 0) this.leftSlingshotFlash--;
        if (this.rightSlingshotFlash > 0) this.rightSlingshotFlash--;
        if (this.plungerFlashTimer > 0) this.plungerFlashTimer--;

        // Plunger spring settle bounce: while the ball rests on the spring, run a damped
        // oscillation around the rest position so a landing reads as a small springy bounce.
        if (this.inPlungerLane && this.plungerForce === 0 && (this.plungerBounce !== 0 || this.plungerBounceVel !== 0)) {
            this.plungerBounceVel += -this.plungerBounce * 0.5; // pull back toward rest
            this.plungerBounceVel *= 0.75; // damping
            this.plungerBounce += this.plungerBounceVel;
            if (Math.abs(this.plungerBounce) < 0.15 && Math.abs(this.plungerBounceVel) < 0.15) {
                this.plungerBounce = 0;
                this.plungerBounceVel = 0;
            }
        }
        for (const bumper of this.bumpers) {
            bumper.update();
        }
        for (const target of this.targets) {
            target.update();
        }

        // 3. Update Pop-ups
        const activePopups: PopUpText[] = [];
        for (const popup of this.popups) {
            popup.life--;
            popup.pos.y -= 0.3; // Float up
            if (popup.life > 0) {
                activePopups.push(popup);
            }
        }
        this.popups = activePopups;

        // 4. Update Particles
        const activeParticles: Particle[] = [];
        for (const p of this.particles) {
            p.life--;
            p.pos = p.pos.add(p.vel);
            p.vel.y += 0.04; // Gravity drift
            p.vel = p.vel.mul(0.98); // Drag
            if (p.life > 0) {
                activeParticles.push(p);
            }
        }
        this.particles = activeParticles;

        // State Machine
        if (this.gameState === 'start') {
            // Wait for input to start
            if (BT.isPressed(BT.BTN_A, 0) || (BT.isPointerActive(0) && BT.isPressed(BT.BTN_POINTER_A, 0))) {
                this.gameState = 'playing';
                this.score = 0;
                this.lives = 3;
                this.extraLifeAwarded = false;
                this.lanesLit = [false, false, false];
                this.resetTable();
            }
            return;
        }

        if (this.gameState === 'gameover') {
            if (BT.isPressed(BT.BTN_A, 0) || (BT.isPointerActive(0) && BT.isPressed(BT.BTN_POINTER_A, 0))) {
                this.gameState = 'playing';
                this.score = 0;
                this.lives = 3;
                this.extraLifeAwarded = false;
                this.lanesLit = [false, false, false];
                this.resetTable();
            }
            return;
        }

        // --- PLAYING STATE ---

        // Combo Timer
        if (this.comboTimer > 0) {
            this.comboTimer--;
            if (this.comboTimer === 0) {
                this.comboMultiplier = 1;
            }
        }

        // Get Input Controls
        let leftActive = false;
        let rightActive = false;
        let plungerActive = false;

        // Touch/Mouse Input (Divided by screen areas, only if clicked/pressed)
        for (let i = 0; i < 2; i++) {
            if (BT.isPointerActive(i) && BT.isDown(BT.BTN_POINTER_A, i)) {
                const pt = BT.pointerPos(i);
                if (pt.x < 160) {
                    leftActive = true;
                } else if (pt.x >= 160 && pt.x < 250) {
                    rightActive = true;
                } else {
                    plungerActive = true;
                }
            }
        }

        // Keyboard Fallbacks
        if (BT.isDown(BT.BTN_LEFT, 0) || BT.isKeyDown('ArrowLeft') || BT.isKeyDown('KeyA') || BT.isKeyDown('KeyZ')) {
            leftActive = true;
        }
        if (BT.isDown(BT.BTN_RIGHT, 0) || BT.isKeyDown('ArrowRight') || BT.isKeyDown('KeyD') || BT.isKeyDown('KeyX')) {
            rightActive = true;
        }
        if (BT.isDown(BT.BTN_DOWN, 0) || BT.isKeyDown('ArrowDown') || BT.isDown(BT.BTN_A, 0) || BT.isKeyDown('Space') || BT.isKeyDown('KeyS')) {
            plungerActive = true;
        }

        // If plunger is locked, require releasing all launcher inputs first
        if (this.plungerLocked) {
            if (!plungerActive) {
                this.plungerLocked = false;
            } else {
                plungerActive = false;
            }
        }

        // Update Flippers
        this.leftFlipper.update(leftActive);
        this.rightFlipper.update(rightActive);

        // Update Plunger Charging
        if (plungerActive && this.inPlungerLane && this.plungerForce < this.maxPlungerForce) {
            this.plungerForce = Math.min(this.maxPlungerForce, this.plungerForce + 0.16);
            // Push ball down while charging
            this.ballPos.y = this.ballChargedY(this.plungerForce);
            this.ballVel.y = 0;
            this.ballVel.x = 0;
        }

        // Fire on release, or auto-fire at full power if the player overcharges (holds past max)
        const overcharged = plungerActive && this.inPlungerLane && this.plungerForce >= this.maxPlungerForce;
        if ((overcharged || !plungerActive) && this.plungerForce > 0) {
            if (this.inPlungerLane) {
                this.launchBall(overcharged);
            }
            this.plungerForce = 0;
        }

        // Check Extra Life (at 15,000 points)
        if (this.score >= 15000 && !this.extraLifeAwarded) {
            this.lives++;
            this.extraLifeAwarded = true;
            this.popups.push(new PopUpText(new Vec2(150, 100), "EXTRA BALL!", COLOR_WALL));
            this.shakeTimer = 20;
        }

        // Physics Sub-stepping (4x per frame for precision and collision safety)
        const subSteps = 4;
        const dt = 1.0 / subSteps;
        const gravity = new Vec2(0, 0.08);

        for (let step = 0; step < subSteps; step++) {
            this.prevBallPos = new Vec2(this.ballPos.x, this.ballPos.y);

            if (!this.inPlungerLane) {
                // Apply Gravity and Drag
                this.ballVel = this.ballVel.add(gravity.mul(dt));
                this.ballVel = this.ballVel.mul(Math.pow(0.994, dt));

                // Terminal Speed Clamp to prevent tunnelling
                const speed = this.ballVel.length();
                const maxSpeed = 9.5;
                if (speed > maxSpeed) {
                    this.ballVel = this.ballVel.normalize().mul(maxSpeed);
                }

                // Move Ball
                this.ballPos = this.ballPos.add(this.ballVel.mul(dt));

                // Rollover Lanes Check (crossing Y = 45 going down)
                if (this.ballPos.y >= 45 && this.prevBallPos.y < 45 && this.ballVel.y > 0) {
                    if (this.ballPos.x >= 115 && this.ballPos.x < 140) {
                        this.triggerRollover(0);
                    } else if (this.ballPos.x >= 140 && this.ballPos.x < 165) {
                        this.triggerRollover(1);
                    } else if (this.ballPos.x >= 165 && this.ballPos.x < 190) {
                        this.triggerRollover(2);
                    }
                }

                // One-way gate at the open top of the launcher lane (above the separator, y<60):
                // block a playfield ball from crossing INTO the lane, but only when it actually
                // crosses the separator line from the playfield side (left->right). A weak launch
                // travels straight up the lane column (vx~0) and never crosses from the left, so
                // it is left alone to fall straight back down and re-seat on the plunger instead
                // of being teleported sideways into play.
                if (this.ballPos.y < 60 && this.prevBallPos.x <= 250 && this.ballPos.x > 250) {
                    this.ballPos.x = 249;
                    this.ballVel.x = -Math.abs(this.ballVel.x) - 1.0;
                    this.spawnSparks(this.ballPos, COLOR_PARTICLE_CYAN, 3);
                }

                // Resolve Collisions
                this.resolveWallCollisions();
                this.resolveFlipperCollisions();
                this.resolveBumperCollisions();
                this.resolveTargetCollisions();

                // If the ball falls back down the lane, catch it on top of the spring again
                if (this.ballPos.x > 250 && this.ballVel.y >= 0 && this.ballPos.y >= this.ballRestY - 1.5) {
                    this.inPlungerLane = true;
                    // Kick off a small damped bounce scaled by how hard it landed
                    this.plungerBounce = 0;
                    this.plungerBounceVel = Math.min(this.ballVel.y * 0.6, 2.2);
                    this.ballVel.x = 0;
                    this.ballVel.y = 0;
                    this.ballPos.x = 260;
                    this.ballPos.y = this.ballRestY;
                }
            } else {
                // Ball is static on plunger - keep centered in lane, riding the settle bounce
                this.ballVel.x = 0;
                this.ballVel.y = 0;
                this.ballPos.x = 260;
                if (!plungerActive) {
                    this.ballPos.y = this.ballRestY + this.plungerBounce;
                }
            }
        }

        // Drain Out Hole check
        if (this.ballPos.y > 245) {
            this.lives--;
            this.comboMultiplier = 1;
            
            // Spawn drain sparks
            this.spawnSparks(new Vec2(150, 235), COLOR_PARTICLE_PINK, 15);
            this.shakeTimer = 15;

            if (this.lives <= 0) {
                this.gameState = 'gameover';
                // Save High Score
                if (this.score > this.highScore) {
                    this.highScore = this.score;
                    try {
                        localStorage.setItem('pinball_high_score', this.highScore.toString());
                    } catch (_) {}
                }
            } else {
                this.resetBall();
            }
        }
    }

    resolveWallCollisions(): void {
        for (const w of this.walls) {
            const D = w.p2.sub(w.p1);
            const len2 = D.dot(D);
            if (len2 === 0) continue;

            const BP = this.ballPos.sub(w.p1);
            let t = BP.dot(D) / len2;
            t = Math.max(0, Math.min(1, t));

            const C = w.p1.add(D.mul(t));
            const CB = this.ballPos.sub(C);
            const dist = CB.length();

            const collDist = this.ballRadius;

            if (dist < collDist) {
                const N = dist > 0.001 ? CB.mul(1 / dist) : new Vec2(0, -1);
                
                // Reposition ball
                this.ballPos = C.add(N.mul(collDist));

                // Reflect velocity
                const vn = this.ballVel.dot(N);
                if (vn < 0) {
                    const isSlingshot = w.isSlingshot;
                    const restitution = isSlingshot ? 1.4 : 0.65;
                    this.ballVel = this.ballVel.sub(N.mul(vn * (1.0 + restitution)));

                    if (isSlingshot) {
                        this.score += 50 * this.comboMultiplier;
                        this.shakeTimer = 8;
                        this.spawnSparks(C, COLOR_PARTICLE_CYAN, 8);
                        
                        this.popups.push(new PopUpText(C, `${50 * this.comboMultiplier}`, COLOR_SLINGSHOT));

                        if (w.p1.x < 150) {
                            this.leftSlingshotFlash = 8;
                        } else {
                            this.rightSlingshotFlash = 8;
                        }
                    } else {
                        // Tiny spark on hard hit
                        if (Math.abs(vn) > 2.0) {
                            this.spawnSparks(C, COLOR_WALL, 2);
                        }
                    }
                }
            }
        }
    }

    resolveFlipperCollisions(): void {
        // Left Flipper
        this.collideWithFlipper(this.leftFlipper);
        // Right Flipper
        this.collideWithFlipper(this.rightFlipper);
    }

    collideWithFlipper(flipper: Flipper): void {
        const P = flipper.pivot;
        const T = flipper.getTip();
        const D = T.sub(P);
        const len2 = D.dot(D);
        if (len2 === 0) return;

        const BP = this.ballPos.sub(P);
        let t = BP.dot(D) / len2;
        t = Math.max(0, Math.min(1, t));

        const C = P.add(D.mul(t));
        const CB = this.ballPos.sub(C);
        const dist = CB.length();

        // Include flipper width/thickness in collision radius
        const collDist = this.ballRadius + 2.0;

        if (dist < collDist) {
            const N = dist > 0.001 ? CB.mul(1 / dist) : new Vec2(0, -1);

            // Reposition ball
            this.ballPos = C.add(N.mul(collDist));

            // Compute linear velocity of flipper at contact point C
            const omega = flipper.angle - flipper.prevAngle;
            const distFromPivot = t * flipper.length;
            const tangent = new Vec2(-Math.sin(flipper.angle), Math.cos(flipper.angle));
            const vFlipper = tangent.mul(omega * distFromPivot);

            // Relative velocity
            const vRel = this.ballVel.sub(vFlipper);
            const vn = vRel.dot(N);

            if (vn < 0) {
                const restitution = 0.55;
                const vRelT = vRel.sub(N.mul(vn));
                const vRelN = N.mul(-vn * restitution);
                this.ballVel = vFlipper.add(vRelT).add(vRelN);

                // Check if flipper is active and flipping upward
                const isFlippingUp = flipper.isRight ? (omega > 0.001) : (omega < -0.001);
                if (isFlippingUp) {
                    const kickBoost = Math.abs(omega) * 11.5;
                    this.ballVel = this.ballVel.add(N.mul(kickBoost));
                    this.shakeTimer = 8;
                    this.spawnSparks(C, COLOR_FLIPPER, 6);
                    
                    // Reset combo on flipper hit to avoid bumper abuse
                    this.comboMultiplier = 1;
                }
            }
        }
    }

    resolveBumperCollisions(): void {
        for (const b of this.bumpers) {
            const CB = this.ballPos.sub(b.pos);
            const dist = CB.length();
            const minDist = b.radius + this.ballRadius;

            if (dist < minDist) {
                const N = dist > 0.001 ? CB.mul(1 / dist) : new Vec2(0, -1);

                // Reposition ball
                this.ballPos = b.pos.add(N.mul(minDist));

                const vn = this.ballVel.dot(N);
                if (vn < 0) {
                    // Push away with kick velocity + multiplier boost
                    const basePush = 2.4;
                    const restitution = 1.35;
                    const speed = Math.max(this.ballVel.length() * restitution, basePush);
                    this.ballVel = N.mul(speed);

                    // Multiplier
                    const addedScore = b.scoreValue * this.comboMultiplier;
                    this.score += addedScore;

                    // Juice
                    b.flashTimer = 8;
                    this.shakeTimer = 10;
                    this.spawnSparks(this.ballPos, COLOR_PARTICLE_PINK, 12);
                    
                    // Spawn popups and increase combo multiplier
                    this.popups.push(new PopUpText(b.pos.add(new Vec2(-10, -12)), `+${addedScore}`, COLOR_BUMPER));
                    
                    this.comboMultiplier = Math.min(10, this.comboMultiplier + 1);
                    this.comboTimer = 180; // 3 seconds to keep combo alive
                }
            }
        }
    }

    resolveTargetCollisions(): void {
        for (const t of this.targets) {
            const r = t.rect;
            const b = this.ballPos;
            const rad = this.ballRadius;

            // Closest point on target bounding box
            const cx = Math.max(r.x, Math.min(b.x, r.x + r.width));
            const cy = Math.max(r.y, Math.min(b.y, r.y + r.height));

            const C = new Vec2(cx, cy);
            const CB = b.sub(C);
            const dist = CB.length();

            if (dist < rad) {
                const N = dist > 0.001 ? CB.mul(1 / dist) : new Vec2(0, -1);

                // Reposition ball
                this.ballPos = C.add(N.mul(rad));

                const vn = this.ballVel.dot(N);
                if (vn < 0) {
                    const restitution = 0.8;
                    this.ballVel = this.ballVel.sub(N.mul(vn * (1.0 + restitution)));

                    if (!t.lit) {
                        t.lit = true;
                        t.flashTimer = 12;
                        const addedScore = t.scoreValue * this.comboMultiplier;
                        this.score += addedScore;
                        this.shakeTimer = 6;
                        this.spawnSparks(C, COLOR_PARTICLE_CYAN, 8);
                        
                        this.popups.push(new PopUpText(C.add(new Vec2(-8, -10)), `+${addedScore}`, COLOR_TARGET));
                        
                        this.checkAllTargetsLit();
                    } else {
                        // Already lit target gives minor points
                        this.score += 50;
                        t.flashTimer = 4;
                        this.spawnSparks(C, COLOR_TARGET_LIT, 3);
                    }
                }
            }
        }
    }

    // --- DRAWING WRAPPERS WITH SCREENSHAKE AND SAFE TYPES ---

    toI(v: Vec2): Vector2i {
        return new Vector2i(
            Math.floor(v.x + this.shakeOffset.x),
            Math.floor(v.y + this.shakeOffset.y)
        );
    }

    drawLine(p1: Vec2, p2: Vec2, color: number): void {
        BT.drawLine(this.toI(p1), this.toI(p2), color);
    }

    drawPixel(p: Vec2, color: number): void {
        BT.drawPixel(this.toI(p), color);
    }

    drawRectFill(r: Rect2i, color: number): void {
        BT.drawRectFill(
            new Rect2i(
                r.x + Math.floor(this.shakeOffset.x),
                r.y + Math.floor(this.shakeOffset.y),
                r.width,
                r.height
            ),
            color
        );
    }

    drawRect(r: Rect2i, color: number): void {
        BT.drawRect(
            new Rect2i(
                r.x + Math.floor(this.shakeOffset.x),
                r.y + Math.floor(this.shakeOffset.y),
                r.width,
                r.height
            ),
            color
        );
    }

    drawCircleFill(center: Vec2, radius: number, color: number): void {
        const cy = Math.floor(center.y + this.shakeOffset.y);
        const cx = Math.floor(center.x + this.shakeOffset.x);
        for (let dy = -radius; dy <= radius; dy++) {
            const dx = Math.round(Math.sqrt(radius * radius - dy * dy));
            const x1 = cx - dx;
            const x2 = cx + dx;
            const y = cy + dy;
            BT.drawLine(new Vector2i(x1, y), new Vector2i(x2, y), color);
        }
    }

    systemPrint(pos: Vec2, color: number, text: string): void {
        BT.systemPrint(this.toI(pos), color, text);
    }

    // --- RENDER CODE ---

    render(): void {
        // Paint background
        BT.clear(COLOR_BACKGROUND);

        if (this.gameState === 'start') {
            this.renderStartScreen();
            return;
        }

        if (this.gameState === 'gameover') {
            this.renderGameOverScreen();
            return;
        }

        // Draw HUD / Side Panels (No screenshake for UI text)
        this.renderHUD();

        // Draw Table Walls and Slingshots
        this.renderTableFrame();

        // Draw Rollover Lanes Letters
        this.renderRolloverLanes();

        // Draw Drop Targets
        for (const t of this.targets) {
            const color = t.flashTimer > 0 ? COLOR_BUMPER_LIT : (t.lit ? COLOR_TARGET : COLOR_TARGET_LIT);
            // Draw filled target or outline
            if (t.lit) {
                this.drawRectFill(t.rect, color);
            } else {
                this.drawRect(t.rect, color);
            }
        }

        // Draw Bumpers
        for (const b of this.bumpers) {
            const color = b.flashTimer > 0 ? COLOR_BUMPER_LIT : COLOR_BUMPER;
            // Draw glowing outer ring
            this.drawCircleFill(b.pos, b.radius, color);
            // Draw inner dark center
            this.drawCircleFill(b.pos, b.radius - 3, COLOR_BACKGROUND);
            // Draw central dot
            this.drawCircleFill(b.pos, 1.5, COLOR_WALL);
        }

        // Draw Plunger
        this.renderPlunger();

        // Draw Flippers
        this.renderFlipper(this.leftFlipper);
        this.renderFlipper(this.rightFlipper);

        // Draw Particles
        for (const p of this.particles) {
            this.drawPixel(p.pos, p.color);
        }

        // Draw Pop-ups
        for (const popup of this.popups) {
            this.systemPrint(popup.pos, popup.color, popup.text);
        }

        // Draw Ball (always visible)
        // Draw filled ball body
        this.drawCircleFill(this.ballPos, this.ballRadius, COLOR_BALL);
        // Draw small metallic highlight dot
        const highlightOffset = new Vec2(-1.2, -1.2);
        this.drawPixel(this.ballPos.add(highlightOffset), COLOR_BUMPER_LIT);
    }

    renderStartScreen(): void {
        // Cyberpunk retro style title screen
        const title = "P I N B A L L";
        const titleSize = BT.systemPrintMeasure(title);
        const tx = Math.floor((this.screen.x - titleSize.x) / 2);
        BT.systemPrint(new Vector2i(tx, 60), COLOR_WALL, title);
        
        const sub = "NEON EDITION";
        const subSize = BT.systemPrintMeasure(sub);
        const sx = Math.floor((this.screen.x - subSize.x) / 2);
        BT.systemPrint(new Vector2i(sx, 76), COLOR_FLIPPER, sub);

        // Decorative borders
        BT.drawLine(new Vector2i(50, 95), new Vector2i(270, 95), COLOR_SLINGSHOT);
        BT.drawLine(new Vector2i(50, 155), new Vector2i(270, 155), COLOR_SLINGSHOT);

        const prompt = "TAP SCREEN OR PRESS SPACE";
        const promptSize = BT.systemPrintMeasure(prompt);
        const px = Math.floor((this.screen.x - promptSize.x) / 2);
        // Flashing prompt text
        const promptColor = (BT.ticks % 40 < 20) ? COLOR_TEXT : COLOR_TEXT_DIM;
        BT.systemPrint(new Vector2i(px, 120), promptColor, prompt);

        // Instructions
        BT.systemPrint(new Vector2i(60, 175), COLOR_TEXT_DIM, "LEFT / A / Z  - Left Flipper");
        BT.systemPrint(new Vector2i(60, 187), COLOR_TEXT_DIM, "RIGHT / D / X - Right Flipper");
        BT.systemPrint(new Vector2i(60, 199), COLOR_TEXT_DIM, "DOWN / SPACE  - Plunger (Hold)");
    }

    renderGameOverScreen(): void {
        const title = "GAME OVER";
        const titleSize = BT.systemPrintMeasure(title);
        const tx = Math.floor((this.screen.x - titleSize.x) / 2);
        BT.systemPrint(new Vector2i(tx, 70), COLOR_FLIPPER, title);

        const scoreText = `Final Score: ${this.score}`;
        const scoreSize = BT.systemPrintMeasure(scoreText);
        const sx = Math.floor((this.screen.x - scoreSize.x) / 2);
        BT.systemPrint(new Vector2i(sx, 95), COLOR_TEXT, scoreText);

        const highText = `Best Score: ${this.highScore}`;
        const highSize = BT.systemPrintMeasure(highText);
        const hx = Math.floor((this.screen.x - highSize.x) / 2);
        BT.systemPrint(new Vector2i(hx, 110), COLOR_WALL, highText);

        const prompt = "TAP OR PRESS SPACE TO RETRY";
        const promptSize = BT.systemPrintMeasure(prompt);
        const px = Math.floor((this.screen.x - promptSize.x) / 2);
        const promptColor = (BT.ticks % 40 < 20) ? COLOR_TEXT : COLOR_TEXT_DIM;
        BT.systemPrint(new Vector2i(px, 145), promptColor, prompt);
    }

    renderHUD(): void {
        // Left Sidebar stats
        BT.systemPrint(new Vector2i(6, 40), COLOR_TEXT_DIM, "SCORE");
        BT.systemPrint(new Vector2i(6, 52), COLOR_WALL, this.score.toString());

        BT.systemPrint(new Vector2i(6, 90), COLOR_TEXT_DIM, "BEST");
        BT.systemPrint(new Vector2i(6, 102), COLOR_FLIPPER, this.highScore.toString());

        BT.systemPrint(new Vector2i(6, 140), COLOR_TEXT_DIM, "BALLS");
        // Draw remaining balls as little circles
        for (let i = 0; i < 3; i++) {
            const x = 8 + i * 11;
            const y = 156;
            if (i < this.lives) {
                // Lit ball
                BT.drawRectFill(new Rect2i(x, y, 6, 6), COLOR_BALL);
            } else {
                // Outlined lost ball
                BT.drawRect(new Rect2i(x, y, 6, 6), COLOR_TEXT_DIM);
            }
        }

        // Combo indicator
        if (this.comboMultiplier > 1) {
            BT.systemPrint(new Vector2i(6, 185), COLOR_BUMPER, `COMBO`);
            BT.systemPrint(new Vector2i(6, 197), COLOR_BUMPER, `X${this.comboMultiplier}`);
            // Small combo timer bar
            const barWidth = Math.floor((this.comboTimer / 180) * 38);
            BT.drawRectFill(new Rect2i(6, 209, barWidth, 3), COLOR_BUMPER);
        }

        // Right Sidebar instructions
        BT.systemPrint(new Vector2i(277, 40), COLOR_TEXT_DIM, "KEYS");
        BT.systemPrint(new Vector2i(277, 55), COLOR_WALL, "<-  A");
        BT.systemPrint(new Vector2i(277, 65), COLOR_TEXT_DIM, "Left Flip");
        
        BT.systemPrint(new Vector2i(277, 85), COLOR_WALL, "->  D");
        BT.systemPrint(new Vector2i(277, 95), COLOR_TEXT_DIM, "Right Flip");

        BT.systemPrint(new Vector2i(277, 115), COLOR_WALL, "SPACE");
        BT.systemPrint(new Vector2i(277, 125), COLOR_TEXT_DIM, "Launcher");

        // Small indicator when launcher holds charge
        if (this.plungerForce > 0) {
            const height = Math.floor((this.plungerForce / this.maxPlungerForce) * 30);
            // Bar turns strobe-white as it tops out, signalling an imminent overcharge launch
            const nearMax = this.plungerForce >= this.maxPlungerForce - 0.2;
            const barColor = nearMax && (BT.ticks % 4 < 2) ? COLOR_BUMPER_LIT : COLOR_FLIPPER;
            BT.drawRectFill(new Rect2i(282, 170 + (30 - height), 8, height), barColor);
            BT.drawRect(new Rect2i(282, 170, 8, 30), COLOR_TEXT_DIM);
            BT.systemPrint(new Vector2i(277, 205), COLOR_FLIPPER, "READY");
        }

        // Megatresk: burst overlaid on the charge gauge after a full-power auto-launch
        if (this.plungerFlashTimer > 0) {
            const cx = 286;
            const cy = 185;
            const age = 14 - this.plungerFlashTimer; // 0..14
            const reach = age + 4;
            const flashColor = this.plungerFlashTimer % 2 === 0 ? COLOR_BUMPER_LIT : COLOR_BUMPER;
            // Expanding shock frame
            BT.drawRect(new Rect2i(cx - reach, cy - reach, reach * 2, reach * 2), flashColor);
            // Radiating spokes
            for (let a = 0; a < 8; a++) {
                const ang = (a / 8) * Math.PI * 2;
                const inner = new Vec2(cx + Math.cos(ang) * 3, cy + Math.sin(ang) * 3);
                const outer = new Vec2(cx + Math.cos(ang) * (reach + 3), cy + Math.sin(ang) * (reach + 3));
                this.drawLine(inner, outer, flashColor);
            }
            BT.systemPrint(new Vector2i(276, 205), flashColor, "MAX!!");
        }
    }

    renderTableFrame(): void {
        // Draw static lines
        for (const w of this.walls) {
            if (w.isSlingshot) {
                // Hypotenuse line of slingshot
                const flash = (w.p1.x < 150) ? (this.leftSlingshotFlash > 0) : (this.rightSlingshotFlash > 0);
                const color = flash ? COLOR_BUMPER_LIT : COLOR_SLINGSHOT;
                this.drawLine(w.p1, w.p2, color);

                // Draw filled triangles for slingshots backing
                const px = w.p1.x < 150 ? 70 : 230;
                // Slingshot backing shapes
                if (flash) {
                    this.drawLine(new Vec2(px, 150), new Vec2(px, 185), COLOR_BUMPER_LIT);
                    this.drawLine(new Vec2(px, 185), new Vec2(w.p2.x, 185), COLOR_BUMPER_LIT);
                } else {
                    this.drawLine(new Vec2(px, 150), new Vec2(px, 185), COLOR_SLINGSHOT);
                    this.drawLine(new Vec2(px, 185), new Vec2(w.p2.x, 185), COLOR_SLINGSHOT);
                }
            } else {
                // General wall line
                this.drawLine(w.p1, w.p2, COLOR_WALL);
            }
        }
    }

    renderRolloverLanes(): void {
        // Letters A, B, C inside the top lanes
        // Lane A center X=127, Lane B center X=152, Lane C center X=177
        const letters = ["A", "B", "C"];
        for (let i = 0; i < 3; i++) {
            const color = this.lanesLit[i] ? COLOR_TARGET : COLOR_TEXT_DIM;
            this.systemPrint(new Vec2(125 + i * 25, 26), color, letters[i]);
        }
    }

    renderPlunger(): void {
        const plungerX = 260;
        const charge = this.plungerForce / this.maxPlungerForce; // 0..1
        const floorY = this.plungerFloorY; // tube floor; spring stands on it
        // Plunger tip = bottom of the ball while it sits in the tube; once launched the spring
        // springs back to its uncharged rest position and waits empty.
        const tipY = Math.floor(this.inPlungerLane ? this.ballPos.y + this.ballRadius : this.plungerRestTopY);

        // Tip plate the ball sits on
        this.drawLine(new Vec2(plungerX - 4, tipY), new Vec2(plungerX + 4, tipY), COLOR_PLUNGER);

        // Spring coils from the tip down to the floor. Charging shortens the span and widens the
        // coils (tension), so loading the plunger reads as a spring being compressed.
        const segments = 6;
        const amp = 3 + Math.floor(charge * 3); // 3..6 px as it tensions
        const span = floorY - tipY;
        let lastX = plungerX;
        let lastY = tipY;
        for (let i = 1; i <= segments; i++) {
            const nextY = tipY + (span / segments) * i;
            const sign = i % 2 === 0 ? 1 : -1;
            const nextX = i === segments ? plungerX : plungerX + sign * amp;
            this.drawLine(new Vec2(lastX, lastY), new Vec2(nextX, nextY), COLOR_PLUNGER);
            lastX = nextX;
            lastY = nextY;
        }
    }

    renderFlipper(flipper: Flipper): void {
        const p = flipper.pivot;
        const t = flipper.getTip();

        // Tapered look: draw pivot circle and tip circle
        this.drawCircleFill(p, 3.5, COLOR_FLIPPER);
        this.drawCircleFill(t, 2, COLOR_FLIPPER);

        // Connect circles with outline lines
        const dx = t.x - p.x;
        const dy = t.y - p.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len > 0) {
            // Perpendicular unit vector
            const px = -dy / len;
            const py = dx / len;

            // Offset points to create thickness
            const p1 = new Vec2(p.x + px * 2, p.y + py * 2);
            const p2 = new Vec2(p.x - px * 2, p.y - py * 2);
            const t1 = new Vec2(t.x + px * 1.2, t.y + py * 1.2);
            const t2 = new Vec2(t.x - px * 1.2, t.y - py * 1.2);

            this.drawLine(p1, t1, COLOR_FLIPPER);
            this.drawLine(p2, t2, COLOR_FLIPPER);
            this.drawLine(t1, t2, COLOR_FLIPPER);

            // Fill flipper body
            const steps = 6;
            for (let i = 1; i < steps; i++) {
                const ratio = i / steps;
                const thick = 2.0 - ratio * 0.8;
                const mid = p.add(t.sub(p).mul(ratio));
                this.drawLine(new Vec2(mid.x + px * thick, mid.y + py * thick), new Vec2(mid.x - px * thick, mid.y - py * thick), COLOR_FLIPPER);
            }
        }
    }
}

// Bootstrapping the Game with BLIT386
bootstrap(Game);
