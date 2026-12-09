'use strict';

// ===== КОНФИГ: все балансные числа здесь =====
const CONFIG = {
  DAY_LENGTH: 300,
  QUOTA: [3, 4, 5, 6, 7],
  WAVES: [
    { friendly: 3, sub: 2, ship: 1 },
    { friendly: 3, sub: 2, ship: 2 },
    { friendly: 3, sub: 3, ship: 2 },
    { friendly: 3, sub: 3, ship: 3 },
    { friendly: 3, sub: 4, ship: 3 },
  ],
  SPAWN_INTERVAL: [18, 15, 12, 10, 8],
  MAX_CONTACTS: 6,
  SPAWN_MIN_DIST: 2500,
  SPAWN_MAX_DIST: 3800,
  RADAR_RANGE: 4000,
  RADAR_RINGS: [1000, 2000, 3000, 4000],
  BEAM_PERIOD: 3,
  BLIP_FADE: 4,
  SWEEP_COOLDOWN: 1.5,
  MOVE_DISTANCE: 300,
  MOVE_TIME: 2,
  FIRE_RANGE: 3000,
  TORPEDO_TIME: 3,
  UNLOCKED_HIT_CHANCE: 0.6,
  WRONG_VERDICT_PENALTY: 5,
  LOCK_SCORE: 25,
  SHIP_SCORE: 150,
  SUB_SCORE: 100,
  MISSILE_SCORE: 50,
  TORPEDO_SCORE: 50,
  SHIP_SPEED: 8,
  SHIP_STANDOFF: 2500,
  SHIP_MISSILE_RANGE: 3500,
  SHIP_MISSILE_INTERVAL: [40, 34, 29, 24, 20],
  MISSILE_FLIGHT: 10,
  MISSILE_DAMAGE: 25,
  SUB_SPEED: 8,
  SUB_STANDOFF: 1500,
  SUB_TORPEDO_INTERVAL: [38, 32, 27, 22, 18],
  FIRST_ATTACK_DELAY: 12,
  SUB_TORPEDO_TRAVEL: 6,
  SUB_TORPEDO_DAMAGE: 40,
  SUB_DODGE_DISTANCE: 400,
  FRIENDLY_SPEED: 4,
  FRIENDLY_MAX_DIST: 3800,
  HULL_MAX: 100,
  HULL_REPAIR: 30,
  TRANSITION_TIME: 3,
  TYPE_DELAY_MS: 12,
  STORAGE_KEY: 'silent-depth-best',
};

// Случайные позывные для контактов (нижний регистр, без слов команд)
const CALLSIGN_WORDS = [
  'banana', 'copper', 'tiger', 'falcon', 'lantern', 'pepper', 'glacier', 'anchor',
  'marble', 'saddle', 'thunder', 'velvet', 'walnut', 'harbor', 'mirror', 'comet',
  'ember', 'biscuit', 'cactus', 'dolphin', 'engine', 'fossil', 'garnet', 'hammock',
  'jasmine', 'kettle', 'lemon', 'meadow', 'nectar', 'orchid', 'pillow', 'quartz',
  'rubber', 'sapphire', 'timber', 'umbrella', 'violet', 'willow', 'zebra', 'raven',
];

const WORD_POOLS = {
  radar: ['sweep', 'ping', 'scan', 'probe', 'scope'],
  ident: ['ident', 'verify', 'classify', 'profile', 'sigint'],
  fire: ['fire', 'launch', 'torpedo', 'strike', 'shoot'],
  move: ['move', 'helm', 'course', 'steer', 'dive'],
};

const SQ = Math.SQRT1_2;
const DIRECTIONS = {
  north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0],
  northeast: [SQ, SQ], northwest: [-SQ, SQ], southeast: [SQ, -SQ], southwest: [-SQ, -SQ],
  n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0],
  ne: [SQ, SQ], nw: [-SQ, SQ], se: [SQ, -SQ], sw: [-SQ, -SQ],
};

// Профили контактов: ключ = тип цели. friendly — дружеский корабль.
const PROFILES = {
  ship: {
    label: 'вражеский корабль',
    hostile: true,
    clues: ['винты: быстрые, высокий тон', 'надводный, 25 узлов', 'IFF чужой, активный радар'],
  },
  sub: {
    label: 'вражеская подлодка',
    hostile: true,
    clues: ['винты: тихие, низкий гул', 'подводная, глубина 120 м, 8 узлов', 'гидролокатор: активный поиск'],
  },
  torpedo: {
    label: 'торпеда',
    hostile: true,
    clues: ['шум винта: быстрый, шипящий', 'под водой, около 40 узлов', 'курс прямо на нас'],
  },
  missile: {
    label: 'ракета',
    hostile: true,
    clues: ['реактивный свист, растёт', 'над водой, очень быстро, дистанция падает', 'траектория: прямо на нас'],
  },
  friendly: {
    label: 'дружеский корабль',
    hostile: false,
    clues: ['винты: гражданский дизель', 'надводный, 12 узлов', 'IFF свой, транспондер отвечает'],
  },
};

const VERDICT_TYPES = ['ship', 'sub', 'torpedo', 'missile'];
const VERDICT_SIDES = ['enemy', 'friendly'];

const $ = (id) => document.getElementById(id);
const own = (obj, key) => (Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined);
const rad = (deg) => (deg * Math.PI) / 180;
const pad2 = (n) => String(n).padStart(2, '0');
const pad3 = (n) => String(Math.round(n) % 360).padStart(3, '0');
const toCanvasAngle = (bearing) => rad(bearing) - Math.PI / 2;

const ui = {
  day: $('hud-day'),
  time: $('hud-time'),
  hull: $('hud-hull'),
  targets: $('hud-targets'),
  score: $('hud-score'),
  soundBtn: $('sound-btn'),
  log: $('log'),
  input: $('cmd'),
  form: $('cmd-form'),
  canvas: $('radar'),
  panels: document.querySelector('.panels'),
  crt: document.querySelector('.crt'),
  flash: $('flash'),
  overlay: $('overlay'),
  overlayTitle: $('overlay-title'),
  overlayText: $('overlay-text'),
  overlayBtn: $('overlay-btn'),
};
const ctx = ui.canvas.getContext('2d');

const best = { score: 0, day: 0 };
const sound = { on: true, ctx: null };
const history = [];
let historyPos = 0;
let game = null;

// ===== ЛОГ С ПЕЧАТНОЙ МАШИНКОЙ =====
const logQueue = [];
let typing = false;

function log(text, cls = 'info') {
  logQueue.push({ text, cls });
  if (!typing) typeNextLine();
}

function typeNextLine() {
  const item = logQueue.shift();
  if (!item) {
    typing = false;
    return;
  }
  typing = true;
  const line = document.createElement('div');
  line.className = `line ${item.cls}`;
  ui.log.appendChild(line);
  while (ui.log.children.length > 300) ui.log.removeChild(ui.log.firstChild);

  const burst = logQueue.length > 6 ? 4 : 1;
  let i = 0;
  const step = () => {
    i = Math.min(item.text.length, i + burst);
    line.textContent = item.text.slice(0, i);
    ui.log.scrollTop = ui.log.scrollHeight;
    if (sound.on && burst === 1 && i % 2 === 0) playClick();
    if (i < item.text.length) {
      setTimeout(step, burst > 1 ? 0 : CONFIG.TYPE_DELAY_MS + Math.random() * 3);
    } else {
      typeNextLine();
    }
  };
  step();
}

// ===== ЗВУК (WebAudio, без файлов) =====
function getAudio() {
  if (!sound.on) return null;
  if (!sound.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    sound.ctx = new AC();
  }
  if (sound.ctx.state === 'suspended') sound.ctx.resume();
  return sound.ctx;
}

function beep(freq, endFreq, dur, type, vol, delay = 0) {
  const ac = getAudio();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function playPing() {
  beep(1400, 500, 0.7, 'sine', 0.12);
}

function playAlarm() {
  beep(880, 880, 0.18, 'square', 0.05);
  beep(660, 660, 0.18, 'square', 0.05, 0.22);
  beep(880, 880, 0.18, 'square', 0.05, 0.44);
}

function playClick() {
  beep(1800, 1200, 0.015, 'square', 0.02);
}

function playExplosion() {
  const ac = getAudio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * 0.9);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const gain = ac.createGain();
  gain.gain.value = 0.6;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start();
}

function toggleSound() {
  sound.on = !sound.on;
  ui.soundBtn.textContent = sound.on ? 'ЗВУК: ВКЛ' : 'ЗВУК: ВЫКЛ';
  if (sound.on) getAudio();
}

// ===== ЭФФЕКТЫ =====
function fx() {
  ui.flash.classList.remove('on');
  void ui.flash.offsetWidth;
  ui.flash.classList.add('on');
  ui.panels.classList.remove('shake');
  void ui.panels.offsetWidth;
  ui.panels.classList.add('shake');
  ui.crt.classList.remove('glitch');
  void ui.crt.offsetWidth;
  ui.crt.classList.add('glitch');
}

// ===== DOM-ОБНОВЛЕНИЯ =====
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function renderHud() {
  setText(ui.day, `ДЕНЬ ${game.day}`);
  const secs = Math.ceil(game.timeLeft);
  setText(ui.time, `${pad2(Math.floor(secs / 60))}:${pad2(secs % 60)}`);
  ui.time.classList.toggle('danger', game.timeLeft < 30);
  const hullPct = Math.max(0, Math.round((game.hull / CONFIG.HULL_MAX) * 100));
  const filled = Math.round(hullPct / 12.5);
  setText(ui.hull, `КОРПУС ${'█'.repeat(filled)}${'░'.repeat(8 - filled)} ${hullPct}%`);
  setText(ui.targets, `ЦЕЛИ ${game.killed}/${quota()}`);
  setText(ui.score, `СЧЁТ ${game.score}`);
}

function refreshWords() {
  for (const role of Object.keys(WORD_POOLS)) {
    setText(document.querySelector(`[data-word="${role}"]`), game.words[role]);
  }
  setText(
    $('radar-hint'),
    `С — north · Ю — south · В — east · З — west · ${game.words.move}:ne`
  );
}

function flashWord(role) {
  const card = document.querySelector(`[data-role="${role}"]`);
  card.classList.remove('word-changed');
  void card.offsetWidth;
  card.classList.add('word-changed');
}

function changeWord(role) {
  game.words[role] = pickWord(role, game.words[role]);
  refreshWords();
  flashWord(role);
}

function pickWord(role, exclude) {
  const pool = WORD_POOLS[role].filter((w) => w !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}

function roleOfWord(word) {
  for (const role of Object.keys(game.words)) {
    if (game.words[role] === word) return role;
  }
  return null;
}

function showOverlay(title, text, withButton) {
  ui.overlayTitle.textContent = title;
  ui.overlayText.textContent = text;
  ui.overlayBtn.classList.toggle('hidden', !withButton);
  ui.overlay.classList.remove('hidden');
}

function hideOverlay() {
  ui.overlay.classList.add('hidden');
}

// ===== РАДАР (canvas) =====
function setupCanvas() {
  const dpr = window.devicePixelRatio || 1;
  ui.canvas.width = 420 * dpr;
  ui.canvas.height = 420 * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function overlapBox(a, b) {
  return a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
}

function blipColor(c) {
  if (!c.locked) return '#8c9a93';
  return PROFILES[c.type].hostile ? '#ff4d4d' : '#ffe14d';
}

function drawRadar() {
  const C = 210;
  const R = 178;
  const range = CONFIG.RADAR_RANGE;
  const font = '11px Consolas, "Courier New", monospace';
  ctx.clearRect(0, 0, 420, 420);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.beginPath();
  ctx.arc(C, C, R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(3, 18, 10, 0.95)';
  ctx.fill();

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(55, 255, 139, 0.22)';
  ctx.font = font;
  for (const ring of CONFIG.RADAR_RINGS) {
    const rr = (ring / range) * R;
    ctx.beginPath();
    ctx.arc(C, C, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(55, 255, 139, 0.55)';
    ctx.fillText(`${ring / 1000} км`, C + 4, C - rr + 12);
  }

  const compass = { 0: 'С', 90: 'В', 180: 'Ю', 270: 'З' };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let b = 0; b < 360; b += 30) {
    const a = toCanvasAngle(b);
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.lineTo(C + R * Math.cos(a), C + R * Math.sin(a));
    ctx.strokeStyle = 'rgba(55, 255, 139, 0.15)';
    ctx.stroke();
    if (own(compass, b) !== undefined) {
      ctx.font = 'bold 18px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#b8ffd0';
      ctx.fillText(compass[b], C + (R + 14) * Math.cos(a), C + (R + 14) * Math.sin(a));
    } else {
      ctx.font = font;
      ctx.fillStyle = 'rgba(55, 255, 139, 0.7)';
      ctx.fillText(pad3(b), C + (R + 15) * Math.cos(a), C + (R + 15) * Math.sin(a));
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const beamA = toCanvasAngle(game.beam);
  const tailSteps = 48;
  const stepDeg = 2.5;
  for (let i = 0; i < tailSteps; i++) {
    const a1 = beamA - rad(i * stepDeg);
    const a0 = a1 - rad(stepDeg);
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.arc(C, C, R, a0, a1);
    ctx.closePath();
    ctx.fillStyle = `rgba(55, 255, 139, ${0.16 * (1 - i / tailSteps)})`;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(C, C);
  ctx.lineTo(C + R * Math.cos(beamA), C + R * Math.sin(beamA));
  ctx.strokeStyle = 'rgba(180, 255, 210, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(C, C, R, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(55, 255, 139, 0.6)';
  ctx.stroke();
  ctx.lineWidth = 1;

  ctx.fillStyle = '#37ff8b';
  ctx.beginPath();
  ctx.moveTo(C, C - 8);
  ctx.lineTo(C - 5, C + 5);
  ctx.lineTo(C + 5, C + 5);
  ctx.closePath();
  ctx.fill();

  ctx.font = font;
  const placed = [];
  for (const c of game.contacts) {
    const age = game.gameTime - c.blipT;
    if (age < 0 || age > CONFIG.BLIP_FADE) continue;
    const alpha = 1 - age / CONFIG.BLIP_FADE;
    const rr = Math.min(R, (c.seenDist / range) * R);
    const a = toCanvasAngle(c.seenBearing);
    const x = C + rr * Math.cos(a);
    const y = C + rr * Math.sin(a);
    const color = blipColor(c);
    const label = `${c.name} ${pad3(c.seenBearing)} ${Math.round(c.seenDist)}м${c.locked ? ' LOCK' : ''}`;
    const w = ctx.measureText(label).width;

    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    const flip = x + 7 + w > C + R - 4;
    const lx = flip ? x - 7 : x + 7;
    const boxAt = (ly) => ({
      x1: flip ? lx - w - 2 : lx - 2,
      x2: flip ? lx + 2 : lx + w + 2,
      y1: ly - 10,
      y2: ly + 4,
    });
    let ly = y + 1;
    let box = boxAt(ly);
    for (let k = 0; k < 5 && placed.some((p) => overlapBox(p, box)); k++) {
      ly += 14;
      box = boxAt(ly);
    }
    placed.push(box);
    ctx.fillStyle = 'rgba(2, 10, 6, 0.8)';
    ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
    ctx.textAlign = flip ? 'right' : 'left';
    ctx.fillStyle = color;
    ctx.fillText(label, lx, ly);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}

// ===== ГЕОМЕТРИЯ =====
function distOf(c) {
  const p = game.player;
  return Math.hypot(c.x - p.x, c.y - p.y);
}

function bearingOf(c) {
  const p = game.player;
  return ((Math.atan2(c.x - p.x, c.y - p.y) * 180) / Math.PI + 360) % 360;
}

function inArc(bearing, from, span) {
  const e = (((bearing - from) % 360) + 360) % 360;
  return e > 0 && e <= span;
}

function stepTo(c, tx, ty, step) {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const s = Math.min(step, d);
  c.x += (dx / d) * s;
  c.y += (dy / d) * s;
}

// ===== КОНТАКТЫ =====
function pickName() {
  const free = CALLSIGN_WORDS.filter((w) => !game.usedNames.has(w));
  let name;
  if (free.length) {
    name = free[Math.floor(Math.random() * free.length)];
  } else {
    let n = 2;
    do {
      name = `${CALLSIGN_WORDS[Math.floor(Math.random() * CALLSIGN_WORDS.length)]}${n++}`;
    } while (game.usedNames.has(name));
  }
  game.usedNames.add(name);
  return name;
}

function attackInterval(kind) {
  return CONFIG[kind][game.day - 1];
}

function makeContact(type, x, y) {
  return {
    id: game.nextId++,
    name: pickName(),
    type,
    x,
    y,
    clues: 0,
    locked: false,
    torpedoInFlight: false,
    blipT: -999,
    seenBearing: 0,
    seenDist: 0,
    cd:
      (type === 'sub'
        ? attackInterval('SUB_TORPEDO_INTERVAL')
        : attackInterval('SHIP_MISSILE_INTERVAL')) + CONFIG.FIRST_ATTACK_DELAY,
    heading: Math.random() * Math.PI * 2,
    headingT: 0,
    ttl: 0,
    speed: 0,
    aimX: 0,
    aimY: 0,
  };
}

function buildWave(day) {
  const wave = CONFIG.WAVES[day - 1];
  const list = [];
  for (const type of ['friendly', 'sub', 'ship']) {
    for (let i = 0; i < wave[type]; i++) list.push(type);
  }
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function spawnContact(type) {
  const p = game.player;
  const b = rad(Math.random() * 360);
  const d = CONFIG.SPAWN_MIN_DIST + Math.random() * (CONFIG.SPAWN_MAX_DIST - CONFIG.SPAWN_MIN_DIST);
  game.contacts.push(makeContact(type, p.x + d * Math.sin(b), p.y + d * Math.cos(b)));
}

function removeContact(c) {
  game.contacts = game.contacts.filter((x) => x !== c);
}

function findContact(name) {
  const key = name.toLowerCase();
  return game.contacts.find((c) => c.name === key);
}

function answerOf(c) {
  const side = c.type === 'friendly' ? 'friendly' : 'enemy';
  const type = c.type === 'friendly' ? 'ship' : c.type;
  return `${c.name}:${type}:${side}`;
}

function launchMissile(ship) {
  const m = makeContact('missile', ship.x, ship.y);
  m.ttl = CONFIG.MISSILE_FLIGHT;
  m.speed = distOf(ship) / CONFIG.MISSILE_FLIGHT;
  game.contacts.push(m);
  log(`ТРЕВОГА! Ракета ${m.name} запущена. Удар через ${CONFIG.MISSILE_FLIGHT} с. Сбейте её огнём.`, 'alarm');
  playAlarm();
}

function launchEnemyTorpedo(sub) {
  const p = game.player;
  const d = Math.hypot(p.x - sub.x, p.y - sub.y);
  const t = makeContact('torpedo', sub.x, sub.y);
  t.aimX = p.x;
  t.aimY = p.y;
  t.ttl = CONFIG.SUB_TORPEDO_TRAVEL;
  t.speed = d / CONFIG.SUB_TORPEDO_TRAVEL;
  game.contacts.push(t);
  log(`ТРЕВОГА! Торпеда ${t.name}, пеленг ${pad3(bearingOf(t))}. Удар через ${CONFIG.SUB_TORPEDO_TRAVEL} с. Сбейте огнём или уходите движением.`, 'alarm');
  playAlarm();
}

function updateContacts(dt) {
  const p = game.player;
  const expired = [];
  for (const c of game.contacts.slice()) {
    const d = distOf(c);
    if (c.type === 'friendly') {
      c.headingT -= dt;
      if (c.headingT <= 0) {
        c.heading = Math.random() * Math.PI * 2;
        c.headingT = 8 + Math.random() * 6;
      }
      if (d > CONFIG.FRIENDLY_MAX_DIST) c.heading = Math.atan2(p.x - c.x, p.y - c.y);
      c.x += Math.sin(c.heading) * CONFIG.FRIENDLY_SPEED * dt;
      c.y += Math.cos(c.heading) * CONFIG.FRIENDLY_SPEED * dt;
    } else if (c.type === 'ship') {
      if (d > CONFIG.SHIP_STANDOFF) stepTo(c, p.x, p.y, CONFIG.SHIP_SPEED * dt);
      if (d <= CONFIG.SHIP_MISSILE_RANGE) {
        c.cd -= dt;
        if (c.cd <= 0) {
          c.cd = attackInterval('SHIP_MISSILE_INTERVAL');
          launchMissile(c);
        }
      }
    } else if (c.type === 'sub') {
      if (d > CONFIG.SUB_STANDOFF) {
        stepTo(c, p.x, p.y, CONFIG.SUB_SPEED * dt);
      } else {
        c.cd -= dt;
        if (c.cd <= 0) {
          c.cd = attackInterval('SUB_TORPEDO_INTERVAL');
          launchEnemyTorpedo(c);
        }
      }
    } else if (c.type === 'missile') {
      stepTo(c, p.x, p.y, c.speed * dt);
      c.ttl -= dt;
      if (c.ttl <= 0) expired.push(c);
    } else if (c.type === 'torpedo') {
      stepTo(c, c.aimX, c.aimY, c.speed * dt);
      c.ttl -= dt;
      if (c.ttl <= 0) expired.push(c);
    }
  }
  for (const c of expired) {
    if (!game.contacts.includes(c)) continue;
    removeContact(c);
    if (c.type === 'missile') {
      damage(CONFIG.MISSILE_DAMAGE, `РАКЕТА ${c.name} ПОПАЛА В КОРПУС. -${CONFIG.MISSILE_DAMAGE}.`);
    } else if (Math.hypot(p.x - c.aimX, p.y - c.aimY) < CONFIG.SUB_DODGE_DISTANCE) {
      damage(CONFIG.SUB_TORPEDO_DAMAGE, `ПОПАДАНИЕ: торпеда ${c.name}. Корпус -${CONFIG.SUB_TORPEDO_DAMAGE}.`);
    } else {
      log(`ТОРПЕДА ${c.name} ПРОШЛА МИМО. Манёвр удался.`, 'good');
    }
    if (game.phase !== 'playing') return;
  }
}

function updateSpawner(dt) {
  game.spawnCd -= dt;
  if (game.spawnCd > 0 || game.spawnQueue.length === 0) return;
  game.spawnCd = CONFIG.SPAWN_INTERVAL[game.day - 1];
  const count = game.contacts.filter((c) => c.type !== 'missile' && c.type !== 'torpedo').length;
  if (count < CONFIG.MAX_CONTACTS) spawnContact(game.spawnQueue.shift());
}

// ===== РАДАР: развёртка и улики =====
function detect(c) {
  const d = distOf(c);
  if (d > CONFIG.RADAR_RANGE) return;
  c.blipT = game.gameTime;
  c.seenBearing = bearingOf(c);
  c.seenDist = d;
  if (c.clues === 0) {
    c.clues = 1;
    log(`НОВЫЙ КОНТАКТ: ${c.name}, пеленг ${pad3(c.seenBearing)}, ${Math.round(d)} м. Улика 1/3: ${PROFILES[c.type].clues[0]}`, 'info');
  }
}

function sweepBeam(dt) {
  const step = (360 / CONFIG.BEAM_PERIOD) * dt;
  const prev = game.beam;
  game.beam = (prev + step) % 360;
  for (const c of game.contacts.slice()) {
    if (inArc(bearingOf(c), prev, step)) detect(c);
  }
}

function sweepAll() {
  let count = 0;
  for (const c of game.contacts) {
    if (distOf(c) <= CONFIG.RADAR_RANGE) {
      detect(c);
      count++;
    }
  }
  playPing();
  log(`СВИП ВЫПОЛНЕН. В зоне радара контактов: ${count}.`, 'info');
}

// ===== КОМАНДЫ =====
function identify(c) {
  if (c.locked) {
    log(`${c.name}: КЛАССИФИКАЦИЯ УЖЕ ПОДТВЕРЖДЕНА.`, 'info');
    return false;
  }
  if (c.clues >= 3) {
    log(`${c.name}: ПРОФИЛЬ ПОЛНЫЙ. Ответ: ident:${c.name}:<тип>:<сторона>`, 'warn');
    return false;
  }
  c.clues++;
  log(`${c.name} · улика ${c.clues}/3: ${PROFILES[c.type].clues[c.clues - 1]}`, 'info');
  if (c.clues === 3) log(`ПРОФИЛЬ ПОЛНЫЙ. Ответ: ident:${c.name}:<тип>:<сторона>`, 'good');
  playPing();
  return true;
}

function issueVerdict(c, type, side) {
  if (c.locked) {
    log(`${c.name}: КЛАССИФИКАЦИЯ УЖЕ ПОДТВЕРЖДЕНА.`, 'info');
    return false;
  }
  const profile = side === 'friendly' ? (type === 'ship' ? 'friendly' : null) : type;
  if (profile === c.type) {
    c.locked = true;
    game.score += CONFIG.LOCK_SCORE;
    log(`${answerOf(c)} — КЛАССИФИКАЦИЯ ПОДТВЕРЖДЕНА. LOCK. +${CONFIG.LOCK_SCORE}.`, 'good');
    playPing();
    return true;
  }
  game.timeLeft -= CONFIG.WRONG_VERDICT_PENALTY;
  log(`ОШИБКА: профиль не совпадает. ${c.name}: -${CONFIG.WRONG_VERDICT_PENALTY} с.`, 'alarm');
  playAlarm();
  return true;
}

function launchTorpedo(c) {
  const d = distOf(c);
  if (d > CONFIG.FIRE_RANGE) {
    log(`ЦЕЛЬ ВНЕ ДИСТАНЦИИ, сблизьтесь. ${c.name}: ${Math.round(d)} м.`, 'warn');
    return false;
  }
  if (c.type === 'friendly') {
    gameOver('ТРИБУНАЛ. Вы потопили свой корабль.');
    return true;
  }
  if (c.torpedoInFlight) {
    log(`ТОРПЕДА УЖЕ В ПУТИ К ${c.name}.`, 'warn');
    return false;
  }
  const hit = c.locked || Math.random() < CONFIG.UNLOCKED_HIT_CHANCE;
  c.torpedoInFlight = true;
  game.torpedoes.push({ target: c, hit, timer: CONFIG.TORPEDO_TIME });
  log(`ТОРПЕДА ПУЩЕНА по ${c.name}. Наведение ${CONFIG.TORPEDO_TIME} с...`, 'info');
  playPing();
  return true;
}

function startMove(vec, name) {
  const speed = CONFIG.MOVE_DISTANCE / CONFIG.MOVE_TIME;
  game.player.vx = vec[0] * speed;
  game.player.vy = vec[1] * speed;
  game.player.moveLeft = CONFIG.MOVE_TIME;
  log(`ХОД: ${name}, ${CONFIG.MOVE_DISTANCE} м за ${CONFIG.MOVE_TIME} с.`, 'info');
  return true;
}

const FORMAT_HINT = 'Формат ответа: ident:<позывной>:<тип>:<сторона>. Типы: ship, sub, torpedo, missile. Стороны: enemy, friendly.';

const COMMANDS = {
  radar(args) {
    if (args.length) {
      log('sweep не принимает аргументов. Введите одно слово.', 'warn');
      return false;
    }
    if (game.sweepCd > 0) {
      log(`РАДАР ПЕРЕЗАРЯЖАЕТСЯ: ${game.sweepCd.toFixed(1)} с.`, 'warn');
      return false;
    }
    game.sweepCd = CONFIG.SWEEP_COOLDOWN;
    sweepAll();
    return true;
  },

  ident(args) {
    if (args.length === 0) {
      log(FORMAT_HINT, 'info');
      log('Пример: ident:banana:ship:enemy', 'help');
      return false;
    }
    const target = findContact(args[0]);
    if (!target) {
      log(`НЕТ КОНТАКТА С ПОЗЫВНЫМ ${args[0].toLowerCase()}.`, 'warn');
      return false;
    }
    if (args.length === 1) return identify(target);
    if (args.length !== 3) {
      log(`НЕВЕРНЫЙ ФОРМАТ. ${FORMAT_HINT}`, 'warn');
      return false;
    }
    const type = args[1].toLowerCase();
    const side = args[2].toLowerCase();
    if (!VERDICT_TYPES.includes(type)) {
      log(`НЕИЗВЕСТНЫЙ ТИП: ${args[1]}. Варианты: ship, sub, torpedo, missile.`, 'warn');
      return false;
    }
    if (!VERDICT_SIDES.includes(side)) {
      log(`НЕИЗВЕСТНАЯ СТОРОНА: ${args[2]}. Варианты: enemy, friendly.`, 'warn');
      return false;
    }
    return issueVerdict(target, type, side);
  },

  fire(args) {
    if (args.length === 0) {
      log('НЕТ ЦЕЛИ. Пример: fire:banana', 'warn');
      return false;
    }
    if (args.length > 1) {
      log('ЛИШНИЙ АРГУМЕНТ. Пример: fire:banana', 'warn');
      return false;
    }
    const target = findContact(args[0]);
    if (!target) {
      log(`НЕТ КОНТАКТА С ПОЗЫВНЫМ ${args[0].toLowerCase()}.`, 'warn');
      return false;
    }
    return launchTorpedo(target);
  },

  move(args) {
    if (args.length === 0) {
      log('НЕТ НАПРАВЛЕНИЯ. Пример: move:north', 'warn');
      return false;
    }
    if (args.length > 1) {
      log('ЛИШНИЙ АРГУМЕНТ. Пример: move:north', 'warn');
      return false;
    }
    const name = args[0].toLowerCase();
    const vec = own(DIRECTIONS, name);
    if (!vec) {
      log(`НЕИЗВЕСТНОЕ НАПРАВЛЕНИЕ: ${args[0]}. north, south, east, west, northeast, northwest, southeast, southwest.`, 'warn');
      return false;
    }
    return startMove(vec, name);
  },
};

function showHelp() {
  const w = game.words;
  log('— СПРАВКА —', 'help');
  log(`${w.radar}  — свип радара, карта обновится. Перезарядка 1.5 с.`, 'help');
  log(`${w.ident}:banana  — сонар-пинг: новая улика по позывному banana.`, 'help');
  log(`${w.ident}:banana:ship:enemy  — ответ: тип (ship, sub, torpedo, missile) и сторона (enemy, friendly).`, 'help');
  log(`${w.fire}:banana  — торпеда по контакту banana (дистанция до 3000 м).`, 'help');
  log(`${w.move}:north  — ход ${CONFIG.MOVE_DISTANCE} м за ${CONFIG.MOVE_TIME} с. Направления: north, south, east, west, northeast, northwest, southeast, southwest (или n, s, e, w, ne, nw, se, sw).`, 'help');
  log('help  — эта справка.', 'help');
}

function handleCommand(text) {
  const raw = text.trim();
  if (!raw) return true;
  getAudio();
  log(`> ${raw}`, 'echo');
  const parts = raw.split(':').map((s) => s.trim());
  const word = parts[0].toLowerCase();
  const args = parts.slice(1);
  if (word === 'help') {
    showHelp();
    return true;
  }
  if (game.phase !== 'playing') {
    log('СИСТЕМЫ НЕДОСТУПНЫ. Ожидайте.', 'warn');
    return false;
  }
  const role = roleOfWord(word);
  if (!role) {
    log(`НЕИЗВЕСТНАЯ КОМАНДА: ${parts[0]}. Актуальные слова — в кодовой таблице.`, 'warn');
    return false;
  }
  const ok = COMMANDS[role](args);
  if (ok) changeWord(role);
  return ok;
}

function autocomplete() {
  const raw = ui.input.value;
  if (raw.includes(':')) return;
  const prefix = raw.trim().toLowerCase();
  if (!prefix) return;
  const words = [...Object.values(game.words), 'help'];
  const matches = words.filter((w) => w.startsWith(prefix));
  if (matches.length === 1) {
    ui.input.value = matches[0];
  } else if (matches.length > 1) {
    log(`Варианты: ${matches.join(', ')}`, 'info');
  }
}

// ===== УРОН, ЦЕЛИ, ДНИ =====
function damage(amount, msg) {
  game.hull = Math.max(0, game.hull - amount);
  log(msg, 'alarm');
  fx();
  playExplosion();
  if (game.hull <= 0) gameOver('ПОДЛОДКА ПОТОПЛЕНА. Корпус 0%.');
}

function destroyContact(c) {
  removeContact(c);
  playExplosion();
  if (c.type === 'missile' || c.type === 'torpedo') {
    const pts = c.type === 'missile' ? CONFIG.MISSILE_SCORE : CONFIG.TORPEDO_SCORE;
    game.score += pts;
    log(`ПОПАДАНИЕ: ${PROFILES[c.type].label} ${c.name} сбита. +${pts}.`, 'good');
    return;
  }
  game.killed++;
  const pts = c.type === 'sub' ? CONFIG.SUB_SCORE : CONFIG.SHIP_SCORE;
  game.score += pts;
  log(`ПОПАДАНИЕ: ${c.name} уничтожена. +${pts}.`, 'good');
  if (game.killed >= quota()) dayPassed();
}

function updateTorpedoes(dt) {
  for (const t of game.torpedoes.slice()) {
    t.timer -= dt;
    if (t.timer > 0) continue;
    game.torpedoes = game.torpedoes.filter((x) => x !== t);
    const target = t.target;
    target.torpedoInFlight = false;
    if (!game.contacts.includes(target)) {
      log('ЦЕЛЬ УЖЕ ПОТЕРЯНА. Торпеда ушла в глубину.', 'warn');
      continue;
    }
    if (!t.hit) {
      log(`ТОРПЕДА ПРОШЛА МИМО: ${target.name}.`, 'warn');
      continue;
    }
    destroyContact(target);
    if (game.phase !== 'playing') return;
  }
}

function updatePlayer(dt) {
  const p = game.player;
  if (p.moveLeft <= 0) return;
  const step = Math.min(dt, p.moveLeft);
  p.x += p.vx * step;
  p.y += p.vy * step;
  p.moveLeft -= step;
  if (p.moveLeft <= 0) {
    p.vx = 0;
    p.vy = 0;
  }
}

function quota() {
  return CONFIG.QUOTA[game.day - 1];
}

function resetDay() {
  game.contacts = [];
  game.torpedoes = [];
  game.killed = 0;
  game.timeLeft = CONFIG.DAY_LENGTH;
  game.spawnCd = 3;
  game.spawnQueue = buildWave(game.day);
  game.usedNames = new Set();
  game.player = { x: 0, y: 0, vx: 0, vy: 0, moveLeft: 0 };
}

function dayPassed() {
  saveBest();
  if (game.day >= CONFIG.QUOTA.length) {
    campaignWon();
    return;
  }
  game.hull = Math.min(CONFIG.HULL_MAX, game.hull + CONFIG.HULL_REPAIR);
  game.phase = 'transition';
  game.transitionNext = 'nextDay';
  game.transitionLeft = CONFIG.TRANSITION_TIME;
  log(`ДЕНЬ ${game.day} ПРОЙДЕН. Корпус +${CONFIG.HULL_REPAIR}. Следующий день...`, 'good');
  showOverlay(`ДЕНЬ ${game.day} ПРОЙДЕН`, `Корпус восстановлен: +${CONFIG.HULL_REPAIR}%.`, false);
}

function dayFailed() {
  game.phase = 'transition';
  game.transitionNext = 'retry';
  game.transitionLeft = CONFIG.TRANSITION_TIME;
  log('ДЕНЬ ПРОВАЛЕН. Время вышло. Миссия повторяется.', 'alarm');
  playAlarm();
  showOverlay(`ДЕНЬ ${game.day} ПРОВАЛЕН`, 'Миссия повторяется.', false);
}

function finishTransition() {
  if (game.transitionNext === 'nextDay') game.day++;
  resetDay();
  game.phase = 'playing';
  hideOverlay();
  log(`ДЕНЬ ${game.day}. Квота: ${quota()} целей.`, 'info');
}

function gameOver(reason) {
  game.phase = 'over';
  saveBest();
  log(`ИГРА ОКОНЧЕНА. ${reason}`, 'alarm');
  showOverlay(
    'ИГРА ОКОНЧЕНА',
    `${reason}\n\nСЧЁТ: ${game.score}\nДЕНЬ: ${game.day}\n\nЛУЧШИЙ СЧЁТ: ${best.score}\nЛУЧШИЙ ДЕНЬ: ${best.day}`,
    true
  );
}

function campaignWon() {
  game.phase = 'won';
  log('КАМПАНИЯ ПРОЙДЕНА. Глубина сохранена.', 'good');
  showOverlay(
    'КАМПАНИЯ ПРОЙДЕНА',
    `Все ${CONFIG.QUOTA.length} дней пройдены.\n\nСЧЁТ: ${game.score}\n\nЛУЧШИЙ СЧЁТ: ${best.score}\nЛУЧШИЙ ДЕНЬ: ${best.day}`,
    true
  );
}

// ===== СОХРАНЕНИЕ РЕКОРДОВ =====
function loadBest() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    if (raw) Object.assign(best, JSON.parse(raw));
  } catch (e) {
    /* localStorage недоступен — рекорды только на сессию */
  }
}

function saveBest() {
  best.score = Math.max(best.score, game.score);
  best.day = Math.max(best.day, game.day);
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(best));
  } catch (e) {
    /* см. loadBest */
  }
}

// ===== ИГРОВОЙ ПРОЦЕСС =====
function newGame() {
  game = {
    phase: 'playing',
    day: 1,
    hull: CONFIG.HULL_MAX,
    score: 0,
    killed: 0,
    timeLeft: CONFIG.DAY_LENGTH,
    gameTime: 0,
    beam: 0,
    sweepCd: 0,
    spawnCd: 3,
    nextId: 1,
    usedNames: new Set(),
    contacts: [],
    torpedoes: [],
    player: { x: 0, y: 0, vx: 0, vy: 0, moveLeft: 0 },
    words: {
      radar: pickWord('radar'),
      ident: pickWord('ident'),
      fire: pickWord('fire'),
      move: pickWord('move'),
    },
    transitionLeft: 0,
    transitionNext: null,
  };
  resetDay();
  refreshWords();
}

const UPDATE_STEPS = [updatePlayer, sweepBeam, updateSpawner, updateContacts, updateTorpedoes];

function update(dt) {
  game.gameTime += dt;
  game.sweepCd = Math.max(0, game.sweepCd - dt);
  if (game.phase === 'transition') {
    game.transitionLeft -= dt;
    if (game.transitionLeft <= 0) finishTransition();
    return;
  }
  if (game.phase !== 'playing') return;
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    dayFailed();
    return;
  }
  for (const step of UPDATE_STEPS) {
    step(dt);
    if (game.phase !== 'playing') return;
  }
}

// ===== ВВОД =====
ui.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = ui.input.value;
  if (text.trim()) {
    history.push(text);
    if (history.length > 20) history.shift();
  }
  historyPos = history.length;
  ui.input.value = '';
  handleCommand(text);
});

ui.input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (historyPos > 0) {
      historyPos--;
      ui.input.value = history[historyPos];
    }
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (historyPos < history.length) {
      historyPos++;
      ui.input.value = historyPos < history.length ? history[historyPos] : '';
    }
  } else if (e.key === 'Tab') {
    e.preventDefault();
    autocomplete();
  } else if (e.key === 'Escape') {
    ui.input.value = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'm') {
    e.preventDefault();
    toggleSound();
  }
});

ui.soundBtn.addEventListener('click', toggleSound);

document.addEventListener('click', (e) => {
  if (e.target !== ui.soundBtn) ui.input.focus();
});

ui.overlayBtn.addEventListener('click', () => {
  ui.log.textContent = '';
  newGame();
  hideOverlay();
  log('НОВАЯ МИССИЯ. Командир на мостике.', 'good');
  ui.input.focus();
});

// ===== ЗАПУСК =====
let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  renderHud();
  drawRadar();
  requestAnimationFrame(frame);
}

loadBest();
setupCanvas();
newGame();
log('──────────────────────────────', 'help');
log('   L A S T T Y P E', 'good');
log('   текстовый симулятор подлодки', 'help');
log('──────────────────────────────', 'help');
log('Радар активен. Введите help для справки.', 'info');
log(`ДЕНЬ 1. Квота: ${quota()} целей. Контакты на горизонте.`, 'info');
requestAnimationFrame(frame);
