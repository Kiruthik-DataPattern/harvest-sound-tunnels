# Headless checks

Run from the project root with Node (no packages required):

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
```

`harness.js` stubs the DOM and canvas and drives the real fixed-step loop.
Progression matches every gate tone, crosses the room and verifies both level
transitions. The damage test rejects a gate at low integrity and checks failure
and restart.
