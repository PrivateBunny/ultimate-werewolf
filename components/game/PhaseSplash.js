'use client';
import { useEffect, useRef, useState } from 'react';
import { PHASES } from './phases';

const FALLBACK_MS = 3500; // safety net in case the CSS animation never fires its end event

// Full-screen title card that fades in, holds, then fades out whenever the game state changes
// (NIGHTTIME, DAYTIME, DISCUSSION, VOTING, VOTING RESULT, GAME OVER). It removes itself when its
// animation ends. Edit the look in globals.css (.splash) and the wording in phases.js.
export default function PhaseSplash({ phase, round, quiet = false }) {
  const [splash, setSplash] = useState(null);
  const [badImgs, setBadImgs] = useState({}); // pictures that failed to load: fall back to the text card
  const prev = useRef(null);
  const roundRef = useRef(round);
  roundRef.current = round;
  const quietRef = useRef(quiet);
  quietRef.current = quiet; // a skipped vote shows its own 3-second message instead of the title card

  useEffect(() => { // load the pictures ahead of time so the first card doesn't pop in late
    Object.values(PHASES).forEach((p) => { if (p.img) new Image().src = p.img; });
  }, []);

  useEffect(() => {
    if (prev.current === phase) return;
    const first = prev.current === null;
    prev.current = phase;
    if (quietRef.current || phase === 'REVEAL' || PHASES[phase].noSplash) return; // no card: the role reveal has its own display, the vote result just darkens the screen
    // After a page refresh, skip the card. At the very start of a game (night 1), show it.
    if (first && !(phase === 'NIGHT' && roundRef.current === 1)) return;
    const id = `${phase}-${roundRef.current}`;
    setSplash({ id, phase, round: roundRef.current });
    setTimeout(() => setSplash((s) => (s && s.id === id ? null : s)), FALLBACK_MS);
  }, [phase]);

  if (!splash) return null;
  const P = PHASES[splash.phase];
  if (P.img && !badImgs[P.img]) {
    return (
      <div className="splash splash-img" key={splash.id} aria-hidden="true" style={{ background: P.bg }} onAnimationEnd={() => setSplash(null)}>
        <img src={P.img} alt="" onError={() => setBadImgs((b) => ({ ...b, [P.img]: true }))} />
      </div>
    );
  }
  return (
    <div className="splash" key={splash.id} aria-hidden="true">
      <div className="splash-inner" onAnimationEnd={() => setSplash(null)}>
        <div className="splash-icon">{P.icon}</div>
        <div className="splash-title">{P.title}</div>
        <div className="splash-sub">{splash.phase === 'NIGHT' ? `Night ${splash.round}` : P.sub}</div>
      </div>
    </div>
  );
}