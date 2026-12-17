// Builds the role deck for a given number of players and scores its balance.
const { ROLES } = require('./roles');

// One werewolf per 4 players (minimum 1). Every other selected role appears once.
const wolfCount = (n) => Math.max(1, Math.floor(n / 4));
const score = (deck) => deck.reduce((sum, r) => sum + ROLES[r].points, 0);

function buildDeck(selected, n) {
  const wolves = wolfCount(n);
  const specials = selected.filter((r) => r !== 'villager' && r !== 'werewolf');
  if (wolves + specials.length > n) {
    return { error: `Too many roles for ${n} players (${wolves} werewolf + ${specials.length} special roles). Remove roles or invite more players.` };
  }
  const villagers = n - wolves - specials.length;
  const deck = [...Array(wolves).fill('werewolf'), ...specials, ...Array(villagers).fill('villager')];
  return { deck, wolves, villagers, specials, balance: score(deck) };
}

module.exports = { wolfCount, buildDeck, score };
