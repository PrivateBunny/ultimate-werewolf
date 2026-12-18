// Tunable game constants.
module.exports = {
  MIN_PLAYERS: 4,
  MAX_PLAYERS: 10,
  REVEAL_MS: require('../../shared/transition').REVEAL_MS, // everyone's full-screen role card at the start of the game (5s); played by the browser before the first NIGHTTIME card
  RESULT_MS: 12000, // "Voting Result" screen
  // The pause at the end of Daytime, Nighttime and Voting is a room setting (phaseDelay, 1-15 seconds, default 5).
  HUNTER_MS: 20000, // hunter's final shot window
  AFTER_HUNTER_MS: 6000,
};
