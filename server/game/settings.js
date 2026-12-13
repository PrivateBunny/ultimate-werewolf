// Validates and normalises the settings chosen on the create-room page.
const { ROLES, ROLE_ORDER } = require('../../shared/roles');
const { MIN_PLAYERS, MAX_PLAYERS } = require('./constants');
const { clamp } = require('./store');

function sanitizeSettings(raw = {}) {
  const picked = new Set(Array.isArray(raw.roles) ? raw.roles.filter((r) => ROLES[r]) : []);
  ['villager', 'werewolf', 'seer'].forEach((r) => picked.add(r)); // always required
  return {
    maxPlayers: clamp(raw.maxPlayers, MIN_PLAYERS, MAX_PLAYERS, 10),
    roles: ROLE_ORDER.filter((r) => picked.has(r)),
    discussionTime: clamp(raw.discussionTime, 15, 900, 120),
    votingTime: clamp(raw.votingTime, 10, 300, 45),
    nightTime: clamp(raw.nightTime, 15, 180, 45),
    anonymousVote: !!raw.anonymousVote,
    revealRoles: raw.revealRoles !== false,
  };
}

module.exports = { sanitizeSettings };
