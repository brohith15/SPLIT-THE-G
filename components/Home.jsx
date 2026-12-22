'use client';
import { useState } from 'react';
import { ago, api, joinNames, sinceMonthStart, tally, thisMonth } from '../lib/client.js';
import { rankName } from '../lib/score.js';
import { GTile, Icon } from './G.jsx';

const PAGE = 12;

function Pint({ p, act }) {
  const [open, setOpen] = useState(false);
  const scored = p.score !== null;
  const vote = (kind) => act(() => api(`pints/${p.id}/vote`, { body: { kind: p.myVote === kind ? null : kind } }));
  const remove = () => window.confirm('Remove this pint? Its photo goes too, and this cannot be undone.')
    && act(() => api('pints/' + p.id, { method: 'DELETE' }));
  const label = p.mine ? 'More' : p.myVote === 'fair' ? 'Fair' : p.myVote === 'robbed' ? 'Robbed' : 'Vote';

  return (
    <li className="card">
      {p.photo && (
        <div className="crop">
          <div>
            <img src={`/api/pints/${p.id}/photo`} alt={`${p.mine ? 'Your' : p.who + "'s"} split at ${p.place.name}`} loading="lazy" />
            <i style={{ top: p.line + '%' }} />
          </div>
        </div>
      )}
      <div className="caption">
        {scored ? <div className="big">{p.score}</div> : <Icon name="pint" size={44} />}
        <div className="words">
          <strong>{p.who}{scored && `, ${rankName(p.score).replace(/^./, (c) => c.toLowerCase())}`}</strong>
          <span>{p.place.name}{p.mates.length > 0 && ` with ${joinNames(p.mates)}`}</span>
          <time dateTime={new Date(p.at).toISOString()}>{ago(p.at)}</time>
        </div>
        {(p.mine || scored) && (
          <button type="button" className="pill" aria-expanded={open} aria-label={p.mine ? 'More about this pint' : p.myVote ? `You voted ${p.myVote}. Change it` : 'Vote on this split'} onClick={() => setOpen(!open)}>{label}</button>
        )}
      </div>
      {open && (
        <div className="extra">
          {p.mine ? (
            <>
              <span>{!scored ? 'Counted without a split' : p.fair + p.robbed ? `${p.fair} fair, ${p.robbed} robbed` : 'No votes yet'}</span>
              <button type="button" className="pill" onClick={remove}>Remove</button>
            </>
          ) : (
            <>
              <button type="button" className="pill" aria-pressed={p.myVote === 'fair'} onClick={() => vote('fair')}>Fair {p.fair}</button>
              <button type="button" className="pill" aria-pressed={p.myVote === 'robbed'} onClick={() => vote('robbed')}>Robbed {p.robbed}</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default function Home({ group, reload, go, problem }) {
  const mine = tally(sinceMonthStart(group.pints.filter((p) => p.mine)));
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState('');

  async function act(run) {
    setError('');
    try { await run(); } catch (e) { setError(e.message); }
    reload();
  }

  return (
    <div className="screen tabbed foam wall">
      <header>
        <div>
          <h1>{mine.pints} {mine.pints === 1 ? 'pint' : 'pints'}</h1>
          <p>{thisMonth()}{mine.split !== null && `, ${mine.split} average split`}</p>
        </div>
        <button type="button" className="pill" onClick={() => go('group')}>{group.group.name}</button>
      </header>
      {(error || problem) && <p className="error" role="alert">{error || problem}</p>}
      {group.pints.length === 0 && (
        <div className="empty">
          <GTile line={50} size={180} />
          <h2>No pints yet</h2>
          <p>Log yours, or <button type="button" className="link" onClick={() => go('group')}>invite your friends</button>.</p>
        </div>
      )}
      <ul>{group.pints.slice(0, shown).map((p) => <Pint key={p.id} p={p} act={act} />)}</ul>
      {group.pints.length > shown && <button type="button" className="cta line" onClick={() => setShown(shown + PAGE)}>Show older pints</button>}
    </div>
  );
}
