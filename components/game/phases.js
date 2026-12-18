// Labels for each game state. `title` and `sub` are shown by the full-screen transition (PhaseSplash).
export const PHASES = {
  REVEAL: { label: 'Your role', icon: '🎭', title: 'YOUR ROLE', sub: 'Remember it well' },
  NIGHT: { label: 'Nighttime', icon: '🌙', title: 'NIGHTTIME', sub: 'The village closes its eyes' },
  DAY: { label: 'Daytime', icon: '☀️', title: 'DAYTIME', sub: 'The sun rises' },
  DISCUSSION: { label: 'Discussion', icon: '💬', title: 'DISCUSSION', sub: 'Who is lying?' },
  VOTING: { label: 'Voting', icon: '🗳️', title: 'VOTING', sub: 'Choose who to banish' },
  RESULT: { label: 'Voting Result', icon: '⚖️', title: 'VOTING RESULT', sub: 'The ballots are counted' }, // no title card (see SPLASH_PHASES in shared/transition.js); the screen just gets darker
  ENDED: { label: 'Game over', icon: '🏁', title: 'GAME OVER', sub: 'The story ends' },
};
