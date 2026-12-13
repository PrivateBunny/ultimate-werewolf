'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { getSocket, emit, loadSession, saveSession, clearSession, loadName, saveName } from '../../../lib/socket';
import Lobby from '../../../components/Lobby';
import Game from '../../../components/Game';

function JoinCard({ code, info, onJoin, error }) {
  const [name, setName] = useState('');
  useEffect(() => setName(loadName()), []);
  const closed = !info || !info.exists;
  let blocked = null;
  if (closed) blocked = 'This room code is invalid or has expired. If the game already started, ask the host for a new room.';
  else if (info.locked) blocked = 'The host has locked this room. Ask them to unlock it, then try again.';
  else if (info.full) blocked = 'This room is full.';

  return (
    <main className="wrap narrow">
      <div className="topbar"><Link href="/" className="brand">Ultimate Werewolf</Link></div>
      <section className="card">
        <h2>Join room {code}</h2>
        {blocked ? (
          <>
            <p className="error">{blocked}</p>
            <Link href="/" className="btn ghost">Back to home</Link>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); onJoin(name); }}>
            <p className="muted">{info.count} of {info.max} seats taken.</p>
            <label className="field">
              <span>Your name</span>
              <input className="input" autoFocus value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Name shown to the village" />
            </label>
            <button className="btn big" type="submit">Join room</button>
            {error && <div className="error">{error}</div>}
          </form>
        )}
      </section>
    </main>
  );
}

export default function RoomPage() {
  const params = useParams();
  const code = String(params.code).toUpperCase();
  const router = useRouter();
  const [status, setStatus] = useState('connecting'); // connecting | join | playing | kicked
  const [state, setState] = useState(null);
  const [info, setInfo] = useState(null);
  const [joinError, setJoinError] = useState('');
  const [toast, setToast] = useState('');
  const [connErr, setConnErr] = useState(false);
  const [now, setNow] = useState(Date.now());
  const offset = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const s = getSocket();
    const onState = (st) => { offset.current = st.serverNow - Date.now(); setState(st); setStatus('playing'); };
    const onKicked = () => { clearSession(); setState(null); setStatus('kicked'); };
    const connectOrRejoin = async () => {
      const sess = loadSession();
      if (sess && sess.code === code) {
        const r = await emit('rejoin', { roomId: sess.roomId, playerId: sess.playerId });
        if (r.ok) return;
        clearSession();
      }
      setInfo(await emit('roomInfo', { code }));
      setStatus('join');
    };
    const onErr = () => setConnErr(true);
    const onOk = () => setConnErr(false);
    s.on('connect_error', onErr);
    s.on('connect', onOk);
    s.on('state', onState);
    s.on('kicked', onKicked);
    s.on('connect', connectOrRejoin);
    if (s.connected) connectOrRejoin();
    return () => { s.off('state', onState); s.off('kicked', onKicked); s.off('connect', connectOrRejoin); s.off('connect_error', onErr); s.off('connect', onOk); };
  }, [code]);

  const flash = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const act = useCallback(async (event, payload) => {
    const r = await emit(event, payload);
    if (!r.ok) flash(r.error);
    return r;
  }, [flash]);

  const join = async (name) => {
    setJoinError('');
    if (!name.trim()) return setJoinError('Enter your name first.');
    const r = await emit('joinRoom', { code, name: name.trim() });
    if (!r.ok) {
      setJoinError(r.error);
      setInfo(await emit('roomInfo', { code }));
      return;
    }
    saveName(name.trim());
    saveSession({ code: r.code, roomId: r.roomId, playerId: r.playerId });
  };

  const leave = async () => {
    if (state && state.phase === 'LOBBY') { await emit('leave'); clearSession(); }
    router.push('/');
  };

  let body;
  if (status === 'connecting') body = (
    <main className="wrap">
      <p className="muted">Connecting to the village…</p>
      {connErr && <p className="error">Can’t reach the game server. Check that it is running and that NEXT_PUBLIC_SOCKET_URL and CORS_ORIGIN are set correctly.</p>}
    </main>
  );
  else if (status === 'kicked') {
    body = (
      <main className="wrap narrow"><section className="card">
        <h2>You were removed from the room</h2>
        <p className="muted">The host removed you from the lobby.</p>
        <Link href="/" className="btn">Back to home</Link>
      </section></main>
    );
  } else if (status === 'join') body = <JoinCard code={code} info={info} onJoin={join} error={joinError} />;
  else if (state.phase === 'LOBBY') body = <Lobby state={state} act={act} onLeave={leave} />;
  else body = <Game state={state} now={now} act={act} onLeave={leave} />;

  return (
    <div className="theme" data-phase={status === 'playing' ? state.phase : 'LOBBY'}>
      {body}
      {toast && <div className="toast" role="alert">{toast}</div>}
    </div>
  );
}
