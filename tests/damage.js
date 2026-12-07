'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');

const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(10);
vm.runInContext('player.x = gates[0].x - 15; player.y = 250; player.invuln = 0; freq = 6; signal = 20;', h.sandbox);
h.tick(4);
if (!h.elements.get('message').textContent.includes('Press R to retry')) {
  throw new Error('Signal failure missing: ' + h.elements.get('message').textContent);
}
vm.runInContext('restartLevel();', h.sandbox);
const state = vm.runInContext('({ state: runState, signal, freq })', h.sandbox);
if (state.state !== 'play' || state.signal !== 100 || state.freq !== 3) throw new Error('Recovery failed');
console.log('damage ok - rejection decays signal, restart restores room');
