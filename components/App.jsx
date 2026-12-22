'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/client.js';
import Board from './Board.jsx';
import { Icon } from './G.jsx';
import Group from './Group.jsx';
import Home from './Home.jsx';
import LogPint from './LogPint.jsx';
import PubMap from './PubMap.jsx';
import Welcome from './Welcome.jsx';

const go = (view) => { window.location.hash = view; };

export default function App({ code }) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [problem, setProblem] = useState('');
  const [view, setView] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await api('state'));
      setStatus('ready');
      setProblem('');
    } catch (e) {
      if (e.code === 'signed-out') { setData(null); setStatus('welcome'); }
      else { setProblem(e.message); setStatus((s) => (s === 'ready' ? s : e.code === 'no-database' ? 'setup' : 'broken')); }
    }
  }, []);

  useEffect(() => {
    const read = () => setView(window.location.hash.slice(1));
    const refresh = () => { if (document.visibilityState === 'visible') load(); };
    read();
    load();
    window.addEventListener('hashchange', read);
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      window.removeEventListener('hashchange', read);
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(timer);
    };
  }, [load]);

  const group = useMemo(() => {
    if (!data) return null;
    const people = new Map(data.members.map((m) => [m.id, m]));
    const places = new Map(data.places.map((p) => [p.id, p]));
    const votes = Map.groupBy ? Map.groupBy(data.votes, (v) => v.pintId) : data.votes.reduce((m, v) => m.set(v.pintId, [...(m.get(v.pintId) || []), v]), new Map());
    const pints = data.pints.map((p) => {
      const cast = votes.get(p.id) || [];
      const mine = p.memberId === data.me.id;
      return {
        ...p, mine,
        who: mine ? 'You' : people.get(p.memberId)?.name ?? 'Someone',
        place: places.get(p.placeId) ?? { name: 'Somewhere' },
        mates: [...p.withIds.map((id) => (id === data.me.id ? 'you' : people.get(id)?.name)), p.withOther].filter(Boolean),
        fair: cast.filter((v) => v.kind === 'fair').length,
        robbed: cast.filter((v) => v.kind === 'robbed').length,
        myVote: cast.find((v) => v.memberId === data.me.id)?.kind ?? null
      };
    });
    return { ...data, pints };
  }, [data]);

  if (status === 'loading') return <main className="shell"><p className="screen pad" role="status">Pouring...</p></main>;
  if (status === 'setup' || status === 'broken') {
    return (
      <main className="shell">
        <div className="screen pad stack" style={{ alignContent: 'center' }}>
          <h1>{status === 'setup' ? 'Nearly there' : "Can't load your pints"}</h1>
          <p>{status === 'setup' ? 'The app is online, but its database is not connected yet. In Vercel, open this project, go to Storage, add Neon Postgres, then redeploy.' : problem}</p>
          <button type="button" className="cta" onClick={load}>Try again</button>
        </div>
      </main>
    );
  }
  const elsewhere = code && group && group.group.code !== code.toUpperCase();
  if (status === 'welcome' || elsewhere) {
    return <Welcome code={code} current={elsewhere ? group.group.name : null} onDone={() => { window.history.replaceState(null, '', '/'); setView(''); load(); }} />;
  }

  const props = { group, reload: load, go };
  if (view === 'log') return <main className="shell"><LogPint {...props} /></main>;
  if (view === 'group') return <main className="shell"><Group {...props} onSignOut={() => { go(''); setData(null); setStatus('welcome'); }} /></main>;

  const tab = (name, label, icon) => (
    <button type="button" className="tab" aria-current={view === name ? 'page' : undefined} onClick={() => go(name)}>
      <Icon name={icon} />{label}
    </button>
  );
  return (
    <main className="shell">
      {view === 'board' ? <Board {...props} /> : view === 'map' ? <PubMap {...props} /> : <Home {...props} problem={problem} />}
      <nav aria-label="Main">
        {tab('', 'Pints', 'pint')}
        {tab('board', 'Board', 'board')}
        {tab('map', 'Map', 'map')}
        <button type="button" className="cta" onClick={() => go('log')} style={{ padding: 0 }}>Log a pint</button>
      </nav>
    </main>
  );
}
