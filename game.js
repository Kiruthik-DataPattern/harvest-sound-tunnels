'use strict';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

const COLORS = {
  bg: '#101519', grid: '#1a2328', wall: '#2b3a41', paper: '#e6e4d8',
  muted: '#939b9c', tone: '#79c7b5', amber: '#d9b26b', red: '#d8614c',
  violet: '#9d8fc9', ink: '#14191d'
};
const MOVE = 215;
const PLAYER_W = 20;
const PLAYER_H = 26;
const GATE_W = 16;
const ROOM = { x: 24, y: 84, w: W - 48, h: H - 120 };

const LEVELS = [
  {
    name: 'Calm Room',
    startFreq: 3,
    drain: 2.2,
    gates: [{ x: 300, freq: 2 }, { x: 540, freq: 3 }, { x: 770, freq: 4 }],
    nodes: [
      { x: 190, y: 180 }, { x: 220, y: 400 }, { x: 420, y: 160 },
      { x: 450, y: 420 }, { x: 665, y: 180 }, { x: 690, y: 410 }
    ],
    zones: [], blockers: [],
    receiver: { x: 915, y: 270 }
  },
  {
    name: 'Distortion Run',
    startFreq: 3,
    drain: 3.6,
    gates: [{ x: 240, freq: 4 }, { x: 430, freq: 2 }, { x: 600, freq: 4 }, { x: 770, freq: 2 }, { x: 870, freq: 3 }],
    nodes: [
      { x: 120, y: 150 }, { x: 330, y: 400 }, { x: 500, y: 150 },
      { x: 560, y: 430 }, { x: 720, y: 400 }, { x: 820, y: 160 }
    ],
    zones: [
      { x: 170, y: 210, w: 54, h: 130, delta: 1 },
      { x: 360, y: 160, w: 54, h: 130, delta: -1 },
      { x: 520, y: 310, w: 54, h: 130, delta: 1 },
      { x: 690, y: 200, w: 54, h: 130, delta: -1 }
    ],
    blockers: [
      { x: 340, y: 90, w: 12, h: 110, minY: 90, maxY: 360, dir: 1, speed: 86 },
      { x: 660, y: 300, w: 12, h: 110, minY: 100, maxY: 400, dir: -1, speed: 104 }
    ],
    receiver: { x: 920, y: 270 }
  }
];

const dom = {
  level: document.getElementById('level'),
  gates: document.getElementById('gates'),
  signal: document.getElementById('signal'),
  freq: document.getElementById('freq'),
  best: document.getElementById('best'),
  signalBar: document.getElementById('signalBar'),
  time: document.getElementById('time'),
  objective: document.getElementById('objective'),
  message: document.getElementById('message'),
  restart: document.getElementById('restart')
};
const input = { left: false, right: false, up: false, down: false };
const VALUES = [-1, 1, 1, -1, 2, -1];
let levelIndex = 0;
let level = null;
let player = null;
let gates = [];
let zones = [];
let pickups = [];
let blockers = [];
let freq = 3;
let signal = 100;
let gatesOpen = 0;
let runState = 'play';
let score = 0;
let elapsed = 0;
let levelTime = 0;
let spawnClock = 1.2;
let spawnIndex = 0;
let banner = { text: '', timer: 0 };
let shake = 0;
let accumulator = 0;
let lastTime = 0;
let paused = false;
let hudClock = 0;
let audio = null;
let gateFlash = 0;
let bestScore = 0;
try { bestScore = Number(localStorage.getItem('harvestSoundBest') || 0) || 0; } catch (error) { bestScore = 0; }

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}
function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function setMessage(text) {
  dom.message.textContent = text;
  dom.message.classList.toggle('alert', /decay|distort|hit|fail|lost|locked/i.test(text));
}

function loadLevel(index) {
  levelIndex = index;
  level = LEVELS[index];
  levelTime = 0;
  freq = level.startFreq;
  signal = 100;
  gatesOpen = 0;
  spawnClock = 1.2;
  spawnIndex = 0;
  pickups = [];
  runState = 'play';
  shake = 0;
  banner = { text: level.name, timer: 1.8 };
  player = { x: 64, y: 258, w: PLAYER_W, h: PLAYER_H, invuln: 0 };
  gates = level.gates.map((gate) => ({ x: gate.x, freq: gate.freq, open: false }));
  zones = level.zones.map((zone) => ({ x: zone.x, y: zone.y, w: zone.w, h: zone.h, delta: zone.delta, inside: false }));
  blockers = level.blockers.map((blocker) => ({ ...blocker }));
  setMessage(level.hint || 'Match each gate tone, then reach the receiver.');
  syncHud();
}

function restartLevel() { loadLevel(levelIndex); }
function startRun() { score = 0; elapsed = 0; loadLevel(0); }

function syncHud() {
  dom.level.textContent = (levelIndex + 1) + ' / 2';
  dom.gates.textContent = gatesOpen + ' / ' + gates.length;
  dom.signal.textContent = Math.max(0, Math.round(signal)) + '%';
  dom.freq.textContent = String(freq);
  dom.best.textContent = String(bestScore).padStart(4, '0');
  dom.signalBar.style.width = Math.max(0, signal) + '%';
  dom.signalBar.style.background = signal < 30 ? '#d8614c' : '#79c7b5';
  dom.time.textContent = formatTime(elapsed);
  dom.objective.textContent = 'Frequency ' + freq + '. Next gate needs ' +
    (gates.find((gate) => !gate.open) ? gates.find((gate) => !gate.open).freq : 'nothing') +
    '. Reach the receiver.';
}
function ensureAudio() {
  if (!audio) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) audio = new AudioCtor();
  }
  if (audio && audio.state === 'suspended') audio.resume();
}
function playTone(kind) {
  if (!audio) return;
  const presets = {
    pickup: [620, 0.08, 'sine', 0.04],
    gate: [760, 0.12, 'triangle', 0.045],
    fail: [120, 0.2, 'sawtooth', 0.05],
    clear: [560, 0.2, 'triangle', 0.05]
  };
  const p = presets[kind];
  if (!p) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = p[2];
  osc.frequency.setValueAtTime(p[0], audio.currentTime);
  gain.gain.setValueAtTime(p[3], audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + p[1]);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + p[1]);
}

const KEY_MAP = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down'
};

window.addEventListener('keydown', (event) => {
  ensureAudio();
  if (event.code === 'KeyR') { restartLevel(); return; }
  const action = KEY_MAP[event.code];
  if (action) { event.preventDefault(); input[action] = true; }
});
window.addEventListener('keyup', (event) => {
  const action = KEY_MAP[event.code];
  if (action) { event.preventDefault(); input[action] = false; }
});
window.addEventListener('blur', () => {
  input.left = input.right = input.up = input.down = false;
  paused = true;
});
window.addEventListener('focus', () => { paused = false; });

for (const button of document.querySelectorAll('[data-key]')) {
  const action = button.dataset.key;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    ensureAudio();
    button.setPointerCapture(event.pointerId);
    input[action] = true;
  });
  button.addEventListener('pointerup', () => { input[action] = false; });
  button.addEventListener('pointercancel', () => { input[action] = false; });
}
dom.restart.addEventListener('click', restartLevel);
function updatePlayer(dt) {
  if (runState !== 'play') return;
  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (dx !== 0 && dy !== 0) { dx *= 0.707; dy *= 0.707; }
  player.x = clamp(player.x + dx * MOVE * dt, ROOM.x, ROOM.x + ROOM.w - player.w);
  player.y = clamp(player.y + dy * MOVE * dt, ROOM.y, ROOM.y + ROOM.h - player.h);
  player.invuln = Math.max(0, player.invuln - dt);
}

function damageSignal(amount) {
  signal -= amount;
  player.invuln = 1.1;
  shake = REDUCE_MOTION ? 0 : 1;
  playTone('fail');
  if (signal <= 0) {
    signal = 0;
    runState = 'fail';
    setMessage('The signal decayed. Press R to retry.');
  }
}

function updateGates(dt) {
  if (runState !== 'play') return;
  for (const gate of gates) {
    if (gate.open) continue;
    const rect = { x: gate.x, y: ROOM.y, w: GATE_W, h: ROOM.h };
    if (!overlap(player, rect)) continue;
    if (freq === gate.freq) {
      gate.open = true;
      gatesOpen++;
      gateFlash = 0.3;
      score += 250;
      playTone('gate');
      setMessage('Gate open. Tone ' + gate.freq + ' accepted.');
      continue;
    }
    if (player.x + player.w / 2 < gate.x + GATE_W / 2) player.x = gate.x - player.w;
    else player.x = gate.x + GATE_W;
    if (player.invuln <= 0) {
      damageSignal(30);
      if (runState === 'play') setMessage('Gate rejected tone ' + freq + '. It expects ' + gate.freq + '.');
    }
  }
}

function updateZones() {
  if (runState !== 'play') return;
  for (const zone of zones) {
    const inside = overlap(player, zone);
    if (inside && !zone.inside) {
      zone.inside = true;
      freq = clamp(freq + zone.delta, 1, 6);
      setMessage('Distortion room: frequency ' + (zone.delta > 0 ? 'raised' : 'lowered') + '.');
    } else if (!inside && zone.inside) {
      zone.inside = false;
      freq = clamp(freq - zone.delta, 1, 6);
    }
  }
}

function updatePickups(dt) {
  if (runState !== 'play') return;
  spawnClock -= dt;
  if (spawnClock <= 0) {
    spawnClock = 2.2;
    const node = level.nodes[spawnIndex % level.nodes.length];
    const value = VALUES[spawnIndex % VALUES.length];
    spawnIndex++;
    if (!pickups.some((p) => p.active && p.node === node)) {
      pickups.push({ node, x: node.x, y: node.y, value, ttl: 5, active: true, taken: false });
    }
  }
  for (const pickup of pickups) {
    if (!pickup.active) continue;
    pickup.ttl -= dt;
    if (pickup.ttl <= 0) { pickup.active = false; continue; }
    const box = { x: pickup.x - 13, y: pickup.y - 13, w: 26, h: 26 };
    if (!pickup.taken && overlap(player, box)) {
      pickup.taken = true;
      pickup.active = false;
      freq = clamp(freq + pickup.value, 1, 6);
      signal = Math.min(100, signal + 14);
      score += 50;
      playTone('pickup');
      setMessage('Tone harvested: ' + (pickup.value > 0 ? '+' : '') + pickup.value + '. Frequency ' + freq + '.');
    }
  }
}

function updateBlockers(dt) {
  if (runState !== 'play') return;
  for (const blocker of blockers) {
    blocker.y += blocker.dir * blocker.speed * dt;
    if (blocker.y <= blocker.minY) { blocker.y = blocker.minY; blocker.dir = 1; }
    if (blocker.y + blocker.h >= blocker.maxY) { blocker.y = blocker.maxY - blocker.h; blocker.dir = -1; }
    if (player.invuln <= 0 && overlap(player, blocker)) {
      damageSignal(24);
      if (runState === 'play') setMessage('A moving blocker clipped the signal.');
    }
  }
}

function updateReceiver() {
  if (runState !== 'play') return;
  const receiver = { x: level.receiver.x - 20, y: level.receiver.y - 60, w: 40, h: 120 };
  if (!overlap(player, receiver)) return;
  if (gatesOpen < gates.length) {
    setMessage('Receiver locked. ' + (gates.length - gatesOpen) + ' gates still closed.');
    return;
  }
  score += 1800 + Math.round(signal * 5);
  playTone('clear');
  if (levelIndex === 0) {
    loadLevel(1);
    setMessage('Distortion run. Rooms shift your tone; blockers drain it.');
  } else {
    runState = 'complete';
    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem('harvestSoundBest', String(bestScore)); } catch (error) { /* storage optional */ }
    }
    setMessage('Signal delivered. Press R to run again.');
  }
}
function drawBackground() {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 48; x < W; x += 48) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
  for (let y = 48; y < H; y += 48) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
  ctx.stroke();

  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = 2;
  ctx.strokeRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '10px Consolas, monospace';
  ctx.fillText('TUNNEL ' + (levelIndex === 0 ? 'A' : 'B'), ROOM.x + 4, ROOM.y - 10);
  ctx.fillText('MATCH THE BADGE TONE', ROOM.x, H - 24);
  ctx.textAlign = 'right';
  ctx.fillText('PICKUPS EXPIRE IN 5s', ROOM.x + ROOM.w, H - 24);
  ctx.textAlign = 'left';
}

function drawZones() {
  for (const zone of zones) {
    ctx.fillStyle = zone.delta > 0 ? 'rgba(157, 143, 201, 0.12)' : 'rgba(217, 178, 107, 0.12)';
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    ctx.strokeStyle = zone.delta > 0 ? COLORS.violet : COLORS.amber;
    ctx.lineWidth = 1;
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
    ctx.fillStyle = zone.delta > 0 ? COLORS.violet : COLORS.amber;
    ctx.font = '11px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(zone.delta > 0 ? '+1 TONE' : '-1 TONE', zone.x + zone.w / 2, zone.y + zone.h / 2);
    ctx.textAlign = 'left';
  }
}

function drawGates() {
  for (const gate of gates) {
    const top = ROOM.y;
    const height = ROOM.h;
    if (gate.open) {
      if (gateFlash > 0) {
        ctx.fillStyle = 'rgba(230, 228, 216, ' + gateFlash + ')';
        ctx.fillRect(gate.x - 2, top, GATE_W + 4, height);
      }
      ctx.fillStyle = COLORS.tone;
      ctx.fillRect(gate.x, top, GATE_W, 18);
      ctx.fillRect(gate.x, top + height - 18, GATE_W, 18);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '10px Consolas, monospace';
      ctx.fillText('OPEN', gate.x - 8, top + height + 16);
    } else {
      ctx.fillStyle = 'rgba(217, 178, 107, 0.2)';
      ctx.fillRect(gate.x, top, GATE_W, height);
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 2;
      ctx.strokeRect(gate.x, top, GATE_W, height);
      ctx.fillStyle = COLORS.amber;
      for (let y = top + 10; y < top + height; y += 22) {
        ctx.fillRect(gate.x + 4, y, GATE_W - 8, 10);
      }
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(gate.x - 16, top - 4, 48, 30);
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 1;
      ctx.strokeRect(gate.x - 16, top - 4, 48, 30);
      ctx.fillStyle = COLORS.amber;
      ctx.font = '600 18px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(gate.freq), gate.x + GATE_W / 2, top + 18);
      ctx.textAlign = 'left';
    }
  }
}

function drawPickups() {
  for (const pickup of pickups) {
    if (!pickup.active) continue;
    const expiring = pickup.ttl < 1.5;
    if (expiring && Math.floor(pickup.ttl * 8) % 2 === 0) continue;
    const pulse = 0.7 + Math.sin(levelTime * 6) * 0.3;
    ctx.save();
    ctx.translate(pickup.x, pickup.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.fillStyle = 'rgba(217, 178, 107, ' + (0.1 + pulse * 0.1) + ')';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
    ctx.fillStyle = COLORS.paper;
    ctx.font = '12px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText((pickup.value > 0 ? '+' : '') + pickup.value, pickup.x, pickup.y + 4);
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pickup.x, pickup.y, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pickup.ttl / 5);
    ctx.stroke();
    ctx.textAlign = 'left';
  }
}

function drawBlockers() {
  for (const blocker of blockers) {
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(blocker.x, blocker.y, blocker.w, blocker.h);
    ctx.fillStyle = COLORS.ink;
    for (let y = blocker.y + 8; y < blocker.y + blocker.h - 4; y += 18) {
      ctx.fillRect(blocker.x + 2, y, blocker.w - 4, 6);
    }
  }
}

function drawPlayer() {
  if (player.invuln > 0 && Math.floor(player.invuln * 18) % 2 === 0) return;
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  ctx.strokeStyle = 'rgba(121, 199, 181, 0.3)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12 + i * 7 + Math.sin(levelTime * 5 + i) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.tone;
  ctx.fillRect(player.x + 3, player.y + 3, player.w - 6, player.h - 6);
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(player.x + 7, player.y + 9, 6, 6);
}

function drawReceiver() {
  const open = gatesOpen === gates.length;
  ctx.strokeStyle = open ? COLORS.tone : COLORS.muted;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(level.receiver.x, level.receiver.y, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = open ? COLORS.tone : COLORS.wall;
  ctx.beginPath();
  ctx.arc(level.receiver.x, level.receiver.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = open ? COLORS.tone : COLORS.muted;
  ctx.font = '10px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RECEIVER', level.receiver.x, level.receiver.y + 44);
  ctx.textAlign = 'left';
}

function drawBanner() {
  if (banner.timer <= 0) return;
  ctx.globalAlpha = clamp(banner.timer, 0, 1);
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(W / 2 - 160, 40, 320, 38);
  ctx.strokeStyle = 'rgba(230, 228, 216, 0.18)';
  ctx.strokeRect(W / 2 - 160, 40, 320, 38);
  ctx.fillStyle = COLORS.paper;
  ctx.font = '600 15px Segoe UI, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(banner.text, W / 2, 64);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

function drawOverlay() {
  if (runState === 'play') return;
  const cleared = runState === 'complete';
  ctx.fillStyle = 'rgba(16, 21, 25, 0.9)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(W / 2 - 230, 172, 460, 190);
  ctx.strokeStyle = cleared ? COLORS.tone : COLORS.red;
  ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - 230, 172, 460, 190);
  ctx.textAlign = 'center';
  ctx.fillStyle = cleared ? COLORS.tone : COLORS.red;
  ctx.font = '600 27px Segoe UI, Arial, sans-serif';
  ctx.fillText(cleared ? 'SIGNAL DELIVERED' : 'SIGNAL DECAYED', W / 2, 224);
  ctx.fillStyle = COLORS.paper;
  ctx.font = '14px Consolas, monospace';
  ctx.fillText('Score ' + String(score).padStart(4, '0') + '   Time ' + formatTime(elapsed), W / 2, 262);
  if (cleared) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = '12px Consolas, monospace';
    ctx.fillText('Best ' + String(bestScore).padStart(4, '0'), W / 2, 282);
  }
  ctx.fillStyle = COLORS.muted;
  ctx.font = '12px Consolas, monospace';
  ctx.fillText(cleared ? 'Press R to run again' : 'Press R to retry this room', W / 2, 310);
  ctx.textAlign = 'left';
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 6, (Math.random() - 0.5) * shake * 6);
  drawBackground();
  drawZones();
  drawGates();
  drawPickups();
  drawBlockers();
  drawReceiver();
  drawPlayer();
  ctx.restore();
  drawBanner();
  drawOverlay();
}

const STEP = 1 / 120;
function update(dt) {
  levelTime += dt;
  if (runState === 'play') elapsed += dt;
  banner.timer = Math.max(0, banner.timer - dt);
  shake = Math.max(0, shake - dt * 2.5);
  gateFlash = Math.max(0, gateFlash - dt);
  updatePlayer(dt);
  updateZones();
  updatePickups(dt);
  updateGates(dt);
  updateBlockers(dt);
  updateReceiver();
  if (runState === 'play') signal = Math.max(0, signal - level.drain * dt);
  if (runState === 'play' && signal <= 0) {
    runState = 'fail';
    setMessage('The signal decayed. Press R to retry.');
  }
  hudClock += dt;
  if (hudClock > 0.1) { hudClock = 0; syncHud(); }
}

function frame(now) {
  if (!lastTime) lastTime = now;
  let delta = (now - lastTime) / 1000;
  lastTime = now;
  if (delta > 0.1) delta = 0.1;
  if (paused) accumulator = 0;
  else accumulator += delta;
  while (!paused && accumulator >= STEP) { update(STEP); accumulator -= STEP; }
  draw();
  requestAnimationFrame(frame);
}

loadLevel(0);
requestAnimationFrame(frame);