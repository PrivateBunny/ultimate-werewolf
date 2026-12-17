// Tunable game constants.
module.exports = {
  MIN_PLAYERS: 4,
  MAX_PLAYERS: 10,
  DAY_MS: 8000, // "Daytime": morning announcement
  RESULT_MS: 12000, // "Voting Result" screen
  NIGHT_END_MS: 10000, // pause after the last role acts, so the moderator can read the log before Daytime
  HUNTER_MS: 20000, // hunter's final shot window
  AFTER_HUNTER_MS: 6000,
};
