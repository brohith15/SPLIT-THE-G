'use client';
import { useState } from 'react';
import { api } from '../lib/client.js';
import { Icon } from './G.jsx';

export default function Group({ group, go, onSignOut }) {
  const [note, setNote] = useState('');
  const { name, code, ownerId } = group.group;
  const link = `${window.location.origin}/join/${code}`;
  const owner = ownerId === group.me.id;

  async function share() {
    if (navigator.share) {
      try { return await navigator.share({ title: 'Split the G', text: `Join ${name} on Split the G`, url: link }); } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(link); setNote('Invite link copied.'); } catch { setNote(`Copy this link: ${link}`); }
  }

  async function reset(m) {
    if (!window.confirm(`Reset ${m.name}'s PIN? The next PIN entered for ${m.name} becomes the new one.`)) return;
    try { await api(`members/${m.id}/reset-pin`, { method: 'POST' }); setNote(`${m.name} can now sign in with a new PIN.`); } catch (e) { setNote(e.message); }
  }

  async function signOut() {
    try { await api('signout', { method: 'POST' }); onSignOut(); } catch (e) { setNote(e.message); }
  }

  return (
    <div className="screen">
      <div className="bar"><button type="button" className="icon" aria-label="Back" onClick={() => go('')}><Icon name="back" /></button><h1>{name}</h1></div>
      <div className="pad stack">
        <div className="split">
          <div><p className="muted">Invite code</p><p className="code">{code}</p></div>
        </div>
        <button type="button" className="cta" onClick={share}>Share invite link</button>
        <p className="muted">Anyone with this link can join and see your pints and photos.</p>
        {note && <p role="status" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{note}</p>}
        <h2>In the group</h2>
        <ul className="people">
          {group.members.map((m) => (
            <li key={m.id}><span>{m.name}{m.id === group.me.id && ' (you)'}</span>
              {owner && <button type="button" className="link muted" onClick={() => reset(m)}>Reset PIN</button>}
            </li>
          ))}
        </ul>
        <button type="button" className="cta line" onClick={signOut}>Sign out</button>
      </div>
    </div>
  );
}
