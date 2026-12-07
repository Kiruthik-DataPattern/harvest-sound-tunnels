# Harvest Sound Tunnels

A two-level puzzle about carrying a fragile signal through rooms that distort
frequency. Harvest short-lived tone pickups, match the tone each gate expects,
and reach the receiver before the signal decays.

## Run it

Open `index.html` in a browser. No build step, dependencies or network access.

## Controls

| Action | Key |
| --- | --- |
| Move | `WASD` or arrow keys |
| Restart | `R` or the restart button |

Touch controls appear on narrow screens.

## Rules

- Your signal carries a frequency from 1 to 6. Gates stay closed until the
  frequency matches the number on the gate. A rejected gate costs 30 integrity
  and pushes you back; three rejections end the run.
- Tone pickups appear on six nodes and expire after five seconds. Each one
  changes frequency by its value and restores 14 integrity.
- Level 1 is a calm room with three gates and no blockers. Level 2 adds five
  gates, two moving blockers, and four distortion rooms.
- Distortion rooms add their printed value to your frequency while you stand
  inside and remove it when you leave. The last gate is passed with your base
  tone.
- Signal integrity drains continuously (2.2/s in level 1, 3.6/s in level 2).
  Reaching the receiver with every gate open clears the room.
- Score: 50 per pickup, 250 per gate, plus 1800 per room and 5 per remaining
  integrity point. Your best score is saved locally.

## Tests

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
```

Built with plain HTML, CSS and JavaScript. No assets or libraries.
