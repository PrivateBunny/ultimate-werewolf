'use client';
import { useEffect, useRef, useState } from 'react';
import { REVEAL_MS, FADE_IN_MS, TOTAL_MS, SPLASH_PHASES } from '@/shared/transition';

// Plays the state-change sequence (see shared/transition.js):
//   1. the title card fades in over the OLD screen (the old state stays on screen),
//   2. once the card is fully opaque the screen switches to the NEW state behind it,
//   3. the card holds for the gap, then fades out to reveal the new screen.
// Returns { shown, splash, reveal }: `shown` is the state the UI should render, `splash` describes the card to draw
// (or null). While no transition is running, `shown` simply follows the live state.
export default function useStageTransition(live) {
  const [shown, setShown] = useState(live);
  const [splash, setSplash] = useState(null);
  const [reveal, setReveal] = useState(null); // { id, role } while the game-start role card is up
  const r = useRef({ live, shown: live, running: false, switched: false, timers: [] });
  r.current.live = live;

  useEffect(() => () => r.current.timers.forEach(clearTimeout), []);

  const show = (st) => { r.current.shown = st; setShown(st); };
  const wantsCard = (st) => SPLASH_PHASES.includes(st.phase);

  function start(target) {
    const s = r.current;
    s.running = true; s.switched = false;
    // The very first night of a game: everyone's role card first (full-screen, REVEAL_MS), then the NIGHTTIME card
    // fades in over it. The screen under the role card switches to the game as soon as the card is opaque.
    const intro = target.phase === 'NIGHT' && target.round === 1 && s.shown.phase !== 'NIGHT' && target.me && target.me.role ? REVEAL_MS : 0;
    if (intro) {
      setReveal({ id: `reveal-${Date.now()}`, role: target.me.role });
      s.timers.push(setTimeout(() => { s.switched = true; show(s.live); }, 700));
    }
    s.timers.push(setTimeout(() => {
      setSplash({ id: `${target.phase}-${target.round}-${Date.now()}`, phase: target.phase, round: target.round });
    }, intro));
    s.timers.push(setTimeout(() => { s.switched = true; show(s.live); setReveal(null); }, intro + FADE_IN_MS)); // card is opaque: switch screens
    s.timers.push(setTimeout(() => {
      s.running = false; setSplash(null);
      if (s.live && s.shown.phase !== s.live.phase) { // the phase moved on during the card (e.g. a moderator skip)
        if (wantsCard(s.live)) start(s.live); else show(s.live);
      } else if (s.shown !== s.live) show(s.live);
    }, intro + TOTAL_MS));
  }

  useEffect(() => {
    const s = r.current;
    if (!live) { show(null); return; }
    if (!s.shown) { show(live); return; } // first state (also after a refresh): no transition
    if (s.running) { // before the switch the old screen stays frozen; after it, follow the live state of the same phase
      if (s.switched && s.shown.phase === live.phase) show(live);
      return;
    }
    if (s.shown.phase === live.phase || !wantsCard(live)) show(live); // same phase, or e.g. the vote result: no card
    else start(live);
  }, [live]);

  return { shown: shown || live, splash, reveal };
}
