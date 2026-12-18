// Labels for each game state. `title` and `sub` are shown by the full-screen transition (PhaseSplash).
// A state with `img` shows that picture (public/imgs, 1920x1080, title already drawn on it) instead; `bg` is the
// picture's edge colour, used to fill the bars when the screen is much taller than 16:9 (phones in portrait).
export const PHASES = {
  REVEAL: { label: 'Your role', icon: '🎭', title: 'YOUR ROLE', sub: 'Remember it well' },
  NIGHT: { label: 'Nighttime', icon: '🌙', title: 'NIGHTTIME', sub: 'The village closes its eyes', img: '/imgs/bg-nighttime.webp', bg: '#322f91' },
  DAY: { label: 'Daytime', icon: '☀️', title: 'DAYTIME', sub: 'The sun rises', img: '/imgs/bg-daytime.webp', bg: '#30803e' },
  DISCUSSION: { label: 'Discussion', icon: '💬', title: 'DISCUSSION', sub: 'Who is lying?' },
  VOTING: { label: 'Voting', icon: '🗳️', title: 'VOTING', sub: 'Choose who to banish', img: '/imgs/bg-voting.webp', bg: '#a32a2a' },
  RESULT: { label: 'Voting Result', icon: '⚖️', title: 'VOTING RESULT', sub: 'The ballots are counted', noSplash: true }, // no transition card; the screen just gets darker
  ENDED: { label: 'Game over', icon: '🏁', title: 'GAME OVER', sub: 'The story ends' },
};