// Builds the role deck for a given number of players and scores its balance.
const { ROLES } = require('./roles');

// Werewolves: 'auto' picks by the number of players (under 7 -> 1, 7 to 10 -> 2, over 10 -> 3);
// otherwise the host chose 1 to 3 by hand. Every other selected role appears once.
const MAX_WOLVES = 3;
const wolfCount = (n, setting = 'auto') => {
  if (setting !== 'auto' && Number(setting) >= 1) return Math.min(MAX_WOLVES, Math.round(Number(setting)));
  return n < 7 ? 1 : n <= 10 ? 2 : 3;
};
const score = (deck) => deck.reduce((sum, r) => sum + ROLES[r].points, 0);

function buildDeck(selected, n, wolfSetting = 'auto') {
  const wolves = wolfCount(n, wolfSetting);
  if (wolves * 2 >= n) return { error: `${wolves} ${wolves === 1 ? 'werewolf is' : 'werewolves are'} too many for ${n} players (the wolves would win at once).` };
  const specials = selected.filter((r) => r !== 'villager' && r !== 'werewolf');
  if (wolves + specials.length > n) {
    return { error: `Too many roles for ${n} players (${wolves} werewolf + ${specials.length} special roles). Remove roles or invite more players.` };
  }
  const villagers = n - wolves - specials.length;
  const deck = [...Array(wolves).fill('werewolf'), ...specials, ...Array(villagers).fill('villager')];
  return { deck, wolves, villagers, specials, balance: score(deck) };
}

module.exports = { MAX_WOLVES, wolfCount, buildDeck, score };
