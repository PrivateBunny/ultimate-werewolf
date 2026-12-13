'use client';
import { io } from 'socket.io-client';

let socket;
export function getSocket() {
  // Same origin by default. On Vercel set NEXT_PUBLIC_SOCKET_URL to the game server URL.
  if (!socket) socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || undefined);
  return socket;
}

// Promise wrapper around a Socket.IO acknowledgement.
export function emit(event, payload = {}) {
  return new Promise((resolve) => getSocket().emit(event, payload, resolve));
}
