// Role definitions imported from Werewolf.xlsx (tab "Roles"). Typos in the sheet were corrected.
// points = "role impact on village": positive helps the village, negative helps the wolves.
// Shared by the server (require) and the UI (import).

const ROLES = {
  villager: { id: 'villager', name: "Villager", team: 'village', emoji: '🧑‍🌾', points: 1, required: true,
    desc: "No abilities" },
  seer: { id: 'seer', name: "Seer", team: 'village', emoji: '🔮', points: 7, required: false,
    desc: "For each night, checks one player to learn if they are on the wolf team or not." },
  bodyguard: { id: 'bodyguard', name: "Bodyguard", team: 'village', emoji: '🛡️', points: 3, required: false,
    desc: "For each night, the Bodyguard chooses a different player to protect (but not same player twice a row), That player cannot be killed that night. The Bodyguard may not choose himself." },
  cupid: { id: 'cupid', name: "Cupid", team: 'village', emoji: '💘', points: -3, required: false,
    desc: "First night, Game moderator awake cupid and points at two player (which can be himself). Those player become soulmate. If one of them dies, the other dies instantly. (Lynched did not count.)" },
  diseased: { id: 'diseased', name: "Diseased", team: 'village', emoji: '🤢', points: 3, required: false,
    desc: "If the werewolves eat the Diseased player, werewolves could not eat other player on the following night." },
  hunter: { id: 'hunter', name: "Hunter", team: 'village', emoji: '🏹', points: 3, required: false,
    desc: "If the hunter is killed (during the day or night), he immediately fires his weapon at a target by pointing at a player to kill them or not kill anyone." },
  lycan: { id: 'lycan', name: "Lycan", team: 'village', emoji: '🐕', points: -1, required: false,
    desc: "Appear to be a werewolf to the Seer even though she's not." },
  mayor: { id: 'mayor', name: "Mayor", team: 'village', emoji: '🎖️', points: 2, required: false,
    desc: "When voting to lynch the player. The votes counts as twice" },
  oldhag: { id: 'oldhag', name: "Old Hag", team: 'village', emoji: '🧙‍♀️', points: 1, required: false,
    desc: "For each night, the Old Hag places a pox on a player; the player must leave the game area for one day, and may not take place in discussion, lynching or any other activities during day (Also safe from hunter's shot)" },
  priest: { id: 'priest', name: "Priest", team: 'village', emoji: '⛪', points: 3, required: false,
    desc: "One night during the game, the Priest may choose any player to be protected by holy power. The next attempt to kill that player by any means fails. The Priest may not chose himself. If the Priest dies after \"blessing\" someone, that player still protected" },
  prince: { id: 'prince', name: "Prince", team: 'village', emoji: '👑', points: 3, required: false,
    desc: "The first time this player is voted to be lynched, he is revealed as the Prince, and does not get lynched. The Village falls asleep immediately after this failed lynching." },
  spellcaster: { id: 'spellcaster', name: "Spellcaster", team: 'village', emoji: '🪄', points: 1, required: false,
    desc: "For each night, the spellcaster may choose one player to be muted for the following day (they may not speak, but may still vote). The spellcaster may choose to mute themselves, but may not mute the same player twice in a single game." },
  toughguy: { id: 'toughguy', name: "Tough Guy", team: 'village', emoji: '💪', points: 3, required: false,
    desc: "If targeted by the Werewolves, die the following night (instead of the same night he was attacked). The players are told that no one has died the previous night." },
  witch: { id: 'witch', name: "Witch", team: 'village', emoji: '🧪', points: 4, required: false,
    desc: "Once per game, The Witch may use her power to heal or attack someone at night." },
  werewolf: { id: 'werewolf', name: "Werewolf", team: 'wolves', emoji: '🐺', points: -6, required: true,
    desc: "The werewolves learn the identity of the other werewolves at the first night, the werewolves must agree on a target to be kill. If the Werewolves spend more than 1 minutes on determining a target for the night, they do not get any target on that night." },
  sorcerer: { id: 'sorcerer', name: "Sorcerer", team: 'wolves', emoji: '🔥', points: -3, required: false,
    desc: "The sorcerer looks for the Seer each night. The werewolves do not know who the Sorcerer is, and the Sorcere does not know who the Werewolves are. The Seer sees the Sorcerer as a Villager." },
  tanner: { id: 'tanner', name: "Tanner", team: 'other', emoji: '🪢', points: 1, required: false,
    desc: "The Tanner only wins if he is killed. Victory conditions for the other teams are still present." },
  // Not dealt to players: whoever hosts the room narrates and controls the game.
  moderator: { id: 'moderator', name: 'Game Moderator', team: 'moderator', emoji: '🎙️', points: 0, required: false,
    desc: 'Narrates and controls the game. Sees every role, calls each role awake at night, and does not play.' },
};

// Roles the host can pick in the create-room page (Villager, Werewolf and Seer are always on).
const ROLE_ORDER = ["villager", "werewolf", "seer", "bodyguard", "cupid", "diseased", "hunter", "lycan", "mayor", "oldhag", "priest", "prince", "spellcaster", "toughguy", "witch", "sorcerer", "tanner"];

const TEAM_LABELS = { village: 'Villager team', wolves: 'Werewolves', other: 'Other teams' };

// Night calling order from Werewolf.xlsx (tab "Roll Calling Order"):
//   Priest, Bodyguard, Werewolves, Witch, Seer, Spellcaster, Old Hag.
// Two roles have night abilities but are not on that sheet, so they were slotted in:
//   Cupid (first night only, before everyone, as described in the Roles tab) and
//   Sorcerer (right after the Seer, because the Sorcerer looks for the Seer).
const CALL_ORDER = ['cupid', 'priest', 'bodyguard', 'werewolf', 'witch', 'seer', 'sorcerer', 'spellcaster', 'oldhag'];

module.exports = { ROLES, ROLE_ORDER, TEAM_LABELS, CALL_ORDER };
