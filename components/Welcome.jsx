'use client';
import { useEffect, useState } from 'react';
import { api } from '../lib/client.js';
import { HeroG } from './G.jsx';
import Landing from './Landing.jsx';

export default function Welcome({ code: invited, current, onDone }) {
  const [mode, setMode] = useState(invited ? 'join' : null);
  const [form, setForm] = useState({ group: '', code: invited || '', name: '', pin: '' });
  const [groupName, setGroupName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (invited) api('groups/' + encodeURIComponent(invited)).then((g) => setGroupName(g.name), (e) => setError(e.message));
  }, [invited]);

  const field = (id, label, props) => (
    <label className="field">{label}
      <input id={id} required value={form[id]} onChange={(e) => setForm({ ...form, [id]: e.target.value })} {...props} />
    </label>
  );

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(mode === 'start' ? 'groups' : 'join', { body: form });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!mode) return <Landing onStart={() => setMode('start')} onJoin={() => setMode('join')} />;

  return (
    <main className="shell">
      <div className="screen foam" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="hero" style={{ flex: 'none', height: '52cqw', overflow: 'hidden' }}>
          <div style={{ marginTop: '-33cqw' }}><HeroG average={null} /></div>
          <h1 style={{ position: 'absolute', left: 20, top: 16, fontSize: '11.5cqw', lineHeight: 0.95, whiteSpace: 'normal', width: '30cqw' }}>Split the G</h1>
        </div>
        <form onSubmit={submit} className="pad stack" style={{ flex: 1, alignContent: 'start' }}>
          <h2>{mode === 'start' ? 'Start a group' : groupName ? `Join ${groupName}` : 'Join your group'}</h2>
          {mode === 'start' && field('group', 'Group name', { maxLength: 40, placeholder: 'Thursday pints' })}
          {mode === 'join' && !groupName && field('code', 'Invite code', { maxLength: 12, autoCapitalize: 'characters', autoComplete: 'off' })}
          {field('name', 'Your name', { maxLength: 24, autoComplete: 'nickname' })}
          {field('pin', 'PIN, 4 to 8 digits', { type: 'password', inputMode: 'numeric', pattern: '[0-9]{4,8}', minLength: 4, maxLength: 8, autoComplete: mode === 'start' ? 'new-password' : 'current-password', title: '4 to 8 digits' })}
          <p style={{ fontSize: 15 }}>{mode === 'start' ? "You'll get a link to invite your friends." : 'Been here before? Use the same name and PIN to get back in.'}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="cta" disabled={busy}>{busy ? 'One moment...' : mode === 'start' ? 'Start the group' : 'Join'}</button>
          {current && <a href="/" className="link" style={{ display: 'grid', placeItems: 'center', color: 'inherit' }}>Stay in {current}</a>}
          <button type="button" className="link" onClick={() => { setMode(mode === 'start' ? 'join' : 'start'); setError(''); }}>
            {mode === 'start' ? 'Join or sign in instead' : 'Start a new group instead'}
          </button>
        </form>
      </div>
    </main>
  );
}
