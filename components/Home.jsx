'use client';
import { useEffect, useRef, useState } from 'react';
import { api, joinNames, nights, sinceMonthStart, tally, thisMonth } from '../lib/client.js';
import { rankName } from '../lib/score.js';
import { Glass } from './G.jsx';

const NIGHTS = 10;
const PER_SHELF = 4;
const rows = (pints) => Array.from({ length: Math.ceil(pints.length / PER_SHELF) }, (_, i) => pints.slice(i * PER_SHELF, (i + 1) * PER_SHELF));

function Photo({ p, onClose }) {
  const box = useRef(null);
  useEffect(() => { box.current.showModal(); }, []);
  return (
    <dialog ref={box} className="photo" aria-label={`${p.who}, ${p.score}`} onClose={onClose} onClick={() => box.current.close()}>
      <div><img src={`/api/pints/${p.id}/photo`} alt={`Split at ${p.place.name}`} /><i style={{ top: p.line + '%' }} /></div>
      <button type="button" className="cta">Close photo</button>
    </dialog>
  );
}

function Picked({ p, act }) {
  const [open, setOpen] = useState(false);
  const scored = p.score !== null;
  const vote = (kind) => act(() => api(`pints/${p.id}/vote`, { body: { kind: p.myVote === kind ? null : kind } }));
  const remove = () => window.confirm('Remove this pint? Its photo goes too, and this cannot be undone.')
    && act(() => api('pints/' + p.id, { method: 'DELETE' }));

  return (
    <section className="picked foam" aria-label="Picked pint">
      {p.photo && (
        <button type="button" className="thumb" aria-label="See the photo bigger" onClick={() => setOpen(true)}>
          <img src={`/api/pints/${p.id}/photo`} alt="" />
        </button>
      )}
      <div className="words">
        <h2 aria-live="polite">{p.who}, {scored ? `${p.score}. ${rankName(p.score)}` : 'no split'}</h2>
        <p>{p.place.name}{p.mates.length > 0 && ` with ${joinNames(p.mates)}`}</p>
        <div className="does">
          {p.mine ? (
            <>
              <span>{!scored ? 'Just counted' : p.fair + p.robbed ? `${p.fair} fair, ${p.robbed} robbed` : 'No votes yet'}</span>
              <button type="button" className="pill" onClick={remove}>Remove</button>
            </>
          ) : scored && (
            <>
              <button type="button" className="pill" aria-pressed={p.myVote === 'fair'} onClick={() => vote('fair')}>Fair {p.fair}</button>
              <button type="button" className="pill" aria-pressed={p.myVote === 'robbed'} onClick={() => vote('robbed')}>Robbed {p.robbed}</button>
            </>
          )}
        </div>
      </div>
      {open && <Photo p={p} onClose={() => setOpen(false)} />}
    </section>
  );
}

export default function Home({ group, reload, go, problem }) {
  const mine = tally(sinceMonthStart(group.pints.filter((p) => p.mine)));
  const [shown, setShown] = useState(NIGHTS);
  const [pickedId, setPickedId] = useState(null);
  const [error, setError] = useState('');
  const all = nights(group.pints);
  const picked = group.pints.find((p) => p.id === pickedId) ?? group.pints[0];

  async function act(run) {
    setError('');
    try { await run(); } catch (e) { setError(e.message); }
    reload();
  }

  return (
    <div className="screen tabbed bar-room">
      <div className="shelves">
        <header>
          <div>
            <h1>{mine.pints} {mine.pints === 1 ? 'pint' : 'pints'}</h1>
            <p>{thisMonth()}{mine.split !== null && `, ${mine.split} average split`}</p>
          </div>
          <button type="button" className="pill" onClick={() => go('group')}>{group.group.name}</button>
        </header>
        {(error || problem) && <p className="error" role="alert">{error || problem}</p>}
        {all.length === 0 && (
          <div className="empty">
            <div className="plank"><Glass line={50} /></div>
            <h2>The shelf is empty</h2>
            <p>Log your first pint, or <button type="button" className="link" onClick={() => go('group')}>invite your friends</button>.</p>
          </div>
        )}
        {all.slice(0, shown).map((night) => (
          <section key={night.key}>
            <h2>{night.place}, {night.when}</h2>
            {rows(night.pints).map((row) => (
              <ul key={row[0].id} className="plank">
                {row.map((p) => (
                  <li key={p.id}>
                    <button type="button" aria-pressed={p.id === picked.id} aria-label={`${p.who}, ${p.score ?? 'no split'}`} onClick={() => setPickedId(p.id)}>
                      <b>{p.score}</b><Glass line={p.line} /><span>{p.who}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        ))}
        {all.length > shown && <button type="button" className="cta line" onClick={() => setShown(shown + NIGHTS)}>Show older nights</button>}
      </div>
      {picked && <Picked key={picked.id} p={picked} act={act} />}
    </div>
  );
}
