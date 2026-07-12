// =========================================================
//  CANVAS & RESIZE
// =========================================================
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
function resize() {
  W = canvas.width  = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);
 
// =========================================================
//  INPUT
// =========================================================
const keys = {};
let mouse = { x: 400, y: 300, down: false };
document.addEventListener('keydown', e => { keys[e.key] = true; keys[e.code] = true; });
document.addEventListener('keyup',   e => { keys[e.key] = false; keys[e.code] = false; });
canvas.addEventListener('mousemove', e => {
  const sens = (typeof savedSettings !== 'undefined' ? savedSettings.commandes.sensibiliteSouris : 50) / 50;
  let mx = W / 2 + (e.clientX - W / 2) * sens;
  let my = H / 2 + (e.clientY - H / 2) * sens;
  mx = Math.max(0, Math.min(W, mx));
  my = Math.max(0, Math.min(H, my));
  if (typeof savedSettings !== 'undefined' && savedSettings.commandes.inverserAxeY) {
    my = H - my;
  }
  mouse.x = mx;
  mouse.y = my;
});canvas.addEventListener('mousedown', e => { if ('Mouse' + e.button === kb('tirer')) mouse.down = true; });
canvas.addEventListener('mouseup',   e => { if ('Mouse' + e.button === kb('tirer')) mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
 
// =========================================================
//  DISCO DANCE FLOOR
// =========================================================
const DISCO_COLORS = [
  '#ff0000', '#ff6600', '#ffcc00', '#00ff00',
   '#00ccff', '#0044ff', 
  '#ff00ff',
];

const TILE_SIZE = 100;

let discoTiles = [];
let discoColorTimer = 0;
const DISCO_COLOR_INTERVAL = 0.5;

let beatShakeX = 0, beatShakeY = 0, beatShakeDecay = 0;
let audioCtx = null, analyser = null, audioSource = null;
let audioConnected = false, beatCooldown = 0, prevEnergy = 0;

let discoFloorVisible = false;

function buildDiscoGrid() {
  discoTiles = [];
  const cols = Math.ceil(W / TILE_SIZE) + 2;
  const rows = Math.ceil(H / TILE_SIZE) + 2;
  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const forbidden = new Set();
      if (c > 0)              forbidden.add(grid[r][c-1]);
      if (r > 0)              forbidden.add(grid[r-1][c]);
      if (r > 0 && c > 0)    forbidden.add(grid[r-1][c-1]);
      if (r > 0 && c < cols-1) forbidden.add(grid[r-1][c+1]);
      const pool = DISCO_COLORS.filter(col => !forbidden.has(col));
      grid[r][c] = pool[Math.floor(Math.random() * pool.length)];
      discoTiles.push({ col: c, row: r, color: grid[r][c] });
    }
  }
}

function recolorDiscoGrid() {
  const cols = Math.ceil(W / TILE_SIZE) + 2;
  const rows = Math.ceil(H / TILE_SIZE) + 2;
  if (discoTiles.length !== cols * rows) { buildDiscoGrid(); return; }
  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const forbidden = new Set();
      if (c > 0)              forbidden.add(grid[r][c-1]);
      if (r > 0)              forbidden.add(grid[r-1][c]);
      if (r > 0 && c > 0)    forbidden.add(grid[r-1][c-1]);
      if (r > 0 && c < cols-1) forbidden.add(grid[r-1][c+1]);
      forbidden.add(discoTiles[r * cols + c].color);
      const pool = DISCO_COLORS.filter(col => !forbidden.has(col));
      const chosen = pool.length > 0
        ? pool[Math.floor(Math.random() * pool.length)]
        : DISCO_COLORS[Math.floor(Math.random() * DISCO_COLORS.length)];
      grid[r][c] = chosen;
      discoTiles[r * cols + c].color = chosen;
    }
  }
}

function updateDiscoTiles(dt) {
  if (specialMode !== 'disco') return;
  discoColorTimer -= dt;
  if (discoColorTimer <= 0) {
    discoColorTimer = DISCO_COLOR_INTERVAL;
    recolorDiscoGrid();
  }
}

function drawDanceFloor() {
  if (specialMode !== 'disco' || !discoFloorVisible) return;

  const cols = Math.ceil(W / TILE_SIZE) + 2;
  const rows = Math.ceil(H / TILE_SIZE) + 2;

  if (discoTiles.length !== cols * rows) {
    buildDiscoGrid();
  }

  ctx.save();
  ctx.translate(beatShakeX, beatShakeY);

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  const gap = 4;

  for (const tile of discoTiles) {
    ctx.shadowColor = tile.color;
    ctx.shadowBlur = 60;
    ctx.fillStyle = tile.color;
    ctx.fillRect(
      tile.col * TILE_SIZE + gap / 2,
      tile.row * TILE_SIZE + gap / 2,
      TILE_SIZE - gap,
      TILE_SIZE - gap
    );
  }

  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawDiscoBeatOverlay() {
  if (!savedSettings.affichage.effetsLumineux) return;
  if (specialMode !== 'disco' || discoSubMode !== 'nightclub' || !discoFloorVisible) return;
  if (discoBlackout <= 0) return;
  if (discoLightBeams.length !== DISCO_BEAM_COUNT) buildDiscoLightBeams();

  const blackAlpha = Math.min(1, discoBlackout);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);

  for (const beam of discoLightBeams) {
    const dx = Math.sin(beam.angle);
    const dy = Math.cos(beam.angle);
    const endX = beam.apexX + dx * beam.length;
    const endY = beam.apexY + dy * beam.length;

    const perpX = -dy;
    const perpY = dx;
    const halfW = beam.width / 2;

    const x1 = beam.apexX + perpX * halfW * 0.05;
    const y1 = beam.apexY + perpY * halfW * 0.05;
    const x2 = beam.apexX - perpX * halfW * 0.05;
    const y2 = beam.apexY - perpY * halfW * 0.05;
    const x3 = endX - perpX * halfW;
    const y3 = endY - perpY * halfW;
    const x4 = endX + perpX * halfW;
    const y4 = endY + perpY * halfW;

    ctx.moveTo(x1, y1);
    ctx.lineTo(x4, y4);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x2, y2);
    ctx.closePath();
  }

  ctx.fillStyle = `rgba(0,0,0,${blackAlpha})`;
  ctx.fill('evenodd');
  ctx.restore();

  drawDiscoLightBeams(blackAlpha * 1.4 + 0.3);
}

function connectAudioForBeat(audioEl) {
  if (audioConnected) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.75;
    audioSource = audioCtx.createMediaElementSource(audioEl);
    audioSource.connect(analyser);
    analyser.connect(audioCtx.destination);
    audioConnected = true;
  } catch(e) {
    console.warn('Beat detection unavailable:', e);
  }
}
 
// =========================================================
//  DISCO BLACKOUT BEAT + LIGHT BEAMS
// =========================================================
let discoBlackout = 0;
const DISCO_BLACKOUT_DECAY = 4;
const DISCO_BEAT_INTERVAL_MIN = 0.4;
const DISCO_BEAT_INTERVAL_MAX = 0.4;
let discoBeatTimer = 0;

let discoLightBeams = [];
const DISCO_BEAM_COUNT = 7;

function buildDiscoLightBeams() {
  discoLightBeams = [];
  const half = DISCO_BEAM_COUNT / 2;
  const margin = W * 0;
  const usableWidth = (W / 2) - margin;
  const spacing = usableWidth / half;

  for (let i = 0; i < DISCO_BEAM_COUNT; i++) {
    let apexX;
    if (i < half) {
      apexX = margin + spacing * (i + 0.5);
    } else {
      const j = i - half;
      apexX = (W / 2) + spacing * (half - 1 - j) + spacing * 0.5;
    }

      discoLightBeams.push({
      apexX,
      apexY: -50,
      angle: 0,
      pendulumPhase: Math.random() * Math.PI * 2,
      pendulumSpeed: 0.6 + Math.random() * 0.8,
      pendulumAmp:   0.55 + Math.random() * 0.35,
      width: 280 + Math.random() * 250,
      length: Math.hypot(W, H) * 1.3,
      hue: Math.floor(Math.random() * 360),
      hueTarget: Math.floor(Math.random() * 360),
      hueTimer: 1 + Math.random() * 2,
      alpha: 0.18 + Math.random() * 0.12
    });
  }
}

function updateDiscoLightBeams(dt) {
  if (specialMode !== 'disco') return;
  if (discoLightBeams.length !== DISCO_BEAM_COUNT) buildDiscoLightBeams();

  const now = performance.now() / 1000;
  for (const beam of discoLightBeams) {
    beam.angle = Math.sin(now * beam.pendulumSpeed + beam.pendulumPhase) * beam.pendulumAmp;

    beam.hueTimer -= dt;
    if (beam.hueTimer <= 0) {
      beam.hueTarget = Math.floor(Math.random() * 360);
      beam.hueTimer = 1 + Math.random() * 2.5;
    }
    let hueDiff = beam.hueTarget - beam.hue;
    if (hueDiff > 180) hueDiff -= 360;
    if (hueDiff < -180) hueDiff += 360;
    beam.hue = (beam.hue + hueDiff * Math.min(1, dt * 0.8) + 360) % 360;
  }
}

function updateDiscoBlackoutBeat(dt) {
  if (specialMode !== 'disco') { discoBlackout = 0; return; }
  if (bossActive) { discoBlackout = 1; return; } 

  discoBeatTimer -= dt;
  if (discoBeatTimer <= 0) {
    discoBlackout = 1;
    discoBeatTimer = DISCO_BEAT_INTERVAL_MIN + Math.random() * (DISCO_BEAT_INTERVAL_MAX - DISCO_BEAT_INTERVAL_MIN);

    for (const beam of discoLightBeams) {
      beam.hue = Math.floor(Math.random() * 360);
      beam.hueTarget = beam.hue;
    }
  }
  if (discoBlackout > 0) {
    discoBlackout -= dt * DISCO_BLACKOUT_DECAY;
    if (discoBlackout < 0) discoBlackout = 0;
  }
}

function drawDiscoLightBeams(alphaMult = 1) {
  if (!savedSettings.affichage.effetsLumineux) return;
  if (!discoFloorVisible) return;
  if (discoLightBeams.length !== DISCO_BEAM_COUNT) buildDiscoLightBeams();

  for (const beam of discoLightBeams) {
    const dx = Math.sin(beam.angle);
    const dy = Math.cos(beam.angle);
    const endX = beam.apexX + dx * beam.length;
    const endY = beam.apexY + dy * beam.length;

    const perpX = -dy;
    const perpY = dx;
    const halfW = beam.width / 2;

    const x1 = beam.apexX + perpX * halfW * 0.05;
    const y1 = beam.apexY + perpY * halfW * 0.05;
    const x2 = beam.apexX - perpX * halfW * 0.05;
    const y2 = beam.apexY - perpY * halfW * 0.05;
    const x3 = endX - perpX * halfW;
    const y3 = endY - perpY * halfW;
    const x4 = endX + perpX * halfW;
    const y4 = endY + perpY * halfW;

    const buildPath = () => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x4, y4);
      ctx.lineTo(x3, y3);
      ctx.lineTo(x2, y2);
      ctx.closePath();
    };

    const color = `hsl(${beam.hue}, 100%, 60%)`;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const glowLayers = [
      { blur: 20, alpha: 0.6 }
    ];
    
    for (const layer of glowLayers) {
      buildPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.shadowColor = color;
      ctx.shadowBlur = layer.blur;
      ctx.globalAlpha = layer.alpha * alphaMult;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createLinearGradient(beam.apexX, beam.apexY, endX, endY);
    grad.addColorStop(0,   `hsla(${beam.hue}, 100%, 75%, ${beam.alpha * 1.2 * alphaMult})`);
    grad.addColorStop(0.5, `hsla(${beam.hue}, 100%, 65%, ${beam.alpha * 0.7 * alphaMult})`);
    grad.addColorStop(1,   `hsla(${beam.hue}, 100%, 60%, 0)`);
    buildPath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }
}

// =========================================================
//  CHEATS
// =========================================================
const CHEAT_CODES = [
  { sequence: ['g','u','n'],              id: 'gun'   },
  { sequence: ['g','o','d'],              id: 'god'   },
  { sequence: ['h','e','a','l'],          id: 'heal'  },
  { sequence: ['w','a','v','e'],          id: 'wave'  },
  { sequence: ['b','o','s','s'],          id: 'boss'  },
  { sequence: ['t','a','n','k'],          id: 'tank'  },
  { sequence: ['s','h','o','c','k'],      id: 'shock' },
  { sequence: ['m','i','n','i'],          id: 'mini'  },
  { sequence: ['g','i','a','n','t'],      id: 'giant' },
  { sequence: ['l','a','s','e','r'],      id: 'laser' },
  { sequence: ['n','u','k','e'],          id: 'nuke'  },
  { sequence: ['t','i','m','e'],          id: 'time'  },
];
 
let cheatBuffers  = CHEAT_CODES.map(() => 0);
let cheatActive   = false;
let preCheatWeapon = 'default';
let minigunSpinAngle = 0;
let gunAmmo       = 0;
const GUN_MAX_AMMO = 500;

let godActive     = false; let godTimer     = 0;
let miniActive    = false;
let giantActive   = false;
let laserActive   = false;
let laserAmmo     = 0;
const LASER_MAX_AMMO = 15;

let nukeInProgress = false;
let tankMult      = 1;
let playerBaseR   = 18;
let laserAngle    = 0;     
let laserCooldown = 0;
 
let craterVisible   = false;
let craterOpacity   = 0;
let craterFadeTimer = 0;

// --- WEAPON SYSTEM ---
// 'default' | 'shotgun' | 'sniper' | 'bazooka'
let currentWeapon = 'default';
 
const WEAPON_CONFIGS = {
  default: {
    label: '1 — Default',
    shootCooldownOverride: null,
    speedMult: 1,
    magazineSize: 40,
    totalAmmo: Infinity,
    reloadTime: 1.5,
  },
  crossbow: {
    label: '2 — Arbalète',
    shootCooldownOverride: 0.3, // le vrai délai vient du rechargement forcé
    baseDmg: 15,
    speedBonus: 0.05, // +5% vitesse quand équipée
    boltSpeed: 600,
    boltLife: 3.5,
    boltSize: 5,
    speedMult: 1,
    magazineSize: 1,
    totalAmmo: 15,
    reloadTime: 2.5,
  },
  shotgun: {
    label: '3 — Shotgun',
    shootCooldownOverride: 0.60,
    pellets: 9,
    spread: Math.PI / 4,
    pelletLife: 0.55,
    pelletSize: 4,
    baseDmg: 2,
    speedMult: 1,
    magazineSize: 2,
    totalAmmo: 40,
    reloadTime: 2.2,
  },
  sniper: {
    label: '4 — Sniper',
    shootCooldownOverride: 0.8,
    baseDmg: 30,
    piercePlus: 2,        
    zoneDmgRadius: 20,     
    zoneDmgPct: 0.50,      
    bulletLife: 3.5,
    bulletSpeed: 1200,
    bulletSize: 5,
    speedMult: 1,
    magazineSize: 5,
    totalAmmo: 50,
    reloadTime: 2.0,
  },
  bazooka: {
    label: '5 — Bazooka',
    baseDmg: 150,
    shootCooldownOverride: 1.0,
    explosionRadius: 100,
    bulletSpeed: 350,
    bulletLife: 1.5,
    bulletSize: 9,
    speedMinus: 20,
    speedMult: 1,
    magazineSize: 1,
    totalAmmo: 10,
    reloadTime: 4.5,
  },
  trap: {
    label: 'Piège à ours',
    baseDmg: 40,
    triggerRadius: 30,
    lifetime: 10,
    closeDuration: 0.35,
    explodeDelay: 0.5,
    explosionRadius: 40,
    stunDuration: 3,
    placeCooldown: 0.4,
    totalAmmo: 9,
    fadeDuration: 0.6,   
  },
};

const SHOP_WEAPONS = [
  {
    id: 'crossbow', name: 'ARBALÈTE', icon: '🏹', price: 4000, ammoPrice: 16,
    desc: "Cette arbalète légère augmente votre vitesse de déplacement. Ses carreaux peuvent être récupérés au sol sur les ennemis éliminés. En revanche, tout tir manqué disparaît définitivement dans les bois.",
    stats: () => {
      const c = WEAPON_CONFIGS.crossbow;
      return [`Dégât infligé : ${c.baseDmg}`, `Bonus de vitesse : +${Math.round(c.speedBonus*100)}%`,
        `Chargeur : ${c.magazineSize}`, `Temps de rechargement : ${roundTo1(c.reloadTime)}s`];
    }
  },
  {
    id: 'shotgun', name: 'SHOTGUN', icon: '💥', price: 2500, ammoPrice: 8,
    desc: "Arme redoutable à courte portée qui sacrifie la précision pour la puissance. Elle tire une volée de 9 projectiles balayant une large zone, idéale pour saturer l'espace à bout portant.",
    stats: () => {
      const c = WEAPON_CONFIGS.shotgun;
      return [`Dégât infligé (par projectile) : ${c.baseDmg}`, `Projectiles par tir : ${c.pellets}`,
        `Chargeur : ${c.magazineSize}`, `Temps de rechargement : ${roundTo1(c.reloadTime)}s`];
    }
  },
  {
    id: 'sniper', name: 'SNIPER', icon: '🎯', price: 6000, ammoPrice: 14,
    desc: "Ce fusil à longue portée est conçu pour éliminer plusieurs cibles à distance. Ses balles transpercent jusqu'à deux ennemis d'affilée et infligent des dégâts dans une petite zone lors du premier impact.",
    stats: () => {
      const c = WEAPON_CONFIGS.sniper;
      return [`Dégât infligé : ${c.baseDmg}`, `Perce : ${c.piercePlus} ennemis supplémentaires`,
        `Chargeur : ${c.magazineSize}`, `Temps de rechargement : ${roundTo1(c.reloadTime)}s`];
    }
  },
  {
    id: 'bazooka', name: 'BAZOOKA', icon: '💣', price: 12000, ammoPrice: 60,
    desc: "Cette arme lourde réduit légèrement votre vitesse de déplacement en raison de son poids, cependant elle inflige d'énormes dégâts dans une large zone d'explosion, mais nécessite un temps de rechargement particulièrement long entre chaque tir.",
    stats: () => {
      const c = WEAPON_CONFIGS.bazooka;
      return [`Dégât infligé : ${c.baseDmg}`, `Rayon d'explosion : ${Math.round(c.explosionRadius)}`,
        `Réduction de vitesse : -${c.speedMinus}`, `Chargeur : ${c.magazineSize}`,
        `Temps de rechargement : ${roundTo1(c.reloadTime)}s`];
    }
  },
  {
    id: 'trap', name: 'PIÈGE À OURS EXPLOSIF', icon: '🪤', price: 0, ammoPrice: 35, consumableOnly: true,
    desc: "Pose un piège qui immobilise l'ennemi qui marche dessus puis explose, infligeant de gros dégâts dans une zone de taille moyenne et étourdissant les autres cibles touchées dans son rayon d'explosion.",
    stats: () => {
      const c = WEAPON_CONFIGS.trap;
      return [`Dégât infligé : ${c.baseDmg}`, `Rayon d'explosion : ${Math.round(c.explosionRadius)}`,
        `Durée d'étourdissement : ${c.stunDuration}s`];
    }
  },
];

const WEAPON_KEY_LABELS = {
  crossbow: '2',
  shotgun:  '3',
  sniper:   '4',
  bazooka:  '5',
};

function showKeyBindPopup(html) {
  let popup = document.getElementById('keybind-popup');
  if (!popup) {
    popup = document.createElement('div');
    popup.id = 'keybind-popup';
    popup.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 10000;
      font-family: 'Courier New', monospace;
      font-weight: bold;
      font-size: 20px;
      color: #ffdd44;
      text-shadow: 0 0 12px #ff8800, 0 2px 6px rgba(0,0,0,0.9);
      background: rgba(0,0,0,0.80);
      padding: 20px 34px;
      border-radius: 14px;
      border: 2px solid rgba(255,204,0,0.5);
      box-shadow: 0 0 30px rgba(255,180,0,0.35);
      pointer-events: none;
      user-select: none;
      text-align: center;
      opacity: 0;
      transition: opacity 0.25s ease;
    `;
    document.body.appendChild(popup);
  }
  popup.innerHTML = html;
  popup.style.opacity = '1';
  clearTimeout(popup._hideTimer);
  popup._hideTimer = setTimeout(() => { popup.style.opacity = '0'; }, 2800);
}
 
// Bazooka reload progress (for HUD arc)
let bazookaReloadTimer = 0;  // counts UP toward shootCooldownOverride
 
// Shotgun impact sparks: [{x,y,color,life,vx,vy,r}]
let impactSparks = [];
 
// Sniper zone flash rings: [{x,y,r,maxR,life}]
let sniperZoneFlashes = [];
 
// Bazooka explosion effects: [{x,y,radius,maxRadius,life,delay}]
// (separate from existing explosionEffects so we can style them differently)
let bazookaExplosions = [];


let sniperBurstQueue = [];
let sniperBurstTimer = 0;
const SNIPER_BURST_DELAY = 0.13;

let bazookaBurstRemaining = 0;
let bazookaBurstTimer = 0;
const BAZOOKA_BURST_DELAY = 1.0;
let bazookaBurstAngle = 0;

// === MAGAZINE SYSTEM ===
let weaponMagazines = {};   // { shotgun: { current: 2, reserve: 38 }, ... }
let bearTraps = [];
let trapAmmo = 0;
let trapPlaceCooldown = 0;
let reloadState = {
  isReloading: false,
  timer: 0,           // temps écoulé
  duration: 0,        // durée totale du rechargement
  weapon: null,       // arme en cours de rechargement
  armAngle: 0,        // angle courant de l'animation du bras
};

let boltPickups = [];
const BOLT_PICKUP_LIFETIME = 12;
const BOLT_PICKUP_RADIUS   = 26;

function spawnBoltPickup(x, y) {
  boltPickups.push({
    x, y,
    life: BOLT_PICKUP_LIFETIME,
    r: WEAPON_CONFIGS.crossbow.boltSize,
    spinAngle: Math.random() * Math.PI * 2,
    floatPhase: Math.random() * Math.PI * 2,
  });
}

function updateBoltPickups(dt) {
  for (let i = boltPickups.length - 1; i >= 0; i--) {
    const p = boltPickups[i];
    p.life -= dt;
    p.spinAngle += dt * 2.5;
    p.floatPhase += dt * 2.2;
    if (p.life <= 0) { boltPickups.splice(i, 1); continue; }
    if (player && Math.hypot(player.x - p.x, player.y - p.y) < BOLT_PICKUP_RADIUS + player.r) {
      const mag = weaponMagazines['crossbow'];
      if (mag) {
        mag.reserve += 1;
        spawnParticles(p.x, p.y, '#e6a52a', 8);
        updateHUD();
      }
      boltPickups.splice(i, 1);
    }
  }
}

function drawBoltPickups() {
  const lenMult = 1.5; // allonge le carreau
  for (const p of boltPickups) {
    const floatY = Math.sin(p.floatPhase) * 5;
    ctx.save();
    ctx.translate(p.x, p.y + floatY);
    ctx.globalAlpha = Math.min(1, p.life / 2);

    const scaleX = Math.cos(p.spinAngle);
    ctx.scale(Math.abs(scaleX) < 0.05 ? (scaleX < 0 ? -0.05 : 0.05) : scaleX, 1);

    // Hampe allongée
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-p.r * 3 * lenMult, 0); ctx.lineTo(p.r * 2, 0); ctx.stroke();

    // Pointe
    ctx.fillStyle = '#999';
    ctx.beginPath();
    ctx.moveTo(p.r * 2, 0);
    ctx.lineTo(p.r * 0.4, -p.r * 1.2);
    ctx.lineTo(p.r * 0.4,  p.r * 1.2);
    ctx.closePath(); ctx.fill();

    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function dropBoltPickupsFor(t) {
  const n = t.boltHits || 0;
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * 22;
    spawnBoltPickup(t.x + Math.cos(ang) * dist, t.y + Math.sin(ang) * dist);
  }
}

function initMagazines() {
  for (const [id, cfg] of Object.entries(WEAPON_CONFIGS)) {
    if (!cfg.magazineSize || id === 'trap') continue;
    if (cfg.totalAmmo === Infinity) {
      weaponMagazines[id] = { current: cfg.magazineSize, reserve: Infinity };
      continue;
    }
    const stock = ammoStock[id] || 0;
    const current = Math.min(cfg.magazineSize, stock);
    weaponMagazines[id] = { current, reserve: stock - current };
  }
}

// =========================================================
//  TIME CHEAT
// =========================================================
let timeActive = false;
let timeFrozenBullets = [];

function activateTimeCheat() {
  if (timeActive) {
    timeActive = false;
    const musique = document.getElementById('musique');
    musique.play().catch(() => {});
    showWaveAnnounce('⏱️ TEMPS REPREND !');
  } else {
    timeActive = true;
    const musique = document.getElementById('musique');
    musique.pause();
    showWaveAnnounce('⏸️ TEMPS ARRÊTÉ !');
  }
}
 
document.addEventListener('keydown', e => {
  if (!gameRunning && !nukeInProgress) return;
  const key = e.key.toLowerCase();
  CHEAT_CODES.forEach((cheat, ci) => {
    if (key === cheat.sequence[cheatBuffers[ci]]) {
      cheatBuffers[ci]++;
      if (cheatBuffers[ci] === cheat.sequence.length) {
        cheatBuffers[ci] = 0;
        activateCheat(cheat.id);
      }
    } else {
      cheatBuffers[ci] = key === cheat.sequence[0] ? 1 : 0;
    }
  });
});
 
function activateCheat(id) {
  if (difficulty === 'impossible') {
    showWaveAnnounce('🚫 CHEATS DÉSACTIVÉS !');
    return;
  }

  if (id === 'time') {
    activateTimeCheat();
    return;
  }
 
  if (id === 'gun') {
    laserActive   = false;
    laserAmmo     = 0;
    if (currentWeapon !== 'minigun' && currentWeapon !== 'laser') preCheatWeapon = currentWeapon;
    cheatActive   = true;
    gunAmmo       = GUN_MAX_AMMO;
    currentWeapon = 'minigun';
    if (player) player.shootCooldown = 0;
    showWaveAnnounce('🔫 MINIGUN ACTIVÉ ! (500 munitions)');
    updateHUD();
  }
 
  if (id === 'god') {
    godActive = true;
    godTimer  = 20;
    showWaveAnnounce('✨ MODE DIEU — 20s !');
  }
 
  if (id === 'heal') {
    player.hp = player.maxHp;
    updateHUD();
    showWaveAnnounce('💚 VIE RESTAURÉE !');
  }
 
  if (id === 'wave') {
    wave++;
    if (specialMode === 'kamikaze_only') {
      const isBossWave = (wave % 10 === 0);
      if (isBossWave) {
        const bossIndex       = Math.floor(wave / 10);
        bossSubWave           = 1;
        bossSubWaveMax        = 4 + bossIndex;
        bossSubWaveInProgress = true;
        spawnKamikazeGroup(bossSubWaveMax);
        showWaveAnnounce('💥 VAGUE BOSS ' + bossIndex + ' — 1/3');
      } else {
        bossSubWave = 0; bossSubWaveInProgress = false;
        const gs = Math.floor((wave - 1) / 10) + 3;
        spawnKamikazeGroup(gs);
        showWaveAnnounce('VAGUE ' + wave);
      }
    } else if (wave % 5 === 0) {
      spawnBoss(wave);
      bossActive = true; bossSpawnTimer = 0;
      bossRootTimer = 0; bossRootTriggered = false;
      showWaveAnnounce('⚠️ BOSS !');
    } else {
      const diffCfg  = getDiffConfig();
      let maxCount = diffCfg ? diffCfg.maxEnemies : 30;
      if (specialMode && specialMode !== 'kamikaze_only') maxCount = Math.min(maxCount, 30);
      const count = Math.min(maxCount, 3 + wave * 1);
      for (let i = 0; i < count; i++) spawnTree(wave);
      showWaveAnnounce('VAGUE ' + wave);
    }
    waveCleared = false;
    updateHUD();
  }
 
  if (id === 'boss') {
    const nextBossWave = Math.ceil(wave / 5) * 5;
    const bossIndex    = nextBossWave / 5;
    const cfg = getDiffConfig();
    let hp, dmg, speed;
    if (!cfg) {
      hp    = Math.min(15000, 500 * Math.pow(2, bossIndex - 1));
      dmg   = Math.min(35, 20 + (bossIndex - 1) * 5);
      speed = Math.min(120, 80 + (bossIndex - 1) * 10) + specialModeSpeedBonus();
    } else {
      const bc = cfg.boss;
      hp    = bc.doublesEachBossWave
        ? Math.min(bc.maxHp, bc.baseHp * Math.pow(2, bossIndex - 1))
        : Math.min(bc.maxHp, bc.baseHp + (bossIndex - 1) * (bc.hpPerBossWave || 0));
      dmg   = Math.min(bc.maxDmg, bc.baseDmg + (bossIndex - 1) * (bc.dmgPerBossWave || 0));

      // Correction : bc.baseSpeed est un tableau [min, max], pas un nombre
      const randBase = Array.isArray(bc.baseSpeed)
        ? bc.baseSpeed[0] + Math.random() * (bc.baseSpeed[1] - bc.baseSpeed[0])
        : bc.baseSpeed;
      speed = Math.min(bc.maxSpeed, randBase + (bossIndex - 1) * (bc.speedPerBossWave || 0));
      speed += specialModeSpeedBonus();
    }
    const bossR = getDiffConfig()?.bossR ?? GLOBAL_CONFIG.bossR;
    const { x, y } = randomEdgePosition(100);
    trees.push({ x, y, hp, maxHp: hp, speed, r: bossR, wobble: 0, isBoss: true, bossDmg: dmg, bossIndex,
      boltHits: 0,
      discoSwayTimer: Math.random() * Math.PI * 2,
      discoSpinning: false,
      discoSpinProgress: 0,
      discoSpinTimer: Math.random() * 3,
      panikFleeTarget: null,
      panikDodging: false,
      panikDodgeTimer: 0,
      panikDodgeVx: 0,
      panikDodgeVy: 0
    });
    bossActive = true;
    bossSpawnTimer = 0;
    bossRootTimer = 0;
    bossRootTriggered = false;
    updateHUD();
    showWaveAnnounce('👹 BOSS INVOQUÉ !');
  }
 
  if (id === 'tank') {
    tankMult *= 2;
    const oldHp = player.hp;
    recomputeMaxHp(false);
    player.hp = Math.min(oldHp * 2, player.maxHp);
    updateHUD();
    showWaveAnnounce('🛡️ PV DOUBLÉS !');
  }
 
  if (id === 'shock') {
    const dmg = computedAttackDmg();
    const totalBullets = 360;
    for (let deg = 0; deg < totalBullets; deg++) {
      const angle = (deg / totalBullets) * Math.PI * 2;
      bullets.push({
        x: player.x, y: player.y,
        vx: Math.cos(angle) * 500, vy: Math.sin(angle) * 500,
        r: 6, life: 2.5, dmg,
        bounces: 0,
        pierce: 9999, piercedTrees: [],
        isBounce: false,
        isShock: true
      });
    }
    showWaveAnnounce('⭕ SHOCK ACTIVÉ !');
  }
 
  if (id === 'mini') {
    if (giantActive) {
      giantActive = false;
      player.r    = playerBaseR;
      showWaveAnnounce('↕️ TAILLE NORMALE !');
    } else if (!miniActive) {
      miniActive = true;
      player.r   = playerBaseR / 2;
      showWaveAnnounce('🔬 MODE MINI ACTIVÉ !');
    }
  }
 
  if (id === 'giant') {
    if (miniActive) {
      miniActive = false;
      player.r   = playerBaseR;
      showWaveAnnounce('↕️ TAILLE NORMALE !');
    } else if (!giantActive) {
      giantActive = true;           // ← seulement ici giantActive devient true
      player.r    = playerBaseR * 2;
      showWaveAnnounce('🦣 MODE GÉANT ACTIVÉ !');
    }
  }
 
  if (id === 'laser') {
    if (currentWeapon !== 'minigun' && currentWeapon !== 'laser') preCheatWeapon = currentWeapon;
    cheatActive   = false;
    gunAmmo       = 0;
    laserActive   = true;
    laserAmmo     = LASER_MAX_AMMO;
    currentWeapon = 'laser';
    if (player) player.shootCooldown = 0;
    laserAngle    = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    laserCooldown = 0;
    showWaveAnnounce('⚡ LASER ACTIVÉ — 15 tirs !');
    updateHUD();
  }
 
  if (id === 'nuke') {
    if (!nukeInProgress) activateNuke();
  }
}

document.addEventListener('keydown', e => {
  if (!gameRunning && !gamePaused) return;
  if (e.code === kb('arme1')) switchWeapon('default');
  if (e.code === kb('arme2')) switchWeapon('crossbow');
  if (e.code === kb('arme3')) switchWeapon('shotgun');
  if (e.code === kb('arme4')) switchWeapon('sniper');
  if (e.code === kb('arme5')) switchWeapon('bazooka');
});

document.addEventListener('keydown', e => {
  if (!gameRunning || gamePaused) return;
  if (e.code === kb('piege')) {
    e.preventDefault();
    placeBearTrap();
  }
});

document.addEventListener('keydown', e => {
  if (!gameRunning || gamePaused) return;
  if (e.code !== kb('recharger')) return;

  // Le cheat laser ne permet pas de recharger avec R
  if (laserActive) return;
  // Le minigun (cheat) n'a pas de chargeur rechargeable manuellement
  if (cheatActive) return;
  // Déjà en train de recharger
  if (reloadState.isReloading) return;

  const cfg = WEAPON_CONFIGS[currentWeapon];
  const mag = weaponMagazines[currentWeapon];
  if (!cfg || !cfg.magazineSize || !mag) return;

  // Chargeur déjà plein
  if (mag.current >= cfg.magazineSize) return;
  // Plus de munitions en réserve pour recharger
  if (mag.reserve <= 0) return;

  startReload(currentWeapon);
  updateHUD();
});

function placeBearTrap() {
  if (!player) return;
  if (trapPlaceCooldown > 0) return;
  const cfg = WEAPON_CONFIGS.trap;
  if (trapAmmo <= 0) {
    showWaveAnnounce('🚫 Vous n\'avez plus de pièges !');
    return;
  }
  trapAmmo -= 1;
  trapPlaceCooldown = cfg.placeCooldown;
  bearTraps.push({
    x: player.x, y: player.y,
    state: 'active',
    life: cfg.lifetime,
    closeTimer: 0,
    explodeTimer: 0,
    caughtIds: [],
  });
  updateHUD();
  showWaveAnnounce('🪤 Piège posé ! (' + trapAmmo + ' restants)');
}

function updateBearTraps(dt) {
  const cfg = WEAPON_CONFIGS.trap;
  if (trapPlaceCooldown > 0) trapPlaceCooldown -= dt;

  for (let i = bearTraps.length - 1; i >= 0; i--) {
    const trap = bearTraps[i];

    if (trap.state === 'active') {
      trap.life -= dt;
      for (const t of trees) {
        if (t.dying || t.rootedTimer > 0) continue;
        const dist = Math.hypot(t.x - trap.x, t.y - trap.y);
        if (dist < cfg.triggerRadius) {
          trap.state = 'closing';
          trap.closeTimer = cfg.closeDuration;
          trap.caughtIds = [t];
          t.rootedTimer = 999;
          spawnParticles(trap.x, trap.y, '#aaaaaa', 8);
          break;
        }
      }
      // CHANGEMENT : au lieu de supprimer directement, on passe en fondu
      if (trap.life <= 0) {
        trap.state = 'fading';
        trap.fadeTimer = cfg.fadeDuration;
        continue;
      }

    } else if (trap.state === 'fading') {
      // NOUVEAU : fondu de disparition
      trap.fadeTimer -= dt;
      if (trap.fadeTimer <= 0) {
        bearTraps.splice(i, 1);
      }

    } else if (trap.state === 'closing') {
      trap.closeTimer -= dt;
      if (trap.closeTimer <= 0) {
        trap.state = 'closed';
        trap.explodeTimer = cfg.explodeDelay;
      }

    } else if (trap.state === 'closed') {
      trap.explodeTimer -= dt;
      if (trap.explodeTimer <= 0) {
        explodeBearTrap(trap);
        bearTraps.splice(i, 1);
      }
    }
  }
}

function explodeBearTrap(trap) {
  const cfg = WEAPON_CONFIGS.trap;

  const sound = new Audio(Math.random() < 0.5 ? 'arbre_boom1.mp3' : 'arbre_boom2.mp3');
  sound.volume = 1 * getExplosionVolumeMult();
  sound.play();

  explosionEffects.push({
    x: trap.x, y: trap.y,
    radius: 0, maxRadius: cfg.explosionRadius,
    life: 1, delay: 0, color: '#ff6600'
  });
  spawnParticles(trap.x, trap.y, '#ff6600', 25);
  spawnParticles(trap.x, trap.y, '#ffcc00', 15);

  const bossResist = getDiffConfig()?.bossResistance ?? 0;
  const hitInZone = new Set();

  for (let j = trees.length - 1; j >= 0; j--) {
    const t = trees[j];
    const dist = Math.hypot(t.x - trap.x, t.y - trap.y);
    if (dist > cfg.explosionRadius + t.r) continue;

    hitInZone.add(t);
    let dmgDealt = cfg.baseDmg;
    if (t.isBoss) dmgDealt = Math.ceil(dmgDealt * (1 - bossResist));

    t.hp -= dmgDealt;
    spawnParticles(t.x, t.y, '#ff8800', 5);

    if (t.hp <= 0) {
      onTreeKilled(t, j);
    } else {
      t.rootedTimer = cfg.stunDuration;
    }
  }

  // Sécurité : l'ennemi capturé doit toujours prendre les dégâts et
  // retrouver un rootedTimer fini, même s'il a réussi à s'éloigner
  // pendant l'animation de fermeture.
  for (const t of trap.caughtIds) {
    if (!t || !trees.includes(t) || hitInZone.has(t)) continue;
    let dmgDealt = cfg.baseDmg;
    if (t.isBoss) dmgDealt = Math.ceil(dmgDealt * (1 - bossResist));
    t.hp -= dmgDealt;
    spawnParticles(t.x, t.y, '#ff8800', 5);
    const idx = trees.indexOf(t);
    if (t.hp <= 0) {
      onTreeKilled(t, idx);
    } else {
      t.rootedTimer = cfg.stunDuration;
    }
  }
}
 
function switchWeapon(id) {
  if (!isWeaponOwned(id)) {
    showWaveAnnounce('🔒 Achetez cette arme dans le magasin !');
    return;
  }
  const inCheatWeapon = cheatActive || (laserActive && currentWeapon === 'laser');
  if (currentWeapon === id && !inCheatWeapon) return;

  if (cheatActive) {
    cheatActive = false;
    gunAmmo = 0;

    sniperBurstQueue = [];
    sniperBurstTimer = 0;
    if (bazookaBurstRemaining > 0) {
      bazookaBurstRemaining = 0;
      bazookaBurstTimer = 0;
      const bmag = weaponMagazines['bazooka'];
      if (bmag && bmag.current === 0 && bmag.reserve > 0 && !reloadState.isReloading) {
        startReload('bazooka');
      }
    }
    showWaveAnnounce('🔫 MINIGUN DÉSACTIVÉ');
  }

  if (laserActive && currentWeapon === 'laser') {
    laserActive = false;
    laserAmmo   = 0;
    showWaveAnnounce('⚡ LASER DÉSACTIVÉ');
  }

  if (reloadState.isReloading && reloadState.weapon === currentWeapon) {
    reloadState.isReloading = false;
    reloadState.timer       = 0;
    reloadState.weapon      = null;
  }
  currentWeapon = id;
  if (player) player.shootCooldown = 0;
  bazookaReloadTimer = 0;
  const cfg = WEAPON_CONFIGS[id];
  const mag = weaponMagazines[id];
  if (cfg && cfg.magazineSize && mag && mag.current === 0 && mag.reserve > 0) {
    startReload(id);
  }
  const weaponLabels = {
    default:  '🔫 Default',
    minigun:  '⚙️ Minigun',
    shotgun:  '💥 Shotgun',
    crossbow: '🏹 Arbalète',
    sniper:   '🎯 Sniper',
    bazooka:  '💣 Bazooka',
    laser:    '⚡ Laser',
  };
  showWaveAnnounce(weaponLabels[id] || id);
  updateHUD();
}
 
 
// =========================================================
//  NUKE
// =========================================================
function activateNuke() {
  nukeInProgress = true;
  gameRunning = false;
  bullets = [];
 
  const musique = document.getElementById('musique');
 
  const nukeSound = new Audio('bomb_falling_sound_explosion.mp3');
  nukeSound.volume = 1 * getExplosionVolumeMult();
  nukeSound.play();
 
  const nukeCanvas = document.createElement('canvas');
  nukeCanvas.id = 'nuke-overlay';
  nukeCanvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;z-index:9999;pointer-events:none;';
  nukeCanvas.width = window.innerWidth;
  nukeCanvas.height = window.innerHeight;
 
  document.body.appendChild(nukeCanvas);
 
  const nc = nukeCanvas.getContext('2d');
  const cx = nukeCanvas.width / 2;
  const cy = nukeCanvas.height / 2;
  const maxR = Math.hypot(cx, cy);
 
  const startTime = performance.now();
 
  function drawNukeFrame(now) {
    const elapsed = Math.max(0, (now - startTime) / 1000);
 
    nc.clearRect(0, 0, nukeCanvas.width, nukeCanvas.height);
 
    if (elapsed < 0.8) {
      const progress = Math.max(0, Math.min(1, elapsed / 0.8));
      nc.fillStyle = `rgba(0,0,0,${progress * 0.7})`;
      nc.fillRect(0, 0, nukeCanvas.width, nukeCanvas.height);
      const circleR = maxR * 0.9 * progress;
      nc.beginPath();
      nc.arc(cx, cy, circleR, 0, Math.PI * 2);
      nc.fillStyle = `rgba(160,160,160,${0.15 + 0.25 * progress})`;
      nc.fill();
      requestAnimationFrame(drawNukeFrame);
    } else if (elapsed < 4.6) {
      const progress = (elapsed - 0.8) / 3.8;
      nc.fillStyle = 'rgba(0,0,0,0.7)';
      nc.fillRect(0, 0, nukeCanvas.width, nukeCanvas.height);
      const bombR = maxR * 0.9 * (1 - progress * 0.99);
      drawBombTopView(nc, cx, cy, bombR);
      requestAnimationFrame(drawNukeFrame);
    } else if (elapsed < 6.7) {
      const progress = (elapsed - 4.6) / 2.1;
      drawNuclearExplosion(nc, cx, cy, maxR, progress, elapsed);
      requestAnimationFrame(drawNukeFrame);
    } else {
      craterVisible = true;
      craterOpacity = 0.7;
      craterFadeTimer = 10;
      trees = [];
      bullets = [];
      updateHUD();
      const dissipStart = performance.now();
 
      function drawDissipate(now2) {
        const dissipElapsed = (now2 - dissipStart) / 1000;
        const dissipProgress = Math.min(1 + dissipElapsed * 0.5, 2.0);
        const globalFade = Math.max(0, 1 - dissipElapsed / 2.0);
        nc.clearRect(0, 0, nukeCanvas.width, nukeCanvas.height);
        nc.save();
        nc.globalAlpha = globalFade;
        drawNuclearExplosion(nc, cx, cy, maxR, dissipProgress, elapsed + dissipElapsed, 0.85);
        nc.restore();
        if (dissipElapsed < 2.0) {
          requestAnimationFrame(drawDissipate);
        } else {
          document.body.removeChild(nukeCanvas);
          nukeInProgress = false;
          musique.play();
          if (specialMode === 'kamikaze_only' && bossSubWaveInProgress && bossSubWave < 3) {
            bossSubWave++;
            bossSubWaveMax++;
            const bi = Math.floor(wave / 10);
            showWaveAnnounce('💥 VAGUE BOSS ' + bi + ' — ' + bossSubWave + '/3');
            spawnKamikazeGroup(bossSubWaveMax);
            gameRunning = true;
          } else {
            bossSubWaveInProgress = false;
            bossSubWave = 0;
            waveCleared = true;
            gameRunning = false;
            setTimeout(() => { showBonusScreen(); }, 700);
          }
        }
      }
      requestAnimationFrame(drawDissipate);
    }
  }
  requestAnimationFrame(drawNukeFrame);
}
 
function drawBombTopView(nc, cx, cy, r) {
  nc.save();
  nc.translate(cx, cy);
  nc.strokeStyle = '#4a5a2a'; nc.lineWidth = r * 0.12;
  nc.beginPath(); nc.arc(0, 0, r * 0.88, 0, Math.PI * 2); nc.stroke();
  nc.strokeStyle = '#3a4a1e'; nc.lineWidth = r * 0.04;
  nc.beginPath(); nc.arc(0, 0, r * 0.94, 0, Math.PI * 2); nc.stroke();
  nc.beginPath(); nc.arc(0, 0, r * 0.82, 0, Math.PI * 2); nc.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rx = Math.cos(a) * r * 0.88;
    const ry = Math.sin(a) * r * 0.88;
    nc.fillStyle = '#2a3a12';
    nc.beginPath(); nc.arc(rx, ry, r * 0.028, 0, Math.PI * 2); nc.fill();
    nc.fillStyle = '#5a6a3a';
    nc.beginPath(); nc.arc(rx - r * 0.008, ry - r * 0.008, r * 0.012, 0, Math.PI * 2); nc.fill();
  }
  nc.fillStyle = '#3d4d20';
  nc.beginPath(); nc.arc(0, 0, r * 0.80, 0, Math.PI * 2); nc.fill();
  const armW = r * 0.18; const armL = r * 0.80;
  nc.fillStyle = '#4a5a28';
  nc.beginPath(); nc.roundRect(-armW / 2, -armL, armW, armL * 2, r * 0.02); nc.fill();
  nc.beginPath(); nc.roundRect(-armL, -armW / 2, armL * 2, armW, r * 0.02); nc.fill();
  nc.strokeStyle = '#2e3a16'; nc.lineWidth = r * 0.02;
  nc.strokeRect(-armW / 2, -armL, armW, armL * 2);
  nc.strokeRect(-armL, -armW / 2, armL * 2, armW);
  const sq = r * 0.52;
  nc.fillStyle = '#455525';
  nc.beginPath(); nc.roundRect(-sq, -sq, sq * 2, sq * 2, r * 0.03); nc.fill();
  nc.strokeStyle = '#2e3a16'; nc.lineWidth = r * 0.03;
  nc.strokeRect(-sq, -sq, sq * 2, sq * 2);
  nc.strokeStyle = '#354518'; nc.lineWidth = r * 0.025;
  nc.beginPath(); nc.moveTo(0, -sq); nc.lineTo(0, sq); nc.stroke();
  nc.beginPath(); nc.moveTo(-sq, 0); nc.lineTo(sq, 0); nc.stroke();
  const rivetPos = [[-sq, -sq], [sq, -sq], [-sq, sq], [sq, sq]];
  for (const [rx, ry] of rivetPos) {
    nc.fillStyle = '#2a3a12';
    nc.beginPath(); nc.arc(rx, ry, r * 0.04, 0, Math.PI * 2); nc.fill();
    nc.fillStyle = '#6a7a40';
    nc.beginPath(); nc.arc(rx - r * 0.012, ry - r * 0.012, r * 0.015, 0, Math.PI * 2); nc.fill();
  }
  const midRivets = [[0, -sq], [0, sq], [-sq, 0], [sq, 0]];
  for (const [rx, ry] of midRivets) {
    nc.fillStyle = '#2a3a12';
    nc.beginPath(); nc.arc(rx, ry, r * 0.032, 0, Math.PI * 2); nc.fill();
    nc.fillStyle = '#6a7a40';
    nc.beginPath(); nc.arc(rx - r * 0.009, ry - r * 0.009, r * 0.012, 0, Math.PI * 2); nc.fill();
  }
  nc.restore();
}
 
function drawNuclearExplosion(nc, cx, cy, maxR, progress, elapsed, bgAlpha = 0.85) {
  nc.clearRect(0, 0, nc.canvas.width, nc.canvas.height);
  nc.fillStyle = `rgba(0,0,0,${bgAlpha})`;
  nc.fillRect(0, 0, nc.canvas.width, nc.canvas.height);
  const craterR = maxR * 0.35;
  const craterGrad = nc.createRadialGradient(cx, cy, 0, cx, cy, craterR);
  craterGrad.addColorStop(0,    `rgba(20,10,5,0.95)`);
  craterGrad.addColorStop(0.3,  `rgba(40,20,8,0.9)`);
  craterGrad.addColorStop(0.6,  `rgba(80,35,10,0.85)`);
  craterGrad.addColorStop(0.85, `rgba(120,55,15,0.7)`);
  craterGrad.addColorStop(1,    `rgba(160,80,20,0)`);
  nc.beginPath(); nc.arc(cx, cy, craterR, 0, Math.PI * 2);
  nc.fillStyle = craterGrad; nc.fill();
  const shockAlpha = Math.max(0, 0.8 - progress * 0.9);
  if (shockAlpha > 0) {
    const shockR = maxR * 0.95 * Math.min(progress * 1.5, 1);
    nc.beginPath(); nc.arc(cx, cy, shockR, 0, Math.PI * 2);
    nc.strokeStyle = `rgba(255,220,150,${shockAlpha})`;
    nc.lineWidth   = Math.max(1, 18 * (1 - progress)); nc.stroke();
    nc.beginPath(); nc.arc(cx, cy, shockR * 0.88, 0, Math.PI * 2);
    nc.strokeStyle = `rgba(255,150,50,${shockAlpha * 0.6})`;
    nc.lineWidth   = Math.max(1, 8 * (1 - progress)); nc.stroke();
  }
  const fireAlpha = Math.max(0, 0.9 - progress * 1.1);
  if (fireAlpha > 0) {
    const fireR     = craterR * 1.1;
    const fireWidth = maxR * 0.18 * (1 - progress * 0.6);
    const fireGrad  = nc.createRadialGradient(cx, cy, fireR * 0.7, cx, cy, fireR + fireWidth);
    fireGrad.addColorStop(0,   `rgba(255,255,100,${fireAlpha})`);
    fireGrad.addColorStop(0.3, `rgba(255,150,0,${fireAlpha * 0.9})`);
    fireGrad.addColorStop(0.6, `rgba(220,60,0,${fireAlpha * 0.7})`);
    fireGrad.addColorStop(1,   `rgba(100,20,0,0)`);
    nc.beginPath(); nc.arc(cx, cy, fireR + fireWidth, 0, Math.PI * 2);
    nc.fillStyle = fireGrad; nc.fill();
    nc.beginPath(); nc.arc(cx, cy, fireR * 0.75, 0, Math.PI * 2);
    nc.fillStyle = `rgba(20,10,5,0.7)`; nc.fill();
  }
  const debrisAlpha = Math.max(0, 0.8 - progress * 0.9);
  if (debrisAlpha > 0) {
    for (let d = 0; d < 24; d++) {
      const angle   = (d / 24) * Math.PI * 2;
      const dist    = maxR * 0.6 * Math.min(progress * 1.8, 1) * (0.6 + (d % 3) * 0.2);
      const debrisR = Math.max(0, (4 + (d % 4) * 3) * (1 - progress * 0.7));
      nc.fillStyle  = `rgba(${180 + d * 3},${80 + d * 2},10,${debrisAlpha})`;
      nc.beginPath(); nc.arc(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist, debrisR, 0, Math.PI * 2); nc.fill();
    }
  }
  for (let s = 0; s < 5; s++) {
    const smokeR     = maxR * (0.15 + s * 0.14) * Math.min(progress * 1.2, 1);
    const smokeAlpha = Math.max(0, (0.28 - s * 0.04) * (1 - progress * 0.7));
    if (smokeAlpha <= 0 || smokeR <= 0) continue;
    nc.beginPath(); nc.arc(cx, cy, smokeR, 0, Math.PI * 2);
    nc.strokeStyle = `rgba(80,70,60,${smokeAlpha})`;
    nc.lineWidth   = maxR * 0.07; nc.stroke();
  }
  if (progress < 0.12) {
    nc.fillStyle = `rgba(255,255,220,${(1 - progress / 0.12) * 0.9})`;
    nc.fillRect(0, 0, nc.canvas.width, nc.canvas.height);
  }
}
 
// =========================================================
//  BONUS DEFINITIONS
// =========================================================
const BONUS_DEFS = [
  {
    id: 'attack', icon: '⚔️', name: "Bonus d'Attaque", maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vos tirs infligent plus de dégâts.',  value: 5  },
      { desc: 'Vos tirs infligent encore plus de dégâts.', value: 10 },
      { desc: 'Vos tirs infligent énormément de dégâts.', value: 15 },
    ]
  },
  {
    id: 'speed', icon: '👟', name: 'Vitesse de Déplacement', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vous vous déplacez 10% plus vite.', value: 0.10 },
      { desc: 'Vous vous déplacez 20% plus vite.', value: 0.20 },
      { desc: 'Vous vous déplacez 30% plus vite.', value: 0.30 },
    ]
  },
  {
    id: 'heal', icon: '💚', name: 'Regain de Vie', maxLv: 1, permanent: false,
    levels: [{ desc: 'Restaure immédiatement tous vos PV au maximum.', value: 1 }]
  },
  {
    id: 'maxhp', icon: '❤️', name: 'Plus de Points de Vie', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vos PV maximum augmentent de 20.', value: 20 },
      { desc: 'Vos PV maximum augmentent de 30.', value: 50 },
      { desc: 'Vos PV maximum augmentent de 50.', value: 100 },
    ]
  },
  {
    id: 'firerate', icon: '🔫', name: 'Vitesse de Tir', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vous tirez 10% plus rapidement.', value: 0.10 },
      { desc: 'Vous tirez 20% plus rapidement.', value: 0.20 },
      { desc: 'Vous tirez 30% plus rapidement.', value: 0.30 },
    ]
  },
  {
    id: 'slowtree', icon: '🐢', name: 'Ralentissement des Arbres', maxLv: 3, permanent: true,
    levels: [
      { desc: "Les arbres se déplacent 10% moins vite (n'affecte pas les boss).", value: 0.10 },
      { desc: "Les arbres se déplacent 20% moins vite (n'affecte pas les boss).", value: 0.20 },
      { desc: "Les arbres se déplacent 30% moins vite (n'affecte pas les boss).", value: 0.30 },
    ]
  },
  {
    id: 'resist', icon: '🛡️', name: 'Résistance aux Dégâts', maxLv: 3, permanent: true,
    levels: [
      { desc: "Les arbres vous infligent 3 PV de moins quand ils vous touchent (n'affecte pas les boss).", value: 3 },
      { desc: "Les arbres vous infligent 5 PV de moins quand ils vous touchent (n'affecte pas les boss).", value: 5 },
      { desc: "Les arbres vous infligent 7 PV de moins quand ils vous touchent (n'affecte pas les boss).", value: 7 },
    ]
  },
  {
    id: 'bonuspts', icon: '⭐', name: 'Bonus de Points', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vous gagnez 10% de points en plus par arbre tué.', value: 0.10 },
      { desc: 'Vous gagnez 15% de points en plus par arbre tué.', value: 0.15 },
      { desc: 'Vous gagnez 20% de points en plus par arbre tué.', value: 0.20 },
    ]
  },
  {
    id: 'extralife', icon: '💛', name: 'Vie Supplémentaire', maxLv: 1, permanent: false,
    levels: [{ desc: 'Donne une vie supplémentaire (maximum 3 vies total).', value: 1 }]
  },
  {
    id: 'treehp', icon: '🪓', name: 'Arbres Fragiles', maxLv: 3, permanent: true,
    levels: [
      { desc: "Les arbres ont 20% de PV en moins (n'affecte pas les boss).", value: 0.20 },
      { desc: "Les arbres ont 30% de PV en moins (n'affecte pas les boss).", value: 0.30 },
      { desc: "Les arbres ont 40% de PV en moins (n'affecte pas les boss).", value: 0.40 },
    ]
  },
  {
    id: 'multishoot', icon: '✨', name: 'Multi Tir', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Tire 2 balles. (l\'effet varie selon les armes)', value: 1 },
      { desc: 'Tire 3 balles. (l\'effet varie selon les armes)', value: 2 },
      { desc: 'Tire 4 balles. (l\'effet varie selon les armes)', value: 3 },
    ]
  },
  {
    id: 'shield', icon: '🔵', name: 'Bouclier Tournant', maxLv: 3, permanent: true,
    levels: [
      { desc: "2 boucliers tournent autour de vous et un champ de protection vous protège des kamikazes. Repousse 1 arbre(n'affecte pas les boss).", value: 2,
        descKamikazeOnly: "2 boucliers tournent autour de vous. Chacun repousse un kamikaze." },
      { desc: "3 boucliers tournent autour de vous. Chacun repousse un arbre (n'affecte pas les boss).", value: 3,
        descKamikazeOnly: "3 boucliers tournent autour de vous. Chacun repousse un kamikaze." },
      { desc: "4 boucliers tournent autour de vous. Protection maximale (n'affecte pas les boss).", value: 4,
        descKamikazeOnly: "4 boucliers tournent autour de vous. Protection maximale." },
    ]
  },
  {
    id: 'bounce', icon: '🔴', name: 'Tir Rebondissant', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vos tirs rebondissent 1 fois sur un autre arbre (50% des dégâts).', value: 1 },
      { desc: 'Vos tirs rebondissent 2 fois sur 2 arbres (50% des dégâts).', value: 2 },
      { desc: 'Vos tirs rebondissent 3 fois sur 3 arbres (50% des dégâts).', value: 3 },
    ]
  },
  {
    id: 'pierce', icon: '🔱', name: 'Balle Perforante', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Vos balles traversent 1 arbre supplémentaire avant de disparaître.', value: 1 },
      { desc: 'Vos balles traversent 2 arbres supplémentaires avant de disparaître.', value: 2 },
      { desc: 'Vos balles traversent 3 arbres supplémentaires avant de disparaître.', value: 3 },
    ]
  },
  {
    id: 'critical', icon: '🍀', name: 'Coup critique ++', maxLv: 3, permanent: true,
    levels: [
      {
        desc: 'Confère 10% de chances de coup critique et augmente les dégâts des coups critiques de 15%.',
        value: { chance: 0.10, damage: 0.15 },
      },
      {
        desc: 'Confère 15% de chances de coup critique et augmente les dégâts des coups critiques de 20%.',
        value: { chance: 0.15, damage: 0.20 },
      },
      {
        desc: 'Confère 25% de chances de coup critique et augmente les dégâts des coups critiques de 25%.',
        value: { chance: 0.25, damage: 0.25 },
      },
    ]
  },
  {
    id: 'reload', icon: '🔋', name: 'Recharge Rapide', maxLv: 3, permanent: true,
    levels: [
      { desc: 'Rechargement 10% plus rapide et réduit le temps entre chaque tir de 10%.', value: 0.10 },
      { desc: 'Rechargement 20% plus rapide et réduit le temps entre chaque tir de 20%.', value: 0.20 },
      { desc: 'Rechargement 30% plus rapide et réduit le temps entre chaque tir de 30%.', value: 0.30 },
    ]
  },
  {
    id: 'freeammo', icon: '🎲', name: 'Et Une De Plus', maxLv: 3, permanent: true,
    levels: [
      { desc: "10% de chances qu'un tir ne consomme pas de munition.", value: 0.10 },
      { desc: "20% de chances qu'un tir ne consomme pas de munition.", value: 0.20 },
      { desc: "33% de chances qu'un tir ne consomme pas de munition.", value: 1/3 },
    ]
  },
  {
    id: 'moneybonus', icon: '💵', name: "L'argent Pousse Dans Les Arbres", maxLv: 3, permanent: true,
    levels: [
      { desc: "Augmente de 5% les chances de recevoir de l'argent en tuant un ennemi, et confère 5% de chances de recevoir le double de l'argent normalement gagné.", value: 0.05 },
      { desc: "Augmente de 10% les chances de recevoir de l'argent en tuant un ennemi (le bonus de doublement reste à 5%).", value: 0.10 },
      { desc: "Augmente de 15% les chances de recevoir de l'argent en tuant un ennemi (le bonus de doublement reste à 5%).", value: 0.15 },
    ]
  },
];
 
function getBonusDef(id) { return BONUS_DEFS.find(b => b.id === id); }

// ===================================================================
//  MODE SPECIAUX CONFIG — valeurs neutre qui ne dépend pas de la difficulté
// ===================================================================
const SPECIAL_MODE_CONFIGS = {
  disco: {
    dancer: {
      hpBase: 25,
      hpPerGroup: 5,
      hpWaveGroup: 3,
      hpMax: 50,

      speedBase: 90,
      speedPerGroup: 15,
      speedWaveGroup: 5,
      speedMax: 160,

      dmgBase: 6,
      dmgPerWave: 2,
      dmgMax: 15,

      r: 30,
      basePoints: 20,
      slowZoneRadius: 130,
    }
  }
};

// =========================================================
//  GLOBAL CONFIG — valeurs partagées par toutes les difficultés
// =========================================================
const GLOBAL_CONFIG = {
  // --- Tailles des arbres (rayon) ---
  normalTreeR:    { min: 22, randAdd: 12 },   // r = min + Math.random() * randAdd
  tankTreeR:      38,
  kamikazeTreeR:  14,
  dancerTreeR:    30,
  bossR:          68,                         // (22+12)*2 = 68

  // --- Explosion kamikaze ---
  kamikazeExplosionRadius: 140,

  // --- Bouclier (zone anti-kamikaze) ---
  shieldKamikazeRadius: 63,

  // --- Boss : spawning d'arbres depuis le boss ---
  bossSpawnFromBossCount:         5,    // nb d'arbres spawn à chaque intervalle
  bossSpawnFromBossMaxSpeedNormal: 180, // vitesse max des arbres normaux spawn depuis le boss
  bossSpawnFromBossMaxSpeedTank:   100, // vitesse max des tanks spawn depuis le boss

  // --- Arbres normaux : dégâts de contact (hors boss, hors tank) ---
  // formule : Math.min(normalContactDmgMax, normalContactDmgBase + Math.floor(wave / normalContactDmgWaveDivisor))
  normalContactDmgBase:          10,
  normalContactDmgMax:           18,
  normalContactDmgWaveDivisor:   5,
};

// =========================================================
//  DIFFICULTY CONFIGS
//  Toutes les stats de base et maximum de chaque type d'ennemi,
//  par difficulté. Changez une valeur ici → tout le jeu s'adapte.
// =========================================================
const DIFFICULTY_CONFIGS = {

  // ----------------------------------------------------------
  //  FACILE
  // ----------------------------------------------------------
  facile: {
    player: {
      hp:             100,
      baseDamage:     5,
      speed:          230,
      shootCooldown:  0.40,
    },
    normal: {
      baseHp:         5,
      hpPerWave:      2,
      maxHp:          35,
      baseDmg:        6,
      dmgPer5Wave:    2,
      maxDmg:         12,
      baseSpeed:      [60, 75],   // [min, max] — valeur aléatoire dans cet intervalle
      speedPerWave:   7,
      maxSpeed:       170,
      basePoints:     2,
    },
    tank: {
      baseHp:         30,
      hpPer5Wave:     10,
      maxHp:          70,
      baseDmg:        4,
      dmgPer5Wave:    2,
      maxDmg:         10,
      baseSpeed:      [50, 65],
      speedPer5Wave:  15,
      maxSpeed:       120,
      basePoints:     5,
    },
    kamikaze: {
      baseHp:         3,
      hpPer5Wave:     2,
      maxHp:          15,
      baseDmg:        15,
      dmgPer5Wave:    0,
      maxDmg:         15,
      baseSpeed:      [220, 225], // [min, max] aléatoire
      basePoints:     10,
    },
    boss: {
      baseHp:             250,
      doublesEachBossWave: false, // si true, PV doublent à chaque boss wave ; sinon hpPerBossWave s'additionne
      hpPerBossWave:      250,
      maxHp:              5000,
      baseDmg:            20,
      dmgPerBossWave:     5,
      maxDmg:             30,
      baseSpeed:          [50, 60],
      speedPerBossWave:   10,
      maxSpeed:           100,
      pointsMult:         1,      // multiplicateur de score quand le boss meurt
    },
    maxEnemies:       20,   // nb max d'ennemis sur le terrain (hors vague boss)
    bossSpawnInterval: 10,  // secondes entre chaque lot d'ennemis spawn depuis le boss
    bossSpawnLimit:   20,   // nb max d'ennemis (hors boss) simultanés pendant une vague boss
    shieldWorksOnBoss: true, // le bouclier tournant repousse le boss
    bossResistance: 0,
  },

  // ----------------------------------------------------------
  //  MOYEN
  // ----------------------------------------------------------
  moyen: {
    player: {
      hp:             100,
      baseDamage:     5,
      speed:          220,
      shootCooldown:  0.40,
    },
    normal: {
      baseHp:         10,
      hpPerWave:      2,
      maxHp:          50,
      baseDmg:        10,
      dmgPer5Wave:    2,
      maxDmg:         18,
      baseSpeed:      [70, 80],
      speedPerWave:   8,
      maxSpeed:       180,
      basePoints:     5,
    },
    tank: {
      baseHp:         40,
      hpPer5Wave:     20,
      maxHp:          150,
      baseDmg:        8,
      dmgPer5Wave:    2,
      maxDmg:         15,
      baseSpeed:      [60, 70],
      speedPer5Wave:  15,
      maxSpeed:       150,
      basePoints:     20,
    },
    kamikaze: {
      baseHp:         5,
      hpPer5Wave:     2,
      maxHp:          20,
      baseDmg:        15,
      dmgPer5Wave:    0,
      maxDmg:         15,
      baseSpeed:      [235, 245],
      basePoints:     25,
    },
    boss: {
      baseHp:              500,
      doublesEachBossWave: false,
      hpPerBossWave:       500,     // ignoré si doublesEachBossWave = true
      maxHp:               10000,
      baseDmg:             25,
      dmgPerBossWave:      5,
      maxDmg:              35,
      baseSpeed:           [60, 70],
      speedPerBossWave:    15,
      maxSpeed:            130,
      pointsMult:          2,
    },
    maxEnemies:        25,
    bossSpawnInterval: 10,
    bossSpawnLimit:    25, 
    shieldWorksOnBoss: false,
    bossResistance: 0.15,
  },

  // ----------------------------------------------------------
  //  DIFFICILE
  // ----------------------------------------------------------
  difficile: {
    player: {
      hp:             100,
      baseDamage:     5,
      speed:          220,
      shootCooldown:  0.40,
    },
    normal: {
      baseHp:         15,
      hpPerWave:      3,
      maxHp:          60,
      baseDmg:        12,
      dmgPer5Wave:    2,
      maxDmg:         20,
      baseSpeed:      [85, 95],
      speedPerWave:   9,
      maxSpeed:       180,
      basePoints:     10,
    },
    tank: {
      baseHp:         50,
      hpPer5Wave:     25,
      maxHp:          200,
      baseDmg:        10,
      dmgPer5Wave:    2,
      maxDmg:         18,
      baseSpeed:      [75, 85],
      speedPer5Wave:  15,
      maxSpeed:       160,
      basePoints:     25,
    },
    kamikaze: {
      baseHp:         6,
      hpPer5Wave:     1,
      maxHp:          20,
      baseDmg:        20,
      dmgPer5Wave:    0,
      maxDmg:         20,
      baseSpeed:      [245, 255],
      basePoints:     30,
    },
    boss: {
      baseHp:              750,
      doublesEachBossWave: false,
      hpPerBossWave:       750,
      maxHp:               15000,
      baseDmg:             30,
      dmgPerBossWave:      5,
      maxDmg:              40,
      baseSpeed:           [75, 85],
      speedPerBossWave:    15,
      maxSpeed:            150,
      pointsMult:          3,
    },
    maxEnemies:        25,
    bossSpawnInterval: 15,
    bossSpawnLimit:    25,
    shieldWorksOnBoss: false,
    bossResistance: 0.20,
  },

  // ----------------------------------------------------------
  //  IMPOSSIBLE
  // ----------------------------------------------------------
  impossible: {
    player: {
      hp:             100,
      baseDamage:     5,
      speed:          230,
      shootCooldown:  0.40,
    },
    normal: {
      baseHp:         18,
      hpPerWave:      3,
      maxHp:          70,
      baseDmg:        15,
      dmgPer5Wave:    4,
      maxDmg:         25,
      baseSpeed:      [100, 110],
      speedPerWave:   10,
      maxSpeed:       190,
      basePoints:     20,
    },
    tank: {
      baseHp:         60,
      hpPer5Wave:     25,
      maxHp:          250,
      baseDmg:        11,
      dmgPer5Wave:    3,
      maxDmg:         20,
      baseSpeed:      [90, 100],
      speedPer5Wave:  15,
      maxSpeed:       170,
      basePoints:     30,
    },
    kamikaze: {
      baseHp:         8,
      hpPer5Wave:     2,
      maxHp:          25,
      baseDmg:        20,
      dmgPer5Wave:    0,
      maxDmg:         20,
      baseSpeed:      [250, 255],
      basePoints:     35,
    },
    boss: {
      baseHp:              1000,
      doublesEachBossWave: false,
      hpPerBossWave:       1000,
      maxHp:               20000,
      baseDmg:             40,
      dmgPerBossWave:      0,
      maxDmg:              40,
      baseSpeed:           [90, 100],
      speedPerBossWave:    15,
      maxSpeed:            160,
      pointsMult:          4,
    },
    maxEnemies:        25,
    bossSpawnInterval: 18,
    bossSpawnLimit:    25,
    shieldWorksOnBoss: false,
    bossResistance: 0.25,
  },
};
 
function getDiffConfig() { return DIFFICULTY_CONFIGS[difficulty]; }
 
// =========================================================
//  ARGENT — DROP ENNEMIS & PERSISTANCE
// =========================================================
const MONEY_DROP_CONFIG = {
  facile: {
    normal:   { min: 1,  max: 3  },
    tank:     { min: 3,  max: 5  },
    kamikaze: { min: 5,  max: 7  },
  },
  moyen: {
    normal:   { min: 4,  max: 6  },
    tank:     { min: 5,  max: 7 },
    kamikaze: { min: 6, max: 7 },
  },
  difficile: {
    normal:   { min: 5,  max: 7  },
    tank:     { min: 6, max: 8 },
    kamikaze: { min: 7, max: 9 },
  },
  impossible: {
    normal:   { min: 6,  max: 8 },
    tank:     { min: 7, max: 9 },
    kamikaze: { min: 8, max: 10 },
  },
};

const MONEY_DROP_CHANCE = 0.5; // 1 chance sur 2 — uniquement pour les ennemis non-boss
const MONEY_STORAGE_KEY = 'arbresColereTotalMoney';

let totalMoney        = 0;    // argent total, persistant entre les parties
let displayedTotalMoney = 0;   // valeur affichée, qui s'anime vers totalMoney
let sessionMoney       = 0;    // argent gagné durant la partie en cours
let moneyDisplayTotal = true; // true = afficher totalMoney (menu), false = afficher sessionMoney (en partie)
let hideMoneyHUD = false; // true = cache complètement l'affichage argent (écran game over)

function loadTotalMoney() {
  try {
    const stored = localStorage.getItem(MONEY_STORAGE_KEY);
    totalMoney = stored ? (parseInt(stored, 10) || 0) : 0;
  } catch (e) {
    totalMoney = 0;
  }
  displayedTotalMoney = totalMoney; // pas d'animation au premier chargement
}

function saveTotalMoney() {
  try {
    localStorage.setItem(MONEY_STORAGE_KEY, String(totalMoney));
  } catch (e) {}
}

function randomMoneyAmount(range) {
  return Math.floor(range.min + Math.random() * (range.max - range.min + 1));
}

function computeMoneyDrop(t) {
  const cfg = MONEY_DROP_CONFIG[difficulty] || MONEY_DROP_CONFIG.moyen;

  if (t.isBoss) {
    // Le boss donne TOUJOURS de l'argent : 1/4 de ses PV maximum
    let bossAmount = Math.max(1, Math.round(t.maxHp / 4));

    // Le bonus "L'argent pousse dans les arbres" double aussi le gain sur les boss
    if (activeBonus.includes('moneybonus') && getBonusLevel('moneybonus') > 0 && Math.random() < 0.05) {
      bossAmount *= 2;
    }

    return bossAmount;
  }

  let typeKey = null;
  if (t.type === 'normal')        typeKey = 'normal';
  else if (t.type === 'tank')     typeKey = 'tank';
  else if (t.type === 'kamikaze') typeKey = 'kamikaze';
  if (!typeKey) return 0; // dancer ou autre type non listé : pas d'argent

  const moneyBonusChance = getBonusValue('moneybonus');
  const dropChance = MONEY_DROP_CHANCE + moneyBonusChance;

  if (Math.random() >= dropChance) return 0;

  const range = cfg[typeKey];
  if (!range) return 0;
  let amount = randomMoneyAmount(range);

  // Bonus "L'argent pousse dans les arbres" : double toujours le gain,
  // peu importe le niveau (1, 2 ou 3) du bonus.
  if (activeBonus.includes('moneybonus') && getBonusLevel('moneybonus') > 0) {
    amount *= 2;
  }

  return amount;
}

function addMoneyForKill(t) {
  const amount = computeMoneyDrop(t);
  if (amount > 0) sessionMoney += amount;
}

function updateMoneyHUD(dt = 0) {
  if (document.getElementById('shop-screen').style.display === 'flex') return;
  // Animation du compteur (uniquement quand on affiche le total, càd au menu)
  if (moneyDisplayTotal && displayedTotalMoney !== totalMoney) {
    const diff = totalMoney - displayedTotalMoney;
    const speed = Math.max(30, Math.abs(diff) * 2.5); // $/seconde — plus gros écart = plus rapide
    const step  = Math.sign(diff) * speed * dt;
    if (Math.abs(step) >= Math.abs(diff) || dt === 0) {
      displayedTotalMoney = totalMoney;
    } else {
      displayedTotalMoney += step;
    }
  }

  let moneyEl = document.getElementById('money-display');
  if (!moneyEl) {
    moneyEl = document.createElement('div');
    moneyEl.id = 'money-display';
    moneyEl.style.cssText = `
      position: fixed;
      top: 12px;
      right: 12px;
      z-index: 500;
      font-family: 'Courier New', monospace;
      font-weight: bold;
      font-size: 18px;
      color: #ffdd44;
      text-shadow: 0 0 8px #ff8800, 0 2px 4px rgba(0,0,0,0.8);
      background: rgba(0,0,0,0.4);
      padding: 6px 14px;
      border-radius: 8px;
      border: 1px solid rgba(255,204,0,0.35);
      pointer-events: none;
      user-select: none;
      text-align: right;
    `;
    document.body.appendChild(moneyEl);
  }

  if (hideMoneyHUD) {
    moneyEl.style.display = 'none';
    return;
  }
  moneyEl.style.display = '';

  const amount = moneyDisplayTotal ? Math.round(displayedTotalMoney) : sessionMoney;
  moneyEl.textContent = '💰 ' + amount + ' $';

  // Positionner le score juste sous l'argent quand on est en partie
  const scoreEl = document.getElementById('score-display');
  if (scoreEl) {
    if (moneyDisplayTotal) {
      scoreEl.style.position = '';
      scoreEl.style.top      = '';
      scoreEl.style.right    = '';
    } else {
      scoreEl.style.position = 'fixed';
      scoreEl.style.top      = '56px';
      scoreEl.style.right    = '12px';
    }
  }
}

const BEST_SCORE_KEY = 'arbresColereBestScore';
let bestScore = 0;

function loadBestScore() {
  try {
    const stored = localStorage.getItem(BEST_SCORE_KEY);
    bestScore = stored ? (parseInt(stored, 10) || 0) : 0;
  } catch (e) {
    bestScore = 0;
  }
}

function saveBestScore() {
  try { localStorage.setItem(BEST_SCORE_KEY, String(bestScore)); } catch (e) {}
}

function updateBestScoreIfNeeded() {
  if (score > bestScore) {
    bestScore = score;
    saveBestScore();
  }
}

function getBestScoreEl() {
  let el = document.getElementById('best-score-display');
  if (!el) {
    el = document.createElement('div');
    el.id = 'best-score-display';
    el.style.cssText = `
      position: fixed;
      top: 12px;
      left: 12px;
      z-index: 500;
      font-family: 'Courier New', monospace;
      font-weight: bold;
      font-size: 16px;
      color: #ffdd44;
      text-shadow: 0 0 8px #ff8800, 0 2px 4px rgba(0,0,0,0.8);
      background: rgba(0,0,0,0.4);
      padding: 6px 14px;
      border-radius: 8px;
      border: 1px solid rgba(255,204,0,0.35);
      pointer-events: none;
      user-select: none;
      text-align: left;
      display: none;
    `;
    document.body.appendChild(el);
  }
  return el;
}

function updateBestScoreDisplay() {
  const el = getBestScoreEl();
  el.textContent = '🏆 Meilleur score : ' + bestScore;
}

function setBestScoreVisible(visible) {
  const el = getBestScoreEl();
  el.style.display = visible ? '' : 'none';
  if (visible) updateBestScoreDisplay();
}

const OWNED_WEAPONS_KEY = 'arbresColereOwnedWeapons';
const AMMO_STOCK_KEY    = 'arbresColereAmmoStock';

let ownedWeapons = { shotgun: false, crossbow: false, sniper: false, bazooka: false };
let ammoStock    = { shotgun: 0, crossbow: 0, sniper: 0, bazooka: 0, trap: 0 };

function loadOwnedWeapons() {
  try {
    const stored = localStorage.getItem(OWNED_WEAPONS_KEY);
    if (stored) Object.assign(ownedWeapons, JSON.parse(stored));
  } catch (e) {}
}
function saveOwnedWeapons() {
  try { localStorage.setItem(OWNED_WEAPONS_KEY, JSON.stringify(ownedWeapons)); } catch (e) {}
}
function loadAmmoStock() {
  try {
    const stored = localStorage.getItem(AMMO_STOCK_KEY);
    if (stored) Object.assign(ammoStock, JSON.parse(stored));
  } catch (e) {}
}
function saveAmmoStock() {
  try { localStorage.setItem(AMMO_STOCK_KEY, JSON.stringify(ammoStock)); } catch (e) {}
}
function isWeaponOwned(id) {
  return id === 'default' || !!ownedWeapons[id];
}

// =========================================================
//  SPECIAL MODES
// =========================================================
const SPECIAL_MODES = [
  {
    id: 'kamikaze_only',
    name: 'Sa fait bim bam boum',
    desc: 'Les kamikazes ont décidé de faire un attentat terroriste. La cible : <span class="sc-vous">VOUS!</span>',
  },
  {
    id: 'disco',
    name: 'Déterre tes pieds et danse',
    desc: 'C\'est la fête et tout le monde est là pour danser. Regardez il y a même... les arbres?<br><br><span style="color:#ff3333 !important;font-size:12px !important;font-weight:bold;font-style:italic;border-left:2px solid #555;padding-left:8px;display:inline-block;line-height:1.3;">⚠ Effets lumineux intenses — déconseillé aux personnes photosensibles ou souffrant d\'épilepsie.</span>',
    music: 'Subnautica_-_Abandon Ship_-_Red Alert_Leviathan.mp3',
    subModes: [
      {
        id: 'pieds_droits',
        name: 'Vous avez deux pieds droits',
        desc: 'Vous n\'êtes pas nul, mais vous n\'êtes pas non plus un danseur professionnel.'
      },
      {
        id: 'nightclub',
        name: 'Nightclub',
        desc: 'Vous êtes prêts à montrer vos talents à tous dans le club.<br><br><span style="color:#ff3333 !important;font-size:12px !important;font-weight:bold;font-style:italic;border-left:2px solid #555;padding-left:8px;display:inline-block;line-height:1.3;">⚠ Effets lumineux intenses.</span>'
      }
    ]
  },
  {
    id: 'panique',
    name: 'Fuyez pauvres fous!',
    desc: 'Vous êtes sûr que vous avez toujours eu cette tête-là? Parce que même les arbres ont peur de vous, sauf les kamikazes, étrangement.',
    music: 'musique_jeux_arbre.mp3',
    subModes: [
      { id: 'normal',   name: 'Instinct de survie', desc: "Les arbres esquivent vos tirs du mieux qu'ils peuvent, avec des réflexes standards." },
      { id: 'heimdall', name: 'Œil de Heimdall', desc: "Les arbres voient absolument tout venir. Réflexes quasi instantanés, esquives extrêmes.<br><br><span style=\"color:#ff3333;font-size:12px;font-weight:bold;font-style:italic;\">⚠ Mode extrêmement difficile.</span>" }
    ]
  },
];
 
let specialMode = null;
let discoSubMode = null;

// =========================================================
//  PANIQUE MODE — CONSTANTS
// =========================================================
const PANIQUE_FLEE_RADIUS           = 320;
const PANIQUE_SAFE_DIST             = 300;
const PANIQUE_DODGE_DURATION        = 0.28;
const PANIQUE_DODGE_SPEED_MULT      = 3.8;
const PANIQUE_BULLET_DETECT         = 100;
const PANIQUE_ANTICIPATION          = 0.99;
const PANIQUE_DODGE_CANDIDATES      = 20;
const PANIQUE_DODGE_COOLDOWN        = 0.3;  
const PANIQUE_SPEED_BONUS_NORMAL    = 90;
const PANIQUE_SPEED_BONUS_KAMIKAZE  = 40;
const PANIQUE_WANDER_SPEED_MULT     = 0.50;
const PANIQUE_FLEE_SPEED_MULT       = 1.00;




// --- Sous-mode Panique : Normal vs Heimdall ---
let panicSubMode = null; // null / 'normal' / 'heimdall'

const PANIQUE_MODE_PARAMS = {
  normal: {
    dodgeDuration:   0.28,
    dodgeCooldown:   0.30,
    anticipation:    0.99,
    bulletDetect:    100,
    dodgeCandidates: 20,
    deformMult:      1.0,
    dodgeSpeedMult:  1.0,
    recoverTime:     0.35,
    ringAvoidMargin: 15,
  },
  heimdall: {
    dodgeDuration:   0.14,
    dodgeCooldown:   0.04,
    anticipation:    1.45,
    bulletDetect:    190,
    dodgeCandidates: 30,
    deformMult:      1.8,
    dodgeSpeedMult:  1.7,
    recoverTime:     0.55,
    ringAvoidMargin: 55,
  }
};
function getPanicParams() {
  return PANIQUE_MODE_PARAMS[panicSubMode === 'heimdall' ? 'heimdall' : 'normal'];
}

// Répulsion loin des zones dangereuses stationnaires (cercle de feu bazooka, explosions)
function panikDangerRepulsion(t) {
  const pp = getPanicParams();
  let rx = 0, ry = 0;

  const rings = (typeof window !== 'undefined' && window.fireRingZones) ? window.fireRingZones : [];
  for (const z of rings) {
    const dist = Math.hypot(t.x - z.x, t.y - z.y);
    const danger = z.radius + t.r + pp.ringAvoidMargin;
    if (dist < danger) {
      const push = (danger - dist) / danger;
      const nx = (t.x - z.x) / (dist || 1);
      const ny = (t.y - z.y) / (dist || 1);
      rx += nx * push * 2.2;
      ry += ny * push * 2.2;
    }
  }

  if (typeof bazookaExplosions !== 'undefined') {
    for (const e of bazookaExplosions) {
      if (e.isFlash) continue;
      const dist = Math.hypot(t.x - e.x, t.y - e.y);
      const danger = e.maxRadius + t.r + pp.ringAvoidMargin;
      if (dist < danger) {
        const push = (danger - dist) / danger;
        const nx = (t.x - e.x) / (dist || 1);
        const ny = (t.y - e.y) / (dist || 1);
        rx += nx * push * 1.6;
        ry += ny * push * 1.6;
      }
    }
  }

  return { rx, ry };
}




function panikWallRepulsion(t) {
  const margin    = t.r + 10;
  const edgeZone  = 50;
  const cornerZone = 300;
  let rx = 0, ry = 0;

  if (t.x < margin + edgeZone)       rx += (margin + edgeZone - t.x) / edgeZone;
  if (t.x > W - margin - edgeZone)   rx -= (t.x - (W - margin - edgeZone)) / edgeZone;
  if (t.y < margin + edgeZone)       ry += (margin + edgeZone - t.y) / edgeZone;
  if (t.y > H - margin - edgeZone)   ry -= (t.y - (H - margin - edgeZone)) / edgeZone;

  const corners = [[0, 0], [W, 0], [0, H], [W, H]];
  for (const [cx, cy] of corners) {
    const dist = Math.hypot(t.x - cx, t.y - cy);
    if (dist < cornerZone) {
      const push = (cornerZone - dist) / cornerZone;
      rx += ((t.x - cx) / (dist || 1)) * push * 1.5;
      ry += ((t.y - cy) / (dist || 1)) * push * 1.5;
    }
  }
  return { rx, ry };
}

function panikFleeDirection(t) {
  const px = player.x, py = player.y;
  let dx = t.x - px, dy = t.y - py;
  const dist = Math.hypot(dx, dy) || 1;
  dx /= dist; dy /= dist;

  const { rx, ry } = panikWallRepulsion(t);
  const { rx: drx, ry: dry } = panikDangerRepulsion(t);

  let fx = dx + rx * 1.8 + drx;
  let fy = dy + ry * 1.8 + dry;
  const flen = Math.hypot(fx, fy) || 1;
  return { x: fx / flen, y: fy / flen };
}

function panikEffectiveFleeSpeed(t, distToPlayer) {
  const pp = getPanicParams();
  let spd = t.speed * PANIQUE_FLEE_SPEED_MULT * pp.dodgeSpeedMult;
  if (distToPlayer < 300) {
    const minSpeed = computedPlayerSpeed() * (pp === PANIQUE_MODE_PARAMS.heimdall ? 1.4 : 1.15);
    if (spd < minSpeed) spd = minSpeed;
  }
  return spd;
}

function panikBulletWillHit(b, x, y, r, lookahead) {
  const speed       = Math.hypot(b.vx, b.vy);
  const dist        = Math.hypot(b.x - x, b.y - y);
  const timeToReach = dist / (speed || 1);
  if (timeToReach > b.life + 0.05) return false;
  const steps = 6;
  for (let s = 0; s <= steps; s++) {
    const tt = (lookahead * s) / steps;
    if (tt > b.life) break;
    const bx = b.x + b.vx * tt;
    const by = b.y + b.vy * tt;
    if (Math.hypot(bx - x, by - y) < r + b.r + 6) return true;
  }
  return false;
}

function panikThreatsAt(x, y, r, lookahead) {
  const pp = getPanicParams();
  const list = [];
  for (const b of bullets) {
    if (b.isLaser) continue;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < 1) continue;
    const toX = x - b.x, toY = y - b.y;
    const dot  = toX * b.vx + toY * b.vy;
    if (dot <= 0) continue;
    const dist = Math.hypot(b.x - x, b.y - y);
    if (dist > pp.bulletDetect + speed * lookahead) continue;
    if (panikBulletWillHit(b, x, y, r, lookahead)) list.push(b);
  }
  return list;
}

function panikMinDodgeDistForBullet(b, t) {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < 1) return 0;
  const perpX = -b.vy / speed;
  const perpY =  b.vx / speed;
  const dx = t.x - b.x;
  const dy = t.y - b.y;
  const lateralDist = Math.abs(dx * perpX + dy * perpY);
  const minDist = (t.r + b.r + 8) - lateralDist;
  return Math.max(0, minDist);
}

function panikPositionHitsByBullet(b, nx, ny, r, lookahead) {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < 1) return false;
  const dist = Math.hypot(b.x - nx, b.y - ny);
  const timeToReach = dist / speed;
  if (timeToReach > b.life + 0.05) return false;
  const steps = 8;
  for (let s = 0; s <= steps; s++) {
    const tt = (lookahead * s) / steps;
    if (tt > b.life) break;
    const bx = b.x + b.vx * tt;
    const by = b.y + b.vy * tt;
    if (Math.hypot(bx - nx, by - ny) < r + b.r + 6) return true;
  }
  return false;
}

function panikChooseDodge(t) {
  const pp = getPanicParams();
  const threats = panikThreatsAt(t.x, t.y, t.r, pp.anticipation);
  if (threats.length === 0) return null;

  const margin = t.r + 12;
  const cornerZone = 180;

  const inCorner =
    (t.x < cornerZone && t.y < cornerZone) ||
    (t.x > W - cornerZone && t.y < cornerZone) ||
    (t.x < cornerZone && t.y > H - cornerZone) ||
    (t.x > W - cornerZone && t.y > H - cornerZone);

  let maxNeeded = 0;
  for (const b of threats) {
    const needed = panikMinDodgeDistForBullet(b, t);
    if (needed > maxNeeded) maxNeeded = needed;
  }
  const dodgeDist = Math.min(90 * pp.dodgeSpeedMult, Math.max(20, maxNeeded + 14));

  const toPlayerAngle = Math.atan2(player.y - t.y, player.x - t.x);
  const preferredAngles = [];

  if (inCorner) {
    if (t.x < cornerZone)       preferredAngles.push(0);
    if (t.x > W - cornerZone)   preferredAngles.push(Math.PI);
    if (t.y < cornerZone)       preferredAngles.push(Math.PI / 2);
    if (t.y > H - cornerZone)   preferredAngles.push(-Math.PI / 2);
    for (let i = 0; i < 8; i++) preferredAngles.push((i / 8) * Math.PI * 2);
  } else {
    preferredAngles.push(toPlayerAngle + Math.PI / 2);
    preferredAngles.push(toPlayerAngle - Math.PI / 2);
    preferredAngles.push(toPlayerAngle + Math.PI * 0.65);
    preferredAngles.push(toPlayerAngle - Math.PI * 0.65);
    preferredAngles.push(toPlayerAngle + Math.PI * 0.80);
    preferredAngles.push(toPlayerAngle - Math.PI * 0.80);
    preferredAngles.push(toPlayerAngle + Math.PI);
    for (let i = 0; i < pp.dodgeCandidates; i++) {
      preferredAngles.push((i / pp.dodgeCandidates) * Math.PI * 2);
    }
  }

  let best = null;
  let bestScore = -Infinity;
  let safeCount = 0;

  for (const ang of preferredAngles) {
    let nx = t.x + Math.cos(ang) * dodgeDist;
    let ny = t.y + Math.sin(ang) * dodgeDist;
    nx = Math.max(margin, Math.min(W - margin, nx));
    ny = Math.max(margin, Math.min(H - margin, ny));

    let hitsByOther = false;
    for (const b of bullets) {
      if (b.isLaser) continue;
      if (threats.includes(b)) continue;
      if (panikPositionHitsByBullet(b, nx, ny, t.r, pp.anticipation * 1.5)) {
        hitsByOther = true;
        break;
      }
    }
    if (hitsByOther) continue;

    let stillHit = false;
    for (const b of threats) {
      if (panikPositionHitsByBullet(b, nx, ny, t.r, pp.anticipation)) {
        stillHit = true;
        break;
      }
    }
    if (stillHit) continue;

    // Nouveau : rejette les positions qui retombent dans une zone dangereuse (feu, explosion)
    const { rx: drx, ry: dry } = panikDangerRepulsion({ x: nx, y: ny, r: t.r });
    const dangerPenalty = (Math.abs(drx) + Math.abs(dry)) * 200;

    safeCount++;
    const distFromWall = Math.min(nx - margin, W - margin - nx, ny - margin, H - margin - ny);
    const distFromPlayer = Math.hypot(nx - player.x, ny - player.y);
    const lateralness = Math.abs(Math.cos(ang - toPlayerAngle - Math.PI / 2));
    const score = distFromWall * 0.5 + distFromPlayer * 0.3 - lateralness * 60 - dangerPenalty;

    if (score > bestScore) {
      bestScore = score;
      best = {
        vx: (nx - t.x) / (dodgeDist || 1),
        vy: (ny - t.y) / (dodgeDist || 1),
        dist: dodgeDist
      };
    }
  }

  t.lastSafeRatio = safeCount / preferredAngles.length;

  if (!best && threats.length > 0) {
    panikTriggerDeform(t, threats);
  }

  return best;
}

function panikTriggerDeform(t, threats) {
  const pp = getPanicParams();
  let sx = 0, sy = 0;
  for (const b of threats) {
    const sp = Math.hypot(b.vx, b.vy);
    sx += b.vx / sp; sy += b.vy / sp;
  }
  if (sx === 0 && sy === 0) return;
  t.deformAngle  = Math.atan2(sy, sx);
  t.deformAmount = pp.deformMult; // Heimdall se déforme bien plus
  t.deformTimer  = 0.3 * (pp.deformMult > 1 ? 1.4 : 1);
}

function panikFindWanderTarget(t) {
  const margin = t.r + 20;
  for (let i = 0; i < 14; i++) {
    const tx = margin + Math.random() * (W - 2 * margin);
    const ty = margin + Math.random() * (H - 2 * margin);
    if (Math.hypot(tx - player.x, ty - player.y) >= PANIQUE_SAFE_DIST * 0.8) return { tx, ty };
  }
  const corners = [
    { tx: margin,   ty: margin   },
    { tx: W-margin, ty: margin   },
    { tx: margin,   ty: H-margin },
    { tx: W-margin, ty: H-margin },
  ];
  let best = corners[0], bestD = 0;
  for (const c of corners) {
    const d = Math.hypot(c.tx - player.x, c.ty - player.y);
    if (d > bestD) { bestD = d; best = c; }
  }
  return { tx: best.tx, ty: best.ty };
}

// =========================================================
//  COMPUTED STATS
// =========================================================
function getBonusLevel(id) { return unlockedBonuses[id] || 0; }
 
function getBonusValue(id) {
  if (!activeBonus.includes(id)) return 0;
  const lv = getBonusLevel(id);
  return lv ? getBonusDef(id).levels[lv - 1].value : 0;
}

// =========================================================
//  PV MAXIMUM
// =========================================================
function recomputeMaxHp(adjustCurrentHp = true) {
  if (!player) return;
  const baseMax = getDiffConfig()?.player.hp ?? 100;
  let max = baseMax;
  if (activeBonus.includes('maxhp') && unlockedBonuses['maxhp']) {
    const lv = unlockedBonuses['maxhp'];
    max += getBonusDef('maxhp').levels.slice(0, lv).reduce((sum, l) => sum + l.value, 0);
  }
  if (tankMult > 1) max *= tankMult;
  const oldMax = player.maxHp;
  player.maxHp = max;
  if (!adjustCurrentHp) return;
  if (max > oldMax) {
    player.hp = Math.min(player.hp + (max - oldMax), player.maxHp);
  } else {
    player.hp = Math.min(player.hp, player.maxHp);
  }
}
 
function computedPlayerSpeed() {
  const base = player?.baseSpeed ?? 220;
  const speedMult = 1 + (activeBonus.includes('speed') ? getBonusValue('speed') : 0);
  let spd;
  if (miniActive)       spd = 235 * speedMult;
  else if (giantActive) spd = base * 0.9 * speedMult;
  else                  spd = base * speedMult;
  if (currentWeapon === 'bazooka') spd = Math.max(40, spd - WEAPON_CONFIGS.bazooka.speedMinus);
  const dancerCfg = SPECIAL_MODE_CONFIGS.disco.dancer;
  const nearDancer = trees.some(t => t.type === 'dancer' && Math.hypot(player.x - t.x, player.y - t.y) < dancerCfg.slowZoneRadius);
  if (nearDancer) spd = Math.max(0, spd - 20);
  if (currentWeapon === 'crossbow') spd *= 1 + WEAPON_CONFIGS.crossbow.speedBonus;
  return spd;
}

function computedAttackDmg() {
  if (currentWeapon === 'minigun' || laserActive) return baseDamage;
  const lv = activeBonus.includes('attack') ? getBonusLevel('attack') : 0;
  
  // Chaque arme a son propre baseDmg
  const weaponBase = WEAPON_CONFIGS[currentWeapon]?.baseDmg ?? baseDamage;
  
  if (lv === 0) return weaponBase;
  if (currentWeapon === 'shotgun') {
    const shotgunBonuses = [0, 2, 4, 6];
    return weaponBase + (shotgunBonuses[lv] || 0);
  }
  return weaponBase + getBonusDef('attack').levels[lv - 1].value;
}

function computedCritChance() {
  const lv = activeBonus.includes('critical')
    ? getBonusLevel('critical')
    : 0;

  if (lv === 1) return 0.10;
  if (lv === 2) return 0.15;
  if (lv === 3) return 0.25;

  return 0.05;
}

function computedCritDamage() {
  const lv = activeBonus.includes('critical')
    ? getBonusLevel('critical')
    : 0;

  if (lv === 1) return 0.15;
  if (lv === 2) return 0.20;
  if (lv === 3) return 0.25;

  return 0.10;
}

function computedTreeSpeedMult() { return 1 - getBonusValue('slowtree'); }
function computedResist()        { return getBonusValue('resist'); }
function computedBonusPts()      { return 1 + getBonusValue('bonuspts'); }
function computedTreeHpMult()    { return 1 - getBonusValue('treehp'); }
function computedMultiShoot()    { return activeBonus.includes('multishoot') ? getBonusLevel('multishoot') : 0; }
function computedBounce()        { return activeBonus.includes('bounce')     ? getBonusLevel('bounce')     : 0; }
function computedPierce()        { return activeBonus.includes('pierce')     ? getBonusLevel('pierce')     : 0; }
function computedShieldCount() {
  const lv = activeBonus.includes('shield') ? getBonusLevel('shield') : 0;
  return [0, 2, 3, 4][lv] ?? 0;
}
function computedShootCooldown() {
  const reloadMult = 1 - getBonusValue('reload');

  if (laserActive) {
    const mgMult = miniActive ? 0.55 : giantActive ? 1.5 : 1;
    return 1.5 * mgMult * reloadMult;
  }
  if (currentWeapon === 'minigun') {
    const mgMult = miniActive ? 0.55 : giantActive ? 1.5 : 1;
    return ((player?.baseShootCooldown ?? 0.40) / 10) * mgMult * reloadMult;
  }
  if (miniActive)   return 0.35 * reloadMult;
  if (giantActive)  return 0.50 * reloadMult;
  const wc = WEAPON_CONFIGS[currentWeapon];
  const fireRateMult = 1 + (activeBonus.includes('firerate') ? getBonusValue('firerate') : 0);
  if (wc && wc.shootCooldownOverride !== null) {
    return (wc.shootCooldownOverride / fireRateMult) * reloadMult;
  }
  const base = (player?.baseShootCooldown ?? 0.40) / fireRateMult;
  return (cheatActive ? base / 10 : base) * reloadMult;
}

function computedBulletLife() {
  if (miniActive) return 1.9 / 2;
  return 1.9;
}

// Rayon du bouclier anti-kamikaze — lu depuis GLOBAL_CONFIG
const SHIELD_KAMIKAZE_RADIUS = GLOBAL_CONFIG.shieldKamikazeRadius;
let shieldZoneStunned = false;
let shieldZoneStunTimer = 0;
const SHIELD_ZONE_STUN_DURATION = 4.0;
 
// =========================================================
//  UTILITAIRES
// =========================================================
function randomEdgePosition(margin) {
  const side = Math.floor(Math.random() * 4);
  if (side === 0) return { x: Math.random() * W, y: -margin };
  if (side === 1) return { x: W + margin,          y: Math.random() * H };
  if (side === 2) return { x: Math.random() * W,   y: H + margin };
                  return { x: -margin,              y: Math.random() * H };
}
 
function bossCount() { return Math.floor(wave / 5); }
 
function spawnParticles(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 140;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, r: 3 + Math.random() * 4 });
  }
}
 
function damagePlayer(amount, invDuration = 1) {
  if (player.invTime > 0) return;
  player.hp    -= amount;
  player.invTime = invDuration;
  spawnParticles(player.x, player.y, '#ff4444', 7);
  if (player.hp <= 0) {
    player.hp = 0;
    if (extraLives > 0) {
      extraLives--;
      player.hp      = player.maxHp;
      player.invTime = 2.0;
      showWaveAnnounce('💛 VIE SUPPLÉMENTAIRE !');
      spawnParticles(player.x, player.y, '#ffff00', 22);
    } else {
      triggerGameOver();
    }
  }
}
 
function playerInsideRoot(root) {
  const dx = player.x - root.x;
  const dy = player.y - root.y;
  return Math.abs(dx * Math.sin(root.angle) - dy * Math.cos(root.angle)) < root.width * 0.5;
}

// =========================================================
//  PAUSE MANUELLE (bouton ⏸)
// =========================================================
let userPaused = false;
let pausedAngle = 0;

function pauseGame() {
  if (!gameRunning || userPaused) return;
  userPaused = true;
  if (player) pausedAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  document.getElementById('pause-menu').style.display = 'flex';
}

function resumeGame() {
  userPaused = false;
  document.getElementById('pause-menu').style.display = 'none';
  document.getElementById('quit-warning').style.display = 'none';
}

function togglePause() {
  if (userPaused) resumeGame(); else pauseGame();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    // Écran paramètres ouvert
    if (document.getElementById('settings-screen').style.display === 'block') {
      handleSettingsEscape();
      return;
    }
    // Pop-up de changements non sauvegardés déjà ouvert -> Echap l'ignore
    if (document.getElementById('settings-unsaved-warning').style.display === 'flex') {
      return;
    }
    if (document.getElementById('quit-warning').style.display === 'flex') {
      // Si le pop-up d'avertissement est ouvert, Echap revient au menu pause
      document.getElementById('quit-warning').style.display = 'none';
      document.getElementById('pause-menu').style.display = 'flex';
      return;
    }
    if (gameRunning || userPaused) {
      togglePause();
    }
  }
});


document.getElementById('pause-btn').addEventListener('click', togglePause);
document.getElementById('pause-resume-btn').addEventListener('click', resumeGame);

document.getElementById('pause-quit-btn').addEventListener('click', () => {
  document.getElementById('pause-menu').style.display = 'none';
  document.getElementById('quit-warning').style.display = 'flex';
});

document.getElementById('quit-warning-back').addEventListener('click', () => {
  document.getElementById('quit-warning').style.display = 'none';
  document.getElementById('pause-menu').style.display = 'flex';
});

document.getElementById('quit-warning-confirm').addEventListener('click', () => {
  forceQuitToMenu();
});

function forceQuitToMenu() {
  userPaused   = false;
  gameRunning  = false;
  gameOver     = false;

  document.getElementById('pause-menu').style.display  = 'none';
  document.getElementById('quit-warning').style.display = 'none';
  document.getElementById('pause-btn').style.display    = 'none';

  const musique = document.getElementById('musique');
  musique.pause();
  musique.currentTime = 0;

  // IMPORTANT : on ne touche PAS à totalMoney, ni à ammoStock/saveAmmoStock.
  // L'argent/points de la session et les munitions/pièges dépensés sont donc bel et bien perdus,
  // puisqu'ils n'étaient jamais devenus permanents.
  moneyDisplayTotal   = true;
  displayedTotalMoney = totalMoney;
  hideMoneyHUD        = false;

  resetVisualState();

  const ov = document.getElementById('overlay');
  document.getElementById('pre-game-menu').style.display  = 'flex';
  document.getElementById('start-btn').style.display      = 'none';
  document.getElementById('gameover-score').style.display = 'none';
  const h1 = ov.querySelector('h1');
  h1.textContent      = '🌲 La colère des arbres';
  h1.style.color      = '#3fff3f';
  h1.style.textShadow = '0 0 20px #0f0, 0 0 40px #0a0';
  ov.querySelector('.subtitle').textContent = 'ILS VOUS EN VEULENT';
  ov.style.display = 'flex';
  setBestScoreVisible(true);
}
 
// =========================================================
//  SETTINGS SCREEN — interface + logique appliquée au jeu
// =========================================================

const SETTINGS_STORAGE_KEY = 'arbresColereSettings';

const DEFAULT_SETTINGS = {
  son: {
    volumeMusique:    70,
    volumeExplosion:  80,
    volumeTirs:       75,
    volumeAmbiance:   60,
    muet:             false,
  },
  affichage: {
    effetsLumineux:   true,
    tailleHUD:        'normal',
  },
  commandes: {
    sensibiliteSouris: 50,
    inverserAxeY:      false,
    keybinds: {
      avancer:   'KeyW',
      reculer:   'KeyS',
      gauche:    'KeyA',
      droite:    'KeyD',
      tirer:     'Mouse0',
      recharger: 'KeyR',
      arme1:     'Digit1',
      arme2:     'Digit2',
      arme3:     'Digit3',
      arme4:     'Digit4',
      arme5:     'Digit5',
      piege:     'Space',
      pause:     'Escape',
    }
}
};

function loadSettingsFromStorage() {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      // fusion profonde simple par catégorie pour éviter de perdre des clés si le format évolue
      for (const cat in DEFAULT_SETTINGS) {
        if (parsed[cat]) Object.assign(DEFAULT_SETTINGS[cat], parsed[cat]);
      }
    }
  } catch (e) {}
}

function saveSettingsToStorage() {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(savedSettings));
  } catch (e) {}
}

// État courant (modifiable, pas encore sauvegardé) / dernier état sauvegardé (source de vérité pour le jeu)
loadSettingsFromStorage();
let currentSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
let savedSettings    = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

let activeSettingsCat = 'son';

const SETTINGS_CATS = {
  son: {
    title: '🔊 Paramètres Son',
    desc: 'Ajustez le volume des différents effets sonores et de la musique.',
    render: (c) => `
      <div class="setting-row">
        <span class="setting-label">Volume musique</span>
        <div class="setting-slider-wrap">
          <input type="range" min="0" max="100" value="${c.volumeMusique}" data-key="volumeMusique">
          <span class="setting-slider-value">${c.volumeMusique}%</span>
        </div>
      </div>
      <div class="setting-row">
        <span class="setting-label">Volume explosions</span>
        <div class="setting-slider-wrap">
          <input type="range" min="0" max="100" value="${c.volumeExplosion}" data-key="volumeExplosion">
          <span class="setting-slider-value">${c.volumeExplosion}%</span>
        </div>
      </div>
      <div class="setting-row">
        <span class="setting-label">Volume tirs</span>
        <div class="setting-slider-wrap">
          <input type="range" min="0" max="100" value="${c.volumeTirs}" data-key="volumeTirs">
          <span class="setting-slider-value">${c.volumeTirs}%</span>
        </div>
      </div>
      <div class="setting-row">
        <span class="setting-label">Volume ambiance</span>
        <div class="setting-slider-wrap">
          <input type="range" min="0" max="100" value="${c.volumeAmbiance}" data-key="volumeAmbiance">
          <span class="setting-slider-value">${c.volumeAmbiance}%</span>
        </div>
      </div>
      <div class="setting-row">
        <span class="setting-label">Couper tout le son</span>
        <label class="setting-toggle">
          <input type="checkbox" data-key="muet" ${c.muet ? 'checked' : ''}>
          <span class="toggle-track"></span>
        </label>
      </div>
    `
  },
  affichage: {
    title: '🖥 Affichage',
    desc: 'Réglages visuels et options d\'affichage à l\'écran.',
    render: (c) => {
      const inSession = gameRunning || gamePaused;
      return `
        <div class="setting-row">
          <span class="setting-label">Taille du HUD</span>
          <div class="setting-dropdown" data-key="tailleHUD">
            <div class="setting-dropdown-display">${HUD_SIZE_LABELS[c.tailleHUD]}</div>
            <div class="setting-dropdown-list">
              ${Object.entries(HUD_SIZE_LABELS).map(([val, label]) =>
                `<div class="setting-dropdown-item ${val === c.tailleHUD ? 'selected' : ''}" data-value="${val}">${label}</div>`
              ).join('')}
            </div>
          </div>
        </div>
      `;
    }
  },
  commandes: {
    title: '🎮 Commandes',
    desc: 'Ajustez la sensibilité, le comportement des contrôles et les touches assignées.',
    render: (c) => `
      <div class="setting-row">
        <span class="setting-label">Sensibilité souris</span>
        <div class="setting-slider-wrap">
          <input type="range" min="1" max="100" value="${c.sensibiliteSouris}" data-key="sensibiliteSouris">
          <span class="setting-slider-value">${c.sensibiliteSouris}%</span>
        </div>
      </div>
      <div class="setting-row">
        <span class="setting-label">Inverser l'axe Y</span>
        <label class="setting-toggle">
          <input type="checkbox" data-key="inverserAxeY" ${c.inverserAxeY ? 'checked' : ''}>
          <span class="toggle-track"></span>
        </label>
      </div>
      <div class="settings-section-title" style="margin-top:22px;">⌨ Touches assignées</div>
      <div id="keybind-list">
        ${KEYBIND_ACTIONS.map(a => {
          const locked = a.weapon && !isWeaponOwned(a.weapon);
          const keyLabel = keyCodeLabel(c.keybinds[a.id]);
          return `
            <div class="keybind-row ${locked ? 'locked' : ''}" data-action="${a.id}">
              <span class="kb-label">${a.label}</span>
              <span class="kb-key">${locked ? '🔒 Verrouillé' : keyLabel}</span>
            </div>
          `;
        }).join('')}
      </div>
    `
  }
};

const KEYBIND_ACTIONS = [
  { id: 'avancer',   label: 'Avancer' },
  { id: 'reculer',   label: 'Reculer' },
  { id: 'gauche',    label: 'Déplacement à gauche' },
  { id: 'droite',    label: 'Déplacement à droite' },
  { id: 'tirer',     label: 'Tirer' },
  { id: 'recharger', label: 'Recharger' },
  { id: 'arme1',     label: 'Arme de base' },
  { id: 'arme2',     label: 'Arbalète',  weapon: 'crossbow' },
  { id: 'arme3',     label: 'Shotgun',   weapon: 'shotgun'  },
  { id: 'arme4',     label: 'Sniper',    weapon: 'sniper'   },
  { id: 'arme5',     label: 'Bazooka',   weapon: 'bazooka'  },
  { id: 'piege',     label: 'Poser piège à ours explosif' },
];

function keyCodeLabel(code) {
  if (!code) return '???';
  if (code === 'Mouse0') return 'Clic Gauche';
  if (code === 'Mouse1') return 'Clic Molette';
  if (code === 'Mouse2') return 'Clic Droit';
  if (code.startsWith('Key'))   return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space')  return 'Espace';
  if (code === 'Escape') return 'Echap';
  if (code === 'ArrowUp')    return '↑';
  if (code === 'ArrowDown')  return '↓';
  if (code === 'ArrowLeft')  return '←';
  if (code === 'ArrowRight') return '→';
  return code;
}

// Reads the CURRENT (saved) binding — used by gameplay code
function kb(action) {
  return savedSettings.commandes.keybinds[action];
}

const HUD_SIZE_LABELS = { petit: 'Petit', normal: 'Normal', grand: 'Grand' };

function settingsHasUnsavedChanges() {
  return JSON.stringify(currentSettings) !== JSON.stringify(savedSettings);
}

function updateUnsavedIndicator() {
  const el = document.getElementById('settings-unsaved-indicator');
  el.classList.toggle('visible', settingsHasUnsavedChanges());
}

function renderSettingsContent() {
  const cat = SETTINGS_CATS[activeSettingsCat];
  const content = document.getElementById('settings-content');
  content.innerHTML = `
    <div class="settings-section-title">${cat.title}</div>
    <div class="settings-section-desc">${cat.desc}</div>
    ${cat.render(currentSettings[activeSettingsCat])}
  `;
  attachSettingsRowListeners();
}

function attachSettingsRowListeners() {
  const content = document.getElementById('settings-content');

  content.querySelectorAll('input[type=range]').forEach(input => {
    input.addEventListener('input', () => {
      const key = input.dataset.key;
      currentSettings[activeSettingsCat][key] = parseInt(input.value, 10);
      input.parentElement.querySelector('.setting-slider-value').textContent = input.value + '%';
      updateUnsavedIndicator();
      livePreviewSetting(activeSettingsCat, key, currentSettings[activeSettingsCat][key]); // AJOUT
    });
  });

  content.querySelectorAll('.setting-toggle input[type=checkbox]').forEach(input => {
    input.addEventListener('change', () => {
      if (input.disabled) return; 
      const key = input.dataset.key;
      currentSettings[activeSettingsCat][key] = input.checked;
      updateUnsavedIndicator();
      livePreviewSetting(activeSettingsCat, key, input.checked);
    });
  });

  content.querySelectorAll('.setting-stepper').forEach(stepper => {
    const key = stepper.dataset.key;
    stepper.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        const dir = parseInt(btn.dataset.dir, 10);
        currentSettings[activeSettingsCat][key] = Math.max(1, currentSettings[activeSettingsCat][key] + dir);
        stepper.querySelector('span').textContent = currentSettings[activeSettingsCat][key];
        updateUnsavedIndicator();
      });
    });
  });

  content.querySelectorAll('.setting-dropdown').forEach(dd => {
  const key = dd.dataset.key;
  const display = dd.querySelector('.setting-dropdown-display');
  const list = dd.querySelector('.setting-dropdown-list');

  display.addEventListener('click', (e) => {
    e.stopPropagation();
    if (dd.classList.contains('disabled')) return;
    if (!list) return; 
    document.querySelectorAll('.setting-dropdown-list.open').forEach(l => {
      if (l !== list) l.classList.remove('open');
    });
    list.classList.toggle('open');
  });


    list.querySelectorAll('.setting-dropdown-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = item.dataset.value;
        currentSettings[activeSettingsCat][key] = val;
        display.textContent = item.textContent;
        list.querySelectorAll('.setting-dropdown-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
        list.classList.remove('open');
        updateUnsavedIndicator();
      });
    });
  });

    content.querySelectorAll('.keybind-row:not(.locked)').forEach(row => {
    row.addEventListener('click', () => {
      openKeybindCapture(row.dataset.action);
    });
  });
}

let keybindCaptureAction = null;
let pendingKeybindChange = null; // { actionId, code, conflictId }

function attemptKeybindAssign(actionId, code) {
  const conflictId = Object.keys(currentSettings.commandes.keybinds).find(
    id => id !== actionId && currentSettings.commandes.keybinds[id] === code
  );
  if (conflictId) {
    pendingKeybindChange = { actionId, code, conflictId };
    showKeybindConflictWarning();
  } else {
    currentSettings.commandes.keybinds[actionId] = code;
    renderSettingsContent();
    updateUnsavedIndicator();
  }
}

function showKeybindConflictWarning() {
  const { actionId, code, conflictId } = pendingKeybindChange;
  const actionLabel   = KEYBIND_ACTIONS.find(a => a.id === actionId)?.label   || actionId;
  const conflictLabel = KEYBIND_ACTIONS.find(a => a.id === conflictId)?.label || conflictId;
  const keyLabel = keyCodeLabel(code);

  let popup = document.getElementById('keybind-conflict-popup');
  if (!popup) {
    popup = document.createElement('div');
    popup.id = 'keybind-conflict-popup';
    popup.style.cssText = `
      position: fixed; top:0; left:0; width:100%; height:100%;
      background: rgba(0,0,0,0.75); z-index: 1100;
      display:flex; align-items:center; justify-content:center;
    `;
    document.body.appendChild(popup);
  }
  popup.innerHTML = `
    <div class="kb-capture-box" style="max-width:440px;">
      <div class="kb-capture-title" style="font-size:17px;">⚠ Touche déjà utilisée</div>
      <div class="kb-capture-sub" style="margin:12px 0 22px;line-height:1.7;font-size:13px;">
        Si vous changez la touche de <b style="color:#3fff3f;">${actionLabel}</b> pour
        <b style="color:#ffcc00;">${keyLabel}</b>, alors
        <b style="color:#ff4444;">${conflictLabel}</b> n'aura plus de touche assignée.
      </div>
      <div style="display:flex; gap:14px; justify-content:center;">
        <button id="kb-conflict-back" class="btn-no" style="font-size:14px;padding:9px 24px;">← Retour</button>
        <button id="kb-conflict-confirm" class="btn-yes" style="font-size:14px;padding:9px 24px;">Je comprends</button>
      </div>
    </div>
  `;
  popup.style.display = 'flex';

  document.getElementById('kb-conflict-back').onclick = () => {
    pendingKeybindChange = null;
    popup.style.display = 'none';
  };
  document.getElementById('kb-conflict-confirm').onclick = () => {
    currentSettings.commandes.keybinds[conflictId] = null;
    currentSettings.commandes.keybinds[actionId]   = code;
    pendingKeybindChange = null;
    popup.style.display = 'none';
    renderSettingsContent();
    updateUnsavedIndicator();
  };
}

function openKeybindCapture(actionId) {
  keybindCaptureAction = actionId;
  let popup = document.getElementById('keybind-capture-popup');
  if (!popup) {
    popup = document.createElement('div');
    popup.id = 'keybind-capture-popup';
    popup.innerHTML = `
      <div class="kb-capture-box">
        <div class="kb-capture-title">Appuyez sur une touche</div>
        <div class="kb-capture-sub">Echap pour annuler</div>
      </div>
    `;
    document.body.appendChild(popup);
  }
  popup.style.display = 'flex';
}

function closeKeybindCapture() {
  keybindCaptureAction = null;
  const popup = document.getElementById('keybind-capture-popup');
  if (popup) popup.style.display = 'none';
}

document.addEventListener('keydown', e => {
  if (!keybindCaptureAction) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.code === 'Escape') { closeKeybindCapture(); return; }
  const actionId = keybindCaptureAction;
  closeKeybindCapture();
  attemptKeybindAssign(actionId, e.code);
}, true);

document.addEventListener('mousedown', e => {
  if (!keybindCaptureAction) return;
  e.preventDefault();
  e.stopPropagation();
  const actionId = keybindCaptureAction;
  closeKeybindCapture();
  attemptKeybindAssign(actionId, 'Mouse' + e.button);
}, true);

// Empêche le menu contextuel du clic droit d'interrompre la capture
document.addEventListener('contextmenu', e => {
  if (keybindCaptureAction) e.preventDefault();
}, true);


document.addEventListener('click', () => {
  document.querySelectorAll('.setting-dropdown-list.open').forEach(l => l.classList.remove('open'));
});

function openSettingsScreen() {
  document.getElementById('pause-menu').style.display = 'none';
  document.getElementById('settings-screen').style.display = 'block';
  renderSettingsContent();
  updateUnsavedIndicator();
}

function closeSettingsScreen(returnToPause = true) {
  document.getElementById('settings-screen').style.display = 'none';
  if (returnToPause) {
    document.getElementById('pause-menu').style.display = 'flex';
  }
}

function handleSettingsEscape() {
  if (settingsHasUnsavedChanges()) {
    document.getElementById('settings-screen').style.display = 'none';
    document.getElementById('settings-unsaved-warning').style.display = 'flex';
  } else {
    closeSettingsScreen(true);
  }
}

document.getElementById('settings-unsaved-no').addEventListener('click', () => {
  // On annule les changements non sauvegardés
  currentSettings = JSON.parse(JSON.stringify(savedSettings));
  applySettings();
  document.getElementById('settings-unsaved-warning').style.display = 'none';
  document.getElementById('pause-menu').style.display = 'flex';
});

document.getElementById('settings-unsaved-yes').addEventListener('click', () => {
  // On sauvegarde les changements
  savedSettings = JSON.parse(JSON.stringify(currentSettings));
  saveSettingsToStorage();
  applySettings();
  updateUnsavedIndicator();
  document.getElementById('settings-unsaved-warning').style.display = 'none';
  document.getElementById('pause-menu').style.display = 'flex';
});

document.getElementById('pause-settings-btn').addEventListener('click', openSettingsScreen);

document.getElementById('settings-sidebar').addEventListener('click', (e) => {
  const catEl = e.target.closest('.settings-cat');
  if (!catEl) return;
  document.querySelectorAll('.settings-cat').forEach(c => c.classList.remove('active'));
  catEl.classList.add('active');
  activeSettingsCat = catEl.dataset.cat;
  renderSettingsContent();
});

document.getElementById('settings-save-btn').addEventListener('click', () => {
  savedSettings = JSON.parse(JSON.stringify(currentSettings));
  saveSettingsToStorage();
  applySettings();
  updateUnsavedIndicator();
});

document.getElementById('settings-cancel-btn').addEventListener('click', () => {
  currentSettings = JSON.parse(JSON.stringify(savedSettings));
  renderSettingsContent();
  updateUnsavedIndicator();
  applySettings(); 
});

document.getElementById('settings-close-x').addEventListener('click', () => {
  handleSettingsEscape();
});

// =========================================================
//  APPLICATION RÉELLE DES PARAMÈTRES AU JEU
// =========================================================

function getMusicVolume() {
  return savedSettings.son.muet ? 0 : (savedSettings.son.volumeMusique / 100);
}
function getExplosionVolumeMult() {
  return savedSettings.son.muet ? 0 : (savedSettings.son.volumeExplosion / 100);
}
function getShotVolumeMult() {
  return savedSettings.son.muet ? 0 : (savedSettings.son.volumeTirs / 100);
}

function applyHUDSize() {
  const scaleMap = { petit: 0.8, normal: 1, grand: 1.25 };
  const scale = scaleMap[savedSettings.affichage.tailleHUD] ?? 1;
  const hud = document.getElementById('hud');
  const scoreDisplay = document.getElementById('score-display');
  const healthBar = document.getElementById('health-bar');
  if (hud) hud.style.fontSize = (17 * scale) + 'px';
  if (scoreDisplay) scoreDisplay.style.fontSize = (20 * scale) + 'px';
  if (healthBar) healthBar.style.width = (330 * scale) + 'px';
}

function applySettings() {
  // --- Son ---
  const musique = document.getElementById('musique');
  if (musique) musique.volume = getMusicVolume();

  // --- Affichage ---
  applyHUDSize();
}

let explosionPreviewAudio = null;

function previewExplosionSound(volumePct) {
  if (currentSettings.son.muet) return;
  if (!explosionPreviewAudio) {
    explosionPreviewAudio = new Audio(Math.random() < 0.5 ? 'arbre_boom1.mp3' : 'arbre_boom2.mp3');
  }
  explosionPreviewAudio.currentTime = 0;
  explosionPreviewAudio.volume = Math.max(0, Math.min(1, volumePct / 100));
  explosionPreviewAudio.play().catch(() => {});
}

function livePreviewSetting(cat, key, value) {
  if (cat !== 'son') return;
  if (key === 'volumeMusique' || key === 'muet') {
    const musique = document.getElementById('musique');
    if (musique) {
      musique.volume = currentSettings.son.muet ? 0 : currentSettings.son.volumeMusique / 100;
    }
  } else if (key === 'volumeExplosion') {
    previewExplosionSound(currentSettings.son.volumeExplosion);
  }
}

// =========================================================
//  RACINES
// =========================================================
function createRootAttack() {
  const { x, y } = randomEdgePosition(0);
  rootAttacks.push({
    x, y,
    angle: Math.random() * Math.PI * 2,
    width: 110,
    state: 'warning',
    timer: 2,
    progress: 0,
    damageTick: 0
  });
}
 
function dismissOldestRoot() {
  const r = rootAttacks.find(r => ['warning', 'enter', 'active'].includes(r.state));
  if (r) { r.state = 'leave'; r.timer = 1; r.progress = 1; }
}

function addRootWithChain() {
  if (wave % 5 !== 0 || !gameRunning) return;
  createRootAttack();
  scheduleRootAction(6.5, () => {
    if (wave % 5 === 0) dismissOldestRoot();
  });
}
 
function createTripleRootAttack() {
  addRootWithChain();
  scheduleRootAction(4.0, () => {
    if (wave % 5 === 0 && gameRunning) addRootWithChain();
  });
  scheduleRootAction(8.0, () => {
    if (wave % 5 === 0 && gameRunning) addRootWithChain();
  });
}

// =========================================================
//  GAME STATE
// =========================================================
let player, bullets, trees, particles, score, wave;
let waveCleared, gameOver, gameRunning;
 
let unlockedBonuses = {};
let activeBonus     = [];
let extraLives      = 0;
let shieldOrbs      = [];
let baseDamage      = 5;
 
let bossActive     = false;
let bossSpawnTimer = 0;
 
let rootAttacks       = [];
let bossRootTimer     = 0;
let bossRootTriggered = false;
let bossRootInterval  = null;

let rootActionQueue = [];

function scheduleRootAction(delaySec, action) {
  rootActionQueue.push({ delay: delaySec, action });
}

function tickRootActions(dt) {
  for (let i = rootActionQueue.length - 1; i >= 0; i--) {
    rootActionQueue[i].delay -= dt;
    if (rootActionQueue[i].delay <= 0) {
      rootActionQueue[i].action();
      rootActionQueue.splice(i, 1);
    }
  }
}
 
let explosionEffects = [];
let ashPiles = [];
 
let bossSubWaveInProgress = false;
let gamePaused = false;
let bossSubWave    = 0;
let bossSubWaveMax = 0;

let playerDancing = false;
let playerDanceTimer = 0;
const PLAYER_DANCE_DURATION = 3.0;
let playerDanceAngle = 0;

let lightBeams = [];
 
const arbreBoom1 = new Audio('arbre_boom1.mp3');
const arbreBoom2 = new Audio('arbre_boom2.mp3');
 
// =========================================================
//  DIFFICULTY
// =========================================================
let difficulty = 'moyen';

let sessionStartDifficulty = null; // fixée au lancement de la partie, jamais modifiée

 
// =========================================================
//  INIT
// =========================================================
function initGame() {
  unlockedBonuses   = {};
  activeBonus       = [];
  extraLives        = 0;
  shieldOrbs        = [];
  rootAttacks       = [];
  rootActionQueue   = [];
  bossRootTimer     = 0;
  bossRootTriggered = false;
  bossActive        = false;
  bossSpawnTimer    = 0;
  bossSubWave       = 0;
  bossSubWaveMax    = 0;
  bossSubWaveInProgress = false;
 
  sessionMoney       = 0;
  moneyDisplayTotal  = false;
 
  cheatActive    = false;
  gunAmmo        = 0;
  godActive      = false; godTimer      = 0;
  miniActive     = false; giantActive   = false;
  laserActive    = false;
  laserAmmo      = 0;
  nukeInProgress = false;
  tankMult       = 1;
  craterVisible  = false; craterOpacity = 0; craterFadeTimer = 0;
  cheatBuffers   = CHEAT_CODES.map(() => 0);
  minigunSpinAngle = 0;

  boltPickups = [];

  timeActive = false;
  shieldZoneStunned = false;
  shieldZoneStunTimer = 0;
 
  playerDancing = false;
  playerDanceTimer = 0;
  playerDanceAngle = 0;

  discoColorTimer = DISCO_COLOR_INTERVAL;
  beatShakeX = 0; beatShakeY = 0; beatShakeDecay = 0;
  beatCooldown = 0; prevEnergy = 0;
  if (specialMode === 'disco') {
    buildDiscoGrid();
  }

  discoBlackout = 0;
  discoBeatTimer = DISCO_BEAT_INTERVAL_MIN + Math.random() * (DISCO_BEAT_INTERVAL_MAX - DISCO_BEAT_INTERVAL_MIN);
  if (specialMode === 'disco') {
    buildDiscoGrid();
    if (discoSubMode === 'nightclub') buildDiscoLightBeams();
  }

  discoFloorVisible = (specialMode === 'disco');
 
  const musique = document.getElementById('musique');
  musique.currentTime = 0;
 
  sessionStartDifficulty = difficulty; 

  const diffCfg = getDiffConfig();
  const pCfg    = diffCfg
    ? diffCfg.player
    : { hp: 100, baseDamage: 5, speed: 220, shootCooldown: 0.40 };
 
  baseDamage = pCfg.baseDamage;
 
  player = {
    x: W / 2, y: H / 2, r: playerBaseR,
    hp: pCfg.hp, maxHp: pCfg.hp,
    invTime: 0, shootCooldown: 0,
    baseSpeed: pCfg.speed,
    baseShootCooldown: pCfg.shootCooldown
  };
 
  bullets     = [];
  trees       = [];
  particles   = [];
  score       = 0;
  wave        = 1;
  waveCleared = false;
  gameOver    = false;

  currentWeapon      = 'default';
  impactSparks       = [];
  sniperZoneFlashes  = [];
  bazookaExplosions  = [];
  ashPiles           = [];
  bazookaReloadTimer = 0;
  sniperBurstQueue = [];
  sniperBurstTimer = 0;
  bazookaBurstRemaining = 0;
  bazookaBurstTimer = 0;
  bazookaBurstAngle = 0;
  initMagazines();
  bearTraps = [];
  trapAmmo = ammoStock.trap || 0;
  trapPlaceCooldown = 0;
  reloadState = { isReloading: false, timer: 0, duration: 0, weapon: null, armAngle: 0 };
 
  if (bossRootInterval) { clearInterval(bossRootInterval); bossRootInterval = null; }
 
  spawnWave(wave);
  updateHUD();
}

// =========================================================
//  RESET VISUEL
// =========================================================
function resetHUD() {
  const waveEl = document.getElementById('wave-num');
  if (waveEl) waveEl.textContent = '1';

  const treeCountEl = document.getElementById('tree-count');
  if (treeCountEl) treeCountEl.textContent = '0';

  const scoreEl = document.getElementById('score-val');
  if (scoreEl) scoreEl.textContent = '0';

  const fill = document.getElementById('health-bar-fill');
  if (fill) {
    fill.style.width = '0%';          
    fill.style.background = '#22ee22';
  }

  const hpText = document.getElementById('health-bar-text');
  if (hpText) hpText.textContent = '';

  const livesHud = document.getElementById('lives-hud');
  if (livesHud) livesHud.innerHTML = '';

  const ammoEl = document.getElementById('ammo-display');
  if (ammoEl) ammoEl.innerHTML = '';

  const tankEl = document.getElementById('tank-hud');
  if (tankEl) tankEl.style.display = 'none';

  const abd = document.getElementById('active-bonus-display');
  if (abd) abd.innerHTML = '';

  // Cacher le HUD entier pendant le menu
  ['hud', 'score-display', 'health-bar', 'active-bonus-display', 'controls-hint'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.visibility = 'hidden';
  });
  document.getElementById('pause-btn').style.display = 'none'; 
}

function resetVisualState() {
  trees = [];
  bullets = [];
  particles = [];
  explosionEffects = [];
  ashPiles = [];
  rootAttacks = [];
  rootActionQueue = [];
  craterVisible = false;
  craterOpacity = 0;
  craterFadeTimer = 0;
  discoBlackout = 0;
  beatShakeX = 0;
  beatShakeY = 0;
  // --- FIX : nettoyer l'état de danse du joueur ---
  playerDancing = false;
  playerDanceTimer = 0;
  playerDanceAngle = 0;
  // ------------------------------------------------
  gamePaused = false;
  if (bossRootInterval) { clearInterval(bossRootInterval); bossRootInterval = null; }
  bossActive = false;
  discoFloorVisible = false;
  resetHUD();
  if (ctx && typeof W === 'number' && typeof H === 'number') {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
  }
  currentWeapon      = 'default';
  impactSparks       = [];
  sniperZoneFlashes  = [];
  bazookaExplosions  = [];
  bazookaReloadTimer = 0;
  sniperBurstQueue = [];
  sniperBurstTimer = 0;
  bazookaBurstRemaining = 0;
  bazookaBurstTimer = 0;
  bazookaBurstAngle = 0;
  minigunSpinAngle = 0;
  bearTraps = [];
  trapPlaceCooldown = 0;
  reloadState = { isReloading: false, timer: 0, duration: 0, weapon: null, armAngle: 0 };
  boltPickups = [];
}

function roundTo1(n) {
  return Math.round(n * 10) / 10;
}
 
function startReload(weaponId) {
  const cfg = WEAPON_CONFIGS[weaponId];
  if (!cfg || !cfg.magazineSize) return;
  const mag = weaponMagazines[weaponId];
  if (!mag || mag.reserve <= 0) return;

  const reloadMult = 1 - getBonusValue('reload');

  reloadState.isReloading = true;
  reloadState.timer       = 0;
  reloadState.duration    = roundTo1(cfg.reloadTime * reloadMult); 
  reloadState.weapon      = weaponId;
  reloadState.armAngle    = 0;
}

function finishReload(weaponId) {
  const cfg = WEAPON_CONFIGS[weaponId];
  const mag = weaponMagazines[weaponId];
  if (!cfg || !mag) return;
  const needed = cfg.magazineSize - mag.current;
  const loaded = Math.min(needed, mag.reserve);
  mag.current += loaded;
  mag.reserve -= loaded;
  reloadState.isReloading = false;
  reloadState.timer       = 0;
  reloadState.weapon      = null;
}
// =========================================================
//  WAVE SPAWN
// =========================================================
function spawnWave(n) {
  trees   = [];
  bullets = [];
 
  if (specialMode === 'kamikaze_only') {
    bossActive = false;
    spawnWaveKamikazeOnly(n);
  } else if (n % 5 === 0) {
    spawnBoss(n);
    bossActive        = true;
    bossSpawnTimer    = 0;
    bossRootTimer     = 0;
    bossRootTriggered = false;
  } else {
    bossActive = false;
    const diffCfg  = getDiffConfig();
    let maxCount = diffCfg ? diffCfg.maxEnemies : 30;
    if (specialMode && specialMode !== 'kamikaze_only') maxCount = Math.min(maxCount, 30);
    const count = Math.min(maxCount, 3 + n * 1);
    for (let i = 0; i < count; i++) spawnTree(n);
  }
 
  if (bossRootInterval) { clearInterval(bossRootInterval); bossRootInterval = null; }
 
  initShields();
  updateHUD();
 
  if (specialMode !== 'kamikaze_only') {
    showWaveAnnounce(n % 5 === 0 ? '⚠️ BOSS !' : 'VAGUE ' + n);
  }
}
 
function spawnWaveKamikazeOnly(n) {
  const isBossWave = (n % 10 === 0);
  if (isBossWave) {
    const bossIndex       = Math.floor(n / 10);
    bossSubWave           = 1;
    bossSubWaveMax        = 4 + bossIndex;
    bossSubWaveInProgress = true;
    showWaveAnnounce('💥 VAGUE BOSS ' + bossIndex + ' — 1/3');
    spawnKamikazeGroup(bossSubWaveMax);
  } else {
    bossSubWave           = 0;
    bossSubWaveInProgress = false;
    const groupSize = Math.floor((n - 1) / 10) + 3;
    showWaveAnnounce('VAGUE ' + n);
    spawnKamikazeGroup(groupSize);
  }
}
 
function spawnKamikazeGroup(count) {
  for (let i = 0; i < count; i++) {
    const config = makeKamikazeTreeConfig();
    pushTree(config);
  }
}
 
function scaledStat(base, increment, incrementEvery, n, cap) {
  const steps = incrementEvery ? Math.floor(n / incrementEvery) : 0;
  return Math.min(cap, base + steps * increment);
}

function jitterSpeed(speed, min, max, baseRange) {
  // baseRange = écart de la vitesse de base (ex: baseSpeed[1] - baseSpeed[0])
  // Cet écart reste constant tout au long de la progression, au lieu de
  // grandir avec (max - min) qui augmente avec le cap.
  const range = Math.max(4, baseRange ?? (max - min) * 0.15);
  const jittered = speed - Math.random() * range;
  return Math.max(min, Math.min(max, jittered));
}

function specialModeSpeedBonus(isKamikaze = false) {
  if (specialMode === 'disco')   return 30;
  if (specialMode === 'panique') return isKamikaze ? PANIQUE_SPEED_BONUS_KAMIKAZE : PANIQUE_SPEED_BONUS_NORMAL;
  return 0;
}
 
function makeNormalTreeConfig(n) {
  const cfg = getDiffConfig();
  const gc  = GLOBAL_CONFIG;
  const c   = cfg.normal;
  const hp  = Math.max(1, Math.round(Math.min(c.maxHp, c.baseHp + (n - 1) * c.hpPerWave) * computedTreeHpMult()));
  const baseSpd  = c.baseSpeed[0] + Math.random() * (c.baseSpeed[1] - c.baseSpeed[0]);
  const rawSpeed = (baseSpd + (n - 1) * c.speedPerWave) * computedTreeSpeedMult();
  const speedBase = jitterSpeed(
    Math.min(c.maxSpeed, rawSpeed),
    c.baseSpeed[0],
    c.maxSpeed,
    c.baseSpeed[1] - c.baseSpeed[0]
  );
  let finalSpeed;
  if (specialMode === 'panique') {
    finalSpeed = speedBase + PANIQUE_SPEED_BONUS_NORMAL;
  } else if (specialMode === 'disco') {
    finalSpeed = speedBase + 15;
  } else {
    finalSpeed = speedBase;
  }
  return {
    hp,
    speed: finalSpeed,
    r: gc.normalTreeR.min + Math.random() * gc.normalTreeR.randAdd,
    type: 'normal',
    basePoints: c.basePoints
  };
}

function makeTankTreeConfig(n) {
  const cfg = getDiffConfig();
  const gc  = GLOBAL_CONFIG;
  const c     = cfg.tank;
  const bossN = bossCount();
  const hp    = Math.max(1, Math.round(Math.min(c.maxHp, c.baseHp + bossN * c.hpPer5Wave) * computedTreeHpMult()));
  const dmg   = scaledStat(c.baseDmg, c.dmgPer5Wave, 5, n, c.maxDmg);
  const randBase = c.baseSpeed[0] + Math.random() * (c.baseSpeed[1] - c.baseSpeed[0]);
  const rawSpeed = (randBase + scaledStat(0, c.speedPer5Wave, 5, n, c.maxSpeed)) * computedTreeSpeedMult();
  const speedBase = jitterSpeed(
    Math.min(c.maxSpeed, rawSpeed),
    c.baseSpeed[0],
    c.maxSpeed,
    c.baseSpeed[1] - c.baseSpeed[0]
  );
  let finalSpeed;
  if (specialMode === 'panique') {
    finalSpeed = speedBase + PANIQUE_SPEED_BONUS_NORMAL;
  } else if (specialMode === 'disco') {
    finalSpeed = speedBase + 15;
  } else {
    finalSpeed = speedBase;
  }
  return { hp, speed: finalSpeed, r: gc.tankTreeR, type: 'tank', dmg, basePoints: c.basePoints };
}

function makeKamikazeTreeConfig() {
  const cfg = getDiffConfig();
  const gc  = GLOBAL_CONFIG;
  const c   = cfg.kamikaze;
  const bc  = bossCount();
  const hp  = Math.max(1, Math.round(Math.min(c.maxHp, c.baseHp + bc * c.hpPer5Wave) * computedTreeHpMult()));
  const dmg = scaledStat(c.baseDmg, c.dmgPer5Wave, 5, wave, c.maxDmg);
  const speedBase  = c.baseSpeed[0] + Math.random() * (c.baseSpeed[1] - c.baseSpeed[0]);
  const finalSpeed = specialMode === 'panique' ? speedBase + PANIQUE_SPEED_BONUS_KAMIKAZE : speedBase;
  return { hp, speed: finalSpeed, r: gc.kamikazeTreeR, type: 'kamikaze', dmg, basePoints: c.basePoints };
}

function spawnBoss(n) {
  const bossIndex = n / 5;
  const cfg = getDiffConfig();
  const gc  = GLOBAL_CONFIG;
  const bc  = cfg.boss;

  const hp = bc.doublesEachBossWave
    ? Math.min(bc.maxHp, bc.baseHp * Math.pow(2, bossIndex - 1))
    : Math.min(bc.maxHp, bc.baseHp + (bossIndex - 1) * (bc.hpPerBossWave || 0));

  const dmg = Math.min(bc.maxDmg, bc.baseDmg + (bossIndex - 1) * (bc.dmgPerBossWave || 0));

  const randBase  = bc.baseSpeed[0] + Math.random() * (bc.baseSpeed[1] - bc.baseSpeed[0]);
  const rawSpeed  = randBase + (bossIndex - 1) * (bc.speedPerBossWave || 0);
  const baseRange = bc.baseSpeed[1] - bc.baseSpeed[0];
  const speed = jitterSpeed(
    Math.min(bc.maxSpeed, rawSpeed),
    bc.baseSpeed[0],
    bc.maxSpeed,
    baseRange
  ) + specialModeSpeedBonus();

  const bossR = gc.bossR;
  const { x, y } = randomEdgePosition(100);
  trees.push({
    x, y, hp, maxHp: hp, speed, r: bossR, wobble: 0, isBoss: true, bossDmg: dmg, bossIndex,
    boltHits: 0,
    discoSwayTimer: Math.random() * Math.PI * 2,
    discoSpinning: false,
    discoSpinProgress: 0,
    discoSpinTimer: Math.random() * 3,
    panikDodgeCooldown: 0.5,
    panikFleeTarget: null,
    panikDodging:    false,
    panikDodgeTimer: 0,
    panikDodgeVx:    0,
    panikDodgeVy:    0,
    deformAngle: 0,
    deformAmount: 0,
    deformTimer: 0,
    panikWanderTarget: null,
    panikRecoverTimer: 0,
    panikRecoverDx: 0,
    panikRecoverDy: 0,
  });
}

function makeDancerTreeConfig() {
  const waveNum = wave || 1;
  const dc = SPECIAL_MODE_CONFIGS.disco.dancer;
  const hp  = Math.min(dc.hpMax,    dc.hpBase    + Math.floor((waveNum - 1) / dc.hpWaveGroup)    * dc.hpPerGroup);
  const spd = Math.min(dc.speedMax, dc.speedBase  + Math.floor((waveNum - 1) / dc.speedWaveGroup) * dc.speedPerGroup);
  const dmg = Math.min(dc.dmgMax,   dc.dmgBase    + (waveNum - 1) * dc.dmgPerWave);
  return { hp, speed: spd * computedTreeSpeedMult(), r: dc.r, type: 'dancer', dmg, basePoints: dc.basePoints };
}
 
function pushTree(config, pos = null) {
  const { x, y } = pos ?? randomEdgePosition(80);
  const { hp, speed, r, type, dmg, basePoints } = config;
  trees.push({
    x, y, hp, maxHp: hp, speed, r,
    wobble: Math.random() * Math.PI * 2,
    isBoss: false, type, basePoints,
    boltHits: 0,
    discoSpinAngle: 0,
    discoSpinDir: 1,
    discoSpinTimer: Math.random() * 3,
    discoSwayTimer: Math.random() * Math.PI * 2,  
    discoSpinning: false,
    discoSpinProgress: 0,
    panikDodgeCooldown: 0.5,
    panikFleeTarget: null,
    panikDodging:    false,
    panikDodgeTimer: 0,
    panikDodgeVx:    0,
    panikDodgeVy:    0,
    panikDodgeChecked: false,
    deformAngle: 0,
    deformAmount: 0,
    deformTimer: 0,
    panikWanderTarget: null,
    panikRecoverTimer: 0,
    panikRecoverDx: 0,
    panikRecoverDy: 0,
    ...(dmg !== undefined && { dmg })
  });
}
 
function spawnTree(n) {
  const isBossWave = (n % 5 === 0);
  let config;
  if (!isBossWave && specialMode === 'disco' && Math.random() < 0.25) {
    config = makeDancerTreeConfig();
  } else if (!isBossWave && specialMode !== 'panique' && Math.random() < 0.12) {
    config = makeKamikazeTreeConfig();
  } else if (!isBossWave && specialMode === 'panique' && Math.random() < 0.08) {
    config = makeKamikazeTreeConfig();
  } else if (Math.random() < (isBossWave ? 0.25 : 0.20)) {
    config = makeTankTreeConfig(n);
  } else {
    config = makeNormalTreeConfig(n);
  }
  pushTree(config);
}
 
function spawnTreesFromBoss(boss, count) {
  const gc = GLOBAL_CONFIG;
  for (let i = 0; i < count; i++) {
    const angle  = Math.random() * Math.PI * 2;
    const dist   = boss.r + 80 + Math.random() * 40;
    const tx     = boss.x + Math.cos(angle) * dist;
    const ty     = boss.y + Math.sin(angle) * dist;
    const isTank = Math.random() < 0.25;
    const config = isTank ? makeTankTreeConfig(wave) : makeNormalTreeConfig(wave);
    // Vitesse capée depuis GLOBAL_CONFIG
    config.speed = Math.min(
      isTank ? gc.bossSpawnFromBossMaxSpeedTank : gc.bossSpawnFromBossMaxSpeedNormal,
      config.speed
    );
    trees.push({
      x: boss.x, y: boss.y,
      hp: config.hp, maxHp: config.hp,
      speed: config.speed, r: config.r,
      wobble: Math.random() * Math.PI * 2,
      isBoss: false, type: config.type,
      basePoints: config.basePoints,
      boltHits: 0,
      ...(config.dmg !== undefined && { dmg: config.dmg }),
      ejecting: true,
      ejectTargetX: tx, ejectTargetY: ty, ejectSpeed: 300,
      discoSwayTimer: Math.random() * Math.PI * 2,
      discoSpinning: false,
      discoSpinProgress: 0,
      discoSpinTimer: Math.random() * 3,
      panikDodgeCooldown: 0.5,
      panikFleeTarget:   null,
      panikDodging:      false,
      panikDodgeTimer:   0,
      panikDodgeVx:      0,
      panikDodgeVy:      0,
      panikDodgeChecked: false,
      deformAngle: 0,
      deformAmount: 0,
      deformTimer: 0,
      panikWanderTarget: null,
      panikRecoverTimer: 0,
      panikRecoverDx: 0,
      panikRecoverDy: 0,
    });
  }
}
 
function kamikazeExplode(t) {
  const sound = new Audio(Math.random() < 0.5 ? 'arbre_boom1.mp3' : 'arbre_boom2.mp3');
  sound.volume = 1 * getExplosionVolumeMult();
  sound.play();
  const explosionRadius = GLOBAL_CONFIG.kamikazeExplosionRadius;
  const dmg = t.dmg || 20;
  const particleConfigs = [
    { color: '#ff6600', n: 60 }, { color: '#ffcc00', n: 45 },
    { color: '#ff2200', n: 35 }, { color: '#ffffff',  n: 20 },
    { color: '#ffaa00', n: 25 },
  ];
  const expColors = ['#ff6600', '#ffcc00', '#ff2200', '#ffaa00', '#ffffff'];
  particleConfigs.forEach(({ color, n }) => spawnParticles(t.x, t.y, color, n));
  for (let i = 0; i < 6; i++) {
    explosionEffects.push({
      x: t.x + (Math.random() - 0.5) * 60,
      y: t.y + (Math.random() - 0.5) * 60,
      radius: 0,
      maxRadius: explosionRadius * (0.4 + Math.random() * 0.7),
      life: 1, delay: i * 0.08,
      color: expColors[Math.floor(Math.random() * expColors.length)]
    });
  }
  if (Math.hypot(player.x - t.x, player.y - t.y) < explosionRadius) {
    if (!godActive && (!activeBonus.includes('shield') || specialMode === 'kamikaze_only')) {
      damagePlayer(Math.max(1, dmg - computedResist()), 0.8);
    }
  }
}
 
function initShields() {
  const count = computedShieldCount();
  shieldOrbs = Array.from({ length: count }, (_, i) => ({
    angle: (Math.PI * 2 / count) * i,
    active: true
  }));
}
 
// =========================================================
//  ANNOUNCE
// =========================================================
let announceTimer = null;
function showWaveAnnounce(text) {
  const el = document.getElementById('wave-announce');
  el.textContent   = text;
  el.style.opacity = '1';
  if (announceTimer) clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { el.style.opacity = '0'; }, 2800);
}
 
// =========================================================
//  HUD
// =========================================================
function updateHUD() {
  const hud = document.getElementById('hud');
  if (hud && hud.style.visibility === 'hidden') return;

  const waveEl = document.getElementById('wave-num');
  if (waveEl) waveEl.textContent = wave;
  document.getElementById('tree-count').textContent = trees.length;
  document.getElementById('score-val').textContent  = score;
 
  const pct  = player ? player.hp / player.maxHp * 100 : 100;
  const fill = document.getElementById('health-bar-fill');
  fill.style.width      = Math.max(0, pct) + '%';
  fill.style.background = pct > 50 ? '#22ee22' : pct > 25 ? '#eeee22' : '#ee2222';
 
  const hpText = document.getElementById('health-bar-text');
  if (hpText) hpText.textContent = `${Math.max(0, Math.round(player.hp))} / ${player.maxHp}`;
 
  document.getElementById('lives-hud').innerHTML =
    'Il vous reste ' + '💛'.repeat(extraLives + 1) + ' VIE(S)';
 
  let ammoHtml = '';
  if (cheatActive && gunAmmo > 0) {
    ammoHtml += `<div id="ammo-hud" style="color:#ffdd44;text-shadow:0 0 8px #ff8800;font-size:14px;">🔫 Munitions: ${gunAmmo} / ${GUN_MAX_AMMO}</div>`;
  }
  if (laserActive && laserAmmo > 0) {
    ammoHtml += `<div id="laser-ammo-hud" style="color:#ff44ff;text-shadow:0 0 8px #ff00ff;font-size:14px;">⚡ Laser: ${laserAmmo} / ${LASER_MAX_AMMO}</div>`;
  }
  
  const weaponLabels = {
    default: '🔫 Default',
    minigun: '⚙️ Minigun',
    shotgun: '💥 Shotgun',
    sniper:  '🎯 Sniper',
    bazooka: '💣 Bazooka',
    laser:   '⚡ Laser',
  };

  const mag = weaponMagazines[currentWeapon];
  const burstInfo = (currentWeapon === 'bazooka' && bazookaBurstRemaining > 0)
    ? ` <span style="color:#ff8800;font-size:11px;">BURST x${bazookaBurstRemaining}</span>`
    : '';
  const displayedCurrent = (currentWeapon === 'bazooka' && bazookaBurstRemaining > 0 && mag)
    ? Math.max(mag.current, 1)
    : mag?.current;
  const ammoDisplay = mag
    ? ` <span style="color:#aaa;font-size:11px;">[${displayedCurrent}/${formatAmmoCount(mag.reserve)}]</span>${burstInfo}`
    : '';
  ammoHtml += `<div style="color:#ffaa66;font-size:13px;margin-top:2px;">🪤 Pièges: ${trapAmmo}</div>`;
  ammoHtml += `<div style="color:#cccccc;font-size:13px;margin-top:2px;">
  </div>`;
  let ammoEl = document.getElementById('ammo-display');
  if (!ammoEl) {
    ammoEl = document.createElement('div');
    ammoEl.id = 'ammo-display';
    ammoEl.style.cssText = 'margin-top:4px;';
    const livesHud = document.getElementById('lives-hud');
    livesHud.parentNode.insertBefore(ammoEl, livesHud.nextSibling);
  }
  ammoEl.innerHTML = ammoHtml;

  const tankEl = document.getElementById('tank-hud');
  if (tankEl) {
    tankEl.style.display = tankMult > 1 ? 'block' : 'none';
    if (tankMult > 1) tankEl.textContent = '🛡️ TANK x' + tankMult;
  }
 
  const abd = document.getElementById('active-bonus-display');
  if (activeBonus.length > 0) {
    abd.innerHTML = '<span style="color:#4a7a4a;font-size:10px;">BONUS ACTIFS:</span><br>' +
      activeBonus.map(id => {
        const d  = getBonusDef(id);
        const lv = getBonusLevel(id);
        return `${d.icon} ${d.name}${d.maxLv > 1 ? ' Lv' + lv : ''}`;
      }).join('<br>');
  } else {
    abd.innerHTML = '';
  }
}
// =========================================================
//  SHOOTING
// =========================================================
function makeBullet(angle, offsetPerp, size, dmg, bcount, originX = null, originY = null) {
  const ox = originX ?? player.x;
  const oy = originY ?? player.y;
  const perpX  = Math.cos(angle + Math.PI / 2) * offsetPerp;
  const perpY  = Math.sin(angle + Math.PI / 2) * offsetPerp;
  const bspeed = 500;
  const blife  = computedBulletLife();
  return {
    x: ox + perpX, y: oy + perpY,
    vx: Math.cos(angle) * bspeed, vy: Math.sin(angle) * bspeed,
    r: size, life: blife, dmg,
    isCrit: Math.random() < computedCritChance(),
    bounces: bcount,
    pierce: computedPierce(), piercedTrees: [],
    isBounce: false,
    frozen: timeActive
  };
}

function getCanonTip(angle, forwardDist, perpOffset = 0) {
  const fx = player.x + Math.cos(angle) * forwardDist;
  const fy = player.y + Math.sin(angle) * forwardDist;
  const px = Math.cos(angle + Math.PI / 2) * perpOffset;
  const py = Math.sin(angle + Math.PI / 2) * perpOffset;
  return { x: fx + px, y: fy + py };
}

function multishootAngles(count, baseAngle, spacing = 0.16) {
  if (count <= 1) return [baseAngle];
  const totalSpread = spacing * (count - 1);
  const angles = [];
  for (let i = 0; i < count; i++) {
    angles.push(baseAngle - totalSpread / 2 + spacing * i);
  }
  return angles;
}

function fireBullets() {
  // Bloquer si rechargement en cours
  if (reloadState.isReloading) return;

  if (laserActive) { fireLaserBeam(); return; }
  switch (currentWeapon) {
    case 'minigun':  fireMinigun();  return;
    case 'shotgun':  fireShotgun();  return;
    case 'crossbow': fireCrossbow(); return;
    case 'sniper':   fireSniper();   return;
    case 'bazooka':  fireBazooka();  return;
    default:         fireDefault();  return;
  }
}

function rollFreeAmmo() {
  const chance = getBonusValue('freeammo');
  if (!chance) return false;
  return Math.random() < chance;
}

// --- Original default fire ---
function fireDefault() {
  const mag = weaponMagazines['default'];
  if (mag && mag.current <= 0) return; // en cours de rechargement, ne tire pas

  const angle  = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const dmg    = computedAttackDmg() + (giantActive ? 10 : 0) - (miniActive ? 2 : 0);
  const bcount = computedBounce();
  const ms     = computedMultiShoot();
  const bulletSize = miniActive ? 3 : giantActive ? 12 : 6;
  const tip = getCanonTip(angle, player.r * 2.2);
  const make = (ang, off = 0, size = bulletSize) => makeBullet(ang, off, size, dmg, bcount, tip.x, tip.y);

  const patterns = [
    [make(angle)],
    [make(angle - 0.18), make(angle + 0.18)],
    [make(angle - 0.18), make(angle), make(angle + 0.18)],
    [make(angle - 0.36), make(angle - 0.18), make(angle + 0.18), make(angle + 0.36)],
  ];
  bullets.push(...patterns[ms]);

  if (mag) {
    if (!rollFreeAmmo()) {
      mag.current -= 1;
      if (mag.current <= 0) startReload('default');
    }
    updateHUD();
  }
}

function formatAmmoCount(v) {
  return v === Infinity ? '∞' : v;
}

// --- Minigun ---
function fireMinigun() {
  const angle  = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const dmg    = computedAttackDmg() + (giantActive ? 10 : 0) - (miniActive ? 2 : 0);
  const bcount = computedBounce();
  const bulletSize = miniActive ? 3 : giantActive ? 7 : 3.5;
  const tip = getCanonTip(angle, player.r * 2.5);

  // Rotation du minigun au tir
  minigunSpinAngle += 0.8;

  // Écartement des balles plus large uniquement en mode Géant
  const spread = giantActive ? 9 : 4;
  const b1 = makeBullet(angle, -spread, bulletSize, dmg, bcount, tip.x, tip.y);
  const b2 = makeBullet(angle,  spread + 1, bulletSize, dmg, bcount, tip.x, tip.y);
  bullets.push(b1, b2);
  gunAmmo -= 2;
  if (gunAmmo <= 0) {
    gunAmmo = 0;
    cheatActive = false;
    currentWeapon = preCheatWeapon;
    if (player) player.shootCooldown = 0;
    showWaveAnnounce('🔫 PLUS DE MUNITIONS !');
  }
  updateHUD();
}
 
// --- Shotgun ---
function fireShotgun() {
  const mag = weaponMagazines['shotgun'];
  if (!mag || mag.current <= 0) {
    showWaveAnnounce('🚫 Vous n\'avez plus de munition !');
    return;
  }
  if (!rollFreeAmmo()) {
    mag.current -= 1;
    if (mag.current <= 0 && mag.reserve > 0) startReload('shotgun');
  }
  updateHUD();

  const cfg        = WEAPON_CONFIGS.shotgun;
  const baseAngle  = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const dmg        = computedAttackDmg();
  const ms         = computedMultiShoot();
  const bcount     = computedBounce();
  const pierceVal  = computedPierce();
  const pelletCount = cfg.pellets + ms * 2;
  const arcDeg     = 45 + ms * 5;
  const spread     = (arcDeg * Math.PI) / 180;
  const halfSpread  = spread / 2;
  const tip        = getCanonTip(baseAngle, player.r * 2.0);

  for (let i = 0; i < pelletCount; i++) {
    const angle = baseAngle - halfSpread + Math.random() * spread;
    const speed = 420 + Math.random() * 60;
    bullets.push({
      x: tip.x, y: tip.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: cfg.pelletSize,
      life: cfg.pelletLife,
      dmg,
      isCrit: Math.random() < computedCritChance(),
      bounces: bcount,
      pierce: pierceVal,
      piercedTrees: [],
      isBounce: false,
      frozen: timeActive,
      isShotgunPellet: true,
    });
  }
}

function fireCrossbow() {
  const mag = weaponMagazines['crossbow'];
  if (!mag || mag.current <= 0) {
    showWaveAnnounce('🚫 Vous n\'avez plus de carreaux !');
    return;
  }
  if (!rollFreeAmmo()) {
    mag.current -= 1;
    if (mag.current <= 0 && mag.reserve > 0) startReload('crossbow');
  }
  updateHUD();

  const cfg       = WEAPON_CONFIGS.crossbow;
  const baseAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const dmg       = computedAttackDmg();
  const bcount    = computedBounce();
  const pierceVal = computedPierce();
  const ms        = computedMultiShoot();
  const tip       = getCanonTip(baseAngle, player.r * 2.2);

  // Même logique que multishoot par défaut : ms=1 -> 2 carreaux, coûte 1 seule munition
  const sniperSpacing = 0.06; // écart réduit spécifique au sniper
  const angles = multishootAngles(ms + 1, baseAngle, sniperSpacing);
  for (const ang of angles) {
    bullets.push({
      x: tip.x, y: tip.y,
      vx: Math.cos(ang) * cfg.boltSpeed,
      vy: Math.sin(ang) * cfg.boltSpeed,
      r: cfg.boltSize,
      life: cfg.boltLife,
      dmg,
      isCrit: Math.random() < computedCritChance(),
      bounces: bcount,
      pierce: pierceVal,
      piercedTrees: [],
      isBounce: false,
      frozen: timeActive,
      isBolt: true,
    });
  }
}
 
// --- Sniper ---
function fireSniper() {
  const mag = weaponMagazines['sniper'];
  if (!mag || mag.current <= 0) {
    showWaveAnnounce('🚫 Vous n\'avez plus de munition !');
    return;
  }
  const cfg       = WEAPON_CONFIGS.sniper;
  const baseAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const dmg       = computedAttackDmg();
  const ms        = computedMultiShoot();
  const bcount    = computedBounce();
  const pierceVal = cfg.piercePlus + computedPierce();

  if (!rollFreeAmmo()) {
    mag.current -= 1;
    if (mag.current <= 0 && mag.reserve > 0) startReload('sniper');
  }
  updateHUD();

  const angles = multishootAngles(ms + 1, baseAngle);
  for (const ang of angles) {
    const tip = getCanonTip(ang, player.r * 2.8);
    bullets.push({
      x: tip.x, y: tip.y,
      vx: Math.cos(ang) * cfg.bulletSpeed,
      vy: Math.sin(ang) * cfg.bulletSpeed,
      r: cfg.bulletSize,
      life: cfg.bulletLife,
      dmg,
      isCrit: Math.random() < computedCritChance(),
      bounces: bcount,
      pierce: pierceVal,
      piercedTrees: [],
      isBounce: false,
      frozen: timeActive,
      isSniper: true,
      zoneDmgRadius: cfg.zoneDmgRadius,
      zoneDmgPct: cfg.zoneDmgPct,
    });
  }
}
 
// --- Bazooka ---
function fireBazooka() {
  const mag = weaponMagazines['bazooka'];
  const dmg = computedAttackDmg();
  const baseAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  // Tir normal (consomme 1 munition)
  if (!mag || mag.current <= 0) {
    showWaveAnnounce('🚫 Vous n\'avez plus de munition !');
    return;
  }

  const ms = computedMultiShoot();

  if (!rollFreeAmmo()) {
    mag.current -= 1;
  }
  updateHUD();

  const angles = multishootAngles(ms + 1, baseAngle);
  for (const ang of angles) {
    _fireBazookaShot(ang, dmg);
  }

  player.shootCooldown = WEAPON_CONFIGS.bazooka.shootCooldownOverride;
  bazookaReloadTimer = 0;

  if (mag.current === 0 && mag.reserve > 0) {
    startReload('bazooka');
  }
}


function _fireBazookaShot(angle, dmg) {
  const cfg    = WEAPON_CONFIGS.bazooka;
  const tip    = getCanonTip(angle, player.r * 2.8);
  const bcount = computedBounce();
  bullets.push({
    x: tip.x, y: tip.y,
    vx: Math.cos(angle) * cfg.bulletSpeed,
    vy: Math.sin(angle) * cfg.bulletSpeed,
    r: cfg.bulletSize,
    life: cfg.bulletLife,
    dmg,
    isCrit: Math.random() < computedCritChance(),
    bounces: bcount,
    pierce: 0,
    piercedTrees: [],
    isBounce: false,
    frozen: timeActive,
    isBazooka: true,
    explosionRadius: cfg.explosionRadius,
    angle,
    trailPoints: [],
  });
}

function updateSniperBurst(dt) {
  if (sniperBurstQueue.length === 0) return;
  if (currentWeapon !== 'sniper') { sniperBurstQueue = []; return; }
  sniperBurstTimer -= dt;
  if (sniperBurstTimer <= 0) {
    sniperBurstTimer = SNIPER_BURST_DELAY;
    const item = sniperBurstQueue.shift();
    if (!item) return;
    const cfg       = WEAPON_CONFIGS.sniper;
    const dmg       = computedAttackDmg();
    const bcount    = computedBounce();
    const pierceVal = cfg.piercePlus + computedPierce();
    bullets.push({
      x: item.tip.x, y: item.tip.y,
      vx: Math.cos(item.angle) * cfg.bulletSpeed,
      vy: Math.sin(item.angle) * cfg.bulletSpeed,
      r: cfg.bulletSize,
      life: cfg.bulletLife,
      dmg,
      isCrit: Math.random() < computedCritChance(),
      bounces: bcount,
      pierce: pierceVal,
      piercedTrees: [],
      isBounce: false,
      frozen: timeActive,
      isSniper: true,
      zoneDmgRadius: cfg.zoneDmgRadius,
      zoneDmgPct: cfg.zoneDmgPct,
    });
  }
}

function updateBazookaBurst(dt) {
  if (bazookaBurstRemaining <= 0) return;
  if (currentWeapon !== 'bazooka') { bazookaBurstRemaining = 0; return; }
  bazookaBurstTimer -= dt;
  if (bazookaBurstTimer <= 0) {
    bazookaBurstTimer = BAZOOKA_BURST_DELAY;
    bazookaBurstRemaining--;
    const dmg = computedAttackDmg();
    const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    _fireBazookaShot(angle, dmg);
    if (bazookaBurstRemaining === 0) {
      const mag = weaponMagazines['bazooka'];
      if (mag && mag.current === 0 && mag.reserve > 0) startReload('bazooka');
      updateHUD();
    }
  }
}

function triggerBazookaExplosion(bx, by, dmg, explosionRadius, isCrit, directHitTree = null) {
  // Visual ring
  bazookaExplosions.push({
    x: bx, y: by,
    radius: 0, maxRadius: explosionRadius,
    life: 1, delay: 0,
  });
  // Inner bright flash
  bazookaExplosions.push({
    x: bx, y: by,
    radius: 0, maxRadius: explosionRadius * 0.5,
    life: 1, delay: 0, isFlash: true,
  });
  // Sparks
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 80 + Math.random() * 180;
    impactSparks.push({
      x: bx, y: by,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.7 + Math.random() * 0.4,
      color: Math.random() < 0.5 ? '#ff6600' : '#ffcc00',
      r: 3 + Math.random() * 4,
    });
  }
  spawnParticles(bx, by, '#ff4400', 20);

  const bossResist = getDiffConfig()?.bossResistance ?? 0;
  const ZONE_DMG_PCT = 0.5; // pourcentage de dégâts pour les ennemis touchés par la zone (hors cible directe)

  // Damage all trees in radius
  for (let j = trees.length - 1; j >= 0; j--) {
    const t = trees[j];
    const dist = Math.hypot(t.x - bx, t.y - by);
    if (dist > explosionRadius + t.r) continue;

    const isDirectHit = (t === directHitTree);
    let dmgDealt;

    if (isDirectHit) {
      // Dégâts pleins sur la cible directement touchée
      dmgDealt = dmg;
    } else {
      // Dégâts de zone réduits pour les autres ennemis dans le rayon
      dmgDealt = Math.ceil(dmg * ZONE_DMG_PCT);
    }

    if (isCrit) dmgDealt = Math.ceil(dmgDealt * (1 + computedCritDamage()));
    if (t.isBoss) dmgDealt = Math.ceil(dmgDealt * (1 - bossResist));

    t.hp -= dmgDealt;
    spawnParticles(t.x, t.y, '#ff8800', 5);
    if (t.hp <= 0) {
      onTreeKilled(t, j);
    }
  }
}

 
function doBounce(b, hitIdx) {
  if (b.bounces <= 0) return;
  let best = -1, bestDist = Infinity;
  for (let i = 0; i < trees.length; i++) {
    if (i === hitIdx) continue;
    const d = Math.hypot(b.x - trees[i].x, b.y - trees[i].y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  if (best === -1) return;
  const t2  = trees[best];
  const ang = Math.atan2(t2.y - b.y, t2.x - b.x);
  const spd = Math.hypot(b.vx, b.vy);
  const bounceDmgPct = b.isShotgunPellet ? 0.20 : 0.50;
  bullets.push({
    x: b.x, y: b.y,
    vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
    r: b.r * 0.82, life: 1.4,
    dmg: Math.max(1, Math.ceil(b.dmg * bounceDmgPct)),
    bounces: b.bounces - 1,
    isBounce: true,
    isShotgunPellet: b.isShotgunPellet || false,
    isBazooka: false,
    pierce: b.pierce || 0,
    piercedTrees: [],
    frozen: false,
    isCrit: Math.random() < computedCritChance(),
  });
}
 
function fireLaserBeam() {
  const laserSize = miniActive ? 3 : giantActive ? 11 : 5;
  const tip = getCanonTip(laserAngle, player.r * 4.2); // bout du canon (scale 2.1 x offset 2.0)
  const b = {
    x: tip.x, y: tip.y,
    vx: Math.cos(laserAngle) * 800, vy: Math.sin(laserAngle) * 800,
    angle: laserAngle,
    tailX: tip.x, tailY: tip.y,
    fullyOut: false,
    r: laserSize, life: 3.0, dmg: baseDamage + 40,
    bounces: 0, pierce: 999, piercedTrees: [],
    isBounce: false, isLaser: true,
    frozen: timeActive
  };
  bullets.push(b);
  laserAmmo -= 1;
  if (laserAmmo <= 0) {
    laserAmmo = 0;
    laserActive = false;
    currentWeapon = preCheatWeapon;
    if (player) player.shootCooldown = 0;
    showWaveAnnounce('⚡ PLUS DE MUNITIONS LASER !');
  }
  updateHUD();
}
 
// =========================================================
//  HITBOX
// =========================================================
// Coefficients de déformation — le boss s'aplatit davantage que les arbres normaux
function getPanikDeformParams(t) {
  return t.isBoss
    ? { squishMult: 0.65, stretchMult: 0.45 }  // boss : déformation plus marquée
    : { squishMult: 0.6,  stretchMult: 0.5  };
}

// Transforme un point (dx, dy) relatif au centre de l'arbre/boss vers
// le repère "non déformé" — l'inverse exact de la transformation appliquée
// au dessin (rotate(angle) -> scale(stretch, squish) -> rotate(-angle)).
function panikDeformInverse(dx, dy, t) {
  if (specialMode !== 'panique' || t.deformAmount <= 0) return { x: dx, y: dy };
  const { squishMult, stretchMult } = getPanikDeformParams(t);
  const squish  = 1 - squishMult * t.deformAmount;
  const stretch = 1 + stretchMult * t.deformAmount;
  const a = t.deformAngle;

  const cosA = Math.cos(-a), sinA = Math.sin(-a);
  const lx = dx * cosA - dy * sinA;
  const ly = dx * sinA + dy * cosA;

  const ux = lx / stretch;
  const uy = ly / squish;

  const cosB = Math.cos(a), sinB = Math.sin(a);
  return {
    x: ux * cosB - uy * sinB,
    y: ux * sinB + uy * cosB
  };
}

function panikDeformedHit(b, t, baseR, offsetX = 0, offsetY = 0) {
  const cx = t.x + offsetX;
  const cy = t.y + offsetY;
  if (specialMode === 'panique' && t.deformAmount > 0) {
    const { squishMult, stretchMult } = getPanikDeformParams(t);
    const squish  = 1 - squishMult * t.deformAmount;
    const stretch = 1 + stretchMult * t.deformAmount;
    const cosA = Math.cos(-t.deformAngle), sinA = Math.sin(-t.deformAngle);
    const dx = b.x - cx, dy = b.y - cy;
    const lx = dx * cosA - dy * sinA;
    const ly = dx * sinA + dy * cosA;
    const erx = baseR * stretch + b.r;
    const ery = baseR * squish  + b.r;
    return (lx * lx) / (erx * erx) + (ly * ly) / (ery * ery) <= 1;
  }
  return Math.hypot(b.x - cx, b.y - cy) < baseR + b.r;
}

function bulletHitsTree(b, t) {
  if (t.isBoss) {
    const bossR = GLOBAL_CONFIG.bossR;
    const local = panikDeformInverse(b.x - t.x, b.y - t.y, t);
    const headHit =
      Math.hypot(local.x, local.y + bossR * 0.75) < (bossR * 0.88 + b.r);
    const trunkHit =
      local.x > -bossR * 0.32 - b.r && local.x < bossR * 0.32 + b.r &&
      local.y > -b.r && local.y < bossR * 1.2 + b.r;
    return headHit || trunkHit;
  }
  if (t.type === 'tank') {
    return panikDeformedHit(b, t, t.r * 1.1, 0, -t.r * 0.3);
  }
  return panikDeformedHit(b, t, t.r, 0, 0);
}
 
// =========================================================
//  UPDATE
// =========================================================
function update(dt) {
  if (gameOver || !gameRunning) return;
  if (userPaused) return;

  if (timeActive) {
    if (godActive) {
      godTimer -= dt;
      if (godTimer <= 0) { godActive = false; }
      player.invTime = 0.1;
    }
    if (player.invTime > 0) player.invTime -= dt;
    if (player.shootCooldown > 0) player.shootCooldown -= dt;

    let dx = 0, dy = 0;
    if (keys['ArrowLeft']  || keys[kb('gauche')])  dx -= 1;
    if (keys['ArrowRight'] || keys[kb('droite')])  dx += 1;
    if (keys['ArrowUp']    || keys[kb('avancer')]) dy -= 1;
    if (keys['ArrowDown']  || keys[kb('reculer')]) dy += 1;
    const len = Math.hypot(dx, dy);
    if (len > 0) { dx /= len; dy /= len; }
    const spd = computedPlayerSpeed();
    player.x = Math.max(player.r, Math.min(W - player.r, player.x + dx * spd * dt));
    player.y = Math.max(player.r, Math.min(H - player.r, player.y + dy * spd * dt));

    if (mouse.down && player.shootCooldown <= 0 && !playerDancing) {
      fireBullets();
      player.shootCooldown = computedShootCooldown();
    }

    for (let ti = trees.length - 1; ti >= 0; ti--) {
      const t = trees[ti];
      if (Math.hypot(t.x - player.x, t.y - player.y) < t.r + player.r) {
        if (t.type === 'kamikaze') {
          kamikazeExplode(t);
          trees.splice(ti, 1);
          updateHUD();
        } else if (!godActive && player.invTime <= 0) {
          const gc = GLOBAL_CONFIG;
          const baseDmg = t.type === 'tank'
            ? (t.dmg || 5)
            : Math.min(gc.normalContactDmgMax, gc.normalContactDmgBase + Math.floor(wave / gc.normalContactDmgWaveDivisor));
          const actual  = t.isBoss ? t.bossDmg : Math.max(1, baseDmg - computedResist());
          damagePlayer(actual);
          if (gameOver) return;
        }
      }
    }

    if (laserActive) {
      laserAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt * 1.7;
      if (p.life <= 0) particles.splice(i, 1);
    }

    updateHUD();
    return;
  }

  for (const b of bullets) {
    if (b.frozen) b.frozen = false;
  }

  tickRootActions(dt);
  updateBearTraps(dt);
  updateBoltPickups(dt);

  // === RELOAD UPDATE ===
  if (reloadState.isReloading && !timeActive) {
    reloadState.timer += dt;
    // Animation bras : balancement en arc (comme un pendule)
    const progress = reloadState.timer / reloadState.duration;
    reloadState.armAngle = Math.sin(progress * Math.PI * 6) * 0.7; // 3 allers-retours
    if (reloadState.timer >= reloadState.duration) {
      finishReload(reloadState.weapon);
      updateHUD();
    }
  }
  updateSniperBurst(dt);

  if (shieldZoneStunned) {
    shieldZoneStunTimer -= dt;
    if (shieldZoneStunTimer <= 0) {
      shieldZoneStunned = false;
      shieldZoneStunTimer = 0;
    }
  }

  if (godActive) {
    godTimer -= dt;
    if (godTimer <= 0) { godActive = false; showWaveAnnounce('✨ MODE DIEU TERMINÉ.'); }
    player.invTime = 0.1;
  }
  if (laserActive) {
    laserCooldown -= dt;
    laserAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  }
  if (craterVisible && craterFadeTimer > 0) { craterFadeTimer -= dt; }
  if (craterVisible && craterFadeTimer <= 0) {
    craterOpacity -= dt * 0.05;
    if (craterOpacity <= 0) { craterOpacity = 0; craterVisible = false; }
  }

  if (playerDancing) {
    playerDanceTimer -= dt;
    playerDanceAngle += dt * 8;
    if (playerDanceTimer <= 0) {
      playerDancing = false;
      playerDanceAngle = 0;
    }
  }
 
  let dx = 0, dy = 0;
  if (keys['ArrowLeft']  || keys[kb('gauche')])  dx -= 1;
  if (keys['ArrowRight'] || keys[kb('droite')])  dx += 1;
  if (keys['ArrowUp']    || keys[kb('avancer')]) dy -= 1;
  if (keys['ArrowDown']  || keys[kb('reculer')]) dy += 1;
  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; }
  const spd = computedPlayerSpeed();
  player.x = Math.max(player.r, Math.min(W - player.r, player.x + dx * spd * dt));
  player.y = Math.max(player.r, Math.min(H - player.r, player.y + dy * spd * dt));
  if (player.invTime      > 0) player.invTime      -= dt;
  if (player.shootCooldown > 0) player.shootCooldown -= dt;
 
  if (mouse.down && player.shootCooldown <= 0 && !playerDancing) {
    fireBullets();
    player.shootCooldown = computedShootCooldown();
  }

  if (currentWeapon === 'minigun' && !mouse.down) {
    minigunSpinAngle += dt * 3; // ralentit doucement en idle
  }
 
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (b.frozen) continue;
 
    // Bazooka trail
    if (b.isBazooka) {
      b.trailPoints.push({ x: b.x, y: b.y, life: 1 });
      if (b.trailPoints.length > 18) b.trailPoints.shift();
    }
 
    b.x += b.vx * dt;
    b.y += b.vy * dt;
 
    if (b.isLaser) {
      const speed = Math.hypot(b.vx, b.vy);
      const traveled = Math.hypot(b.x - b.tailX, b.y - b.tailY);
      if (traveled > 100) {
        b.tailX += Math.cos(b.angle) * speed * dt;
        b.tailY += Math.sin(b.angle) * speed * dt;
      }
    }
    b.life -= dt;
 
    // Bullet expired
    if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
      // Bazooka explodes even if it hits nothing
      if (b.isBazooka) triggerBazookaExplosion(b.x, b.y, b.dmg, b.explosionRadius, b.isCrit);
      bullets.splice(i, 1);
      continue;
    }
 
    // Collision with trees
    for (let j = trees.length - 1; j >= 0; j--) {
      if (j >= trees.length) continue; // sécurité : le tableau a rétréci pendant cette boucle
      const t = trees[j];
      if (!t) continue;
      if (!bulletHitsTree(b, t)) continue;
      if (b.piercedTrees && b.piercedTrees.includes(j)) continue;
      if (t.dying) continue; // déjà en train de se faire électrocuter

      // --- LASER : 1 shot + transperce + électrocution ---
      if (b.isLaser) {
        if (!b.piercedTrees.includes(j)) b.piercedTrees.push(j);
        triggerElectrocution(t);
        continue;
      }

      // --- BAZOOKA: explode on hit ---
      if (b.isBazooka) {
        triggerBazookaExplosion(b.x, b.y, b.dmg, b.explosionRadius, b.isCrit, t);
        bullets.splice(i, 1);
        break;  // trees already handled inside triggerBazookaExplosion
      }
 
      // --- SNIPER: zone splash on hit ---
      if (b.isSniper) {
        // Zone damage to neighbours
        for (let k = trees.length - 1; k >= 0; k--) {
          if (k === j) continue;
          const nt = trees[k];
          if (Math.hypot(nt.x - b.x, nt.y - b.y) <= b.zoneDmgRadius + nt.r) {
            const zoneDmg = Math.ceil(b.dmg * b.zoneDmgPct);
            nt.hp -= zoneDmg;
            spawnParticles(nt.x, nt.y, '#aaddff', 4);
            if (nt.hp <= 0) onTreeKilled(nt, k);
          }
        }
        // Zone flash ring
        sniperZoneFlashes.push({
          x: b.x, y: b.y,
          r: 0, maxR: b.zoneDmgRadius,
          life: 1,
        });
      }
 
      // --- SHOTGUN pellet sparks ---
      if (b.isShotgunPellet) {
        for (let s = 0; s < 5; s++) {
          const sa = Math.atan2(b.vy, b.vx) + (Math.random() - 0.5) * 1.8;
          impactSparks.push({
            x: b.x, y: b.y,
            vx: Math.cos(sa) * (60 + Math.random() * 80),
            vy: Math.sin(sa) * (60 + Math.random() * 80),
            life: 0.3 + Math.random() * 0.3,
            color: '#ffdd44',
            r: 2 + Math.random() * 2,
          });
        }
      }
 
      // --- Standard damage ---
      let dmgDealt;
      if (b.isCrit) {
        dmgDealt = Math.ceil(b.dmg * (1 + computedCritDamage()));
      } else {
        const bossResist = getDiffConfig()?.bossResistance ?? 0;
        dmgDealt = t.isBoss ? Math.ceil(b.dmg * (1 - bossResist)) : b.dmg;
      }
      t.hp -= dmgDealt;
      if (b.isCrit) spawnParticles(b.x, b.y, '#FFD700', 100);
      spawnParticles(b.x, b.y, '#7fff7f', 5);
      doBounce(b, j);
 
      if (b.isBolt && (!b.piercedTrees || b.piercedTrees.length === 0)) {
        t.boltHits = (t.boltHits || 0) + 1;
      }

      if (t.hp <= 0) {
        onTreeKilled(t, j);
        if (b.isShock || b.isLaser) {
          if (!b.piercedTrees.includes(j)) b.piercedTrees.push(j);
          continue;
        }
        if (b.pierce > 0) {
          b.piercedTrees.push(j);
          b.pierce--;
          continue;
        }
        bullets.splice(i, 1);
        break;
      }
      if (b.isLaser || b.isShock) {
        if (!b.piercedTrees.includes(j)) b.piercedTrees.push(j);
        continue;
      }
      if (b.pierce > 0) {
        b.piercedTrees.push(j);
        b.pierce--;
      } else {
        bullets.splice(i, 1);
        break;
      }
    }
  }
 
  // --- Update impact sparks ---
  for (let i = impactSparks.length - 1; i >= 0; i--) {
    const s = impactSparks[i];
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.vx *= 0.85; s.vy *= 0.85;
    s.life -= dt * 2.2;
    if (s.life <= 0) impactSparks.splice(i, 1);
  }
 
  // --- Update sniper zone flashes ---
  for (let i = sniperZoneFlashes.length - 1; i >= 0; i--) {
    const f = sniperZoneFlashes[i];
    f.r += f.maxR * dt * 8;
    f.life -= dt * 5;
    if (f.life <= 0) sniperZoneFlashes.splice(i, 1);
  }
 
  // --- Update bazooka explosions ---
  for (let i = bazookaExplosions.length - 1; i >= 0; i--) {
    const e = bazookaExplosions[i];
    e.radius += e.maxRadius * dt * 6;
    e.life   -= dt * 3.5;
    if (e.life <= 0) bazookaExplosions.splice(i, 1);
  }
 
  // --- Bazooka reload tracker ---
  if (currentWeapon === 'bazooka' && player && player.shootCooldown > 0) {
    const cfg = WEAPON_CONFIGS.bazooka;
    bazookaReloadTimer = cfg.shootCooldownOverride - player.shootCooldown;
  } else if (currentWeapon === 'bazooka') {
    bazookaReloadTimer = WEAPON_CONFIGS.bazooka.shootCooldownOverride;
  }
 
  const shieldRadius   = player.r + 32;
  const shieldHitsBoss = getDiffConfig()?.shieldWorksOnBoss ?? false;
  for (const orb of shieldOrbs) {
    if (!orb.active) continue;
    orb.angle += dt * 3.0;
    const ox = player.x + Math.cos(orb.angle) * shieldRadius;
    const oy = player.y + Math.sin(orb.angle) * shieldRadius;
    for (let j = trees.length - 1; j >= 0; j--) {
      const t = trees[j];
      if (Math.hypot(ox - t.x, oy - t.y) >= 16 + t.r) continue;
      if (!t.isBoss || shieldHitsBoss) {
        const ang = Math.atan2(t.y - player.y, t.x - player.x);
        Object.assign(t, {
          ejecting: true,
          ejectTargetX: t.x + Math.cos(ang) * 220,
          ejectTargetY: t.y + Math.sin(ang) * 220,
          ejectSpeed: 700
        });
        spawnParticles(ox, oy, '#00aaff', 10);
      } else {
        spawnParticles(ox, oy, '#ff4400', 6);
      }
      orb.active = false;
      break;
    }
  }
 
  if (bossActive && specialMode !== 'kamikaze_only') {
    bossRootTimer += dt;
    if (bossRootTimer >= 10 && !bossRootTriggered) {
      bossRootTriggered = true;
      createTripleRootAttack();
      function scheduleNextRootCycle() {
        scheduleRootAction(12.0, () => {
          if (wave % 5 === 0 && gameRunning) {
            createTripleRootAttack();
            scheduleNextRootCycle();
          }
        });
      }
      scheduleNextRootCycle();
    }
    const boss = trees.find(t => t.isBoss);
    if (boss) {
      const diffCfg       = getDiffConfig();
      const spawnInterval = diffCfg ? diffCfg.bossSpawnInterval : 10;
      let spawnLimit = diffCfg ? diffCfg.bossSpawnLimit : null;
      if (specialMode && specialMode !== 'kamikaze_only') {
        spawnLimit = spawnLimit !== null ? Math.min(spawnLimit, 30) : 30;
      }
      const currentCount  = trees.filter(t => !t.isBoss).length;
      if (spawnLimit && currentCount >= spawnLimit) {
        bossSpawnTimer = 0;
      } else {
        bossSpawnTimer += dt;
        if (bossSpawnTimer >= spawnInterval) {
          bossSpawnTimer = 0;
          const gc = GLOBAL_CONFIG;
          let spawnCount = gc.bossSpawnFromBossCount;
          if (spawnLimit) {
            const room = spawnLimit - currentCount;
            spawnCount = Math.max(0, Math.min(gc.bossSpawnFromBossCount, room));
          }
          if (spawnCount > 0) spawnTreesFromBoss(boss, spawnCount);
        }
      }
    }
  }
 
  for (let i = rootAttacks.length - 1; i >= 0; i--) {
    const r = rootAttacks[i];
    r.timer -= dt;
    if (r.state === 'warning') {
      if (r.timer <= 0) { r.state = 'enter'; r.timer = 1.0; r.progress = 0; }
    } else if (r.state === 'enter') {
      r.progress += dt;
      if (r.progress >= 1) { r.progress = 1; r.state = 'active'; r.timer = 4; }
    } else if (r.state === 'active') {
      r.damageTick += dt;
      if (playerInsideRoot(r) && r.damageTick >= 0.2) {
        player.hp    -= 2;
        r.damageTick  = 0;
        if (player.hp <= 0) triggerGameOver();
      }
      if (r.timer <= 0) { r.state = 'leave'; r.timer = 1; r.progress = 1; }
    } else if (r.state === 'leave') {
      r.progress -= dt;
      if (r.progress <= 0) rootAttacks.splice(i, 1);
    }
  }
 
  for (let ti = trees.length - 1; ti >= 0; ti--) {
    const t = trees[ti];
    if (t.dying) {
      t.dyingTimer -= dt;
      if (t.dyingTimer <= 0) {
        if (!t.skipAsh) {
          spawnAshParticles(t.x, t.y);
          spawnAshPile(t.x, t.y, t.r);
        }
        onTreeKilled(t, ti);
      }
      continue;
    }
    if (t.ejecting) {
      const dx2  = t.ejectTargetX - t.x;
      const dy2  = t.ejectTargetY - t.y;
      const dist = Math.hypot(dx2, dy2);
      if (dist < 6) { t.ejecting = false; }
      else {
        const step = Math.min(t.ejectSpeed * dt, dist);
        t.x += (dx2 / dist) * step;
        t.y += (dy2 / dist) * step;
      }
      t.wobble += dt * 2.2;
      continue;
    }
    t.wobble += dt * 2.2;

    if (t.rootedTimer > 0) {
      t.rootedTimer -= dt;
      t.wobble += dt * 2.2;
      continue;
    }
    
    if (specialMode === 'disco') {        
      t.discoSwayTimer += dt * 6;
      t.discoSpinTimer -= dt;
      if (t.discoSpinTimer <= 0 && !t.discoSpinning) {
        t.discoSpinning = true;
        t.discoSpinProgress = 0;
        t.discoSpinTimer = 3;
      }
      if (t.discoSpinning) {
        t.discoSpinProgress += dt * 10;
        if (t.discoSpinProgress >= Math.PI * 2) {
          t.discoSpinProgress = 0;
          t.discoSpinning = false;
        }
      }
    }

    if (t.type === 'dancer') {
      const dc = SPECIAL_MODE_CONFIGS.disco.dancer;
      const distToPlayer = Math.hypot(player.x - t.x, player.y - t.y);
      const inZone = distToPlayer < dc.slowZoneRadius;
      if (inZone && !playerDancing) {
        playerDancing    = true;
        playerDanceTimer = PLAYER_DANCE_DURATION;
      }
      if (inZone && playerDancing) {
        playerDanceTimer = PLAYER_DANCE_DURATION;
      }
    }

    if (specialMode === 'panique') {
      const pp = getPanicParams();
      const isKamikaze = t.type === 'kamikaze';
      const isBoss     = t.isBoss;

      if (t.panikDodgeCooldown === undefined) t.panikDodgeCooldown = 0;

      if (t.deformTimer > 0) {
        t.deformTimer -= dt;
        if (t.deformTimer <= 0) { t.deformTimer = 0; t.deformAmount = 0; }
      }
      if (t.panikDodgeCooldown > 0) t.panikDodgeCooldown -= dt;
      if (t.panikDodging) {
        t.panikDodgeTimer -= dt;
        if (t.panikDodgeTimer <= 0) {
          t.panikDodging       = false;
          t.panikDodgeCooldown = pp.dodgeCooldown;
        }
      }

      if (!t.panikDodging && t.panikDodgeCooldown <= 0 && !isKamikaze) {
        const threats = panikThreatsAt(t.x, t.y, t.r, pp.anticipation);
        if (threats.length > 0) {
          const dodge = panikChooseDodge(t);
          if (dodge) {
            t.panikDodging      = true;
            t.panikDodgeTimer   = pp.dodgeDuration;
            t.panikDodgeVx      = dodge.vx;
            t.panikDodgeVy      = dodge.vy;
            t.panikDodgeDist    = dodge.dist;
            t.panikRecoverDx    = dodge.vx;
            t.panikRecoverDy    = dodge.vy;
            t.panikRecoverTimer = pp.recoverTime;
            if (t.lastSafeRatio < 0.4) panikTriggerDeform(t, threats);
            else t.deformAmount = 0;
          }
        }
      }

      if ((isKamikaze || isBoss) && t.deformTimer <= 0) {
        const threats = panikThreatsAt(t.x, t.y, t.r, pp.anticipation * 0.8);
        if (threats.length > 0) panikTriggerDeform(t, threats);
      }

      if (isKamikaze) {
        const ang = Math.atan2(player.y - t.y, player.x - t.x);
        t.x += Math.cos(ang) * t.speed * dt;
        t.y += Math.sin(ang) * t.speed * dt;

      } else if (t.panikDodging) {
          const dodgeSpeed = (t.panikDodgeDist || 60) / pp.dodgeDuration;
          const margin     = t.r + 5;
          t.x = Math.max(margin, Math.min(W - margin, t.x + t.panikDodgeVx * dodgeSpeed * dt));
          t.y = Math.max(margin, Math.min(H - margin, t.y + t.panikDodgeVy * dodgeSpeed * dt));
          t.panikFleeTarget   = null;
          t.panikWanderTarget = null;

      } else {
        const distToPlayer = Math.hypot(player.x - t.x, player.y - t.y);

        let recoverX = 0, recoverY = 0;
        if (t.panikRecoverTimer > 0) {
          t.panikRecoverTimer -= dt;
          const fade = Math.max(0, t.panikRecoverTimer / pp.recoverTime);
          recoverX = (t.panikRecoverDx || 0) * fade;
          recoverY = (t.panikRecoverDy || 0) * fade;
        }

        if (distToPlayer < PANIQUE_SAFE_DIST) {
          t.panikWanderTarget = null;
          t.panikFleeTarget   = null;
          const fd = panikFleeDirection(t);
          const margin = t.r + 4;
          const fleeSpeed = panikEffectiveFleeSpeed(t, distToPlayer);
          let fx = fd.x + recoverX * 1.4;
          let fy = fd.y + recoverY * 1.4;
          const flen = Math.hypot(fx, fy) || 1;
          fx /= flen; fy /= flen;
          t.x = Math.max(margin, Math.min(W - margin, t.x + fx * fleeSpeed * dt));
          t.y = Math.max(margin, Math.min(H - margin, t.y + fy * fleeSpeed * dt));
        } else {
        t.panikFleeTarget = null;
        if (!t.panikWanderTarget ||
            Math.hypot(t.panikWanderTarget.tx - t.x, t.panikWanderTarget.ty - t.y) < 20) {
          t.panikWanderTarget = panikFindWanderTarget(t);
        }
        const wt  = t.panikWanderTarget;
        const ang = Math.atan2(wt.ty - t.y, wt.tx - t.x);
        let wx = Math.cos(ang), wy = Math.sin(ang);

        const { rx, ry } = panikWallRepulsion(t);
        const { rx: drx, ry: dry } = panikDangerRepulsion(t);

        let fx = wx + rx * 1.5 + drx + recoverX * 1.2;
        let fy = wy + ry * 1.5 + dry + recoverY * 1.2;
        const flen = Math.hypot(fx, fy) || 1;
        fx /= flen; fy /= flen;

        const margin2 = t.r + 4;
        t.x = Math.max(margin2, Math.min(W - margin2, t.x + fx * t.speed * PANIQUE_WANDER_SPEED_MULT * dt));
        t.y = Math.max(margin2, Math.min(H - margin2, t.y + fy * t.speed * PANIQUE_WANDER_SPEED_MULT * dt));
      }
      }

    } else {
        const ang = Math.atan2(player.y - t.y, player.x - t.x);
        t.x += Math.cos(ang) * t.speed * dt;
        t.y += Math.sin(ang) * t.speed * dt;
      }

      if (t.type === 'kamikaze' && activeBonus.includes('shield') &&
          Math.hypot(t.x - player.x, t.y - player.y) < SHIELD_KAMIKAZE_RADIUS + t.r) {
        if (!shieldZoneStunned) {
          shieldZoneStunned = true;
          shieldZoneStunTimer = SHIELD_ZONE_STUN_DURATION;
          kamikazeExplode(t);
          trees.splice(ti, 1);
          updateHUD();
          continue;
        }
      }

    if (Math.hypot(t.x - player.x, t.y - player.y) < t.r + player.r) {
      if (t.type === 'kamikaze') {
        kamikazeExplode(t);
        trees.splice(ti, 1);
        updateHUD();
      } else if (!godActive && player.invTime <= 0) {
        const gc = GLOBAL_CONFIG;
        const baseDmg = t.type === 'tank'
          ? (t.dmg || 5)
          : Math.min(gc.normalContactDmgMax, gc.normalContactDmgBase + Math.floor(wave / gc.normalContactDmgWaveDivisor));
        const actual  = t.isBoss ? t.bossDmg : Math.max(1, baseDmg - computedResist());
        damagePlayer(actual);
        if (gameOver) return;
      }
    }
  }
 
  if (trees.length === 0 && !waveCleared) {
    if (bossSubWaveInProgress && bossSubWave < 3) {
      bossSubWave++;
      bossSubWaveMax++;
      const bossIndex = Math.floor(wave / 10);
      showWaveAnnounce('💥 VAGUE BOSS ' + bossIndex + ' — ' + bossSubWave + '/3');
      spawnKamikazeGroup(bossSubWaveMax);
      return;
    }
    bossSubWaveInProgress = false;
    bossSubWave           = 0;
    waveCleared           = true;
    gameRunning           = false;
    gamePaused = true; 
    for (const r of rootAttacks) {
      if (['warning', 'enter', 'active'].includes(r.state)) {
        r.state = 'leave'; r.timer = 1; r.progress = 1;
      }
    }
    setTimeout(() => showBonusScreen(), 700);
  }
 
  for (let i = explosionEffects.length - 1; i >= 0; i--) {
    const e = explosionEffects[i];
    if (e.delay > 0) { e.delay -= dt; continue; }
    e.radius += 400 * dt;
    e.life   -= dt * 2.5;
    if (e.life <= 0) explosionEffects.splice(i, 1);
  }

  for (let i = ashPiles.length - 1; i >= 0; i--) {
    const a = ashPiles[i];
    a.life -= dt;
    a.age  += dt;
    if (a.life <= 0) ashPiles.splice(i, 1);
  }
 
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x  += p.vx * dt; p.y  += p.vy * dt;
    p.vx *= 0.87;      p.vy *= 0.87;
    p.life -= dt * 1.7;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (specialMode === 'panique') {
    for (let i = 0; i < trees.length; i++) {
      const a = trees[i];
      for (let j = i + 1; j < trees.length; j++) {
        const b = trees[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minDist = a.r + b.r;
        if (dist < minDist) {
          const push = (minDist - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          const marginA = a.r + 4;
          const marginB = b.r + 4;
          a.x = Math.max(marginA, Math.min(W - marginA, a.x - nx * push));
          a.y = Math.max(marginA, Math.min(H - marginA, a.y - ny * push));
          b.x = Math.max(marginB, Math.min(W - marginB, b.x + nx * push));
          b.y = Math.max(marginB, Math.min(H - marginB, b.y + ny * push));
        }
      }
    }
  }
 
  updateHUD();
}

function triggerElectrocution(t) {
  t.dying = true;
  t.dyingDuration = 0.6;
  t.dyingTimer = 0.6;
  spawnParticles(t.x, t.y, '#9fe8ff', 20);
  spawnParticles(t.x, t.y, '#ffffff', 10);
}

function spawnAshParticles(x, y, n = 25) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 20 + Math.random() * 40;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 25,
      life: 1,
      color: Math.random() < 0.5 ? '#4a4a4a' : '#2a2a2a',
      r: 2 + Math.random() * 3
    });
  }
}

function spawnAshPile(x, y, enemyR = 24) {
  // Taille fixe pour tous les ennemis : celle des kamikazes, un peu plus grande
  // (kamikazeTreeR * 1.4 ≈ 19.6, on monte un peu au-dessus)
  const r = GLOBAL_CONFIG.kamikazeTreeR * 1.4 * 1.25; // ≈ 24.5

  const grains = [];
  const grainCount = 65;

  // Sommets du triangle (pointe en haut, base en bas), relatifs au centre du tas
  const apexX = 0,          apexY = -r * 0.95;
  const baseLeftX  = -r * 0.9, baseY = r * 0.35;
  const baseRightX =  r * 0.9;

  for (let i = 0; i < grainCount; i++) {
    // Échantillonnage uniforme d'un point à l'intérieur du triangle
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const tx = apexX + u * (baseLeftX - apexX)  + v * (baseRightX - apexX);
    const ty = apexY + u * (baseY - apexY)      + v * (baseY - apexY);

    grains.push({
      tx, ty,
      sx: tx + (Math.random() - 0.5) * r * 1.1,
      sy: ty - r * (1.3 + Math.random() * 1.4), // point de chute, au-dessus
      delay: Math.random() * 0.35,
      dur: 0.22 + Math.random() * 0.18,
      size: 2.4 + Math.random() * 2.8,
      shade: Math.random() < 0.5 ? '#6a6a6a' : '#4a4a4a',
    });
  }
  ashPiles.push({ x, y, r, life: 5, maxLife: 5, age: 0, grains, fallTime: 0.55 });
}

function drawAshPiles() {
  for (const a of ashPiles) {
    const fadeAlpha = a.life < 1 ? Math.max(0, a.life) : 1;
    if (fadeAlpha <= 0) continue;

    ctx.save();

    // Ombre au sol (ancrage visuel)
    

    ctx.fillStyle = '#5a5a5a';
    ctx.beginPath();
    ctx.ellipse(a.x, a.y + a.r * 0.25, a.r * 1.0, a.r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#404040';
    ctx.beginPath();
    ctx.ellipse(a.x - a.r * 0.4, a.y + a.r * 0.17, a.r * 0.46, a.r * 0.21, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(a.x + a.r * 0.46, a.y + a.r * 0.21, a.r * 0.38, a.r * 0.19, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,150,150,0.55)';
    ctx.beginPath();
    ctx.ellipse(a.x, a.y + a.r * 0.13, a.r * 0.67, a.r * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grains qui tombent et s'accumulent
    for (const g of a.grains) {
      const t = Math.max(0, Math.min(1, (a.age - g.delay) / g.dur));
      if (t <= 0) continue;
      const ease = 1 - Math.pow(1 - t, 3);
      const gx = a.x + g.sx + (g.tx - g.sx) * ease;
      const gy = a.y + g.sy + (g.ty - g.sy) * ease;
      ctx.globalAlpha = Math.min(1, t * 4) * fadeAlpha;
      ctx.fillStyle = g.shade;
      ctx.beginPath();
      ctx.arc(gx, gy, g.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Yeux sur le tas, une fois les grains posés
    const eyeAlpha = Math.max(0, Math.min(1, (a.age - a.fallTime) / 0.3)) * fadeAlpha;
    if (eyeAlpha > 0) {
      ctx.globalAlpha = eyeAlpha;
      ctx.strokeStyle = '#9fb0b8';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      const eyeY = a.y - a.r * 0.10;
      const eyeSpread = a.r * 0.32;
      const eyeSize = Math.max(2.5, a.r * 0.11);
      for (const side of [-1, 1]) {
        const ex = a.x + side * eyeSpread;
        ctx.beginPath();
        ctx.moveTo(ex - eyeSize, eyeY - eyeSize);
        ctx.lineTo(ex + eyeSize, eyeY + eyeSize);
        ctx.moveTo(ex + eyeSize, eyeY - eyeSize);
        ctx.lineTo(ex - eyeSize, eyeY + eyeSize);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function drawBearTraps() {
  const cfg = WEAPON_CONFIGS.trap;
  for (const trap of bearTraps) {
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.state === 'active' || trap.state === 'fading') {
      // NOUVEAU : alpha global qui diminue pendant le fondu
      const fadeAlpha = trap.state === 'fading'
        ? Math.max(0, trap.fadeTimer / cfg.fadeDuration)
        : 1;
      ctx.globalAlpha = fadeAlpha;

      ctx.strokeStyle = '#888'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, cfg.triggerRadius, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,80,0,0.15)';
      ctx.beginPath(); ctx.arc(0, 0, cfg.explosionRadius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#aaa'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * cfg.triggerRadius * 0.6, Math.sin(a) * cfg.triggerRadius * 0.6);
        ctx.lineTo(Math.cos(a) * cfg.triggerRadius * 1.1, Math.sin(a) * cfg.triggerRadius * 1.1);
        ctx.stroke();
      }
      // Pour l'état 'active', on garde le clignotement de vie existant, combiné au fadeAlpha
      const lifeAlpha = trap.state === 'active'
        ? Math.max(0.3, trap.life / cfg.lifetime)
        : 1;
      ctx.globalAlpha = fadeAlpha * lifeAlpha;
      ctx.fillStyle = '#666';
      ctx.beginPath(); ctx.arc(0, 0, cfg.triggerRadius * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;

    } else if (trap.state === 'closing') {
      const progress = 1 - (trap.closeTimer / cfg.closeDuration);
      ctx.strokeStyle = '#ccc'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const closeAmt = cfg.triggerRadius * 1.1 * (1 - progress) + cfg.triggerRadius * 0.6 * progress;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * cfg.triggerRadius * 0.6, Math.sin(a) * cfg.triggerRadius * 0.6);
        ctx.lineTo(Math.cos(a) * closeAmt, Math.sin(a) * closeAmt);
        ctx.stroke();
      }
      ctx.fillStyle = '#555';
      ctx.beginPath(); ctx.arc(0, 0, cfg.triggerRadius * 0.55 * progress, 0, Math.PI * 2); ctx.fill();

    } else if (trap.state === 'closed') {
      const blink = Math.floor(trap.explodeTimer * 12) % 2 === 0;
      ctx.fillStyle = blink ? '#ff3300' : '#555';
      ctx.beginPath(); ctx.arc(0, 0, cfg.triggerRadius * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#999'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, cfg.triggerRadius * 0.6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}



function drawElectrocutionDeath(t) {
  const progress = 1 - (t.dyingTimer / t.dyingDuration);
  const { x, y, r } = t;
  ctx.save();
  ctx.translate(x, y);

  const scale = Math.max(0, 1 - progress * 0.7);
  ctx.globalAlpha = Math.max(0, 1 - progress);
  const shade = Math.round(60 + 40 * progress);
  ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
  ctx.beginPath();
  ctx.arc(0, 0, r * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const arcT = Date.now() * 0.02;
  ctx.strokeStyle = '#9fe8ff';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.8 * (1 - progress * 0.5);
  for (let i = 0; i < 6; i++) {
    const a = arcT + i * (Math.PI * 2 / 6);
    const jitter = Math.sin(arcT * 3 + i * 5) * r * 0.4;
    const x1 = Math.cos(a) * r * 0.3;
    const y1 = Math.sin(a) * r * 0.3;
    const x2 = Math.cos(a) * (r * 0.9 + jitter);
    const y2 = Math.sin(a) * (r * 0.9 + jitter);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (progress > 0.5) {
    ctx.fillStyle = `rgba(80,80,80,${(progress - 0.5) * 2})`;
    for (let i = 0; i < 8; i++) {
      const ax = (Math.random() - 0.5) * r;
      const ay = r * 0.6 - (progress - 0.5) * r * 1.5 + (Math.random() - 0.5) * r * 0.3;
      ctx.beginPath();
      ctx.arc(ax, ay, 2 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
 
function onTreeKilled(t, idx) {
  if (trees[idx] !== t) {
    idx = trees.indexOf(t);
    if (idx === -1) return; // déjà supprimé ailleurs, rien à faire
  }
  dropBoltPickupsFor(t);
  addMoneyForKill(t);
  if (t.isBoss) {
    spawnParticles(t.x, t.y, '#ff4444', 30);
    spawnParticles(t.x, t.y, '#ffaa00', 20);
    const bCfg = getDiffConfig()?.boss;
    const mult = bCfg ? bCfg.pointsMult : 2;
    score += Math.round(t.maxHp * mult);
    bossActive     = false;
    bossSpawnTimer = 0;
    spawnTreesFromBoss(t, GLOBAL_CONFIG.bossSpawnFromBossCount);
  } else {
    const defaultPts = { kamikaze: 10, tank: 20, normal: 5 };
    const pts = t.basePoints ?? defaultPts[t.type] ?? 5;
    score += Math.round(pts * wave * computedBonusPts());
    if (t.type === 'kamikaze') {
      kamikazeExplode(t);
      spawnParticles(t.x, t.y, '#ff6600', 30);
      spawnParticles(t.x, t.y, '#ffcc00', 20);
      spawnParticles(t.x, t.y, '#ff2200', 15);
    } else {
      spawnParticles(t.x, t.y, '#4a8a3a', 14);
    }
  }
  trees.splice(idx, 1);
  updateHUD();
}
 
// =========================================================
//  GAME OVER
// =========================================================
function triggerGameOver() {
  gameOver    = true;
  gameRunning = false;
  gamePaused = false;
  timeActive = false;
  discoFloorVisible = false;
  rootActionQueue = [];

  playerDancing = false;
  playerDanceTimer = 0;
  playerDanceAngle = 0;

  document.getElementById('pause-btn').style.display = 'none'; 

  updateBestScoreIfNeeded();
  setBestScoreVisible(false);

  hideMoneyHUD = true; 

  const musique = document.getElementById('musique');
  musique.pause();
  musique.currentTime = 0;
  const ov = document.getElementById('overlay');
  const h1 = ov.querySelector('h1');
  h1.textContent      = 'GAME OVER';
  h1.style.color      = '#ff4444';
  h1.style.textShadow = '0 0 20px #f00,0 0 40px #a00';
  ov.querySelector('.subtitle').textContent = 'LES ARBRES ONT GAGNÉ';
  const gs = document.getElementById('gameover-score');
  gs.style.display = 'block';
  if (specialMode) {
    const sm = SPECIAL_MODES.find(m => m.id === specialMode);
    gs.textContent = 'SCORE : ' + score + ' · MODE : ' + (sm ? sm.name : specialMode) + ' · VAGUE ' + wave + ' · ARGENT GAGNÉ : ' + sessionMoney + ' $';
  } else {
    const diffLabels = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile', impossible: 'Impossible' };
    gs.textContent = 'SCORE : ' + score + ' · ' + diffLabels[difficulty] + ' · VAGUE ' + wave + ' · ARGENT GAGNÉ : ' + sessionMoney + ' $';
  }
  document.getElementById('pre-game-menu').style.display = 'none';
  document.getElementById('start-btn').style.display     = 'block';
  document.getElementById('start-btn').textContent       = 'REJOUER';
  ov.style.display = 'flex';
}
 
// =========================================================
//  BONUS PICK SCREEN
// =========================================================
function getAvailableBonusChoices() {
  const pool = BONUS_DEFS
    .filter(def => !(def.id === 'extralife' && extraLives >= 2))
    .sort(() => Math.random() - 0.5);
  return pool.slice(0, 3);
}
 
function showBonusScreen() {
  const screen = document.getElementById('bonus-screen');
  const cards  = document.getElementById('bonus-cards');
  cards.innerHTML = '';
  const choices = getAvailableBonusChoices();
  if (choices.length === 0) { startNextWave(); return; }
  choices.forEach((def, idx) => {
    const curLv    = getBonusLevel(def.id);
    const nextLv   = curLv + 1;
    const isMax    = def.permanent && curLv >= def.maxLv;
    const levelInfo = def.maxLv > 1
      ? (isMax ? 'NIVEAU MAX' : `Niveau ${nextLv} / ${def.maxLv}`)
      : '';
    
    let descText;
    if (def.id === 'shield' && specialMode === 'kamikaze_only') {
      descText = isMax
        ? (def.levels[def.maxLv - 1].descKamikazeOnly || def.levels[def.maxLv - 1].desc)
        : (def.levels[nextLv - 1]?.descKamikazeOnly || def.levels[nextLv - 1]?.desc || '');
    } else {
      descText = isMax
        ? def.levels[def.maxLv - 1].desc
        : (def.levels[nextLv - 1]?.desc || '');
    }

    let finalDesc = descText;
    if (def.id === 'shield' && getDiffConfig()?.shieldWorksOnBoss) {
      finalDesc += ' <span style="color:#ffaa00">(Fonctionne sur les boss en mode Facile !)</span>';
    }
    const card = document.createElement('div');
    card.className = 'bonus-card';
    card.style.animationDelay = (idx * 0.1) + 's';
    card.innerHTML = `
      <div class="bc-icon">${def.icon}</div>
      <div class="bc-title">${def.name}</div>
      ${levelInfo ? `<div class="bc-level">${levelInfo}</div>` : ''}
      <div class="bc-desc">${finalDesc}</div>
      ${isMax ? '<div class="bc-max">Level MAX<br><span style="font-size:11px;color:#ff8888;">Aucun effet supplémentaire</span></div>' : ''}
    `;
    card.addEventListener('click', () => {
      screen.style.display = 'none';
      applyBonus(def.id);
      afterBonusPicked();
    });
    cards.appendChild(card);
  });
  screen.style.display = 'flex';
}
 
// =========================================================
//  APPLY BONUS
// =========================================================
function applyBonus(id) {
  const def = getBonusDef(id);
  if (id === 'heal')      { player.hp = player.maxHp; updateHUD(); return; }
  if (id === 'extralife') { if (extraLives < 2) extraLives++; updateHUD(); return; }
  const newLv = Math.min(getBonusLevel(id) + 1, def.maxLv);
  unlockedBonuses[id] = newLv;
  if (def.permanent && !activeBonus.includes(id)) activeBonus.push(id);
  updateHUD();
}
 
// =========================================================
//  AFTER BONUS PICKED
// =========================================================
function afterBonusPicked() {
  if (activeBonus.length > 3)      showManageScreen(() => startNextWave());
  else if (activeBonus.length > 0) showChangeScreen();
  else                             startNextWave();
}
 
// =========================================================
//  CHANGE SCREEN
// =========================================================
function showChangeScreen() {
  const cs = document.getElementById('change-screen');
  if (activeBonus.length === 0) { startNextWave(); return; }
  document.getElementById('cs-active-list').innerHTML = activeBonus.map(id => {
    const d  = getBonusDef(id);
    const lv = getBonusLevel(id);
    return `${d.icon} <b>${d.name}</b>${d.maxLv > 1 ? ' Lv' + lv : ''}`;
  }).join('<br>');
  cs.style.display = 'flex';
}
 
document.getElementById('change-yes').addEventListener('click', () => {
  document.getElementById('change-screen').style.display = 'none';
  showManageScreen(() => startNextWave());
});
document.getElementById('change-no').addEventListener('click', () => {
  document.getElementById('change-screen').style.display = 'none';
  recomputeMaxHp(true);
  startNextWave();
});
 
// =========================================================
//  MANAGE SCREEN
// =========================================================
let manageCallback = null;
 
function showManageScreen(cb) {
  manageCallback = cb;
  const screen  = document.getElementById('manage-screen');
  const list    = document.getElementById('manage-bonus-list');
  const confirm = document.getElementById('manage-confirm');
  const countEl = document.getElementById('manage-count');
  list.innerHTML = '';
  const owned = Object.keys(unlockedBonuses).filter(id => getBonusDef(id)?.permanent);
  if (owned.length === 0) { if (cb) cb(); return; }
  const maxSelect = Math.min(3, owned.length);
  let checked = new Set(activeBonus.filter(id => owned.includes(id)));
  if (checked.size > 3) checked = new Set([...checked].slice(0, 3));
 
  function updateConfirm() {
    const n = checked.size;
    countEl.textContent = `${n} / ${maxSelect} sélectionnés`;
    confirm.textContent = `✔ CONFIRMER (${n}/${maxSelect})`;
    confirm.disabled    = (n !== maxSelect);
  }
 
  owned.forEach(id => {
    const def = getBonusDef(id);
    const lv  = getBonusLevel(id);
    const row = document.createElement('div');
    row.className = 'manage-row' + (checked.has(id) ? ' checked' : '');
    const cb2   = document.createElement('input');
    cb2.type    = 'checkbox';
    cb2.checked = checked.has(id);
    const info  = document.createElement('div');
    info.className = 'mr-info';
    
    let rowDesc = def.levels[lv - 1]?.desc || '';
    if (id === 'shield' && specialMode === 'kamikaze_only') {
      rowDesc = def.levels[lv - 1]?.descKamikazeOnly || rowDesc;
    }
    info.innerHTML = `
      <div class="mr-name">${def.icon} ${def.name}</div>
      <div class="mr-level">Niveau ${lv} / ${def.maxLv}</div>
      <div class="mr-desc">${rowDesc}</div>
    `;
    row.appendChild(cb2);
    row.appendChild(info);
    row.addEventListener('click', () => {
      if (cb2.checked) { checked.delete(id); cb2.checked = false; row.classList.remove('checked'); }
      else if (checked.size < maxSelect) { checked.add(id); cb2.checked = true; row.classList.add('checked'); }
      updateConfirm();
    });
    list.appendChild(row);
  });
  updateConfirm();
 
  confirm.onclick = () => {
    activeBonus = [...checked];
    recomputeMaxHp(true);
    screen.style.display = 'none';
    updateHUD();
    if (manageCallback) manageCallback();
  };
 
  screen.style.display = 'flex';
}
 
// =========================================================
//  NEXT WAVE
// =========================================================
function startNextWave() {
  wave++;
  waveCleared = false;
  spawnWave(wave);
  gameRunning = true;
  gamePaused = false;
}
 
// =========================================================
//  DRAW — UTILITAIRES
// =========================================================
function drawEyes(ctx, positions, r, outerColor, innerColor, glintColor) {
  for (const [ex, ey, outerR, innerR, glintR, glintOX, glintOY] of positions) {
    ctx.fillStyle = outerColor;
    ctx.beginPath(); ctx.arc(ex, ey, outerR * r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = innerColor;
    ctx.beginPath(); ctx.arc(ex, ey, innerR * r, 0, Math.PI * 2); ctx.fill();
    if (glintColor) {
      ctx.fillStyle = glintColor;
      ctx.beginPath(); ctx.arc(ex + glintOX * r, ey + glintOY * r, glintR * r, 0, Math.PI * 2); ctx.fill();
    }
  }
}
 
function drawHealthBar(ctx, hp, maxHp, x, y, width, height) {
  if (hp >= maxHp) return;
  const hpPct = hp / maxHp;
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = `hsl(${hpPct * 120},80%,50%)`;
  ctx.fillRect(x, y, width * hpPct, height);
}
 
function drawHpText(ctx, hp, maxHp, fontSize, yOffset) {
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${fontSize}px Courier New`;
  ctx.textAlign = 'center';
  ctx.fillText(`${hp}/${maxHp}`, 0, yOffset);
  ctx.textAlign = 'left';
}

function applyPanikDeform(t) {
  if (specialMode === 'panique' && t.deformAmount > 0) {
    const { squishMult, stretchMult } = getPanikDeformParams(t);
    const squish  = 1 - squishMult * t.deformAmount;
    const stretch = 1 + stretchMult * t.deformAmount;
    ctx.rotate(t.deformAngle);
    ctx.scale(stretch, squish);
    ctx.rotate(-t.deformAngle);
  }
}
 
// =========================================================
//  DRAW — BACKGROUND
// =========================================================
function drawBackground() {
  if (specialMode === 'disco') {
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, W, H);
    return;
  }

  if (specialMode === 'panique') {
    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(90,0,0,0.10)';
    ctx.lineWidth = 1;
    const grid = 60;
    for (let x = 0; x < W; x += grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    return;
  }
 
  ctx.fillStyle = '#080d08';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,70,0,0.10)';
  ctx.lineWidth = 1;
  const grid = 60;
  for (let x = 0; x < W; x += grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
 
  if (craterVisible && craterOpacity > 0) {
    const cx = W / 2, cy = H / 2;
    const cr = Math.min(W, H) * 0.22;
    const g  = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
    g.addColorStop(0,   `rgba(10,5,0,${craterOpacity})`);
    g.addColorStop(0.4, `rgba(30,15,5,${craterOpacity * 0.85})`);
    g.addColorStop(0.7, `rgba(50,30,10,${craterOpacity * 0.6})`);
    g.addColorStop(1,   `rgba(8,13,8,0)`);
    ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, cr * 0.95, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(80,40,10,${craterOpacity * 0.5})`;
    ctx.lineWidth   = cr * 0.08;
    ctx.stroke();
  }
}

function drawTimeFreezeOverlay() {
  if (!timeActive) return;
  const gradient = ctx.createRadialGradient(W/2, H/2, H * 0.3, W/2, H/2, H * 0.85);
  gradient.addColorStop(0, 'rgba(0,180,255,0)');
  gradient.addColorStop(1, 'rgba(0,80,180,0.22)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(0,120,220,0.06)';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.fillStyle = 'rgba(100,220,255,0.85)';
  ctx.font = 'bold 22px Courier New';
  ctx.textAlign = 'center';
  ctx.shadowColor = '#00ccff';
  ctx.shadowBlur = 18;
  ctx.fillText('⏸ TEMPS ARRÊTÉ', W / 2, 55);
  ctx.shadowBlur = 0;
  ctx.restore();
}
 
// =========================================================
//  DRAW — TREES
// =========================================================
function drawStunStars(t) {
  const { x, y, r } = t;
  const starCount = 3;
  const orbitR = r * 0.9 + 10;
  const headY = y - r * 1.1; // au-dessus de la tête/tronc
  const now = Date.now() * 0.004;

  ctx.save();
  for (let i = 0; i < starCount; i++) {
    const angle = now + (i / starCount) * Math.PI * 2;
    const sx = x + Math.cos(angle) * orbitR;
    const sy = headY + Math.sin(angle) * orbitR * 0.35; // orbite aplatie
    const scale = 0.6 + 0.4 * Math.sin(angle * 2 + now);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffdd44';
    ctx.strokeStyle = '#aa7700';
    ctx.lineWidth = 1;
    ctx.shadowColor = '#ffcc00';
    ctx.shadowBlur = 6;

    ctx.beginPath();
    const spikes = 5;
    const outerR = 6;
    const innerR = 2.5;
    for (let s = 0; s < spikes * 2; s++) {
      const rad = s % 2 === 0 ? outerR : innerR;
      const a = (Math.PI / spikes) * s - Math.PI / 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawTree(t) {
  if (t.type === 'dancer') { drawDancer(t); return; }
  if (t.isBoss)              { drawBoss(t);     return; }
  if (t.type === 'kamikaze') { drawKamikaze(t); return; }
  if (t.type === 'tank')     { drawTank(t);     return; }
 
  const { x, y, r, wobble: w, hp, maxHp } = t;
  
  const discoSway = (specialMode === 'disco' && !timeActive) ? Math.sin(t.discoSwayTimer) * 8 : 0;

  const _panikFleeing = specialMode === 'panique' &&
    !t.isBoss && t.type !== 'kamikaze' &&
    !t.panikDodging &&
    Math.hypot(player.x - t.x, player.y - t.y) < PANIQUE_SAFE_DIST;
  const panikShake = (_panikFleeing && !timeActive) ? Math.sin(t.wobble * 10) * 1.0 : 0;

  ctx.save(); ctx.translate(x + discoSway + panikShake, y);
  applyPanikDeform(t);
  if (specialMode === 'disco' && !timeActive) {
    const spinAngle = t.discoSpinning ? t.discoSpinProgress : 0;
    ctx.rotate(Math.sin(t.discoSwayTimer) * 0.30 + spinAngle);
  }
  if (_panikFleeing && !timeActive) {
    const fearFactor = Math.max(0, 1 - Math.hypot(player.x - t.x, player.y - t.y) / PANIQUE_FLEE_RADIUS);
    ctx.rotate(Math.sin(t.wobble * 10) * 0.08 * fearFactor);
  }
 
  const tw = r * 0.28;
  ctx.fillStyle = '#5a3a1a';
  ctx.beginPath(); ctx.roundRect(-tw, 0, tw * 2, r * 1.1, 3); ctx.fill();
 
  const hpPct     = hp / maxHp;
  const green     = `hsl(${100 + hpPct * 20},${40 + hpPct * 40}%,${18 + hpPct * 16}%)`;
  const darkGreen = `hsl(${110 + hpPct * 10},50%,12%)`;
  for (let layer = 2; layer >= 0; layer--) {
    const ly = -r * (0.4 + layer * 0.45);
    const lx = Math.sin(w + layer) * r * 0.12;
    const lr = r * (1 - layer * 0.22);
    ctx.fillStyle = layer === 0 ? darkGreen : green;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx - lr, ly + lr * 1.2);
    ctx.lineTo(lx + lr, ly + lr * 1.2);
    ctx.closePath(); ctx.fill();
  }
 
  const eyeY = -r * 0.62;
  if (specialMode === 'panique') {
    const distToPlayer = Math.hypot(player.x - t.x, player.y - t.y);
    const fearFactor = Math.max(0, 1 - distToPlayer / (PANIQUE_FLEE_RADIUS * 1.5));
    const eyeScaleW = 0.13 + fearFactor * 0.07;
    const eyeScaleI = 0.07 + fearFactor * 0.04;
    drawEyes(ctx,
      [[-r * 0.28, eyeY, eyeScaleW, eyeScaleI, null, 0, 0],
       [ r * 0.28, eyeY, eyeScaleW, eyeScaleI, null, 0, 0]],
      r, '#ffffff', '#111111', null
    );
    const lookAngle = Math.atan2(t.y - player.y, t.x - player.x);
    for (const ex of [-r * 0.28, r * 0.28]) {
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(
        ex + Math.cos(lookAngle) * r * eyeScaleI * 0.5,
        eyeY + Math.sin(lookAngle) * r * eyeScaleI * 0.5,
        eyeScaleI * r * 0.7, 0, Math.PI * 2
      );
      ctx.fill();
    }
    if (fearFactor > 0.3) {
      ctx.fillStyle = 'rgba(100,180,255,0.7)';
      ctx.beginPath();
      ctx.ellipse(r * 0.45, eyeY - r * 0.05, r * 0.04, r * 0.07, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawEyes(ctx,
      [[-r * 0.25, eyeY, 0.11, 0.05, null, 0, 0],
       [ r * 0.25, eyeY, 0.11, 0.05, null, 0, 0]],
      r, '#ff2200', '#ffff00', null
    );
  }
 
  ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 4;
  const armA = (!timeActive) ? Math.sin(w * 1.5) * 0.5 : 0;
  if (specialMode === 'panique') {
    const panikArmA = (!timeActive) ? Math.sin(w * 4) * 0.8 : 0;
    ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.1); ctx.lineTo(-r * 1.3, -r * 0.9 + panikArmA * r * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo( r * 0.5, -r * 0.1); ctx.lineTo( r * 1.3, -r * 0.9 - panikArmA * r * 0.3); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.1); ctx.lineTo(-r * 1.2, -r * 0.5 + armA * r * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo( r * 0.5, -r * 0.1); ctx.lineTo( r * 1.2, -r * 0.5 - armA * r * 0.4); ctx.stroke();
  }
 
  drawHealthBar(ctx, hp, maxHp, -r, r * 1.4, r * 2, 4);
  drawHpText(ctx, hp, maxHp, Math.round(r * 0.38), r * 1.4 + 16);
  ctx.restore();
}
 
function drawKamikaze(t) {
  const { x, y, r, wobble: w, hp, maxHp } = t;
  const discoSwayK = (specialMode === 'disco' && !timeActive) ? Math.sin(t.discoSwayTimer) * 8 : 0;
  ctx.save(); ctx.translate(x + discoSwayK, y);
  if (specialMode === 'panique') applyPanikDeform(t);
  if (specialMode === 'disco' && !timeActive) {
    const spinAngle = t.discoSpinning ? t.discoSpinProgress : 0;
    ctx.rotate(Math.sin(t.discoSwayTimer) * 0.30 + spinAngle);
  }
  ctx.fillStyle = '#8b2500';
  ctx.fillRect(-r * 0.15, 0, r * 0.3, r * 0.9);
  const hpPct = hp / maxHp;
  for (const [yMult, widthMult, baseHue] of [[-1.8, 1.1, 20], [-1.2, 1.3, 15]]) {
    ctx.fillStyle = `hsl(${baseHue + hpPct * 10},${baseHue === 20 ? 90 : 95}%,${baseHue === 20 ? 35 : 28}%)`;
    ctx.beginPath();
    ctx.moveTo(0, r * yMult);
    ctx.lineTo(-r * widthMult, r * 0.2);
    ctx.lineTo( r * widthMult, r * 0.2);
    ctx.closePath(); ctx.fill();
  }
  const eyeY = -r * 0.7;
  if (specialMode === 'panique' && t.deformAmount > 0) {
    drawEyes(ctx,
      [[-r * 0.28, eyeY, 0.22, 0.12, null, 0, 0],
      [ r * 0.28, eyeY, 0.22, 0.12, null, 0, 0]],
      r, '#ffffff', '#ff0000', null
    );
  } else {
    drawEyes(ctx,
      [[-r * 0.28, eyeY, 0.18, 0.10, null, 0, 0],
      [ r * 0.28, eyeY, 0.18, 0.10, null, 0, 0]],
      r, '#ffffff', '#ff0000', null
    );
  }
  drawHealthBar(ctx, hp, maxHp, -r, r * 1.1, r * 2, 4);
  drawHpText(ctx, hp, maxHp, Math.round(r * 0.55), r * 1.1 + 16);
  ctx.restore();
}
 
function drawTank(t) {
  const { x, y, r, wobble: w, hp, maxHp } = t;
  const discoSwayT = (specialMode === 'disco' && !timeActive) ? Math.sin(t.discoSwayTimer) * 6 : 0;
  const _panikFleeingT = specialMode === 'panique' && !t.panikDodging &&
    Math.hypot(player.x - t.x, player.y - t.y) < PANIQUE_SAFE_DIST;
  const panikShakeT = (_panikFleeingT && !timeActive) ? Math.sin(t.wobble * 10) * 0.9 : 0;
  ctx.save(); ctx.translate(x + discoSwayT + panikShakeT, y);
  applyPanikDeform(t);
  if (specialMode === 'disco' && !timeActive) {
    const spinAngle = t.discoSpinning ? t.discoSpinProgress : 0;
    ctx.rotate(Math.sin(t.discoSwayTimer) * 0.30 + spinAngle);
  }
  if (_panikFleeingT && !timeActive) {
    const fearFactor = Math.max(0, 1 - Math.hypot(player.x - t.x, player.y - t.y) / PANIQUE_FLEE_RADIUS);
    ctx.rotate(Math.sin(t.wobble * 10) * 0.07 * fearFactor);
  }
  const hpPct = hp / maxHp;
  const tw    = r * 0.55;
  ctx.fillStyle = '#3a2008';
  ctx.beginPath(); ctx.roundRect(-tw, -r * 0.1, tw * 2, r * 1.3, 5); ctx.fill();
  ctx.strokeStyle = '#2a1505'; ctx.lineWidth = 3;
  for (let ri = 0; ri < 3; ri++) {
    const ry = r * (0.1 + ri * 0.35);
    ctx.beginPath(); ctx.ellipse(0, ry, tw, tw * 0.25, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = `hsl(${105 + hpPct * 15},${35 + hpPct * 35}%,${15 + hpPct * 14}%)`;
  ctx.beginPath(); ctx.arc(0, -r * 0.55, r * 1.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `hsl(${115 + hpPct * 10},45%,10%)`;
  ctx.beginPath(); ctx.arc(Math.sin(w) * r * 0.1, -r * 0.75, r * 0.75, 0, Math.PI * 2); ctx.fill();
  const eyeY = -r * 0.6;
  if (specialMode === 'panique') {
    drawEyes(ctx,
      [[-r * 0.22, eyeY, 0.12, 0.06, null, 0, 0],
       [ r * 0.22, eyeY, 0.12, 0.06, null, 0, 0]],
      r, '#ffffff', '#331100', null
    );
  } else {
    drawEyes(ctx,
      [[-r * 0.22, eyeY, 0.09, 0, null, 0, 0],
       [ r * 0.22, eyeY, 0.09, 0, null, 0, 0]],
      r, '#ff3300', '#ff3300', null
    );
  }
  drawHealthBar(ctx, hp, maxHp, -r * 1.2, r * 1.45, r * 2.4, 6);
  drawHpText(ctx, hp, maxHp, Math.round(r * 0.32), r * 1.45 + 18);
  ctx.restore();
}

function drawDancer(t) {
  const { x, y, r, wobble: w, hp, maxHp } = t;
  const now = Date.now();
  const beat = timeActive ? 0 : now * 0.006;

  const sway = (specialMode === 'disco' && !timeActive) ? Math.sin(t.discoSwayTimer) * 10 : 0;
  const spin  = (!timeActive && t.discoSpinning) ? t.discoSpinProgress : 0;
  ctx.save();
  ctx.translate(x + sway, y);
  if (!timeActive) ctx.rotate(Math.sin(t.discoSwayTimer) * 0.35 + spin);

  const hpPct = hp / maxHp;

  const legSwing = timeActive ? 0 : Math.sin(beat) * 0.55;
  ctx.save();
  ctx.translate(-r * 0.18, r * 0.72);
  ctx.rotate(legSwing);
  ctx.fillStyle = '#6a4522';
  ctx.beginPath();
  ctx.roundRect(-r * 0.12, 0, r * 0.24, r * 0.65, r * 0.06);
  ctx.fill();
  ctx.fillStyle = '#ff3399';
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, r * 0.66, r * 0.22, r * 0.1, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(r * 0.18, r * 0.72);
  ctx.rotate(-legSwing);
  ctx.fillStyle = '#6a4522';
  ctx.beginPath();
  ctx.roundRect(-r * 0.12, 0, r * 0.24, r * 0.65, r * 0.06);
  ctx.fill();
  ctx.fillStyle = '#ff3399';
  ctx.beginPath();
  ctx.ellipse(r * 0.08, r * 0.66, r * 0.22, r * 0.1, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#7a4a1a';
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, 0);
  ctx.lineTo(-r * 0.32, r * 0.75);
  ctx.lineTo( r * 0.32, r * 0.75);
  ctx.lineTo( r * 0.22, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffcc00';
  ctx.fillRect(-r * 0.34, r * 0.48, r * 0.68, r * 0.13);
  ctx.fillStyle = '#ff6600';
  ctx.beginPath();
  ctx.roundRect(-r * 0.09, r * 0.44, r * 0.18, r * 0.18, r * 0.04);
  ctx.fill();
  ctx.fillStyle = '#ffdd00';
  ctx.font = `bold ${Math.round(r * 0.22)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('★', 0, r * 0.57);
  ctx.textAlign = 'left';

  const bounce = timeActive ? 0 : Math.abs(Math.sin(beat * 0.8)) * r * 0.04;
  const fHue   = timeActive ? 180 : (now * 0.05) % 360;

  ctx.fillStyle = specialMode === 'disco'
    ? `hsl(${fHue}, 75%, ${22 + hpPct * 15}%)`
    : `hsl(${110 + hpPct * 20},${45 + hpPct * 30}%,${18 + hpPct * 14}%)`;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.28 - bounce, r * 1.08, r * 0.7, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(-r * 1.08, -r * 0.28 - bounce + r * 0.12);
  ctx.lineTo( r * 1.08, -r * 0.28 - bounce + r * 0.12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = specialMode === 'disco'
    ? `hsl(${(fHue + 40) % 360}, 60%, 28%)`
    : '#d4a06a';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.28 - bounce + r * 0.12, r * 1.08, r * 0.18, 0, 0, Math.PI);
  ctx.fill();
  for (let i = -3; i <= 3; i++) {
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(i * r * 0.26, -r * 0.28 - bounce + r * 0.12);
    ctx.lineTo(i * r * 0.26 + (i * r * 0.04), -r * 0.28 - bounce + r * 0.28);
    ctx.stroke();
  }

  ctx.fillStyle = specialMode === 'disco'
    ? `hsl(${(fHue + 20) % 360}, 80%, 15%)`
    : `hsl(${125 + hpPct * 10}, 55%, 12%)`;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.52 - bounce, r * 0.78, r * 0.46, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(-r * 0.78, -r * 0.52 - bounce + r * 0.08);
  ctx.lineTo( r * 0.78, -r * 0.52 - bounce + r * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = specialMode === 'disco' ? '#b86a2a' : '#c8703a';
  ctx.beginPath();
  ctx.arc(0, r * 0.02, r * 0.42, Math.PI, Math.PI * 2);
  ctx.fill();

  const leafHue = specialMode === 'disco' ? fHue : 115 + hpPct * 15;
  const leafColor = `hsl(${leafHue}, 60%, 22%)`;
  const leafDark  = `hsl(${leafHue}, 55%, 14%)`;

  for (const side of [-1, 1]) {
    for (let li = 0; li < 3; li++) {
      const lx = side * (r * 0.55 + li * r * 0.18);
      const ly = -r * (0.05 + li * 0.22) - bounce;
      const la = side * (0.5 + li * 0.3);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(la + (timeActive ? 0 : Math.sin(beat * 0.7 + li) * 0.15));
      ctx.fillStyle = li % 2 === 0 ? leafColor : leafDark;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.18, r * 0.10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-r * 0.15, 0);
      ctx.lineTo(r * 0.15, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  const blink = timeActive ? false : Math.sin(now * 0.003) > 0.93;
  const eyeY  = -r * 0.22;
  for (const ex of [-r * 0.20, r * 0.20]) {
    ctx.fillStyle = '#ffe066';
    if (blink) {
      ctx.fillRect(ex - r * 0.10, eyeY - r * 0.02, r * 0.20, r * 0.04);
    } else {
      ctx.beginPath();
      ctx.arc(ex, eyeY, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(ex + r * 0.025, eyeY + r * 0.01, r * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(ex + r * 0.01, eyeY - r * 0.02, r * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = '#ffaa00';
  ctx.lineWidth   = r * 0.055;
  ctx.lineCap     = 'round';
  ctx.beginPath();
  ctx.arc(0, eyeY + r * 0.26, r * 0.20, 0.15, Math.PI - 0.15);
  ctx.stroke();

  const armSwing1 = timeActive ? 0 : Math.sin(beat + 0.5);
  const armSwing2 = timeActive ? 0 : Math.cos(beat);

  ctx.strokeStyle = '#7a4a1a';
  ctx.lineWidth   = r * 0.13;
  ctx.lineCap     = 'round';
  ctx.lineJoin    = 'round';

  const sh1x = -r * 0.35; const sh1y = -r * 0.08;
  const el1x = sh1x - r * 0.55; const el1y = sh1y + armSwing1 * r * 0.4;
  const ha1x = el1x - r * 0.30; const ha1y = el1y - r * 0.55 + armSwing2 * r * 0.35;
  ctx.beginPath(); ctx.moveTo(sh1x, sh1y); ctx.lineTo(el1x, el1y); ctx.lineTo(ha1x, ha1y); ctx.stroke();
  ctx.fillStyle = '#c8703a';
  ctx.beginPath(); ctx.arc(ha1x, ha1y, r * 0.13, 0, Math.PI * 2); ctx.fill();

  const sh2x = r * 0.35; const sh2y = -r * 0.08;
  const el2x = sh2x + r * 0.55; const el2y = sh2y - armSwing1 * r * 0.4;
  const ha2x = el2x + r * 0.30; const ha2y = el2y + r * 0.55 - armSwing2 * r * 0.35;
  ctx.beginPath(); ctx.moveTo(sh2x, sh2y); ctx.lineTo(el2x, el2y); ctx.lineTo(ha2x, ha2y); ctx.stroke();
  ctx.fillStyle = '#c8703a';
  ctx.beginPath(); ctx.arc(ha2x, ha2y, r * 0.13, 0, Math.PI * 2); ctx.fill();

  if (specialMode === 'disco' && !timeActive) {
    const notes = ['♪', '♫', '♩'];
    const noteT = now * 0.001;
    for (let n = 0; n < 3; n++) {
      const nx = (Math.sin(noteT + n * 2.1) * r * 1.2);
      const ny = -r * (1.2 + 0.4 * n) + Math.sin(noteT * 1.5 + n) * r * 0.2;
      const alp = 0.8 + 0.18 * Math.abs(Math.sin(noteT + n));
      ctx.globalAlpha = alp;
      ctx.fillStyle = ['#ff44cc', '#ffcc00', '#44ffcc'][n];
      ctx.font = `bold ${Math.round(r * 0.80)}px sans-serif`;
      ctx.textAlign  = 'center';
      ctx.fillText(notes[n], nx, ny);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign   = 'left';
  }

  drawHealthBar(ctx, hp, maxHp, -r, r * 1.55, r * 2, 4);
  drawHpText(ctx, hp, maxHp, Math.round(r * 0.40), r * 1.55 + 16);
  ctx.restore();

  if (!gameOver) {
    const dc = SPECIAL_MODE_CONFIGS.disco.dancer;
    ctx.save();
    const pulseAlpha = timeActive ? 0.1 : (0.08 + 0.05 * Math.abs(Math.sin(Date.now() * 0.0015)));
    ctx.strokeStyle = '#ff44cc';
    ctx.lineWidth   = 5;
    ctx.globalAlpha = pulseAlpha + 0.55;
    ctx.beginPath(); ctx.arc(x, y, dc.slowZoneRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle   = '#ff44cc';
    ctx.globalAlpha = 0.18;
    ctx.beginPath(); ctx.arc(x, y, dc.slowZoneRadius, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
 
function drawBoss(t) {
  const { x, y, r, wobble: w, hp, maxHp } = t;
  const discoSwayB = (specialMode === 'disco' && !timeActive) ? Math.sin(t.discoSwayTimer) * 10 : 0;

  const _panikBossFleeing = specialMode === 'panique' && !t.panikDodging &&
    Math.hypot(player.x - t.x, player.y - t.y) < PANIQUE_SAFE_DIST;
  const panikShakeB = (_panikBossFleeing && !timeActive) ? Math.sin(t.wobble * 8) * 0.8 : 0;
  ctx.save(); ctx.translate(x + discoSwayB + panikShakeB, y);
  applyPanikDeform(t);
  if (specialMode === 'disco' && !timeActive) {
    const spinAngle = t.discoSpinning ? t.discoSpinProgress : 0;
    ctx.rotate(Math.sin(t.discoSwayTimer) * 0.30 + spinAngle);
  }
  const pulse     = timeActive ? 1.0 : (0.7 + 0.3 * Math.sin(Date.now() * 0.004));
  const hpPct     = hp / maxHp;
  const baseGreen = `hsl(${110 + hpPct * 15},${50 + hpPct * 30}%,${15 + hpPct * 18}%)`;
  const rimGreen  = `hsl(${120 + hpPct * 10},60%,10%)`;
  ctx.shadowColor = '#ff0000'; ctx.shadowBlur = 30 * pulse;
  ctx.fillStyle   = '#3a1f08';
  ctx.beginPath(); ctx.roundRect(-r * 0.32, 0, r * 0.64, r * 1.2, 4); ctx.fill();
  ctx.shadowBlur  = 0;
  ctx.shadowColor = '#00ff00'; ctx.shadowBlur = 20 * pulse;
  ctx.fillStyle   = baseGreen;
  ctx.beginPath(); ctx.arc(0, -r * 0.75, r * 0.88, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rimGreen; ctx.lineWidth = 4; ctx.stroke();
  ctx.shadowBlur  = 0;
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
  for (let ri = 1; ri <= 3; ri++) {
    ctx.beginPath(); ctx.arc(Math.sin(w * 0.5) * r * 0.06, -r * 0.75, r * 0.88 * (ri / 3.5), 0, Math.PI * 2); ctx.stroke();
  }
  const eyeY   = -r * 0.82;
  const eyeOff = r * 0.28;
  for (const sign of [-1, 1]) {
    const ex = eyeOff * sign;
    if (specialMode === 'panique') {
      ctx.fillStyle = '#fffdd0';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, r * 0.18, r * 0.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#440000';
      ctx.beginPath(); ctx.arc(ex + r * 0.04, eyeY, r * 0.09, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + r * 0.06, eyeY - r * 0.03, r * 0.03, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffdddd';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, r * 0.16, r * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cc0000';
      ctx.beginPath(); ctx.arc(ex, eyeY, r * 0.10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffff00';
      ctx.beginPath(); ctx.arc(ex + r * 0.03, eyeY - r * 0.02, r * 0.045, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = '#330000'; ctx.lineWidth = 3;
  const mouthCenterY = eyeY + r * 0.22;
  if (specialMode === 'panique') {
    ctx.beginPath();
    ctx.arc(0, mouthCenterY - r * 0.04, r * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(0, mouthCenterY, r * 0.22, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = '#eeeecc';
    const teethCount = 6;
    for (let d = 0; d < teethCount; d++) {
      const angle = 0.2 + (d + 0.5) * (Math.PI - 0.4) / teethCount;
      const bx    = Math.cos(angle) * r * 0.22;
      const by    = mouthCenterY + Math.sin(angle) * r * 0.22;
      const nx    = Math.cos(angle) * r * 0.09;
      const ny    = Math.sin(angle) * r * 0.09;
      const px    = -Math.sin(angle) * r * 0.045;
      const py    =  Math.cos(angle) * r * 0.045;
      ctx.beginPath();
      ctx.moveTo(bx - px, by - py);
      ctx.lineTo(bx + nx, by + ny);
      ctx.lineTo(bx + px, by + py);
      ctx.closePath(); ctx.fill();
    }
  }
  const bw = r * 2.2;
  ctx.fillStyle = '#330000'; ctx.fillRect(-r * 1.1, r * 1.35, bw, 10);
  ctx.fillStyle = `hsl(${hpPct * 90},90%,45%)`; ctx.fillRect(-r * 1.1, r * 1.35, bw * hpPct, 10);
  ctx.strokeStyle = '#660000'; ctx.lineWidth = 1; ctx.strokeRect(-r * 1.1, r * 1.35, bw, 10);
  ctx.fillStyle = '#ffaaaa';
  ctx.font      = `bold ${Math.round(r * 0.28)}px Courier New`;
  ctx.textAlign = 'center';
  ctx.fillText(`${hp} / ${maxHp} PV`, 0, r * 1.35 + 10 + r * 0.30);
  ctx.textAlign = 'left';
  ctx.restore();
}
 
// =========================================================
//  DRAW — ROOTS & EXPLOSIONS
// =========================================================
function drawRootAttack(root) {
  if (root.state === 'warning') return;

  ctx.save();
  ctx.translate(root.x, root.y);
  ctx.rotate(root.angle);

  const length = Math.hypot(W, H) * 2;

  const visibleLength = length * root.progress;
  const startX = -length / 2;

  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(startX, -root.width / 2, visibleLength, root.width);

  ctx.fillStyle = '#c49a6c';

  for (let x = startX; x < startX + visibleLength; x += 40) {
    for (const side of [-1, 1]) {
      const sy = side * root.width / 2;

      ctx.beginPath();
      ctx.moveTo(x, sy);
      ctx.lineTo(x + 15, sy + side * 20);
      ctx.lineTo(x + 30, sy);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawRootWarningsOnly() {
  for (const root of rootAttacks) {
    if (root.state !== 'warning') continue;
    // copie exacte du bloc 'warning' de drawRootAttack
    ctx.save();
    ctx.translate(root.x, root.y);
    ctx.rotate(root.angle);
    const length = Math.hypot(W, H) * 2;
    if (Math.floor(root.timer * 6) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,0,0,0.35)';
      ctx.fillRect(-length / 2, -root.width / 2, length, root.width);
    }
    ctx.restore();
  }
}
 
function drawExplosions() {
  for (const e of explosionEffects) {
    if (e.delay > 0) continue;
    ctx.save();
    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.strokeStyle = e.color; ctx.lineWidth = 3 * e.life;
    ctx.globalAlpha = e.life * 0.8; ctx.stroke();
    ctx.fillStyle   = e.color;
    ctx.globalAlpha = e.life * 0.12; ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
 
// =========================================================
//  DRAW — PLAYER
// =========================================================
function drawLimb(ctx, r, acx, acy, arx, ary, arot, hrx, hry) {
  ctx.fillStyle = '#2d2d2d'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(acx, acy, arx, ary, arot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const hx = acx + arx * 0.92 * Math.cos(arot);
  const hy = acy + arx * 0.92 * Math.sin(arot);
  const hrot = arot * 0.55;
  ctx.fillStyle = '#d4956a'; ctx.strokeStyle = '#b07050'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(hx, hy, hrx, hry, hrot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function drawReloadCircle() {
  if (!reloadState.isReloading || !player) return;
  const progress = reloadState.timer / reloadState.duration;
  const timeLeft = Math.ceil(reloadState.duration - reloadState.timer);

  // Positionné en haut à droite du joueur
  const cx = player.x + player.r + 18;
  const cy = player.y - player.r - 18;
  const arcR = 16;

  ctx.save();

  // Ring de fond
  ctx.strokeStyle = 'rgba(255,180,0,0.20)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, 0, Math.PI * 2); ctx.stroke();

  // Arc de progression
  ctx.strokeStyle = '#ffcc00';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ffcc00';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Décompte au centre du cercle
  ctx.fillStyle = '#ffcc00';
  ctx.font = 'bold 14px Courier New';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(timeLeft > 0 ? timeLeft : 1, cx, cy);

  // Texte RELOAD au-dessus du cercle
  ctx.fillStyle = '#ffcc00';
  ctx.font = 'bold 16px Courier New';
  ctx.shadowColor = '#ffcc00';
  ctx.shadowBlur = 10;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('RELOAD', cx, cy - arcR - 8);
  ctx.shadowBlur = 0;

  ctx.restore();
}

function drawAmmoHUD() {
  const cfg = WEAPON_CONFIGS[currentWeapon];
  if (!cfg || !cfg.magazineSize) return;
  const mag = weaponMagazines[currentWeapon];
  if (!mag) return;

  const displayedCurrent = (currentWeapon === 'bazooka' && bazookaBurstRemaining > 0)
    ? Math.max(mag.current, 1)
    : mag.current;

  const text = `${displayedCurrent} / ${formatAmmoCount(mag.reserve)}`;
  const x = W - 20;
  const y = H - 20;

  ctx.save();
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px Courier New';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 6;
  ctx.fillStyle = reloadState.isReloading ? '#ffcc00' : '#ffffff';
  ctx.fillText(text, x, y);
  ctx.font = '13px Courier New';
  ctx.fillStyle = 'rgba(200,200,200,0.7)';
  ctx.fillText('chargeur / réserve', x, y + 18);
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawPlayer() {
  if (!player) return;
  const { x, y, r, invTime } = player;
  if (invTime > 0 && Math.sin(invTime * 28) < 0 && !playerDancing) return;
 
  ctx.save(); ctx.translate(x, y);
 
  if (playerDancing) {
    const danceOffset = Math.sin(playerDanceAngle) * 9;
    const danceBob    = Math.abs(Math.sin(playerDanceAngle * 0.5)) * 7;
    const danceScale  = 1 + Math.abs(Math.sin(playerDanceAngle * 1.2)) * 0.18;
    ctx.translate(danceOffset, -danceBob);
    ctx.scale(danceScale, danceScale);
 
    ctx.save();
    ctx.rotate(-Math.atan2(mouse.y - y, mouse.x - x));
    const ringAlpha = 0.35 + 0.25 * Math.abs(Math.sin(playerDanceAngle * 2));
    ctx.globalAlpha = ringAlpha;
    ctx.strokeStyle = '#ff44cc'; ctx.lineWidth = 3 + 2 * Math.abs(Math.sin(playerDanceAngle));
    ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = ringAlpha * 0.3;
    ctx.fillStyle   = '#ff44cc';
    ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
 
  const ang = userPaused
    ? pausedAngle
    : Math.atan2(mouse.y - y, mouse.x - x);
  ctx.rotate(ang);
 
  if (timeActive) {
    ctx.shadowColor = '#44ccff';
    ctx.shadowBlur  = 18;
  }
 
  // === Ship body (unchanged) ===
  ctx.fillStyle = '#2d2d2d'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.bezierCurveTo(-r, -r * 0.9, r * 0.2, -r * 0.5, r * 0.5, 0);
  ctx.bezierCurveTo( r * 0.2, r * 0.5, -r, r * 0.9, -r, 0);
  ctx.fill(); ctx.stroke();
 
    // === WEAPON CANNON ===
  if (currentWeapon === 'minigun') {
    drawLimb(ctx, r, r * 0.1, -r * 0.15, r * 0.65, r * 0.2, -0.15, r * 0.17, r * 0.14);
    drawLimb(ctx, r, r * 0.1,  r * 0.15, r * 0.65, r * 0.2,  0.15, r * 0.17, r * 0.14);

    ctx.save();
    // Boîtier munitions
    ctx.fillStyle = '#3a3a3a'; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r * 0.35, r * 0.05, r * 0.35, r * 0.55, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,200,0,0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.05); ctx.lineTo(r * 0.7, -r * 0.05); ctx.stroke();
    // Bloc moteur
    const _mgGrad = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3);
    _mgGrad.addColorStop(0, '#555'); _mgGrad.addColorStop(0.5, '#777'); _mgGrad.addColorStop(1, '#333');
    ctx.fillStyle = _mgGrad; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(r * 0.5, -r * 0.28, r * 0.55, r * 0.56, 4); ctx.fill(); ctx.stroke();
    // Canons rotatifs
    const barrelCount = 5;
    for (let i = 0; i < barrelCount; i++) {
      const ba = minigunSpinAngle + (i / barrelCount) * Math.PI * 2;
      const oy = Math.sin(ba) * r * 0.18;
      const depth = (Math.cos(ba) + 1) / 2;
      const shade = 60 + depth * 100;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(r * 1.0, oy - r * 0.05, r * (1.1 + depth * 0.2), r * 0.10, 3);
      ctx.fill(); ctx.stroke();
    }
    // Anneau de bouche
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = r * 0.05;
    ctx.beginPath(); ctx.ellipse(r * 2.15, 0, r * 0.16, r * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

  } else if (currentWeapon === 'default') {
    drawLimb(ctx, r, r * 0.1, -r * 0.15, r * 0.65, r * 0.2, -0.15, r * 0.17, r * 0.14);
    drawLimb(ctx, r, r * 0.1,  r * 0.15, r * 0.65, r * 0.2,  0.15, r * 0.17, r * 0.14);
    // Arme par défaut normale
    ctx.fillStyle = '#6a6a6a'; ctx.strokeStyle = '#444'; ctx.lineWidth = 1;
    ctx.fillRect(r * 0.45, -r * 0.1, r * 1.7, r * 0.2);
    ctx.strokeRect(r * 0.45, -r * 0.1, r * 1.7, r * 0.2);

  } else if (currentWeapon === 'shotgun') {
    drawLimb(ctx, r, r * 0.35,  r * 0.38, r * 0.42, r * 0.17, -0.45, r * 0.17, r * 0.13);
    drawLimb(ctx, r, r * 0.75, -r * 0.32, r * 0.65, r * 0.17,  0.10, r * 0.17, r * 0.13);

    // --- Crosse bois ---
    ctx.fillStyle = '#7a3d10'; ctx.strokeStyle = '#5a2d0a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r * 0.45, -r * 0.19, r * 0.45, r * 0.38, [3,0,0,3]); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 0.7;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(r * 0.47 + i * r * 0.08, -r * 0.15); ctx.lineTo(r * 0.50 + i * r * 0.08, r * 0.15); ctx.stroke();
    }
    // Garde acier
    const _sgGrad = ctx.createLinearGradient(r * 0.9, -r * 0.22, r * 0.9, r * 0.22);
    _sgGrad.addColorStop(0, '#888'); _sgGrad.addColorStop(0.5, '#aaa'); _sgGrad.addColorStop(1, '#666');
    ctx.fillStyle = _sgGrad; ctx.strokeStyle = '#444'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(r * 0.88, -r * 0.22, r * 0.18, r * 0.44, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#555';
    ctx.beginPath(); ctx.arc(r * 0.97, -r * 0.18, r * 0.025, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.97,  r * 0.18, r * 0.025, 0, Math.PI * 2); ctx.fill();
    // Canons x2
    const _sgBarrel = ctx.createLinearGradient(0, -r * 0.35, 0, r * 0.35);
    _sgBarrel.addColorStop(0, '#707070'); _sgBarrel.addColorStop(0.5, '#999'); _sgBarrel.addColorStop(1, '#555');
    for (const oy of [-r * 0.245, r * 0.07]) {
      ctx.fillStyle = _sgBarrel; ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(r * 1.05, oy, r * 1.0, r * 0.175, [0,4,4,0]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(r * 1.05, oy + r * 0.088); ctx.lineTo(r * 2.05, oy + r * 0.088); ctx.stroke();
      ctx.fillStyle = '#333'; ctx.strokeStyle = '#555'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(r * 2.05, oy + r * 0.088, r * 0.065, r * 0.088, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.ellipse(r * 2.05, oy + r * 0.088, r * 0.03, r * 0.05, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Pont + guidon
    ctx.fillStyle = '#777'; ctx.strokeStyle = '#444'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.roundRect(r * 1.1, -r * 0.07, r * 0.85, r * 0.14, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#cc3300'; ctx.strokeStyle = '#882200'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.roundRect(r * 1.96, -r * 0.33, r * 0.035, r * 0.06, 1); ctx.fill(); ctx.stroke();
    // Détente
    ctx.strokeStyle = '#888'; ctx.lineWidth = r * 0.045; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(r * 0.95, r * 0.05); ctx.lineTo(r * 1.05, r * 0.26); ctx.stroke();
    ctx.strokeStyle = '#666'; ctx.lineWidth = r * 0.03;
    ctx.beginPath(); ctx.arc(r * 0.97, r * 0.18, r * 0.11, 0.3, Math.PI - 0.3); ctx.stroke();

  } else if (currentWeapon === 'crossbow') {
    // --- Bras (tiennent l'arbalète devant le joueur) ---
    drawLimb(ctx, r, r * 0.30,  r * 0.36, r * 0.45, r * 0.16, -0.30, r * 0.17, r * 0.13);
    drawLimb(ctx, r, r * 0.30, -r * 0.36, r * 0.45, r * 0.16,  0.30, r * 0.17, r * 0.13);

    ctx.save();
    ctx.translate(r * 0.55, 0);
    ctx.scale(1.4, 1.4);

    // --- Branches recourbées (à l'avant, vers l'ennemi) ---
    ctx.strokeStyle = '#3a2a15'; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.90, -r * 0.62);
    ctx.quadraticCurveTo(r * 1.22, -r * 0.40, r * 1.18, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.90, r * 0.62);
    ctx.quadraticCurveTo(r * 1.22, r * 0.40, r * 1.18, 0);
    ctx.stroke();

    ctx.strokeStyle = '#5a4222'; ctx.lineWidth = r * 0.04;
    ctx.beginPath();
    ctx.moveTo(r * 0.90, -r * 0.62);
    ctx.quadraticCurveTo(r * 1.20, -r * 0.40, r * 1.16, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.90, r * 0.62);
    ctx.quadraticCurveTo(r * 1.20, r * 0.40, r * 1.16, 0);
    ctx.stroke();

    // --- Corde tendue ---
    ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = r * 0.018;
    ctx.beginPath();
    ctx.moveTo(r * 0.90, -r * 0.62);
    ctx.lineTo(r * 0.78, 0);
    ctx.lineTo(r * 0.90, r * 0.62);
    ctx.stroke();

    // --- Rail / corps central en bois ---
    const railGrad = ctx.createLinearGradient(0, -r * 0.11, 0, r * 0.11);
    railGrad.addColorStop(0, '#8a6a3a'); railGrad.addColorStop(0.5, '#6a4d24'); railGrad.addColorStop(1, '#4a3515');
    ctx.fillStyle = railGrad; ctx.strokeStyle = '#3a2810'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-r * 0.40, -r * 0.11, r * 1.55, r * 0.22, r * 0.05);
    ctx.fill(); ctx.stroke();

    // --- Boîtier de gâchette (proche du joueur) ---
    ctx.fillStyle = '#5a3d18'; ctx.strokeStyle = '#3a2810'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(-r * 0.87, r * 0.10, r * 0.32, r * 0.42, r * 0.04);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#3a2810'; ctx.lineWidth = r * 0.02;
    ctx.beginPath(); ctx.moveTo(-r * 0.80, r * 0.24); ctx.lineTo(-r * 0.80, r * 0.38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.67, r * 0.24); ctx.lineTo(-r * 0.67, r * 0.38); ctx.stroke();

    // --- Sous-garde / détente ---
    ctx.strokeStyle = '#3a2a15'; ctx.lineWidth = r * 0.045; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.74, r * 0.42);
    ctx.quadraticCurveTo(-r * 0.67, r * 0.62, -r * 0.84, r * 0.66);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.76, r * 0.50, r * 0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#6a4d24'; ctx.fill();

    // --- Petite mire ---
    ctx.strokeStyle = '#999'; ctx.lineWidth = r * 0.02;
    ctx.beginPath(); ctx.moveTo(-r * 0.10, 0); ctx.lineTo(-r * 0.10, -r * 0.20); ctx.stroke();
    ctx.fillStyle = '#8a8a8a'; ctx.strokeStyle = '#555'; ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.10, -r * 0.20);
    ctx.lineTo(-r * 0.16, -r * 0.10);
    ctx.lineTo(-r * 0.04, -r * 0.10);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // --- Carreau chargé : plus gros, dépasse devant les branches ---
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = r * 0.045;
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, 0);
    ctx.lineTo(r * 1.28, 0);
    ctx.stroke();
    ctx.fillStyle = '#999'; ctx.strokeStyle = '#555'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(r * 1.42, 0);
    ctx.lineTo(r * 1.16, -r * 0.16);
    ctx.lineTo(r * 1.16, r * 0.16);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, 0);
    ctx.lineTo(-r * 0.20, -r * 0.10);
    ctx.lineTo(-r * 0.14, 0);
    ctx.lineTo(-r * 0.20, r * 0.10);
    ctx.closePath(); ctx.fill();

    ctx.restore();
    
  } else if (currentWeapon === 'sniper') {
    drawLimb(ctx, r, r * 0.32,  r * 0.34, r * 0.40, r * 0.16, -0.42, r * 0.17, r * 0.12);
    drawLimb(ctx, r, r * 0.85, -r * 0.28, r * 1.05, r * 0.15,  0.08, r * 0.16, r * 0.11);

    // --- Sniper ---
    ctx.fillStyle = '#444444'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r * 0.45, -r * 0.08, r * 2.4, r * 0.16, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#333';
    ctx.beginPath(); ctx.roundRect(r * 0.80, -r * 0.36, r * 0.65, r * 0.28, 4); ctx.fill();
    ctx.fillStyle = '#88ccff';
    ctx.beginPath(); ctx.arc(r * 0.82, -r * 0.22, r * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 1.42, -r * 0.22, r * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#555'; ctx.fillRect(r * 0.80, -r * 0.12, r * 0.65, r * 0.06);
    ctx.fillStyle = '#555';
    for (let mx = 0; mx < 3; mx++) ctx.fillRect(r * 2.60 + mx * r * 0.15, -r * 0.12, r * 0.08, r * 0.24);

  }  else if (currentWeapon === 'bazooka') {
    // --- Bras (dessinés en dernier pour rester visibles par-dessus l'arme) ---
  drawLimb(ctx, r, r * 0.40,  r * 0.38, r * 0.60, r * 0.18,  0.35, r * 0.18, r * 0.13);
  drawLimb(ctx, r, r * 0.40, -r * 0.38, r * 0.60, r * 0.17, -0.35, r * 0.17, r * 0.12);
  
  // --- Bazooka ---
  ctx.save();
  const _bzGrad = ctx.createLinearGradient(0, -r * 0.42, 0, r * 0.42);
  _bzGrad.addColorStop(0, '#5a6a2a'); _bzGrad.addColorStop(0.4, '#7a8a3a'); _bzGrad.addColorStop(1, '#3a4a1a');
  ctx.fillStyle = _bzGrad; ctx.strokeStyle = '#2a3a10'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(r * 0.3, -r * 0.38, r * 1.95, r * 0.76, r * 0.14); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = r * 0.04;
  for (const bx of [r * 0.55, r * 0.9, r * 1.55, r * 1.9]) {
    ctx.beginPath(); ctx.moveTo(bx, -r * 0.38); ctx.lineTo(bx, r * 0.38); ctx.stroke();
  }
  ctx.fillStyle = '#1a1a0a'; ctx.strokeStyle = '#4a5a2a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(r * 0.3, 0, r * 0.13, r * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const _bzTip = ctx.createLinearGradient(r * 2.2, -r * 0.28, r * 2.2, r * 0.28);
  _bzTip.addColorStop(0, '#cc2200'); _bzTip.addColorStop(0.5, '#ee4400'); _bzTip.addColorStop(1, '#882200');
  ctx.fillStyle = _bzTip; ctx.strokeStyle = '#550000'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(r * 2.25, -r * 0.32); ctx.lineTo(r * 2.8, 0); ctx.lineTo(r * 2.25, r * 0.32); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ddaa00'; ctx.strokeStyle = '#aa7700'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.roundRect(r * 2.22, -r * 0.34, r * 0.07, r * 0.68, 1); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#8a9a3a'; ctx.lineWidth = r * 0.06;
  ctx.beginPath(); ctx.ellipse(r * 2.25, 0, r * 0.14, r * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#3a3a1a'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(r * 0.9, r * 0.38, r * 0.26, r * 0.58, 4); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(r * 0.90, r * (0.42 + i * 0.10)); ctx.lineTo(r * 1.16, r * (0.42 + i * 0.10)); ctx.stroke();
  }
  ctx.strokeStyle = '#666'; ctx.lineWidth = r * 0.05; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 0.98, r * 0.38); ctx.lineTo(r * 1.06, r * 0.55); ctx.stroke();
  ctx.fillStyle = '#555'; ctx.strokeStyle = '#333'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.roundRect(r * 1.0, -r * 0.48, r * 0.55, r * 0.14, 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#77cc33'; ctx.beginPath(); ctx.arc(r * 1.02, -r * 0.41, r * 0.035, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3388ff'; ctx.beginPath(); ctx.arc(r * 1.52, -r * 0.41, r * 0.035, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

} else if (currentWeapon === 'laser') {
  ctx.save();
  ctx.scale(2.1, 2.1);
  const pulse = 0.6 + 0.4 * Math.abs(Math.sin(Date.now() * 0.006));
  const arcT  = Date.now() * 0.012;

  // --- Poignée / crosse (tenue par le joueur) ---
  const gripGrad = ctx.createLinearGradient(-r * 0.05, -r * 0.30, -r * 0.05, r * 0.30);
  gripGrad.addColorStop(0, '#4a4270'); gripGrad.addColorStop(0.5, '#332c55'); gripGrad.addColorStop(1, '#221c3a');
  ctx.fillStyle = gripGrad; ctx.strokeStyle = '#1a1428'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-r * 0.18, -r * 0.10, r * 0.30, r * 0.42, r * 0.06);
  ctx.fill(); ctx.stroke();

  // Lanières / texture de prise sur la poignée
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.8;
  for (let i = 0; i < 4; i++) {
    const gy = -r * 0.02 + i * r * 0.09;
    ctx.beginPath(); ctx.moveTo(-r * 0.16, gy); ctx.lineTo(r * 0.10, gy + r * 0.04); ctx.stroke();
  }

  // --- Boîtier principal (corps de l'arme, rectangulaire) ---
  const bodyGrad = ctx.createLinearGradient(0, -r * 0.22, 0, r * 0.22);
  bodyGrad.addColorStop(0, '#9d94d6'); bodyGrad.addColorStop(0.5, '#6a63a0'); bodyGrad.addColorStop(1, '#3a3560');
  ctx.fillStyle = bodyGrad; ctx.strokeStyle = '#221c3a'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(r * 0.05, -r * 0.22, r * 0.42, r * 0.44, r * 0.06);
  ctx.fill(); ctx.stroke();

  // Petit hublot d'énergie sur le boîtier (fenêtre, pas une boule flottante)
  ctx.fillStyle = '#221c3a'; ctx.strokeStyle = '#0f0c1a'; ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(r * 0.14, -r * 0.10, r * 0.20, r * 0.20, r * 0.03);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#a98fff'; ctx.globalAlpha = 0.75 + 0.25 * pulse;
  ctx.beginPath();
  ctx.roundRect(r * 0.16, -r * 0.08, r * 0.16, r * 0.16, r * 0.02);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Petit arc électrique qui traverse le hublot
  ctx.strokeStyle = '#f5eeff'; ctx.lineWidth = 0.7; ctx.globalAlpha = 0.7 + 0.3 * pulse;
  ctx.beginPath();
  ctx.moveTo(r * 0.16, -r * 0.06); ctx.quadraticCurveTo(r * 0.24, 0, r * 0.18, r * 0.06);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Détente
  ctx.strokeStyle = '#7a7398'; ctx.lineWidth = r * 0.045; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 0.02, r * 0.14); ctx.lineTo(r * 0.06, r * 0.32); ctx.stroke();

  // Petites vis / rivets sur le boîtier
  ctx.fillStyle = '#221c3a';
  ctx.beginPath(); ctx.arc(r * 0.10, -r * 0.16, r * 0.02, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.42, -r * 0.16, r * 0.02, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.10, r * 0.16, r * 0.02, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.42, r * 0.16, r * 0.02, 0, Math.PI * 2); ctx.fill();

  // --- Rail supérieur ---
  const railGrad1 = ctx.createLinearGradient(0, -r * 0.36, 0, -r * 0.24);
  railGrad1.addColorStop(0, '#9d94d6'); railGrad1.addColorStop(1, '#4a4270');
  ctx.fillStyle = railGrad1; ctx.strokeStyle = '#332c55'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.roundRect(r * 0.35, -r * 0.37, r * 1.1, r * 0.14, 2); ctx.fill(); ctx.stroke();

  // --- Rail inférieur ---
  const railGrad2 = ctx.createLinearGradient(0, r * 0.24, 0, r * 0.36);
  railGrad2.addColorStop(0, '#9d94d6'); railGrad2.addColorStop(1, '#4a4270');
  ctx.fillStyle = railGrad2; ctx.strokeStyle = '#332c55'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.roundRect(r * 0.35, r * 0.23, r * 1.1, r * 0.14, 2); ctx.fill(); ctx.stroke();

  // Liseré cyan lumineux sur chaque rail
  ctx.fillStyle = '#7fe6ff'; ctx.globalAlpha = 0.7 + 0.3 * pulse;
  ctx.fillRect(r * 0.35, -r * 0.31, r * 1.1, r * 0.04);
  ctx.fillRect(r * 0.35, r * 0.28, r * 1.1, r * 0.04);
  ctx.globalAlpha = 1;

  // Entretoises entre les rails
  ctx.strokeStyle = '#5a5088'; ctx.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    const lx = r * 0.55 + i * r * 0.32;
    ctx.beginPath(); ctx.moveTo(lx, -r * 0.23); ctx.lineTo(lx, -r * 0.28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx, r * 0.23); ctx.lineTo(lx, r * 0.28); ctx.stroke();
  }

  // --- Bobines lumineuses à mi-parcours (rapprochées) ---
  ctx.fillStyle = '#7fe6ff'; ctx.globalAlpha = 0.28;
  ctx.beginPath(); ctx.arc(r * 1.55, -r * 0.20, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 1.55, r * 0.20, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  // --- Projectile en lévitation à l'embouchure (rapproché des rails) ---
  ctx.fillStyle = '#7fe6ff'; ctx.globalAlpha = 0.18;
  ctx.beginPath(); ctx.arc(r * 1.60, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.32;
  ctx.beginPath(); ctx.arc(r * 1.60, 0, r * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.6 * pulse + 0.4;
  ctx.fillStyle = '#d8f7ff';
  ctx.beginPath(); ctx.arc(r * 1.60, 0, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(r * 1.60, 0, r * 0.07, 0, Math.PI * 2); ctx.fill();

  // Arcs électriques : zigzag régulier entre les rails et la boule d'énergie,
  // avec une onde qui se déplace le long du zigzag (mouvement animé fluide)
  ctx.strokeStyle = '#c9f4ff'; ctx.lineWidth = 0.9; ctx.globalAlpha = 0.85;
  const zigStartX  = r * 1.45;
  const zigEndX    = r * 1.60;
  const zigSegments = 5;
  const zigAmp     = r * 0.11;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= zigSegments; i++) {
      const zx = zigStartX + (zigEndX - zigStartX) * (i / zigSegments);
      const wave = Math.sin(arcT * 6 - i * 1.3) * zigAmp;
      const zy = side * r * 0.29 + wave;
      if (i === 0) ctx.moveTo(zx, zy);
      else ctx.lineTo(zx, zy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

  // === TÊTE / CHAPEAU ROUGE (toujours visible, peu importe l'arme) ===
  ctx.fillStyle = '#bb1111'; ctx.strokeStyle = '#770000'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-r * 0.1, 0, r * 0.58, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#991111'; ctx.strokeStyle = '#770000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(r * 0.38, 0, r * 0.28, r * 0.14, 0, -Math.PI / 2, Math.PI / 2); ctx.fill(); ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.restore();
 
  ctx.shadowBlur = 0;
  ctx.restore();
 
  // Shield orbs (unchanged)
  const shieldR = r + 32;
  for (const orb of shieldOrbs) {
    if (!orb.active) continue;
    const ox = x + Math.cos(orb.angle) * shieldR;
    const oy = y + Math.sin(orb.angle) * shieldR;
    ctx.save();
    ctx.shadowColor = '#00aaff'; ctx.shadowBlur = 16;
    ctx.fillStyle   = '#00ccff';
    ctx.beginPath(); ctx.arc(ox, oy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.shadowBlur  = 0;
    ctx.restore();
  }
 
  if (activeBonus.includes('shield')) {
    const now = Date.now();
    const isStunned = shieldZoneStunned;
    const blinkOn = !isStunned || Math.floor(now * 0.005) % 2 === 0;
    if (blinkOn) {
      const pulseAlpha = isStunned
        ? (0.18 + 0.14 * Math.abs(Math.sin(now * 0.008)))
        : (0.10 + 0.06 * Math.abs(Math.sin(now * 0.002)));
      ctx.save();
      ctx.strokeStyle = isStunned ? '#ff8800' : '#00aaff';
      ctx.lineWidth   = isStunned ? 4 : 3;
      ctx.globalAlpha = pulseAlpha + 0.45;
      ctx.shadowColor = isStunned ? '#ff6600' : '#00ccff';
      ctx.shadowBlur  = isStunned ? 20 : 14;
      ctx.beginPath(); ctx.arc(x, y, SHIELD_KAMIKAZE_RADIUS, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle   = isStunned ? '#ff6600' : '#00aaff';
      ctx.globalAlpha = isStunned ? 0.12 : 0.07;
      ctx.beginPath(); ctx.arc(x, y, SHIELD_KAMIKAZE_RADIUS, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur  = 0;
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }
 
  if (playerDancing) {
    const progress = playerDanceTimer / PLAYER_DANCE_DURATION;
    ctx.save();
    ctx.strokeStyle = '#ff44cc'; ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(x + r + 14, y - r - 14, 10, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.2;
    ctx.beginPath(); ctx.arc(x + r + 14, y - r - 14, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
 
    const noteOrbitR = r + 28;
    const notes      = ['♪', '♫', '♩', '♬'];
    const noteColors = ['#ff44cc', '#ffcc00', '#44ffcc', '#ff88ff'];
    const noteT      = Date.now() * 0.002;
    ctx.save();
    for (let n = 0; n < 4; n++) {
      const angle  = noteT * 1.8 + (n / 4) * Math.PI * 2;
      const nx     = x + Math.cos(angle) * noteOrbitR;
      const ny     = y + Math.sin(angle) * noteOrbitR;
      const pulse  = 0.80 + 0.18 * Math.abs(Math.sin(noteT * 2 + n));
      const fsize  = Math.round((r * 1.1) * (0.85 + 0.15 * Math.abs(Math.sin(noteT + n * 1.3))));
      ctx.globalAlpha     = pulse;
      ctx.fillStyle       = noteColors[n];
      ctx.font            = `bold ${fsize}px sans-serif`;
      ctx.textAlign       = 'center';
      ctx.textBaseline    = 'middle';
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(Math.sin(noteT * 1.2 + n) * 0.4);
      ctx.fillText(notes[n], 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha  = 1;
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }
}
 
// =========================================================
//  DRAW — BULLET & PARTICLE
// =========================================================
function drawBullet(b) {
  ctx.save();

  if (b.isBolt) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-b.r * 3, 0); ctx.lineTo(b.r * 2, 0); ctx.stroke();
    ctx.fillStyle = '#999';
    ctx.beginPath();
    ctx.moveTo(b.r * 2, 0);
    ctx.lineTo(b.r * 0.4, -b.r * 1.2);
    ctx.lineTo(b.r * 0.4,  b.r * 1.2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }
 
  // ---- LASER ----
  if (b.isLaser) {
    ctx.save();
    const t = Date.now() * 0.012;
    const pulse = 0.7 + 0.3 * Math.sin(t * 4);
    const R = b.r * 2.2;

    // --- Traînée derrière la boule (petites boules qui s'estompent) ---
    const trailLen = Math.hypot(b.x - b.tailX, b.y - b.tailY);
    const trailSteps = 6;
    for (let i = 1; i <= trailSteps; i++) {
      const frac = i / trailSteps;
      const tx = b.x - (b.x - b.tailX) * frac;
      const ty = b.y - (b.y - b.tailY) * frac;
      ctx.globalAlpha = (1 - frac) * 0.35;
      ctx.fillStyle = '#5ad6ff';
      ctx.beginPath();
      ctx.arc(tx, ty, R * (1 - frac * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // --- Halo externe pulsant ---
    ctx.fillStyle = '#5ad6ff'; ctx.globalAlpha = 0.12 * pulse;
    ctx.beginPath(); ctx.arc(b.x, b.y, R * 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.22 * pulse;
    ctx.beginPath(); ctx.arc(b.x, b.y, R * 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;

    // --- Corps de la boule (dégradé violet -> cyan -> blanc) ---
    const bodyGrad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, R);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.35, '#bdeeff');
    bodyGrad.addColorStop(0.7, '#5ad6ff');
    bodyGrad.addColorStop(1, '#7c5ce0');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, Math.PI * 2); ctx.fill();

    // --- Anneaux orbitaux tournants autour de la boule ---
    ctx.strokeStyle = '#e6d9ff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.6 + 0.3 * pulse;
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(t * (i === 0 ? 1.6 : -1.3) + i * Math.PI / 2);
      ctx.beginPath(); ctx.ellipse(0, 0, R * 1.15, R * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // --- Arcs électriques qui jaillissent tout autour ---
    ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.85;
    for (let i = 0; i < 5; i++) {
      const a = t * 5 + i * (Math.PI * 2 / 5);
      const jitter = Math.sin(t * 9 + i * 3) * R * 0.3;
      const midR = R * 1.4 + jitter;
      const endR = R * 2.1 + jitter * 0.5;
      const midX = b.x + Math.cos(a) * midR;
      const midY = b.y + Math.sin(a) * midR;
      const endX = b.x + Math.cos(a + 0.3) * endR;
      const endY = b.y + Math.sin(a + 0.3) * endR;
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * R, b.y + Math.sin(a) * R);
      ctx.lineTo(midX, midY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    if (b.frozen) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = 'rgba(100,200,255,0.3)';
      ctx.beginPath(); ctx.arc(b.x, b.y, R * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    return;
  }
 
  // ---- FROZEN ----
  if (b.frozen) {
    ctx.shadowColor = '#44ccff'; ctx.shadowBlur = 20;
    ctx.fillStyle   = '#88eeff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    return;
  }
 
  // ---- BAZOOKA PROJECTILE ----
  if (b.isBazooka) {
    // Trail
    for (let i = 0; i < b.trailPoints.length; i++) {
      const tp = b.trailPoints[i];
      const alpha = (i / b.trailPoints.length) * 0.55;
      const radius = b.r * (i / b.trailPoints.length) * 0.8;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ff8800';
      ctx.beginPath(); ctx.arc(tp.x, tp.y, radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Warhead body
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    // Cylindre corps
    ctx.fillStyle = '#888888';
    ctx.beginPath();
    ctx.roundRect(-b.r * 0.5, -b.r * 0.5, b.r * 1.6, b.r, b.r * 0.2);
    ctx.fill();
    // Ogive
    ctx.fillStyle = '#cc3300';
    ctx.beginPath();
    ctx.moveTo(b.r * 1.1, 0);
    ctx.lineTo(b.r * 2.2, 0);
    ctx.lineTo(b.r * 1.1, -b.r * 0.5);
    ctx.closePath();
    ctx.fill();
    // Ailettes
    ctx.fillStyle = '#555555';
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.5, -b.r * 0.5);
    ctx.lineTo(-b.r * 1.1, -b.r * 1.0);
    ctx.lineTo(-b.r * 0.5,  0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.5, b.r * 0.5);
    ctx.lineTo(-b.r * 1.1, b.r * 1.0);
    ctx.lineTo(-b.r * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }
 
  // ---- SNIPER ----
  if (b.isSniper) {
    // Elongated needle look
    const angle = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(angle);
    ctx.shadowColor = '#00ccff'; ctx.shadowBlur = 18;
    // Glow tail
    const grad = ctx.createLinearGradient(-b.r * 4, 0, b.r, 0);
    grad.addColorStop(0, 'rgba(0,200,255,0)');
    grad.addColorStop(1, 'rgba(0,200,255,0.8)');
    ctx.fillStyle = grad;
    ctx.fillRect(-b.r * 4, -b.r * 0.4, b.r * 4, b.r * 0.8);
    // Core needle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, b.r * 1.8, b.r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tip glow
    ctx.fillStyle = '#00eeff';
    ctx.beginPath();
    ctx.arc(b.r * 1.5, 0, b.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    ctx.restore();
    return;
  }
 
  // ---- SHOTGUN PELLET ----
  if (b.isShotgunPellet) {
    ctx.shadowColor = '#ffaa00'; ctx.shadowBlur = 8;
    ctx.fillStyle = '#ff8800';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    // Small white core
    ctx.fillStyle = '#ffeecc';
    ctx.beginPath(); ctx.arc(b.x - b.r * 0.2, b.y - b.r * 0.2, b.r * 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    return;
  }
 
  // ---- DEFAULT / SHOCK / BOUNCE ----
  if (b.isShock) {
    ctx.shadowColor = '#00ffff'; ctx.shadowBlur = 16;
    ctx.fillStyle   = '#00ffee';
  } else {
    ctx.shadowColor = b.isBounce ? '#ff8800' : '#ffff00';
    ctx.shadowBlur  = 12;
    ctx.fillStyle   = b.isBounce ? '#ff8800' : '#ffee00';
  }
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawImpactSparks() {
  for (const s of impactSparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.fillStyle   = s.color;
    ctx.shadowColor = s.color;
    ctx.shadowBlur  = 6;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur  = 0;
    ctx.restore();
  }
}
 
function drawSniperZoneFlashes() {
  for (const f of sniperZoneFlashes) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, f.life) * 0.7;
    ctx.strokeStyle = '#00ccff';
    ctx.lineWidth   = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y, Math.min(f.r, f.maxR), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle   = 'rgba(0,180,255,0.15)';
    ctx.beginPath(); ctx.arc(f.x, f.y, Math.min(f.r, f.maxR), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
 
function drawBazookaExplosions() {
  for (const e of bazookaExplosions) {
    if (e.isFlash) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.life) * 0.85;
      ctx.fillStyle   = '#ffdd66';
      ctx.beginPath(); ctx.arc(e.x, e.y, Math.min(e.radius, e.maxRadius), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.life) * 0.9;
      ctx.strokeStyle = '#ff4400';
      ctx.lineWidth   = 5 * e.life;
      ctx.beginPath(); ctx.arc(e.x, e.y, Math.min(e.radius, e.maxRadius), 0, Math.PI * 2); ctx.stroke();
      // Damage radius indicator (dashed, shows exact AoE)
      ctx.globalAlpha = Math.max(0, e.life) * 0.4;
      ctx.strokeStyle = '#ff8800';
      ctx.lineWidth   = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.maxRadius, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }
}
 
function drawParticle(p) {
  ctx.globalAlpha = Math.max(0, p.life);
  ctx.fillStyle   = p.color;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}
 
// =========================================================
//  GAME LOOP
// =========================================================
let lastTs = 0;
function loop(ts) {
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;
  updateMoneyHUD(dt);

  // Ne dessiner que si le jeu a déjà été lancé au moins une fois
  if (gameRunning || gameOver || gamePaused || nukeInProgress) {
    drawBackground();

    if (specialMode === 'disco') {
      drawDanceFloor();
      if (discoSubMode === 'nightclub') drawDiscoLightBeams(1);
    }

    drawAshPiles();
    drawBearTraps();
    drawBoltPickups();

    drawExplosions();
    drawBazookaExplosions();
    drawImpactSparks();
    drawSniperZoneFlashes();
    if (particles) for (const p of particles) drawParticle(p);
    for (const r of rootAttacks) drawRootAttack(r);
    if (trees) for (const t of trees) {
      if (t.dying) { drawElectrocutionDeath(t); continue; }
      drawTree(t);
      if (t.rootedTimer > 0) drawStunStars(t);
    }
    if (specialMode === 'disco') drawDiscoBeatOverlay();
    drawRootWarningsOnly();
    if (player) drawPlayer();
    drawReloadCircle();
drawAmmoHUD();
    if (bullets) for (const b of bullets) drawBullet(b);
    drawCrosshair();
    drawTimeFreezeOverlay();
  } else {
    // Menu principal : canvas entièrement noir
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
  }

  if (specialMode === 'disco') {
    updateDiscoTiles(dt);
    updateDiscoLightBeams(dt);
    updateDiscoBlackoutBeat(dt);
  }
  if (gameRunning) update(dt);

  requestAnimationFrame(loop);
}
 
// =========================================================
//  PRE-GAME MENU
// =========================================================
let selectedDifficulty = 'moyen';
 
const difficultyCard     = document.getElementById('difficulty-card');
const difficultyDisplay  = document.getElementById('difficulty-display');
const difficultyDropdown = document.getElementById('difficulty-dropdown');
 
const DIFF_LABELS = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile', impossible: 'Impossible' };
 
document.querySelector('.dropdown-item[data-value="moyen"]').classList.add('selected');
 
difficultyCard.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpening = difficultyDropdown.classList.contains('hidden');
  difficultyDropdown.classList.toggle('hidden');
  difficultyCard.classList.toggle('open', isOpening);
  document.getElementById('btn-special-modes').style.visibility = isOpening ? 'hidden' : 'visible';
});
 
document.querySelectorAll('.dropdown-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.stopPropagation();
    selectedDifficulty = item.dataset.value;
    difficultyDisplay.textContent = DIFF_LABELS[selectedDifficulty];
    document.querySelectorAll('.dropdown-item').forEach(i => i.classList.remove('selected'));
    item.classList.add('selected');
    difficultyDropdown.classList.add('hidden');
    difficultyCard.classList.remove('open');
    document.getElementById('btn-special-modes').style.visibility = 'visible';
  });
});
 
document.addEventListener('click', () => {
  difficultyDropdown.classList.add('hidden');
  difficultyCard.classList.remove('open');
  document.getElementById('btn-special-modes').style.visibility = 'visible';
});
 
// =========================================================
//  MENU — START / RESTART
// =========================================================
function startGame() {
  const musique = document.getElementById('musique');
  musique.volume = getMusicVolume();
  if (specialMode === 'disco') {
    musique.src = 'Subnautica_-_Abandon Ship_-_Red Alert_Leviathan.mp3';
  } else if (specialMode === 'panique'){
    musique.src = 'musique_jeux_arbre.mp3';
  } else {
    musique.src = 'Roundtable_Rival_-Lindsey_Stirling.mp3';
  }
  musique.load();
  musique.play().then(() => {
    if (specialMode === 'disco') {
      connectAudioForBeat(musique);
    }
  }).catch(() => {});
 
  const ov = document.getElementById('overlay');
  const h1 = ov.querySelector('h1');
  h1.textContent      = '🌲 La colère des arbres';
  h1.style.color      = '#3fff3f';
  h1.style.textShadow = '0 0 20px #0f0, 0 0 40px #0a0';
  ov.querySelector('.subtitle').textContent = 'ILS VOUS EN VEULENT';
  document.getElementById('gameover-score').style.display = 'none';
  ['bonus-screen', 'manage-screen', 'change-screen'].forEach(id => {
    document.getElementById(id).style.display = 'none';
  });
  ov.style.display = 'none';
  setBestScoreVisible(false);

  // Remettre le HUD visible
  ['hud', 'score-display', 'health-bar', 'active-bonus-display', 'controls-hint'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.visibility = 'visible';
  });
  document.getElementById('pause-btn').style.display = 'block'; 
  userPaused = false;

  initGame();
  gameRunning = true;
}
 
document.getElementById('start-btn').addEventListener('click', () => {
  const ov = document.getElementById('overlay');

  // Ajout de l'argent de la session au total, avec animation roulette au retour au menu
  const oldTotal = totalMoney;
  totalMoney += sessionMoney;
  saveTotalMoney();
  moneyDisplayTotal   = true;
  displayedTotalMoney = oldTotal;
  hideMoneyHUD        = false;

  for (const id of ['shotgun', 'crossbow', 'sniper', 'bazooka']) {
  const mag = weaponMagazines[id];
  if (mag) ammoStock[id] = mag.current + mag.reserve;
}
ammoStock.trap = trapAmmo;
saveAmmoStock();

  resetVisualState();
  document.getElementById('pre-game-menu').style.display = 'flex';
  document.getElementById('start-btn').style.display     = 'none';
  document.getElementById('gameover-score').style.display = 'none';
  const h1 = ov.querySelector('h1');
  h1.textContent      = '🌲 La colère des arbres';
  h1.style.color      = '#3fff3f';
  h1.style.textShadow = '0 0 20px #0f0, 0 0 40px #0a0';
  ov.querySelector('.subtitle').textContent = 'ILS VOUS EN VEULENT';
  ov.style.display = 'flex';
  setBestScoreVisible(true);
});
 
document.getElementById('btn-start').addEventListener('click', () => {
  specialMode = null;
  difficulty  = selectedDifficulty;
  startGame();
});
 
function showSpecialModeScreen() {
  const screen = document.getElementById('special-screen');
  const cards  = document.getElementById('special-cards');
  document.getElementById('special-screen-title').textContent = '⚡ MODES SPÉCIAUX';
  document.getElementById('special-screen-sub').textContent   = 'Choisissez un mode de jeu alternatif.';
  cards.innerHTML = '';
  SPECIAL_MODES.forEach((mode, idx) => {
    const card = document.createElement('div');
    card.className = 'special-card';
    card.style.animationDelay = (idx * 0.1) + 's';
    card.innerHTML = `
      <div class="sc-title">${mode.name}</div>
      <div class="sc-desc">${mode.desc}</div>
    `;
    card.addEventListener('click', () => {
      if (mode.subModes) {
        showSpecialModeSubScreen(mode);
      } else {
        screen.style.display = 'none';
        specialMode  = mode.id;
        discoSubMode = null;
        difficulty   = 'moyen';
        startGame();
      }
    });
    cards.appendChild(card);
  });
  screen.style.display = 'flex';
}

function showSpecialModeSubScreen(mode) {
  const cards = document.getElementById('special-cards');
  document.getElementById('special-screen-title').textContent = mode.name;
  document.getElementById('special-screen-sub').textContent   = 'Choisissez votre variante.';
  cards.innerHTML = '';
  mode.subModes.forEach((sub, idx) => {
    const card = document.createElement('div');
    card.className = 'special-card';
    card.style.animationDelay = (idx * 0.1) + 's';
    card.innerHTML = `
      <div class="sc-title">${sub.name}</div>
      <div class="sc-desc">${sub.desc}</div>
    `;
    card.addEventListener('click', () => {
      document.getElementById('special-screen').style.display = 'none';
      specialMode = mode.id;
      if (mode.id === 'disco') {
        discoSubMode = sub.id;
      } else if (mode.id === 'panique') {
        panicSubMode = sub.id;
      }
      difficulty = 'moyen';
      startGame();
    });
    cards.appendChild(card);
  });
}

document.getElementById('btn-special-modes').addEventListener('click', () => {
  showSpecialModeScreen();
  setBestScoreVisible(false);
});

document.getElementById('special-back').addEventListener('click', () => {
  if (document.getElementById('special-screen-title').textContent !== '⚡ MODES SPÉCIAUX') {
    showSpecialModeScreen();
  } else {
    document.getElementById('special-screen').style.display = 'none';
    setBestScoreVisible(true);
  }
});

// =========================================================
//  CUSTOM CURSOR — VISEUR ROUGE
// =========================================================
canvas.style.cursor = 'none';

function drawCrosshair() {
  if (!gameRunning && !gamePaused) return;
  const x = mouse.x;
  const y = mouse.y;
  const r = 13;
  const gap = 4;
  const thick = 1.8;
  const dotR = 2.2;

  ctx.save();

  // Ombre légère pour lisibilité
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 4;

  ctx.strokeStyle = '#ff2200';
  ctx.lineWidth = thick;
  ctx.lineCap = 'round';

  // Cercle extérieur
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  // Cercle intérieur
  ctx.beginPath();
  ctx.arc(x, y, r * 0.38, 0, Math.PI * 2);
  ctx.stroke();

  // Lignes (4 branches avec gap au centre)
  const lines = [
    [x - r - 6, y, x - r + gap * 0.8, y],   // gauche
    [x + r - gap * 0.8, y, x + r + 6, y],   // droite
    [x, y - r - 6, x, y - r + gap * 0.8],   // haut
    [x, y + r - gap * 0.8, x, y + r + 6],   // bas
  ];

  for (const [x1, y1, x2, y2] of lines) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Point central
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ff2200';
  ctx.beginPath();
  ctx.arc(x, y, dotR, 0, Math.PI * 2);
  ctx.fill();

  // Petit reflet blanc sur le point
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(x - 0.8, y - 0.8, dotR * 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function updateShopMoneyDisplay() {
  const el = document.getElementById('shop-money-val');
  if (el) el.textContent = '💰 ' + totalMoney;
}

function renderShop() {
  updateShopMoneyDisplay();
  const list = document.getElementById('shop-list');
  list.innerHTML = '';

  SHOP_WEAPONS.forEach(w => {
    const owned = w.consumableOnly ? true : ownedWeapons[w.id];
    const row = document.createElement('div');
    row.className = 'shop-row' + (owned && !w.consumableOnly ? ' owned' : '');

    const icon = document.createElement('div');
    icon.className = 'shop-icon';
    icon.textContent = w.icon;
    row.appendChild(icon);

    const info = document.createElement('div');
    info.className = 'shop-info';
    let buyHtml = '';
    if (w.consumableOnly) {
      buyHtml = '';
    } else if (owned) {
      buyHtml = '<div class="si-owned">✅ POSSÉDÉE</div>';
    } else {
      const canAfford = totalMoney >= w.price;
      buyHtml = `<button class="si-buy" ${canAfford ? '' : 'disabled'} data-buy-weapon="${w.id}">
        ${canAfford ? 'ACHETER — 💰 ' + w.price : '🔒 PAS ASSEZ (💰 ' + w.price + ')'}
      </button>`;
    }
    info.innerHTML = `
      <div class="si-name">${w.name}</div>
      <div class="si-desc">${w.desc}</div>
      <div class="si-stats">${w.stats().join('<br>')}</div>
      ${buyHtml}
    `;
    row.appendChild(info);

    const ammo = document.createElement('div');
    ammo.className = 'shop-ammo' + (owned ? '' : ' locked');
    const currentStock = ammoStock[w.id] || 0;
    const canBuyAmmo = owned && totalMoney >= w.ammoPrice;
    ammo.innerHTML = `
      <div class="sa-label">MUNITIONS</div>
      <div class="sa-count">${owned ? currentStock + ' en stock' : "Débloquez l'arme d'abord"}</div>
      <div class="sa-btns">
        <button class="sa-buy" ${canBuyAmmo ? '' : 'disabled'} data-buy-ammo="${w.id}" data-qty="1">+1 — 💰 ${w.ammoPrice}</button>
        <button class="sa-buy" ${(owned && totalMoney >= w.ammoPrice * 10) ? '' : 'disabled'} data-buy-ammo="${w.id}" data-qty="10">+10 — 💰 ${w.ammoPrice * 10}</button>
      </div>
    `;
    row.appendChild(ammo);

    list.appendChild(row);
  });

  list.querySelectorAll('[data-buy-weapon]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-buy-weapon');
      const w = SHOP_WEAPONS.find(x => x.id === id);
      if (!w || ownedWeapons[id] || totalMoney < w.price) return;
      totalMoney -= w.price;
      ownedWeapons[id] = true;
      saveTotalMoney(); saveOwnedWeapons();
      renderShop();

      const key = WEAPON_KEY_LABELS[id];
      if (key) {
        showKeyBindPopup(
          `${w.icon} <b>${w.name}</b> achetée !<br>` +
          `<span style="font-size:16px;color:#fff;">Appuyez sur ` +
          `<span style="color:#44ff44;">[${key}]</span> pour l'équiper</span>`
        );
      }
    });
  });

  list.querySelectorAll('[data-buy-ammo]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id  = btn.getAttribute('data-buy-ammo');
      const qty = parseInt(btn.getAttribute('data-qty'), 10);
      const w   = SHOP_WEAPONS.find(x => x.id === id);
      if (!w) return;
      if (!w.consumableOnly && !ownedWeapons[id]) return;
      const cost = w.ammoPrice * qty;
      if (totalMoney < cost) return;
      totalMoney -= cost;
      ammoStock[id] = (ammoStock[id] || 0) + qty;
      saveTotalMoney(); saveAmmoStock();
      renderShop();
    });
  });
}

document.getElementById('btn-shop').addEventListener('click', () => {
  renderShop();
  document.getElementById('shop-screen').style.display = 'flex';
  setBestScoreVisible(false);
});
document.getElementById('shop-back').addEventListener('click', () => {
  document.getElementById('shop-screen').style.display = 'none';
  setBestScoreVisible(true);
});


loadOwnedWeapons();
loadAmmoStock();
loadTotalMoney();
loadBestScore();
resetHUD();
updateMoneyHUD();
setBestScoreVisible(true);
applySettings();
requestAnimationFrame(loop);