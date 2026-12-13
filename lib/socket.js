'use client';
import { io } from 'socket.io-client';

let socket;
export function getSocket() {
  // Same origin by default. On Vercel set NEXT_PUBLIC_SOCKET_URL to the game server URL.
  if (!socket) socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || undefined);
  return socket;
}
// Promise wrapper around a Socket.IO ack.
export function emit(event, payload = {}) {
  return new Promise((resolve) => getSocket().emit(event, payload, resolve));
}

export const loadSession = () => {
  try { return JSON.parse(localStorage.getItem('ww_session') || 'null'); } catch { return null; }
};
export const saveSession = (s) => localStorage.setItem('ww_session', JSON.stringify(s));
export const clearSession = () => localStorage.removeItem('ww_session');
export const loadName = () => localStorage.getItem('ww_name') || '';
export const saveName = (n) => localStorage.setItem('ww_name', n);

export function fmtTime(s) {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}m ${r}s` : `${m}m`;
}
