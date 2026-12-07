'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');

const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(30);
vm.runInContext('input.right = true; input.down = true;', h.sandbox);
h.tick(90);
vm.runInContext('input.right = false; input.down = false; restartLevel();', h.sandbox);
h.tick(30);
const state = vm.runInContext('({ level: levelIndex, state: runState, freq, signal, x: player.x })', h.sandbox);
if (state.level !== 0 || state.state !== 'play' || state.freq !== 3 || state.x !== 64) {
  throw new Error('Restart failed: ' + JSON.stringify(state));
}
console.log('smoke ok - diagonal movement and restart');
