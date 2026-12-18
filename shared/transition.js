// The state-change transition, shared by the server (timers) and the browser (animation):
//
//   old screen  ──fade in──▶ 100% ──── GAP (the screen changes underneath) ────▶ fade out ──▶ new screen
//        1 s                         2 s                                           1 s
//
// The title card starts fading in over the old screen, is fully opaque while the game switches to the new
// screen behind it, stays opaque for the gap, then fades out to reveal the new screen. The new screen is
// hidden (or half hidden) for FADE_IN + GAP, so the server adds that time to the new phase's timer.
// If you change these numbers, update the `splash-seq` animation length in app/globals.css (FADE_IN + GAP + FADE_OUT).
const FADE_IN_MS = 1000;
const GAP_MS = 2000;
const FADE_OUT_MS = 1000;
const TOTAL_MS = FADE_IN_MS + GAP_MS + FADE_OUT_MS;
const HIDDEN_MS = FADE_IN_MS + GAP_MS; // time the new phase runs before anyone can see it
// At the start of the game everyone first sees their role full-screen for REVEAL_MS; then the NIGHTTIME card
// fades in OVER the role screen (so the role screen is covered, not faded out), and plays as usual.
const REVEAL_MS = 5000;
const SPLASH_PHASES = ['NIGHT', 'DAY', 'DISCUSSION', 'VOTING', 'ENDED']; // phases that get the transition

module.exports = { REVEAL_MS, FADE_IN_MS, GAP_MS, FADE_OUT_MS, TOTAL_MS, HIDDEN_MS, SPLASH_PHASES };
