'use client';
import { PHASES } from './phases';

// The full-screen title card (NIGHTTIME, DAYTIME, DISCUSSION, VOTING, GAME OVER). It only draws the card;
// useStageTransition decides when it appears and when the screen changes behind it.
// Look: globals.css (.splash). Wording: phases.js. Timing: shared/transition.js.
export default function PhaseSplash({ splash }) {
  if (!splash) return null;
  const P = PHASES[splash.phase];
  return (
    <div className="splash" data-scene={splash.phase} key={splash.id} aria-hidden="true">
      <div className="splash-inner">
        <div className="splash-icon">{P.icon}</div>
        <div className="splash-title">{P.title}</div>
        <div className="splash-sub">{splash.phase === 'NIGHT' ? `Night ${splash.round}` : P.sub}</div>
      </div>
    </div>
  );
}
