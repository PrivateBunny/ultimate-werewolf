// Browser storage for the display name and the current room session.
export const loadSession = () => {
  try { return JSON.parse(localStorage.getItem('ww_session') || 'null'); } catch { return null; }
};
export const saveSession = (s) => localStorage.setItem('ww_session', JSON.stringify(s));
export const clearSession = () => localStorage.removeItem('ww_session');
export const loadName = () => localStorage.getItem('ww_name') || '';
export const saveName = (n) => localStorage.setItem('ww_name', n);
