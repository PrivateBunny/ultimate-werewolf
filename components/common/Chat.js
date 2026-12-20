'use client';
import useMutes from '@/lib/useMutes';
import { useEffect, useRef, useState } from 'react';

export function chatChannel(state) {
  const { phase, me } = state;
  if (state.chatLocked) return { can: false, label: me.isGM ? 'Narrator' : 'Chat', hint: 'Chat is locked while the phase ends' };
  if (me.isGM) return { can: true, label: 'Narrator', hint: 'Narrate to everyone (all players hear you)' };
  if (phase === 'LOBBY' || phase === 'ENDED') return { can: true, label: 'Village chat', hint: 'Say something to the village' };
  if (!me.alive) return { can: true, label: 'Spirit chat', hint: 'Only the dead can hear you' };
  if (phase === 'NIGHT') {
    return me.role === 'werewolf'
      ? { can: true, label: 'Pack chat', hint: 'Whisper to your pack' }
      : { can: false, label: 'Village chat', hint: 'Everyone is asleep' };
  }
  if (me.exiled) return { can: false, label: 'Village chat', hint: 'You are away from the village today' };
  if (me.muted) return { can: false, label: 'Village chat', hint: 'You have been silenced for the day' };
  return { can: true, label: 'Village chat', hint: 'Say something to the village' };
}

export default function Chat({ state, act }) {
  const [text, setText] = useState('');
  const box = useRef(null);
  const ch = chatChannel(state);
  const { muted } = useMutes();
  const msgs = state.chat.filter((m) => !muted.includes(m.num));

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs.length]);

  const send = (e) => {
    e.preventDefault();
    if (!text.trim() || !ch.can) return;
    act('chat', { text });
    setText('');
  };

  return (
    <section className="card chat">
      <h3>{ch.label}</h3>
      <div className="msgs" ref={box} aria-live="polite">
        {msgs.length === 0 && <p className="muted small">No messages yet.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.channel}`}>
            <b>{m.channel === 'wolves' ? '🐺 ' : m.channel === 'dead' ? '💀 ' : m.channel === 'gm' ? '🎙️ ' : ''}{m.name}</b>{m.text}
          </div>
        ))}
      </div>
      <form onSubmit={send}>
        <input className="input" value={text} maxLength={200} disabled={!ch.can} placeholder={ch.hint} onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={!ch.can || !text.trim()} type="submit">Send</button>
      </form>
    </section>
  );
}
