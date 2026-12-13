// Role metadata shared by the server (require) and the client (import).
const ROLES = {
  villager: { id: 'villager', name: 'Villager', team: 'village', emoji: '🧑‍🌾', required: true,
    desc: 'No special power. Listen closely, argue well, and vote out the wolves.' },
  werewolf: { id: 'werewolf', name: 'Werewolf', team: 'wolves', emoji: '🐺', required: true,
    desc: 'Each night the pack chooses a victim. By day, blend in with the village.' },
  seer: { id: 'seer', name: 'Seer', team: 'village', emoji: '🔮', required: true,
    desc: 'Each night, learn whether one player is a werewolf.' },
  doctor: { id: 'doctor', name: 'Doctor', team: 'village', emoji: '🩺', required: false,
    desc: 'Each night, protect one player from the wolves. Never the same player two nights in a row.' },
  witch: { id: 'witch', name: 'Witch', team: 'village', emoji: '🧪', required: false,
    desc: 'Once per game, heal the wolves’ victim. Once per game, poison any player.' },
  hunter: { id: 'hunter', name: 'Hunter', team: 'village', emoji: '🏹', required: false,
    desc: 'When you die, you take one player down with you.' },
};
const ROLE_ORDER = ['villager', 'werewolf', 'seer', 'doctor', 'witch', 'hunter'];

module.exports = { ROLES, ROLE_ORDER };
