'use client';
import { useEffect, useRef, useState } from 'react';
import { ago, api, joinNames, sinceMonthStart, tally, thisMonth } from '../lib/client.js';
import { rankName } from '../lib/score.js';
import { GTile, HeroG, Icon } from './G.jsx';

const PAGE = 20;
const photoOf = (p) => `/api/pints/${p.id}/photo`;

function Pint({ p, act, open }) {
  const alt = `${p.who === 'You' ? 'Your' : p.who + "'s"} split at ${p.place.name}`;
  const vote = (kind) => act(() => api(`pints/${p.id}/vote`, { body: { kind: p.myVote === kind ? null : kind } }));
  return (
    <li className="row">
      {p.photo ? (
        <button type="button" className="thumb" onClick={() => open(p)} aria-label={`Open photo: ${alt}`}>
          <img src={photoOf(p)} alt="" loading="lazy" /><i style={{ top: p.line + '%' }} />
        </button>
      ) : (
        <div className="plain"><Icon name="pint" size={44} /></div>
      )}
      <div className="body">
        <div className="who"><span>{p.who}</span><time dateTime={new Date(p.at).toISOString()}>{ago(p.at)}</time></div>
        <div className="muted">{p.place.name}{p.mates.length > 0 && `, with ${joinNames(p.mates)}`}</div>
        {p.score !== null && <div className="result">{p.score}, {rankName(p.score)}</div>}
        <div className="chips">
          {p.score !== null && (p.mine ? (
            <span className="muted">{p.fair + p.robbed ? `${p.fair} fair, ${p.robbed} robbed` : 'No votes yet'}</span>
          ) : (
            <>
              <button type="button" className="pill" aria-pressed={p.myVote === 'fair'} onClick={() => vote('fair')}>Fair {p.fair}</button>
              <button type="button" className="pill" aria-pressed={p.myVote === 'robbed'} onClick={() => vote('robbed')}>Robbed {p.robbed}</button>
            </>
          ))}
          {p.mine && (
            <button type="button" className="link muted" style={{ marginLeft: 'auto' }}
              onClick={() => window.confirm('Remove this pint? Its photo goes too, and this cannot be undone.') && act(() => api('pints/' + p.id, { method: 'DELETE' }))}>Remove</button>
          )}
        </div>
      </div>
    </li>
  );
}

export default function Home({ group, reload, go, problem }) {
  const mine = tally(sinceMonthStart(group.pints.filter((p) => p.mine)));
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(null);
  const dialog = useRef(null);
  useEffect(() => { if (photo) dialog.current?.showModal(); }, [photo]);

  async function act(run) {
    setError('');
    try { await run(); } catch (e) { setError(e.message); }
    reload();
  }

  return (
    <div className="screen tabbed">
      <div className="hero">
        <HeroG average={mine.split} />
        <div className="name">
          <h1>Split the G</h1>
          <button type="button" className="pill" onClick={() => go('group')}>{group.group.name}</button>
        </div>
        <div className={'stat top' + (mine.pints > 99 ? ' long' : '')}><div className="big">{mine.pints}</div>{mine.pints === 1 ? 'pint' : 'pints'} in {thisMonth()}</div>
        <div className={'stat low' + (mine.split === 100 ? ' long' : '')}><div className="big">{mine.split ?? '–'}</div>{mine.split === null ? 'no splits yet' : 'average split out of 100'}</div>
      </div>
      <div className="pad">
        {(error || problem) && <p className="error" role="alert" style={{ marginBottom: 14 }}>{error || problem}</p>}
        <h2>Latest pints</h2>
        {group.pints.length === 0 && (
          <div className="row" style={{ alignItems: 'center' }}>
            <GTile line={50} />
            <p>Nobody has logged a pint yet. Log yours, or <button type="button" className="link" onClick={() => go('group')}>invite your friends</button>.</p>
          </div>
        )}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {group.pints.slice(0, shown).map((p) => <Pint key={p.id} p={p} act={act} open={setPhoto} />)}
        </ul>
        {group.pints.length > shown && <button type="button" className="cta line" style={{ marginTop: 20 }} onClick={() => setShown(shown + PAGE)}>Show older pints</button>}
      </div>
      <dialog ref={dialog} aria-label="Split photo" onClose={() => setPhoto(null)} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        {photo && (
          <>
            <div style={{ display: 'grid', placeItems: 'center', background: '#000' }}>
              <div className="shot"><img src={photoOf(photo)} alt={`Pint at ${photo.place.name}`} /><i style={{ top: photo.line + '%', height: 3 }} /></div>
            </div>
            <div className="pad split" style={{ paddingBottom: 20 }}>
              <div><h2>{photo.score}, {rankName(photo.score)}</h2><p className="muted">{photo.who} at {photo.place.name}</p></div>
              <button type="button" className="pill" onClick={() => dialog.current.close()}>Close</button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
