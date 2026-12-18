'use client';
import useStageTransition from '@/components/game/useStageTransition';
import RoleReveal from '@/components/game/RoleReveal';
import PhaseSplash from '@/components/game/PhaseSplash';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { getSocket, emit } from '@/lib/socket';
import { loadSession, saveSession, clearSession, saveName, loadName } from '@/lib/session';
import Lobby from '@/components/lobby/Lobby';
import Game from '@/components/game/Game';
import JoinCard from '@/components/room/JoinCard';

export default function RoomScreen() {
  const params = useParams();
  const code = String(params.code).toUpperCase();
  const router = useRouter();
  const [status, setStatus] = useState('connecting'); // connecting | join | playing | kicked | blocked
  const [notice, setNotice] = useState({ title: '', text: '' }); // text for the kicked / blocked / session-ended cards
  const [state, setState] = useState(null);
  const { shown, splash, reveal } = useStageTransition(state); // the screen the player sees lags the server by the transition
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

  const flash = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  useEffect(() => {
    const s = getSocket();
    const onState = (st) => { offset.current = st.serverNow - Date.now(); setNow(st.serverNow); setState(st); setStatus('playing'); }; // sync the clock immediately so timers never show one second too many
    // keepSession: the player was only parked (left out of a new game / went home) and may come back later.
    const onKicked = (p) => {
      const keep = !!(p && p.keepSession);
      if (!keep) clearSession();
      setNotice({ title: keep ? 'You were left out of this game' : 'You were removed from the room', text: (p && p.message) || 'The host removed you from the lobby.' });
      setState(null); setStatus('kicked');
    };
    const onSessionEnded = (p) => {
      clearSession();
      setNotice({ title: 'The session has ended', text: (p && p.message) || 'The host ended the session.' });
      setState(null); setStatus('kicked');
    };
    const connectOrRejoin = async () => {
      const sess = loadSession();
      if (sess && sess.code === code) {
        const r = await emit('rejoin', { roomId: sess.roomId, playerId: sess.playerId, name: loadName() });
        if (r.ok) return;
        if (r.error === 'Game still on going.') { // keep the session: they can come back when the game ends
          setNotice({ title: 'Game still on going.', text: 'You can return to this room once the current game is over, as long as the host has not ended the session.' });
          flash('Game still on going.');
          setStatus('blocked');
          return;
        }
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
    s.on('sessionEnded', onSessionEnded);
    s.on('connect', connectOrRejoin);
    if (s.connected) connectOrRejoin();
    return () => { s.off('state', onState); s.off('kicked', onKicked); s.off('sessionEnded', onSessionEnded); s.off('connect', connectOrRejoin); s.off('connect_error', onErr); s.off('connect', onOk); };
  }, [code, flash]);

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
    router.push('/play');
  };

  // "Back to home" after a game. The host ends the session for everyone; anyone else just
  // leaves, and can come back from the home page until the host ends the session or a new game starts.
  const backHome = async () => {
    const wasGM = !!(state && state.me.isHost);
    await emit('leaveSession');
    if (wasGM) clearSession();
    router.push('/play');
  };

  // Host only: end the session for everyone, at any time. Asks for confirmation first.
  const endSession = async () => {
    if (!window.confirm('Are you sure to end this session ?')) return;
    await emit('endSession');
    clearSession();
    router.push('/play');
  };

  const view = shown || state;
  let body;
  if (status === 'connecting') body = (
    <main className="wrap">
      <p className="muted">Connecting to the village…</p>
      {connErr && <p className="error">Can’t reach the game server. Check that it is running and that NEXT_PUBLIC_SOCKET_URL and CORS_ORIGIN are set correctly.</p>}
    </main>
  );
  else if (status === 'kicked' || status === 'blocked') {
    body = (
      <main className="wrap narrow"><section className="card">
        <h2>{notice.title}</h2>
        <p className="muted">{notice.text}</p>
        <Link href="/play" className="btn">Back to home</Link>
      </section></main>
    );
  } else if (status === 'join') body = <JoinCard code={code} info={info} onJoin={join} error={joinError} />;
  else if (view.phase === 'LOBBY') body = <Lobby state={view} act={act} onLeave={state.rematch ? backHome : leave} onEndSession={endSession} />;
  else body = <Game state={view} now={now} act={act} onLeave={leave} onBackHome={backHome} onEndSession={endSession} />;

  return (
    <div className="theme" data-phase={status === 'playing' ? view.phase : 'LOBBY'} data-winner={status === 'playing' && view.phase === 'ENDED' ? view.winner : undefined}>
      {body}
      {status === 'playing' && <><RoleReveal reveal={reveal} /><PhaseSplash splash={splash} /></>}
      {toast && <div className="toast" role="alert">{toast}</div>}
    </div>
  );
}
