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