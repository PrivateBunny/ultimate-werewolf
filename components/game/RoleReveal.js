'use client';
import { ROLES } from '@/shared/roles';

export const WIN_TEXT = {
  wolves: 'You win when the werewolves equal or outnumber everyone else.',
  village: 'You win when every werewolf is gone.',
  other: 'You win only if you are killed. The other teams can still win too.',
  moderator: 'You do not play. Narrate, keep the game moving, and watch every secret unfold.',
};

// Full-screen role card shown to everyone at the start of the game (5s, then the NIGHTTIME card covers it).
// Driven by useStageTransition; colors per team: globals.css (.reveal[data-team]).
export default function RoleReveal({ reveal }) {
  if (!reveal) return null;
  const role = ROLES[reveal.role];
  if (!role) return null;
  return (
    <div className="reveal" data-team={role.team} key={reveal.id} role="dialog" aria-modal="true" aria-label="Your role">
      <div className="reveal-inner">
        <div className="reveal-icon">{role.emoji}</div>
        <div className="reveal-kicker">{role.team === 'moderator' ? 'You are the' : 'Your role'}</div>
        <div className="reveal-name">{role.name}</div>
        <p className="reveal-desc">{role.desc}</p>
        <p className="reveal-win">{WIN_TEXT[role.team]}</p>
      </div>
    </div>
  );
}
