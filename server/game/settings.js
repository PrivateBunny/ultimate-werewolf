// Validates and normalises the settings chosen on the create-room page.
const { ROLES, ROLE_ORDER } = require('../../shared/roles');
const { MIN_PLAYERS, MAX_PLAYERS } = require('./constants');
const { clamp } = require('./store');

function sanitizeSettings(raw = {}) {
  const picked = new Set(Array.isArray(raw.roles) ? raw.roles.filter((r) => ROLES[r]) : []);
  ['villager', 'werewolf'].forEach((r) => picked.add(r)); // always required
  return {
    maxPlayers: clamp(raw.maxPlayers, MIN_PLAYERS, MAX_PLAYERS, 10),
    roles: ROLE_ORDER.filter((r) => picked.has(r)),
    discussionTime: Math.round(Number(raw.discussionTime)) === 0 ? 0 : clamp(raw.discussionTime, 15, 120, 120), // 0 = discussion skipped
    votingTime: clamp(raw.votingTime, 10, 120, 45),
    phaseDelay: clamp(raw.phaseDelay, 1, 15, 5), // pause at the end of Daytime, Nighttime and Voting
    nightTime: clamp(raw.nightTime, 15, 60, 45),
    anonymousVote: !!raw.anonymousVote,
    revealRoles: raw.revealRoles !== false,
  };
}

module.exports = { sanitizeSettings };
