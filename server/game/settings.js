// Validates and normalises the settings chosen on the create-room page.
const { ROLES, ROLE_ORDER } = require('../../shared/roles');
const { MIN_PLAYERS, MAX_PLAYERS } = require('./constants');
const { clamp } = require('./store');

function sanitizeSettings(raw = {}) {
  const picked = new Set(Array.isArray(raw.roles) ? raw.roles.filter((r) => ROLES[r]) : []);
  ['villager', 'werewolf'].forEach((r) => picked.add(r)); // always required
  return {
    maxPlayers: clamp(raw.maxPlayers, MIN_PLAYERS, MAX_PLAYERS, 10),
    wolves: raw.wolves === undefined || raw.wolves === 'auto' ? 'auto' : clamp(raw.wolves, 1, 3, 1), // 'auto' (by player count) or 1-3
    roles: ROLE_ORDER.filter((r) => picked.has(r)),
    discussionTime: raw.discussionTime === undefined || Math.round(Number(raw.discussionTime)) === 0 ? 0 : clamp(raw.discussionTime, 15, 120, 0), // 0 = discussion skipped (default)
    votingTime: clamp(raw.votingTime, 10, 120, 120),
    // end-of-phase pauses, in seconds (a legacy `phaseDelay` applies to the first three)
    dayDelay: clamp(raw.dayDelay ?? raw.phaseDelay, 1, 10, 5),
    nightDelay: clamp(raw.nightDelay ?? raw.phaseDelay, 1, 10, 5),
    voteDelay: clamp(raw.voteDelay ?? raw.phaseDelay, 1, 10, 5),
    resultDelay: clamp(raw.resultDelay, 1, 15, 10), // how long the "Voting Result" screen stays
    nightTime: clamp(raw.nightTime, 15, 60, 45),
    anonymousVote: raw.anonymousVote === undefined ? true : !!raw.anonymousVote, // default on
    revealRoles: !!raw.revealRoles, // default off
  };
}

module.exports = { sanitizeSettings };
