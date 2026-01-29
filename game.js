const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Set authentic 1942 resolution from the manual
canvas.width = 224;
canvas.height = 256;
ctx.imageSmoothingEnabled = false; // Keep pixels crisp

// Game States
const STATES = {
    BOOT: 'BOOT',
    TITLE: 'TITLE',
    PLAY: 'PLAY',
    GAMEOVER: 'GAMEOVER'
};

// --- Audio System ---
const soundManager = {
    ctx: null,
    masterGain: null,
    noiseBuffer: null,

    init() {
        if (this.ctx) return;
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.25; // Master volume
        this.masterGain.connect(this.ctx.destination);

        // Create Noise Buffer for Explosions
        const bufferSize = this.ctx.sampleRate * 2; // 2 seconds buffer
        this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
    },

    playShoot() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.masterGain);

        // Retro "Pew"
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, t);
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.1);

        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);

        osc.start(t);
        osc.stop(t + 0.1);
    },

    playExplosion() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        
        // Noise source
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        
        // Lowpass filter for "Boom"
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1000;

        const gain = this.ctx.createGain();

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        // Volume Envelope
        gain.gain.setValueAtTime(1.0, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);
        
        // Filter Sweep
        filter.frequency.setValueAtTime(800, t);
        filter.frequency.exponentialRampToValueAtTime(100, t + 0.4);

        src.start(t);
        src.stop(t + 0.5);
    },

    playGameOver() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.type = 'sawtooth';
        // Sad slide down (Engine failure sound)
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(40, t + 1.5);

        gain.gain.setValueAtTime(0.4, t);
        gain.gain.linearRampToValueAtTime(0, t + 1.5);

        osc.start(t);
        osc.stop(t + 1.5);
    },

    playStageClear() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        // Simple victory jingle (C Major Arpeggio)
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.type = 'square';
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.1, t + i * 0.15);
            gain.gain.linearRampToValueAtTime(0, t + i * 0.15 + 0.15);
            osc.start(t + i * 0.15);
            osc.stop(t + i * 0.15 + 0.15);
        });
    }
};

// Game State
const game = {
    state: STATES.BOOT,
    score: 0,
    stage: 1,
    highScore: localStorage.getItem('1942-highScore') || 0,
    keys: {},
    // Logical inputs (The Abstraction Layer)
    inputs: {
        UP: false,
        DOWN: false,
        LEFT: false,
        RIGHT: false,
        FIRE: false,
        SPECIAL: false,
        START: false
    }
};

// Player Object (The P-38 Lightning)
const player = {
    x: canvas.width / 2 - 8,
    y: canvas.height - 40,
    width: 16,  // Authentic sprite size
    height: 16,
    speed: 1.5, // Adjusted for a smoother feel
    lives: 3,
    invulnTimer: 2000, // 2 seconds of safety at start
    powerLevel: 1,
    fireRate: 4, // Shots per second
    fireCooldown: 0,
    isFiring: false,
    specialUses: 3,
    specialCooldown: 1000, // 1 second cooldown between uses
    specialActiveTimer: 0,
    isSpecialActive: false
};

// --- Step 4: Entity Framework ---

// The Base Blueprint for everything that moves or draws
class Entity {
    constructor(x, y, width, height) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.vx = 0; // Velocity X
        this.vy = 0; // Velocity Y
        this.alive = true;
    }

    update(dt) {
        const speedMult = dt / 16.67;
        this.x += this.vx * speedMult;
        this.y += this.vy * speedMult;

        // Auto-kill if it goes too far off screen
        if (this.y < -100 || this.y > canvas.height + 100 || 
            this.x < -100 || this.x > canvas.width + 100) {
            this.alive = false;
        }
    }

    draw(ctx) {
        // Placeholder: Red box for enemies/bullets until we have sprites
        ctx.fillStyle = 'red';
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

// --- Step 6: Player Firing ---
class PlayerBullet extends Entity {
    constructor(x, y) {
        super(x, y, 2, 8); // Small, vertical bullet
        this.vy = -4; // Moves straight up
    }

    draw(ctx) {
        ctx.fillStyle = 'white';
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

// --- Step 8: Basic Enemies ---
class Enemy extends Entity {
    constructor(x, y) {
        super(x, y, 16, 16);
        this.vy = 0.8; // Moves straight down (Slower)
        this.fireRate = 2500; // Time in ms between shots (Less frequent)
        this.fireCooldown = Math.random() * this.fireRate; // Stagger initial shots
        this.hp = 1;
        this.scoreValue = 100;
    }

    update(dt) {
        super.update(dt); // Call parent update for movement

        // Firing logic
        this.fireCooldown -= dt;
        if (this.fireCooldown <= 0 && this.alive) {
            this.fireCooldown = this.fireRate;

            const bulletX = this.x + (this.width / 2) - 2; // Center of enemy
            const bulletY = this.y + this.height;
            const newBullet = new EnemyBullet(bulletX, bulletY);
            entityManager.enemyBullets.push(newBullet);
        }
    }

    draw(ctx) {
        drawEnemySprite(ctx, this.x, this.y);
    }
}

class EnemyBullet extends Entity {
    constructor(x, y) {
        super(x, y, 4, 4); // Small, square bullet
        this.vy = 1.5; // Moves straight down (Slower)
    }

    draw(ctx) {
        ctx.fillStyle = 'yellow';
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

// --- Step 15: New Enemy Types ---
class LoopingEnemy extends Entity {
    constructor(x, y) {
        super(x, y, 16, 16);
        this.speed = 1.2;
        this.state = 'enter'; // enter, loop, exit
        this.loopRadius = 24;
        this.angle = 0;
        this.loopCenterY = 0;
        this.loopCenterX = 0;
        this.enterY = 60 + Math.random() * 40; // Random height to start loop
        this.startSide = x < canvas.width / 2 ? 'left' : 'right';
        this.hp = 1;
        this.scoreValue = 200;
    }

    update(dt) {
        const speedMult = dt / 16.67;

        if (this.state === 'enter') {
            this.y += this.speed * speedMult;
            if (this.y >= this.enterY) {
                this.state = 'loop';
                // Setup loop parameters based on side
                if (this.startSide === 'left') {
                    this.loopCenterX = this.x + this.loopRadius;
                    this.angle = Math.PI; // Start at left of circle
                } else {
                    this.loopCenterX = this.x - this.loopRadius;
                    this.angle = 0; // Start at right of circle
                }
                this.loopCenterY = this.y;
            }
        } else if (this.state === 'loop') {
            const angularSpeed = 0.08 * speedMult;
            
            if (this.startSide === 'left') {
                this.angle += angularSpeed; // Rotate clockwise-ish
                if (this.angle >= Math.PI * 3) this.state = 'exit';
            } else {
                this.angle -= angularSpeed; // Rotate counter-clockwise-ish
                if (this.angle <= -Math.PI * 2) this.state = 'exit';
            }

            this.x = this.loopCenterX + Math.cos(this.angle) * this.loopRadius;
            this.y = this.loopCenterY + Math.sin(this.angle) * this.loopRadius;
        } else {
            this.y += this.speed * speedMult;
        }

        // Manual bounds check since we override movement logic
        if (this.y > canvas.height + 50) this.alive = false;
    }

    draw(ctx) {
        drawEnemySprite(ctx, this.x, this.y, '#8b0000'); // Red Color
    }
}

// --- Step 16: Boss Class ---
class Boss extends Entity {
    constructor(x, y) {
        super(x, y, 64, 48); // Large size
        this.hp = 50;
        this.maxHp = 50;
        this.scoreValue = 5000;
        this.vy = 0.5;
        this.state = 'enter'; // enter, fight
        this.fireTimer = 0;
        this.moveDir = 1;
        this.flashTimer = 0;
    }

    update(dt) {
        const speedMult = dt / 16.67;

        // Movement Pattern
        if (this.state === 'enter') {
            this.y += this.vy * speedMult;
            if (this.y >= 40) {
                this.state = 'fight';
                this.y = 40;
            }
        } else if (this.state === 'fight') {
            // Hover left and right
            this.x += this.moveDir * 0.5 * speedMult;
            if (this.x <= 10 || this.x + this.width >= canvas.width - 10) {
                this.moveDir *= -1;
            }

            // Firing Pattern: Spread Shot
            this.fireTimer -= dt;
            if (this.fireTimer <= 0) {
                this.fireTimer = 1500; // Fire every 1.5 seconds
                const bx = this.x + this.width / 2;
                const by = this.y + this.height;
                
                // 3-Way Spread
                entityManager.enemyBullets.push(new EnemyBullet(bx, by)); // Center
                
                const leftB = new EnemyBullet(bx, by); leftB.vx = -1;
                entityManager.enemyBullets.push(leftB);
                
                const rightB = new EnemyBullet(bx, by); rightB.vx = 1;
                entityManager.enemyBullets.push(rightB);
            }
        }

        if (this.flashTimer > 0) this.flashTimer -= dt;
    }

    draw(ctx) {
        drawBossSprite(ctx, this.x, this.y, this.width, this.height, this.hp, this.maxHp, this.flashTimer > 0);
    }
}

// --- Step 14: Powerups ---
class PowerUp extends Entity {
    constructor(x, y, type) {
        super(x, y, 12, 12);
        this.type = type;
        this.vy = 0.5; // Slowly drift down
        this.angle = 0;
    }

    update(dt) {
        super.update(dt);
        this.angle += 0.1; // Simple rotation
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        ctx.rotate(this.angle);
        ctx.fillStyle = 'cyan';
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        ctx.restore();
    }
}


// --- Step 12: Wave & Level Scripting System ---
const level1Waves = [
    { type: 'wait', duration: 2000 },
    { type: 'spawn', count: 3, formation: 'line', spacing: 30 },
    { type: 'wait', duration: 2000 },
    { type: 'spawn', count: 4, formation: 'loopers' }, // New Red Loopers
    { type: 'wait', duration: 3000 },
    { type: 'spawn', count: 5, formation: 'vline', spacing: 20 },
    { type: 'wait', duration: 4000 },
    { type: 'spawn', count: 4, formation: 'line', spacing: 40 },
    { type: 'wait', duration: 2000 },
    { type: 'boss' }, // Boss Encounter
];

const waveManager = {
    active_script: [],
    currentWaveIndex: 0,
    waitingForBoss: false,
    timer: 0,

    startStage(stage) {
        // Later, we can load different scripts per stage
        this.active_script = level1Waves;
        this.currentWaveIndex = 0;
        this.timer = 0;
        this.waitingForBoss = false;
        this.processNextWave();
    },

    update(dt) {
        if (this.waitingForBoss) {
            // Check if boss is still alive
            const bossAlive = entityManager.enemies.some(e => e instanceof Boss);
            if (!bossAlive) {
                this.waitingForBoss = false;
                this.currentWaveIndex++;
                soundManager.playStageClear();
            }
            return; // Pause script while boss is alive
        }

        if (this.currentWaveIndex >= this.active_script.length) {
            // Stage is over, for now just loop it
            this.startStage(game.stage);
            return;
        }
        
        if (this.timer > 0) {
            this.timer -= dt;
            if (this.timer <= 0) {
                this.processNextWave();
            }
        }
    },

    processNextWave() {
        let processing = true;
        while(processing) {
            if (this.currentWaveIndex >= this.active_script.length) {
                processing = false;
                break;
            }

            const wave = this.active_script[this.currentWaveIndex];

            if (wave.type === 'wait') {
                this.timer = wave.duration;
                processing = false; // Stop processing and wait
            } else if (wave.type === 'spawn') {
                this.spawnWave(wave);
                // Instant action, continue to next wave
            } else if (wave.type === 'boss') {
                this.spawnBoss();
                processing = false;
                this.waitingForBoss = true;
            }

            this.currentWaveIndex++;
        }
    },

    spawnWave(wave) {
        const y = -20;
        if (wave.formation === 'line') {
            const totalWidth = (wave.count - 1) * wave.spacing;
            let x = (canvas.width - totalWidth) / 2;
            for (let i = 0; i < wave.count; i++) {
                entityManager.enemies.push(new Enemy(x, y));
                x += wave.spacing;
            }
        } else if (wave.formation === 'vline') {
            const x = canvas.width / 2 - 8;
            for (let i = 0; i < wave.count; i++) {
                entityManager.enemies.push(new Enemy(x, y - i * wave.spacing));
            }
        } else if (wave.formation === 'loopers') {
            // Spawn pairs on left and right
            entityManager.enemies.push(new LoopingEnemy(40, y));
            entityManager.enemies.push(new LoopingEnemy(canvas.width - 40, y));
            entityManager.enemies.push(new LoopingEnemy(60, y - 40));
            entityManager.enemies.push(new LoopingEnemy(canvas.width - 60, y - 40));
        }
    },

    spawnBoss() {
        entityManager.enemies.push(new Boss(canvas.width / 2 - 32, -60));
    }
};

const entityManager = {
    playerBullets: [],
    enemies: [],
    enemyBullets: [],
    powerups: [],
    effects: [],

    checkCollision(a, b) {
        return a.x < b.x + b.width &&
               a.x + a.width > b.x &&
               a.y < b.y + b.height &&
               a.y + a.height > b.y;
    },

    update(dt) {
        // Update all entities
        this.enemies.forEach(e => e.update(dt));
        this.playerBullets.forEach(e => e.update(dt));
        this.enemyBullets.forEach(e => e.update(dt));
        this.powerups.forEach(e => e.update(dt));

        // --- Step 9 & 14: Collision Detection ---
        // Player bullets vs enemies
        for (const bullet of this.playerBullets) {
            for (const enemy of this.enemies) {
                if (bullet.alive && enemy.alive && this.checkCollision(bullet, enemy)) {
                    // Bullet hits enemy
                    bullet.alive = false;
                    enemy.hp--; // Deal damage
                    if (enemy.flashTimer !== undefined) {
                        enemy.flashTimer = 50; // Flash white for 50ms
                    }

                    if (enemy.hp <= 0) {
                        enemy.alive = false;
                        game.score += enemy.scoreValue;
                        soundManager.playExplosion();
                        // Chance to spawn powerup (Boss always drops one?)
                        if (Math.random() < 0.2 || enemy instanceof Boss) {
                            this.powerups.push(new PowerUp(enemy.x, enemy.y, 'weapon'));
                        }
                    }
                }
            }
        }

        // Enemy bullets vs player
        for (const bullet of this.enemyBullets) {
            if (bullet.alive && this.checkCollision(bullet, player)) {
                if (player.invulnTimer <= 0) {
                    bullet.alive = false;
                    soundManager.playExplosion();
                    camera.shake(300, 4); // Shake for 300ms with magnitude 4
                    player.lives--;
                    player.powerLevel = 1; // Reset power level on death
                    player.invulnTimer = 2000; // 2 seconds of invulnerability
                    if (player.lives <= 0) {
                        game.state = STATES.GAMEOVER;
                        soundManager.playGameOver();
                        // Check for and set new high score
                        if (game.score > game.highScore) {
                            game.highScore = game.score;
                            localStorage.setItem('1942-highScore', game.highScore);
                        }
                    }
                }
            }
        }

        // Player vs powerups
        for (const powerup of this.powerups) {
            if (powerup.alive && this.checkCollision(powerup, player)) {
                powerup.alive = false;
                if (powerup.type === 'weapon') {
                    player.powerLevel = Math.min(player.powerLevel + 1, 3);
                }
            }
        }

        // Cleanup dead entities
        this.enemies = this.enemies.filter(e => e.alive);
        this.playerBullets = this.playerBullets.filter(e => e.alive);
        this.enemyBullets = this.enemyBullets.filter(e => e.alive);
        this.powerups = this.powerups.filter(e => e.alive);
    },

    draw(ctx) {
        this.enemies.forEach(e => e.draw(ctx));
        this.playerBullets.forEach(e => e.draw(ctx));
        this.enemyBullets.forEach(e => e.draw(ctx));
        this.powerups.forEach(e => e.draw(ctx));
    }
};

// Camera Object (Step 3)
const camera = {
    y: 0,
    scrollSpeed: -0.5, // Negative to scroll "down" (fly "up")
    shakeTimer: 0,
    shakeMagnitude: 0,
    offsetX: 0,
    offsetY: 0,

    shake(duration, magnitude) {
        this.shakeTimer = duration;
        this.shakeMagnitude = magnitude;
    },

    update(dt) {
        this.y += this.scrollSpeed * (dt / 16.67);

        if (this.shakeTimer > 0) {
            this.shakeTimer -= dt;
            this.offsetX = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
            this.offsetY = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
        } else {
            this.offsetX = 0;
            this.offsetY = 0;
        }
    }
};

// --- Step 7: Scrolling Background ---
const background = {
    tileSize: 16,
    colors: {
        ocean: '#005588',
        land: '#886600'
    },
    // A simple map (14x32). 0 = ocean, 1 = land
    // The map is taller than the screen to allow for scrolling.
    tilemap: [
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,1,1,0,0,0,0,0,0,0,0],
        [0,0,0,1,1,1,1,0,0,0,0,0,0,0],
        [0,0,0,1,1,1,0,0,0,0,0,0,0,0],
        [0,0,0,0,1,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,1,1,0],
        [0,0,0,0,0,0,0,0,0,0,1,1,1,0],
        [0,0,0,0,0,0,0,0,0,0,0,1,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,1,1,0,0,0,0,0,0,0,0,0,0,0],
        [0,1,1,1,0,0,0,0,0,0,0,0,0,0],
        [0,0,1,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,1,1,1,0,0,0,0],
        [0,0,0,0,0,0,0,0,1,1,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,1,1,0,0,0,0,0,0,0,0,0,0],
        [0,0,1,1,1,0,0,0,0,0,0,0,0,0],
        [0,0,0,1,1,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,1,1,0,0,0],
        [0,0,0,0,0,0,0,0,1,1,1,1,0,0],
        [0,0,0,0,0,0,0,0,0,1,1,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0]
    ]
};

// Input Handling
window.addEventListener('keydown', e => game.keys[e.code] = true);
window.addEventListener('keyup', e => game.keys[e.code] = false);

function updateInputs() {
    // 1. Reset logical inputs
    for (let key in game.inputs) game.inputs[key] = false;

    // 2. Check Keyboard
    if (game.keys['ArrowLeft'] || game.keys['KeyA']) game.inputs.LEFT = true;
    if (game.keys['ArrowRight'] || game.keys['KeyD']) game.inputs.RIGHT = true;
    if (game.keys['ArrowUp'] || game.keys['KeyW']) game.inputs.UP = true;
    if (game.keys['ArrowDown'] || game.keys['KeyS']) game.inputs.DOWN = true;
    if (game.keys['Space'] || game.keys['KeyZ']) game.inputs.FIRE = true;
    if (game.keys['KeyX'] || game.keys['ShiftLeft']) game.inputs.SPECIAL = true;
    if (game.keys['Enter']) game.inputs.START = true;

    // 3. Check Gamepad
    const gamepads = navigator.getGamepads();
    if (gamepads[0]) {
        const gp = gamepads[0];
        const threshold = 0.2; // Deadzone

        // D-Pad and Sticks
        if (gp.axes[0] < -threshold || gp.buttons[14].pressed) game.inputs.LEFT = true;
        if (gp.axes[0] > threshold || gp.buttons[15].pressed) game.inputs.RIGHT = true;
        if (gp.axes[1] < -threshold || gp.buttons[12].pressed) game.inputs.UP = true;
        if (gp.axes[1] > threshold || gp.buttons[13].pressed) game.inputs.DOWN = true;

        // Buttons (Mapping varies, but usually 0 is A/Cross, 1 is B/Circle)
        if (gp.buttons[0].pressed) game.inputs.FIRE = true;
        if (gp.buttons[1].pressed) game.inputs.SPECIAL = true;
        if (gp.buttons[9].pressed) game.inputs.START = true; // Start button
    }
}

function drawDebugInputs() {
    ctx.fillStyle = 'rgba(0, 255, 0, 0.7)';
    ctx.font = '8px monospace';
    ctx.textAlign = 'left';
    let y = 20;
    ctx.fillText('--- INPUT DEBUG ---', 10, y);
    for (let key in game.inputs) {
        y += 10;
        if (game.inputs[key]) {
            ctx.fillText(`> ${key}`, 10, y);
        }
    }
}

// Resolution & Scaling Logic
function resize() {
    const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
    canvas.style.width = (canvas.width * scale) + 'px';
    canvas.style.height = (canvas.height * scale) + 'px';
}

window.addEventListener('resize', resize);
resize(); // Initial call

function update(dt) {
    updateInputs();
    
    // Convert dt to a multiplier (assuming 60fps base)
    const speedMult = dt / 16.67;

    if (game.state === STATES.BOOT) {
        // In a real game, we'd load images/sounds here.
        // For now, we just jump to the Title screen.
        game.state = STATES.TITLE;
    }

    if (game.state === STATES.TITLE) {
        // Press Space or Enter to start
        if (game.inputs.START || game.inputs.FIRE) {
            soundManager.init();
            resetGame();
        }
    }

    if (game.state === STATES.PLAY) {
        // Update Camera (Scroll + Shake)
        camera.update(dt);
        
        // Movement Logic
        let dx = 0;
        let dy = 0;
        if (game.inputs.LEFT) dx -= 1;
        if (game.inputs.RIGHT) dx += 1;
        if (game.inputs.UP) dy -= 1;
        if (game.inputs.DOWN) dy += 1;

        // Normalize diagonal movement so we don't go faster when moving diagonally
        if (dx !== 0 && dy !== 0) {
            const mag = Math.sqrt(dx * dx + dy * dy);
            dx /= mag;
            dy /= mag;
        }

        player.x += dx * player.speed * speedMult;
        player.y += dy * player.speed * speedMult;

        // Clamping to screen bounds
        player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));
        player.y = Math.max(0, Math.min(canvas.height - player.height, player.y));

        // Update invulnerability timer
        if (player.invulnTimer > 0) player.invulnTimer -= dt;
        if (player.specialCooldown > 0) player.specialCooldown -= dt;

        // --- Step 13: Player Special Move ---
        if (game.inputs.SPECIAL && player.specialUses > 0 && player.specialCooldown <= 0) {
            player.isSpecialActive = true;
            player.specialActiveTimer = 500; // 0.5 seconds duration
            player.invulnTimer = Math.max(player.invulnTimer, player.specialActiveTimer); // Become invulnerable
            player.specialUses--;
            player.specialCooldown = 1000; // 1 second cooldown
        }

        if (player.isSpecialActive) {
            player.specialActiveTimer -= dt;
            // Add a roll/dash effect - quick lateral movement
            const rollDirection = player.x > canvas.width / 2 ? -1 : 1;
            player.x += rollDirection * 2.5 * speedMult;

            if (player.specialActiveTimer <= 0) {
                player.isSpecialActive = false;
            }
        }


        // Firing Logic
        player.isFiring = game.inputs.FIRE;
        if (player.fireCooldown > 0) player.fireCooldown -= dt;

        if (player.isFiring && player.fireCooldown <= 0) {
            // Reset cooldown
            player.fireCooldown = 1000 / player.fireRate;
            soundManager.playShoot();

            // Create bullets based on power level
            if (player.powerLevel === 1) {
                const bulletX = player.x + (player.width / 2) - 1;
                entityManager.playerBullets.push(new PlayerBullet(bulletX, player.y));
            } else if (player.powerLevel === 2) {
                const bulletX1 = player.x;
                const bulletX2 = player.x + player.width - 2;
                entityManager.playerBullets.push(new PlayerBullet(bulletX1, player.y));
                entityManager.playerBullets.push(new PlayerBullet(bulletX2, player.y));
            } else { // Power level 3 or higher
                const bulletX1 = player.x;
                const bulletX2 = player.x + player.width - 2;
                const bulletX3 = player.x + (player.width / 2) - 1;
                entityManager.playerBullets.push(new PlayerBullet(bulletX1, player.y));
                entityManager.playerBullets.push(new PlayerBullet(bulletX2, player.y));
                entityManager.playerBullets.push(new PlayerBullet(bulletX3, player.y - 10)); // Central, slightly ahead
            }
        }

        // Update Spawners
        waveManager.update(dt);

        // Test Power Levels
        if (game.keys['Digit1']) player.powerLevel = 1;
        if (game.keys['Digit2']) player.powerLevel = 2;
        if (game.keys['Digit3']) player.powerLevel = 3;

        entityManager.update(dt);
    }

    if (game.state === STATES.GAMEOVER) {
        if (game.inputs.START || game.inputs.FIRE) {
            resetGame();
        }
    }
}

function resetGame() {
    game.state = STATES.PLAY;
    game.score = 0;
    game.stage = 1;
    player.lives = 3;
    player.powerLevel = 1;
    player.x = canvas.width / 2 - 8;
    player.y = canvas.height - 40;
    player.invulnTimer = 2000;
    player.specialUses = 3;
    
    // Clear all entities
    entityManager.enemies = [];
    entityManager.playerBullets = [];
    entityManager.enemyBullets = [];
    entityManager.effects = [];

    // Start the wave script
    waveManager.startStage(1);
}

function drawBackground() {
    // Fill the entire canvas with the ocean color first
    ctx.fillStyle = background.colors.ocean;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tileSize = background.tileSize;
    
    // Calculate the first and last row of tiles to draw based on camera position
    const startRow = Math.floor(camera.y / tileSize);
    const endRow = startRow + Math.ceil(canvas.height / tileSize) + 1;

    for (let row = startRow; row < endRow; row++) {
        // Robust modulo to handle negative row indices for looping
        const mapRow = ((row % background.tilemap.length) + background.tilemap.length) % background.tilemap.length;
        
        for (let col = 0; col < background.tilemap[0].length; col++) {
            const tile = background.tilemap[mapRow][col];
            const x = col * tileSize;
            const y = Math.floor((row * tileSize) - camera.y);

            if (tile === 1) { // 1 is a land tile
                // Draw Sand/Beach base
                ctx.fillStyle = '#c2b280'; // Sand color
                ctx.fillRect(x, y, tileSize, tileSize);
                
                // Draw Green interior (vegetation)
                ctx.fillStyle = '#228b22'; // Forest Green
                ctx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
            } else {
                // Ocean detail: subtle waves
                if ((row + col) % 7 === 0 || (row * col) % 13 === 0) {
                    ctx.fillStyle = '#006699'; // Slightly lighter blue
                    ctx.fillRect(x + 4, y + 4, 2, 2);
                    ctx.fillRect(x + 10, y + 10, 2, 2);
                }
            }
        }
    }
}


function draw() {
    // Clear with ocean color (prevents black gaps during shake)
    ctx.fillStyle = background.colors.ocean;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (game.state === STATES.PLAY) {
        ctx.save();
        // Apply Screen Shake
        ctx.translate(camera.offsetX, camera.offsetY);
        
        drawBackground();

        // Draw Player
        // Flicker effect: only draw if not invulnerable OR on an "even" flicker frame
        const isFlickerOn = Math.floor(player.invulnTimer / 100) % 2 === 0;
        if (player.invulnTimer <= 0 || isFlickerOn) {
            drawPlayerSprite(ctx, player.x, player.y);

            // Draw wingmen for powerups
            if (player.powerLevel >= 2) {
                drawPlayerSprite(ctx, player.x - 10, player.y + 5, 0.5);
                drawPlayerSprite(ctx, player.x + 18, player.y + 5, 0.5);
            }
        }

        // Draw Entities
        entityManager.draw(ctx);

        ctx.restore(); // Restore context so UI doesn't shake

        // Update UI
        document.getElementById('ui-layer').innerText = `Score: ${game.score} | Lives: ${player.lives} | Rolls: ${player.specialUses} | Stage: ${game.stage}`;

        // Draw Debug Overlay
        drawDebugInputs();
    }
    
    if (game.state === STATES.TITLE) {
        ctx.fillStyle = 'white';
        ctx.font = '16px "Courier New"';
        ctx.textAlign = 'center';
        ctx.fillText('1942 CLONE', canvas.width / 2, 100);
        ctx.font = '10px "Courier New"';
        ctx.fillText(`HIGH SCORE: ${game.highScore}`, canvas.width / 2, 120);
        ctx.fillText('PRESS SPACE TO START', canvas.width / 2, 150);
    }


    if (game.state === STATES.GAMEOVER) {
        ctx.fillStyle = 'white';
        ctx.font = '24px "Courier New"';
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', canvas.width / 2, 100);
        ctx.font = '12px "Courier New"';
        ctx.fillText(`HIGH SCORE: ${game.highScore}`, canvas.width / 2, 120);
        ctx.fillText(`FINAL SCORE: ${game.score}`, canvas.width / 2, 140);
        ctx.font = '10px "Courier New"';
        ctx.fillText('PRESS SPACE TO PLAY AGAIN', canvas.width / 2, 180);
    }
}

let lastTime = 0;
function gameLoop(timestamp) {
    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    update(deltaTime);
    draw();

    requestAnimationFrame(gameLoop);
}

// Start the game
requestAnimationFrame(gameLoop);

// --- Sprite Drawing Helpers ---

function drawPlayerSprite(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // P-38 Lightning Style
    ctx.fillStyle = '#c0c0c0'; // Silver fuselage

    // Twin Booms
    ctx.fillRect(2, 2, 3, 12); 
    ctx.fillRect(11, 2, 3, 12); 

    // Connecting Wing
    ctx.fillRect(0, 6, 16, 4);

    // Central Pod (Cockpit)
    ctx.fillRect(7, 4, 2, 8);

    // Horizontal Stabilizer (Tail)
    ctx.fillRect(2, 12, 12, 2);

    // Propellers (Spinning discs)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(3.5, 2, 3, 0, Math.PI * 2);
    ctx.arc(12.5, 2, 3, 0, Math.PI * 2);
    ctx.fill();
    
    // Cockpit Glass
    ctx.fillStyle = '#3366cc';
    ctx.fillRect(7, 6, 2, 2);

    ctx.restore();
}

function drawBossSprite(ctx, x, y, w, h, hp, maxHp, isFlashing = false) {
    ctx.save();
    ctx.translate(x, y);
    
    // Big Bomber Style (Dark Slate)
    ctx.fillStyle = isFlashing ? '#ffffff' : '#2f4f4f'; 
    
    // Main Fuselage
    ctx.fillRect(w/2 - 8, 0, 16, h);
    
    // Huge Wings
    ctx.fillRect(0, h/3, w, 14);
    
    // Engines (Twin props on wings)
    ctx.fillStyle = isFlashing ? '#ffffff' : '#808080';
    ctx.fillRect(w/4 - 5, h/3 - 4, 10, 18);
    ctx.fillRect(w*0.75 - 5, h/3 - 4, 10, 18);
    
    // Cockpit
    ctx.fillStyle = isFlashing ? '#ffffff' : '#add8e6';
    ctx.fillRect(w/2 - 6, h/2, 12, 6);

    // Health Bar (Above boss)
    ctx.fillStyle = 'red';
    ctx.fillRect(0, -8, w, 4);
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0, -8, w * (hp / maxHp), 4);

    ctx.restore();
}

function drawEnemySprite(ctx, x, y, color = '#4b5320') {
    ctx.save();
    ctx.translate(x, y);

    // Zero / Oscar Style
    ctx.fillStyle = color; // Army Green default, or custom
    ctx.fillRect(7, 0, 2, 16); // Fuselage
    ctx.fillRect(5, 1, 6, 2);  // Tail (Rear/Top)
    ctx.fillRect(1, 9, 14, 2); // Main Wings (Front/Bottom)
    ctx.fillRect(2, 8, 12, 2); // Wing Taper
    ctx.fillStyle = '#add8e6'; ctx.fillRect(7, 6, 2, 2); // Cockpit
    ctx.fillStyle = '#8b0000'; ctx.fillRect(6, 15, 4, 1); // Propeller (Nose/Bottom)

    ctx.restore();
}