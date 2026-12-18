'use client';
import { useEffect, useRef, useState } from 'react';
import { PHASES } from './phases';

const FALLBACK_MS = 3500; // safety net in case the CSS animation never fires its end event

// Full-screen title card that fades in, holds, then fades out whenever the game state changes
// (NIGHTTIME, DAYTIME, DISCUSSION, VOTING, VOTING RESULT, GAME OVER). It removes itself when its
// animation ends. Edit the look in globals.css (.splash) and the wording in phases.js.
export default function PhaseSplash({ phase, round, quiet = false }) {
  const [splash, setSplash] = useState(null);
  const prev = useRef(null);
  const roundRef = useRef(round);
  roundRef.current = round;
  const quietRef = useRef(quiet);
  quietRef.current = quiet; // a skipped vote shows its own 3-second message instead of the title card

  useEffect(() => {
    if (prev.current === phase) return;
    const first = prev.current === null;
    prev.current = phase;
    if (quietRef.current || phase === 'REVEAL') return; // the role card has its own full-screen display
    // After a page refresh, skip the card. At the very start of a game (night 1), show it.
    if (first && !(phase === 'NIGHT' && roundRef.current === 1)) return;
    const id = `${phase}-${roundRef.current}`;
    setSplash({ id, phase, round: roundRef.current });
    setTimeout(() => setSplash((s) => (s && s.id === id ? null : s)), FALLBACK_MS);
  }, [phase]);

  if (!splash) return null;
  const P = PHASES[splash.phase];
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
