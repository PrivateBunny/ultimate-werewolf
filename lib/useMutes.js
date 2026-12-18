'use client';
// Personal "mute" list: messages from muted players are hidden for this viewer only (nobody else is affected).
// Stored per room in sessionStorage; every component using the hook is kept in sync through a window event.
import { useCallback, useEffect, useState } from 'react';
import { loadSession } from '@/lib/session';

const EVT = 'ww-mutes';
const key = () => { try { return `ww_mutes_${(loadSession() || {}).roomId || 'room'}`; } catch { return 'ww_mutes_room'; } };
const read = () => { try { return JSON.parse(sessionStorage.getItem(key()) || '[]'); } catch { return []; } };

export default function useMutes() {
  const [muted, setMuted] = useState([]);
  useEffect(() => {
    const sync = () => setMuted(read());
    sync();
    window.addEventListener(EVT, sync);
    return () => window.removeEventListener(EVT, sync);
  }, []);
  const toggle = useCallback((num) => {
    const cur = read();
    const next = cur.includes(num) ? cur.filter((n) => n !== num) : [...cur, num];
    try { sessionStorage.setItem(key(), JSON.stringify(next)); } catch {}
    window.dispatchEvent(new Event(EVT));
  }, []);
  return { muted, toggle };
}
