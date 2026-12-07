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
    drain: 2.5,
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
    drain: 4,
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