'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');

const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });

function clearRoom() {
  const count = vm.runInContext('gates.length', h.sandbox);
  const hasZones = vm.runInContext('zones.length > 0', h.sandbox);
  for (let i = 0; i < count; i++) {
    const setFreq = hasZones ? '' : 'freq = gates[' + i + '].freq;';
    vm.runInContext(
      'player.x = gates[' + i + '].x - 15; player.y = 250; player.invuln = 0; signal = 100; ' + setFreq,
      h.sandbox
    );
    h.tick(6);
  }
  h.tick(4);
  vm.runInContext('player.x = level.receiver.x - 35; player.y = 230; player.invuln = 0; signal = 100;', h.sandbox);
  h.tick(4);
}

h.tick(10);
clearRoom();
if (h.elements.get('level').textContent !== '2 / 2') {
  throw new Error('Level 1 did not clear: ' + h.elements.get('message').textContent);
}
h.tick(10);
clearRoom();
if (!h.elements.get('message').textContent.includes('Signal delivered')) {
  throw new Error('Completion missing: ' + h.elements.get('message').textContent);
}
console.log('progression ok - both tunnels delivered');
