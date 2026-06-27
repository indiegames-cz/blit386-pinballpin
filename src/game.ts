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

// Color themes. The start-screen easter egg (press T) cycles through these, repainting the
// entire 16-slot palette and swapping the title's "<NAME> EDITION" subtitle. Each theme lists
// its 15 colors in palette-slot order (slot 1..15 = COLOR_BACKGROUND..COLOR_PLUNGER); slot 0
// is always transparent and never set. NEON (index 0) is the stock look.
interface Theme {
    name: string;
    colors: [number, number, number][];
}

const THEMES: Theme[] = [
    {
        name: 'NEON',
        colors: [
            [11, 10, 22],     // BACKGROUND  - deep dark violet
            [0, 230, 255],    // WALL        - bright neon cyan
            [255, 0, 127],    // FLIPPER     - electric pink
            [245, 250, 255],  // BALL        - glowing cool white
            [255, 0, 180],    // BUMPER      - hot magenta
            [255, 255, 255],  // BUMPER_LIT  - strobe white
            [0, 255, 120],    // TARGET      - bright green
            [200, 255, 220],  // TARGET_LIT  - pale bright green
            [0, 160, 255],    // SLINGSHOT   - deep sky blue
            [245, 245, 250],  // TEXT        - crystal white
            [110, 110, 140],  // TEXT_DIM    - muted purple-gray
            [0, 255, 240],    // PARTICLE_CYAN
            [255, 0, 200],    // PARTICLE_PINK
            [255, 128, 0],    // PARTICLE_ORANGE
            [160, 160, 180]   // PLUNGER     - metallic gray
        ]
    },
    {
        name: 'PUMPKIN',
        colors: [
            [25, 12, 5],      // BACKGROUND  - charred brown
            [255, 140, 0],    // WALL        - bright pumpkin orange
            [255, 70, 0],     // FLIPPER     - deep orange-red
            [255, 240, 200],  // BALL        - candle cream
            [255, 120, 20],   // BUMPER      - pumpkin
            [255, 235, 130],  // BUMPER_LIT  - glowing yellow
            [150, 200, 40],   // TARGET      - vine green
            [215, 240, 150],  // TARGET_LIT  - pale lime
            [200, 90, 10],    // SLINGSHOT   - burnt amber
            [255, 235, 200],  // TEXT        - cream
            [140, 85, 40],    // TEXT_DIM    - dim brown
            [255, 175, 40],   // PARTICLE_CYAN  -> amber sparks
            [255, 210, 80],   // PARTICLE_PINK  -> gold sparks
            [255, 100, 0],    // PARTICLE_ORANGE
            [120, 80, 50]     // PLUNGER     - dark wood
        ]
    },
    {
        name: 'NOIR',
        colors: [
            [10, 10, 12],     // BACKGROUND  - near black
            [230, 230, 235],  // WALL        - white
            [180, 180, 185],  // FLIPPER     - light gray
            [255, 255, 255],  // BALL        - pure white
            [160, 160, 165],  // BUMPER      - mid gray
            [255, 255, 255],  // BUMPER_LIT  - white
            [200, 200, 205],  // TARGET      - light gray
            [240, 240, 245],  // TARGET_LIT  - bright gray
            [135, 135, 140],  // SLINGSHOT   - gray
            [245, 245, 250],  // TEXT        - white
            [100, 100, 105],  // TEXT_DIM    - dim gray
            [220, 220, 225],  // PARTICLE_CYAN  -> light gray
            [180, 180, 185],  // PARTICLE_PINK  -> gray
            [140, 140, 145],  // PARTICLE_ORANGE -> dark gray
            [110, 110, 115]   // PLUNGER     - gray
        ]
    },
    {
        name: 'RAINBOW',
        colors: [
            [15, 8, 30],      // BACKGROUND  - deep indigo
            [255, 40, 40],    // WALL        - red
            [255, 0, 200],    // FLIPPER     - magenta
            [255, 255, 255],  // BALL        - white
            [255, 220, 0],    // BUMPER      - yellow
            [255, 255, 255],  // BUMPER_LIT  - white
            [0, 255, 80],     // TARGET      - green
            [180, 255, 200],  // TARGET_LIT  - pale green
            [40, 120, 255],   // SLINGSHOT   - blue
            [255, 255, 255],  // TEXT        - white
            [150, 120, 200],  // TEXT_DIM    - soft purple
            [0, 230, 255],    // PARTICLE_CYAN
            [255, 0, 180],    // PARTICLE_PINK
            [255, 150, 0],    // PARTICLE_ORANGE
            [200, 150, 255]   // PLUNGER     - lavender
        ]
    },
    {
        name: 'TERMINAL',
        colors: [
            [0, 12, 4],       // BACKGROUND  - black-green
            [0, 255, 80],     // WALL        - bright green
            [0, 200, 60],     // FLIPPER     - green
            [180, 255, 180],  // BALL        - pale green
            [0, 220, 70],     // BUMPER      - green
            [170, 255, 170],  // BUMPER_LIT  - bright pale green
            [0, 255, 100],    // TARGET      - green
            [200, 255, 200],  // TARGET_LIT  - pale green
            [0, 150, 50],     // SLINGSHOT   - dark green
            [120, 255, 120],  // TEXT        - phosphor green
            [0, 100, 40],     // TEXT_DIM    - dim green
            [0, 255, 120],    // PARTICLE_CYAN
            [70, 255, 70],    // PARTICLE_PINK  -> green
            [0, 200, 80],     // PARTICLE_ORANGE -> green
            [0, 120, 40]      // PLUNGER     - dark green
        ]
    }
];

// Difficulty levels. Hardcore is the stock table (today's default). Easier modes get
// longer flippers and earn a "save platform" shield above the drain every 500 points.
type Difficulty = 'baby' | 'normal' | 'hardcore';

interface DifficultyDef {
    key: Difficulty;
    name: string;
    iconRadius: number;   // ball-icon size on the select screen (bigger ball = easier)
    flipperLength: number; // physical flipper reach (longer = easier to save the ball)
    maxShields: number;    // max save platforms active at once (0 = none); one earned per 500 pts
    desc: string;          // one-line blurb shown under the selection
}

const DIFFICULTIES: DifficultyDef[] = [
    { key: 'baby', name: 'BABY', iconRadius: 9, flipperLength: 54, maxShields: 3, desc: 'SUPER LONG FLIPPERS + SHIELDS' },
    { key: 'normal', name: 'NORMAL', iconRadius: 6, flipperLength: 42, maxShields: 1, desc: 'BIGGER FLIPPERS + SHIELDS' },
    { key: 'hardcore', name: 'HARDCORE', iconRadius: 4, flipperLength: 34, maxShields: 0, desc: 'STOCK FLIPPERS - NO MERCY' }
];

// Score needed to earn each successive shield, indexed by total-shields-earned-this-game.
// 1st at 500, 2nd at 2000, then the 3rd and every shield after it cost another 10000 each
// (3rd at 10000, 4th at 20000, 5th at 30000, ...). The escalating cost past the 2nd keeps a
// destroyed shield from refilling for free once the score is already high.
const SHIELD_THRESHOLDS = [500, 2000];
const SHIELD_THRESHOLD_STEP = 10000;

// Baby-mode flipper shrink: the super-long baby flippers lose this many pixels of reach for
// every BABY_SHRINK_STEP_SCORE points scored, easing the player down toward NORMAL length.
// Clamped so they never shrink past the NORMAL flipper length.
const BABY_SHRINK_PER_STEP = 5;
const BABY_SHRINK_STEP_SCORE = 10000;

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
    angle: number;
    isRight: boolean;
    // Angular velocity in radians per FULL frame (independent of sub-step size).
    // The collision code uses this for the contact velocity and flip kick so the
    // feel stays the same no matter how finely the rotation is sub-stepped.
    angVel = 0;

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
        this.isRight = isRight;
    }

    // Advance the flipper by one physics sub-step. `frac` is the sub-step size as a
    // fraction of a frame (e.g. 0.25 for 4x sub-stepping). Stepping the rotation in
    // lockstep with the ball keeps the flipper's per-sub-step tip sweep under the
    // collision capture radius, which is what prevents the ball from tunnelling
    // through a fast-moving flipper. minAngle is the idle angle, maxAngle the flipped
    // angle; the sign of (target - angle) handles both left and right flippers.
    step(active: boolean, frac: number) {
        const target = active ? this.maxAngle : this.minAngle;
        const speed = active ? this.flipSpeed : this.returnSpeed;
        const dir = Math.sign(target - this.angle);
        let next = this.angle + dir * speed * frac;
        // Do not overshoot the target angle.
        if ((dir > 0 && next > target) || (dir < 0 && next < target)) {
            next = target;
        }
        // Convert the per-sub-step delta back to a per-frame angular velocity.
        this.angVel = frac > 0 ? (next - this.angle) / frac : 0;
        this.angle = next;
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

// Save platform: a one-shot horizontal shield that hangs above the drain in the easier
// modes. It catches a ball dropping straight down, kicks it back up with an explosion, and
// destroys itself on contact.
class SavePlatform {
    spawnFlash = 10;
    constructor(
        public pos: Vec2, // center point
        public width: number
    ) {}
}

class Game {
    screen: Vector2i = new Vector2i(320, 240);

    // Game state
    gameState: 'start' | 'playing' | 'gameover' = 'start';
    // Active color theme (index into THEMES). Cycled by the start-screen (T) easter egg.
    themeIndex = 0;
    score = 0;
    // Each difficulty keeps its own high score (persisted under its own key).
    highScores: Record<Difficulty, number> = { baby: 0, normal: 0, hardcore: 0 };
    lives = 3;
    extraLifeAwarded = false;

    // Difficulty. The start screen cursor defaults to Hardcore (index 2 = today's level).
    difficulty: Difficulty = 'hardcore';
    selectedDifficultyIndex = 2;

    // Save platforms (easier modes only): list of active shields + how many shields have
    // been earned so far this game (indexes into SHIELD_THRESHOLDS for the next one).
    savePlatforms: SavePlatform[] = [];
    shieldsEarned = 0;

    // Ball state
    ballPos: Vec2 = new Vec2(260, 220);
    ballVel: Vec2 = new Vec2(0, 0);
    ballRadius = 3.5;
    inPlungerLane = true;
    prevBallPos: Vec2 = new Vec2(260, 220);

    // Tilt-nudge anti-stuck: track where the ball was anchored and how many frames it has
    // sat roughly still. A wedged ball (e.g. pinned against a target, draining score forever)
    // gets auto-nudged loose after ~1 second, mimicking a player bumping the machine.
    stuckAnchor: Vec2 = new Vec2(260, 220);
    stuckTimer = 0;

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

        // Paint the active color theme into the palette (defaults to NEON).
        this.applyTheme(this.themeIndex);

        // Load per-difficulty high scores from localStorage (safely)
        for (const def of DIFFICULTIES) {
            try {
                const saved = localStorage.getItem(`pinball_high_score_${def.key}`);
                if (saved) {
                    this.highScores[def.key] = parseInt(saved, 10) || 0;
                }
            } catch (_) {
                this.highScores[def.key] = 0;
            }
        }

        this.resetTable();

        return true;
    }

    get difficultyDef(): DifficultyDef {
        return DIFFICULTIES.find((d) => d.key === this.difficulty) ?? DIFFICULTIES[2];
    }

    // High score for the difficulty currently being played.
    get highScore(): number {
        return this.highScores[this.difficulty];
    }

    resetTable(): void {
        // Flipper reach scales with difficulty (longer = easier to keep the ball alive).
        const flipperLength = this.difficultyDef.flipperLength;

        // Construct Flippers
        // Left Flipper: pivot (95, 215), min angle 20 deg down (0.35 rad), max angle 25 deg up (-0.44 rad)
        this.leftFlipper = new Flipper(
            new Vec2(95, 215),
            flipperLength,
            20 * Math.PI / 180,
            -25 * Math.PI / 180,
            0.18,
            0.09,
            false
        );

        // Right Flipper: pivot (205, 215), min angle 160 deg down (2.79 rad), max angle 205 deg up (3.58 rad)
        this.rightFlipper = new Flipper(
            new Vec2(205, 215),
            flipperLength,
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
        this.stuckAnchor = new Vec2(this.ballPos.x, this.ballPos.y);
        this.stuckTimer = 0;
    }

    // Tilt nudge: free a ball that has been wedged in place by kicking it in a random
    // upward direction, as if the player bumped the cabinet. Resets the combo so the
    // endless-scoring exploit a wedge enables is not rewarded.
    nudgeBall(): void {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * (Math.PI * 0.8); // mostly up, +/-72deg
        const speed = 4.0 + Math.random() * 1.5;
        this.ballVel = new Vec2(Math.cos(angle), Math.sin(angle)).mul(speed);
        this.inPlungerLane = false;
        this.comboMultiplier = 1;
        this.comboTimer = 0;
        this.shakeTimer = 14;
        this.spawnSparks(new Vec2(this.ballPos.x, this.ballPos.y), COLOR_PARTICLE_ORANGE, 10);
        this.popups.push(new PopUpText(this.ballPos.add(new Vec2(-12, -12)), "NUDGE!", COLOR_TEXT));
    }

    // Horizontal centers of the three difficulty columns on the select screen.
    static SELECT_CENTERS = [80, 160, 240];

    // Begin a run with the currently selected difficulty (used by both start and game over).
    startGame(): void {
        this.difficulty = DIFFICULTIES[this.selectedDifficultyIndex].key;
        this.gameState = 'playing';
        this.score = 0;
        this.lives = 3;
        this.extraLifeAwarded = false;
        this.lanesLit = [false, false, false];
        this.savePlatforms = [];
        this.shieldsEarned = 0;
        this.resetTable();
    }

    // Rebuild the 16-color palette from a theme and push it to the engine. Slot 0 stays
    // transparent; slots 1..15 come from the theme's color list in order.
    applyTheme(index: number): void {
        const theme = THEMES[index];
        const palette = BT.paletteCreate(16);
        for (let i = 0; i < theme.colors.length; i++) {
            const [r, g, b] = theme.colors[i];
            palette.set(i + 1, new Color32(r, g, b));
        }
        BT.paletteSet(palette);
    }

    updateStartScreen(): void {
        // Easter egg: (T) cycles the color theme (NEON -> PUMPKIN -> NOIR -> RAINBOW ->
        // TERMINAL -> back to NEON), repainting the whole palette live.
        if (BT.isKeyPressed('KeyT')) {
            this.themeIndex = (this.themeIndex + 1) % THEMES.length;
            this.applyTheme(this.themeIndex);
        }

        // Left/right (arrows or A/D) move the cursor between difficulty columns.
        if (BT.isPressed(BT.BTN_LEFT, 0) || BT.isKeyPressed('ArrowLeft') || BT.isKeyPressed('KeyA')) {
            this.selectedDifficultyIndex = Math.max(0, this.selectedDifficultyIndex - 1);
        }
        if (BT.isPressed(BT.BTN_RIGHT, 0) || BT.isKeyPressed('ArrowRight') || BT.isKeyPressed('KeyD')) {
            this.selectedDifficultyIndex = Math.min(DIFFICULTIES.length - 1, this.selectedDifficultyIndex + 1);
        }

        // Space / Enter confirms and launches.
        if (BT.isPressed(BT.BTN_A, 0) || BT.isKeyPressed('Enter')) {
            this.startGame();
            return;
        }

        // Touch: tapping a column selects it; tapping the already-selected column (or the
        // lower prompt area) starts the game.
        if (BT.isPointerActive(0) && BT.isPressed(BT.BTN_POINTER_A, 0)) {
            const p = BT.pointerPos(0);
            if (p.y < 140) {
                let best = 0;
                let bestDist = Infinity;
                for (let i = 0; i < Game.SELECT_CENTERS.length; i++) {
                    const d = Math.abs(p.x - Game.SELECT_CENTERS[i]);
                    if (d < bestDist) {
                        bestDist = d;
                        best = i;
                    }
                }
                if (best === this.selectedDifficultyIndex) {
                    this.startGame();
                } else {
                    this.selectedDifficultyIndex = best;
                }
            } else {
                this.startGame();
            }
        }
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

    // Score required to earn the (index+1)-th shield. The first few come from the fixed
    // table; every shield past it costs another SHIELD_THRESHOLD_STEP than the previous.
    shieldThresholdFor(index: number): number {
        if (index < SHIELD_THRESHOLDS.length) {
            return SHIELD_THRESHOLDS[index];
        }
        return (index - SHIELD_THRESHOLDS.length + 1) * SHIELD_THRESHOLD_STEP;
    }

    // Spawn a save platform centered over the drain. Each extra shield stacks slightly higher.
    spawnSavePlatform(): void {
        const layer = this.savePlatforms.length; // 0..3
        const y = 202 - layer * 9;
        const pos = new Vec2(150, y);
        this.savePlatforms.push(new SavePlatform(pos, 36));
        this.spawnSparks(pos, COLOR_PARTICLE_CYAN, 8);
        this.popups.push(new PopUpText(new Vec2(126, y - 12), "SHIELD UP", COLOR_TARGET));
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
        for (const plat of this.savePlatforms) {
            if (plat.spawnFlash > 0) plat.spawnFlash--;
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
            this.updateStartScreen();
            return;
        }

        if (this.gameState === 'gameover') {
            // Esc / Q returns to the difficulty select screen.
            if (BT.isKeyPressed('Escape') || BT.isKeyPressed('KeyQ')) {
                this.gameState = 'start';
                return;
            }
            if (BT.isPressed(BT.BTN_A, 0) || (BT.isPointerActive(0) && BT.isPressed(BT.BTN_POINTER_A, 0))) {
                this.startGame();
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

        // Flippers are advanced inside the sub-step loop below (not here), so each
        // collision pass sees an intermediate rotation angle instead of the final one.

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

        // Baby mode: gradually shrink the over-long flippers as the score climbs, easing the
        // player toward NORMAL reach by BABY_SHRINK_PER_STEP px every BABY_SHRINK_STEP_SCORE points.
        if (this.difficulty === 'baby') {
            const babyLength = this.difficultyDef.flipperLength;
            const normalLength = DIFFICULTIES.find((d) => d.key === 'normal')?.flipperLength ?? babyLength;
            const steps = Math.floor(this.score / BABY_SHRINK_STEP_SCORE);
            const targetLength = Math.max(normalLength, babyLength - steps * BABY_SHRINK_PER_STEP);
            if (this.leftFlipper.length !== targetLength) {
                this.leftFlipper.length = targetLength;
                this.rightFlipper.length = targetLength;
            }
        }

        // Earn save platforms when the stack has a free slot and the score has reached the
        // threshold for the next shield. Spawning is gated by free slots (not consumed when
        // the stack is full), so a destroyed shield frees a slot and the next one can spawn
        // once its score threshold is met. The 1st costs 500, 2nd 2000, the rest 10000 each.
        const cap = this.difficultyDef.maxShields;
        while (this.savePlatforms.length < cap && this.score >= this.shieldThresholdFor(this.shieldsEarned)) {
            this.spawnSavePlatform();
            this.shieldsEarned++;
        }

        // Physics Sub-stepping (4x per frame for precision and collision safety)
        const subSteps = 4;
        const dt = 1.0 / subSteps;
        const gravity = new Vec2(0, 0.08);

        for (let step = 0; step < subSteps; step++) {
            this.prevBallPos = new Vec2(this.ballPos.x, this.ballPos.y);

            // Advance flipper rotation in lockstep with the ball so a fast flip cannot
            // sweep past the ball between collision checks (anti-tunnelling).
            this.leftFlipper.step(leftActive, dt);
            this.rightFlipper.step(rightActive, dt);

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
                this.resolveSavePlatformCollisions();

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

        // Tilt-nudge anti-stuck check: while the ball is in active play (not resting in the
        // launcher lane) measure how far it has drifted from its anchor. Any real movement
        // re-anchors and resets the timer; if it stays within ~5px for ~60 frames (1s) it is
        // wedged, so nudge it loose. This kills the endless-score exploit from a pinned ball.
        if (!this.inPlungerLane) {
            const drift = this.ballPos.sub(this.stuckAnchor).length();
            if (drift > 5) {
                this.stuckAnchor = new Vec2(this.ballPos.x, this.ballPos.y);
                this.stuckTimer = 0;
            } else if (++this.stuckTimer >= 60) {
                this.nudgeBall();
                this.stuckAnchor = new Vec2(this.ballPos.x, this.ballPos.y);
                this.stuckTimer = 0;
            }
        } else {
            this.stuckTimer = 0;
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
                // Save High Score for the current difficulty
                if (this.score > this.highScores[this.difficulty]) {
                    this.highScores[this.difficulty] = this.score;
                    try {
                        localStorage.setItem(`pinball_high_score_${this.difficulty}`, this.score.toString());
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

            // Compute linear velocity of flipper at contact point C.
            // angVel is rad per full frame, matching the units of ballVel (px/frame),
            // so the contact velocity and kick are unaffected by the sub-step size.
            const omega = flipper.angVel;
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

    resolveSavePlatformCollisions(): void {
        if (this.savePlatforms.length === 0) return;

        const remaining: SavePlatform[] = [];
        for (const plat of this.savePlatforms) {
            const halfW = plat.width / 2;
            const collideY = plat.pos.y - this.ballRadius;
            // Swept top-surface hit: ball was above the shield and crossed it moving downward.
            const crossing = this.prevBallPos.y < collideY && this.ballPos.y >= collideY;
            const withinX = Math.abs(this.ballPos.x - plat.pos.x) <= halfW + this.ballRadius;

            if (this.ballVel.y > 0 && crossing && withinX) {
                // Kick the ball back up and detonate the shield (one-shot, self-destructs).
                this.ballPos.y = collideY;
                this.ballVel.y = -Math.max(4.5, Math.abs(this.ballVel.y) * 0.9);
                this.spawnSparks(plat.pos, COLOR_PARTICLE_ORANGE, 18);
                this.spawnSparks(plat.pos, COLOR_PARTICLE_CYAN, 12);
                this.shakeTimer = 12;
                this.popups.push(new PopUpText(new Vec2(plat.pos.x - 10, plat.pos.y - 10), "SAVE!", COLOR_TARGET));
                continue; // drop this platform
            }
            remaining.push(plat);
        }
        this.savePlatforms = remaining;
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

        // Draw Save Platforms (shields)
        this.renderSavePlatforms();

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

    renderSavePlatforms(): void {
        for (const plat of this.savePlatforms) {
            const halfW = plat.width / 2;
            // Fresh shields flash white, then settle to a pulsing green safety bar.
            const pulse = BT.ticks % 30 < 15;
            const color = plat.spawnFlash > 0 ? COLOR_BUMPER_LIT : (pulse ? COLOR_TARGET_LIT : COLOR_TARGET);
            const left = new Vec2(plat.pos.x - halfW, plat.pos.y);
            const right = new Vec2(plat.pos.x + halfW, plat.pos.y);
            this.drawLine(left, right, color);
            this.drawLine(new Vec2(left.x, plat.pos.y + 1), new Vec2(right.x, plat.pos.y + 1), color);
            // Glowing end caps
            this.drawCircleFill(left, 2, color);
            this.drawCircleFill(right, 2, color);
        }
    }

    renderStartScreen(): void {
        // Title
        const title = "P I N B A L L";
        const titleSize = BT.systemPrintMeasure(title);
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - titleSize.x) / 2), 22), COLOR_WALL, title);

        const sub = `${THEMES[this.themeIndex].name} EDITION`;
        const subSize = BT.systemPrintMeasure(sub);
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - subSize.x) / 2), 38), COLOR_FLIPPER, sub);

        BT.drawLine(new Vector2i(40, 54), new Vector2i(280, 54), COLOR_SLINGSHOT);

        const heading = "SELECT DIFFICULTY";
        const headingSize = BT.systemPrintMeasure(heading);
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - headingSize.x) / 2), 62), COLOR_TEXT, heading);

        // Three ball-based difficulty options (bigger ball = easier).
        const ballY = 100;
        for (let i = 0; i < DIFFICULTIES.length; i++) {
            const def = DIFFICULTIES[i];
            const cx = Game.SELECT_CENTERS[i];
            const isSel = i === this.selectedDifficultyIndex;

            // Highlight box around the active option.
            if (isSel) {
                BT.drawRect(new Rect2i(cx - 34, ballY - 26, 68, 58), COLOR_WALL);
            }

            // Ball icon (the selected one pulses).
            const grow = isSel && BT.ticks % 30 < 15 ? 1 : 0;
            const center = new Vec2(cx, ballY);
            this.drawCircleFill(center, def.iconRadius + grow, COLOR_BALL);
            BT.drawPixel(new Vector2i(cx - 1, ballY - 1), COLOR_BUMPER_LIT);

            // Name under the ball.
            const nameSize = BT.systemPrintMeasure(def.name);
            const nameColor = isSel ? COLOR_TEXT : COLOR_TEXT_DIM;
            BT.systemPrint(new Vector2i(cx - Math.floor(nameSize.x / 2), ballY + 18), nameColor, def.name);

            // Per-level high score under the name.
            const hi = `HI ${this.highScores[def.key]}`;
            const hiSize = BT.systemPrintMeasure(hi);
            BT.systemPrint(new Vector2i(cx - Math.floor(hiSize.x / 2), ballY + 30), isSel ? COLOR_FLIPPER : COLOR_TEXT_DIM, hi);

            // "TODAY" tag over Hardcore (today's default level).
            if (def.key === 'hardcore') {
                const tag = "TODAY";
                const tagSize = BT.systemPrintMeasure(tag);
                BT.systemPrint(new Vector2i(cx - Math.floor(tagSize.x / 2), ballY - 24), COLOR_BUMPER, tag);
            }
        }

        // One-line blurb for the highlighted difficulty.
        const desc = DIFFICULTIES[this.selectedDifficultyIndex].desc;
        const descSize = BT.systemPrintMeasure(desc);
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - descSize.x) / 2), 146), COLOR_TARGET, desc);

        // Navigation hint + flashing start prompt.
        const nav = "LEFT / RIGHT TO CHOOSE";
        const navSize = BT.systemPrintMeasure(nav);
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - navSize.x) / 2), 164), COLOR_TEXT_DIM, nav);

        const prompt = "SPACE OR TAP TO START";
        const promptSize = BT.systemPrintMeasure(prompt);
        const promptColor = BT.ticks % 40 < 20 ? COLOR_TEXT : COLOR_TEXT_DIM;
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - promptSize.x) / 2), 178), promptColor, prompt);

        // Controls
        BT.systemPrint(new Vector2i(60, 200), COLOR_TEXT_DIM, "LEFT/A/Z & RIGHT/D/X - Flippers");
        BT.systemPrint(new Vector2i(60, 212), COLOR_TEXT_DIM, "DOWN / SPACE - Plunger (Hold)");

        // Easter-egg hint for the theme switcher.
        const themeHint = "(T) CHANGE THEME";
        const themeHintSize = BT.systemPrintMeasure(themeHint);
        BT.systemPrint(new Vector2i(Math.floor((this.screen.x - themeHintSize.x) / 2), 226), COLOR_TARGET_LIT, themeHint);
    }

    renderGameOverScreen(): void {
        const title = "GAME OVER";
        const titleSize = BT.systemPrintMeasure(title);
        const tx = Math.floor((this.screen.x - titleSize.x) / 2);
        BT.systemPrint(new Vector2i(tx, 70), COLOR_FLIPPER, title);

        const levelText = `LEVEL: ${this.difficultyDef.name}`;
        const levelSize = BT.systemPrintMeasure(levelText);
        const lx = Math.floor((this.screen.x - levelSize.x) / 2);
        BT.systemPrint(new Vector2i(lx, 84), COLOR_TARGET, levelText);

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

        const back = "ESC / Q - CHANGE LEVEL";
        const backSize = BT.systemPrintMeasure(back);
        const bx = Math.floor((this.screen.x - backSize.x) / 2);
        BT.systemPrint(new Vector2i(bx, 160), COLOR_TEXT_DIM, back);
    }

    renderTopBar(): void {
        const y = 0;

        // SCORE (left-aligned)
        BT.systemPrint(new Vector2i(4, y), COLOR_TEXT_DIM, "SCORE");
        const scoreLabelW = BT.systemPrintMeasure("SCORE ").x;
        BT.systemPrint(new Vector2i(4 + scoreLabelW, y), COLOR_WALL, this.score.toString());

        // BEST (centered)
        const bestStr = this.highScore.toString();
        const bestW = BT.systemPrintMeasure(`BEST ${bestStr}`).x;
        const bestX = Math.floor((this.screen.x - bestW) / 2);
        BT.systemPrint(new Vector2i(bestX, y), COLOR_TEXT_DIM, "BEST");
        const bestLabelW = BT.systemPrintMeasure("BEST ").x;
        BT.systemPrint(new Vector2i(bestX + bestLabelW, y), COLOR_FLIPPER, bestStr);

        // BALLS (right-aligned): label + remaining-ball pips
        const ballsLabelW = BT.systemPrintMeasure("BALLS ").x;
        const ballsTotalW = ballsLabelW + 3 * 8;
        const ballsX = this.screen.x - 4 - ballsTotalW;
        BT.systemPrint(new Vector2i(ballsX, y), COLOR_TEXT_DIM, "BALLS");
        for (let i = 0; i < 3; i++) {
            const x = ballsX + ballsLabelW + i * 8;
            if (i < this.lives) {
                BT.drawRectFill(new Rect2i(x, y, 6, 6), COLOR_BALL);
            } else {
                BT.drawRect(new Rect2i(x, y, 6, 6), COLOR_TEXT_DIM);
            }
        }

        // Separator under the bar
        BT.drawLine(new Vector2i(0, 11), new Vector2i(this.screen.x - 1, 11), COLOR_TEXT_DIM);
    }

    renderHUD(): void {
        this.renderTopBar();

        // Combo indicator
        if (this.comboMultiplier > 1) {
            BT.systemPrint(new Vector2i(6, 185), COLOR_BUMPER, `COMBO`);
            BT.systemPrint(new Vector2i(6, 197), COLOR_BUMPER, `X${this.comboMultiplier}`);
            // Small combo timer bar
            const barWidth = Math.floor((this.comboTimer / 180) * 38);
            BT.drawRectFill(new Rect2i(6, 209, barWidth, 3), COLOR_BUMPER);
        }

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
