'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/client.js';
import { findPubs, pubsNear } from '../lib/pubs.js';
import { G_HEIGHT, G_TOP, rankName, scoreFor, verdict } from '../lib/score.js';
import { GTile, Icon } from './G.jsx';

const W = 780;
const H = 1080;
const ASPECT = W / H;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Photo size as a share of the frame: at zoom 1 it just covers it.
function sizeOf(photo, zoom) {
  const r = photo.img.naturalWidth / photo.img.naturalHeight;
  return r > ASPECT ? { w: (r / ASPECT) * zoom, h: zoom } : { w: zoom, h: (ASPECT / r) * zoom };
}

function Fit({ photo, fit, setFit, onNext, onAnother }) {
  const touches = useRef(new Map());
  const { w, h } = sizeOf(photo, fit.zoom);

  const place = (next) => {
    const zoom = clamp(next.zoom, 0.5, 5);
    const s = sizeOf(photo, zoom);
    const limit = (size) => Math.abs(size - 1) / 2 + 0.25;
    return { zoom, x: clamp(next.x, -limit(s.w), limit(s.w)), y: clamp(next.y, -limit(s.h), limit(s.h)) };
  };

  function move(e) {
    const before = touches.current.get(e.pointerId);
    if (!before) return;
    const r = e.currentTarget.getBoundingClientRect();
    const now = { x: e.clientX, y: e.clientY };
    const other = [...touches.current].find(([id]) => id !== e.pointerId)?.[1];
    const share = other ? 0.5 : 1;
    const gap = (p) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
    const scale = other ? gap(now) / gap(before) : 1;
    touches.current.set(e.pointerId, now);
    setFit((f) => place({
      zoom: f.zoom * scale,
      x: f.x * scale + ((now.x - before.x) / r.width) * share,
      y: f.y * scale + ((now.y - before.y) / r.height) * share
    }));
  }
  const lift = (e) => touches.current.delete(e.pointerId);
  const zoomTo = (zoom) => setFit((f) => place({ zoom, x: (f.x * zoom) / f.zoom, y: (f.y * zoom) / f.zoom }));

  function keys(e) {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!step) return;
    e.preventDefault();
    setFit((f) => place({ ...f, x: f.x + step[0], y: f.y + step[1] }));
  }

  return (
    <>
      <div className="frame pan" tabIndex={0} role="application" aria-label="Move the photo with the arrow keys" onKeyDown={keys}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}>
        <img src={photo.url} alt="Your pint" draggable={false} style={{
          width: w * 100 + '%', height: h * 100 + '%', left: (0.5 + fit.x - w / 2) * 100 + '%', top: (0.5 + fit.y - h / 2) * 100 + '%'
        }} />
        <div className="gbox" style={{ top: G_TOP + '%', height: G_HEIGHT + '%' }} />
      </div>
      <div className="controls">
        <p style={{ fontWeight: 600 }}>Move and zoom until the G fills the box, top to bottom.</p>
        <label className="slide">Zoom<input id="zoom" type="range" min="0.5" max="5" step="0.01" value={fit.zoom} onChange={(e) => zoomTo(Number(e.target.value))} /></label>
        <div className="two">
          <button type="button" className="cta line" onClick={onAnother}>Other photo</button>
          <button type="button" className="cta" onClick={onNext}>Next</button>
        </div>
      </div>
    </>
  );
}

function Mark({ shot, line, setLine, onBack, onNext }) {
  const dragging = useRef(false);
  const drag = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setLine(clamp(Math.round(((e.clientY - r.top) / r.height) * 400) / 4, 1, 99));
  };
  const stop = () => { dragging.current = false; };
  return (
    <>
      <div className="frame mark" onPointerMove={(e) => dragging.current && drag(e)} onPointerUp={stop} onPointerCancel={stop}
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); drag(e); }}>
        <img src={shot} alt="Your pint, cropped to the G" draggable={false} style={{ inset: 0, width: '100%', height: '100%' }} />
        <div className="gbox" style={{ top: G_TOP + '%', height: G_HEIGHT + '%' }} />
        <div className="beer" style={{ top: line + '%' }}><span><Icon name="drag" /></span></div>
      </div>
      <div className="controls">
        <p style={{ fontWeight: 600 }}>Drag the red line to where the black starts.</p>
        <label className="slide">Beer line<input id="beer-line" type="range" min="1" max="99" step="0.25" value={line} onChange={(e) => setLine(Number(e.target.value))} /></label>
        <div className="two">
          <button type="button" className="cta line" onClick={onBack}>Back</button>
          <button type="button" className="cta" onClick={onNext}>Score it</button>
        </div>
      </div>
    </>
  );
}

function PlacePicker({ recent, place, setPlace }) {
  const [near, setNear] = useState(null);
  const [spot, setSpot] = useState(null);
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState([]);
  const [note, setNote] = useState('');

  function locate() {
    if (!navigator.geolocation) return setNote("This browser can't share your location. Type the pub instead.");
    setNote('Looking for pubs near you...');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const here = { lat: coords.latitude, lng: coords.longitude };
      setSpot(here);
      try {
        const pubs = await pubsNear(here);
        setNear(pubs);
        setNote(pubs.length ? '' : 'No pubs found within five miles. Type the name instead.');
      } catch { setNote("Couldn't reach the pub search. Type the name instead."); }
    }, () => setNote("Couldn't get your location. Allow it in your browser, or type the pub."), { timeout: 12000, maximumAge: 60000 });
  }

  const query = typed.trim();
  useEffect(() => {
    if (query.length < 3) { setFound([]); return; }
    let stale = false;
    const timer = setTimeout(() => findPubs(query, spot).then((r) => !stale && setFound(r), () => !stale && setFound([])), 450);
    return () => { stale = true; clearTimeout(timer); };
  }, [query, spot]);

  const same = (a, b) => a && b && (a.id ? a.id === b.id : a.osm ? a.osm === b.osm : a.name === b.name);
  const base = near?.length ? near : recent;
  const options = place && !base.some((p) => same(p, place)) ? [place, ...base] : base;
  const choose = (p) => { setPlace(p); setTyped(''); setFound([]); };

  return (
    <fieldset>
      <legend>Where are you?</legend>
      {options.length > 0 && (
        <div className="chips">
          {options.map((p) => <button key={p.id || p.osm || p.name} type="button" className="pill" aria-pressed={Boolean(same(p, place))} onClick={() => choose(p)}>{p.name}</button>)}
        </div>
      )}
      {!near?.length && <button type="button" className="pill" style={{ justifySelf: 'start' }} onClick={locate}>Find pubs near me</button>}
      <p role="status" style={{ fontSize: 15 }}>{note || (!near && "Sends your location to Photon, a free pub search. It isn't saved here.")}</p>
      <input id="place" className="text" type="text" aria-label="Search for a pub or type a place" placeholder="Search for a pub or type a place" maxLength={80} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      {query && (
        <ul className="results">
          {found.map((p) => <li key={p.osm}><button type="button" onClick={() => choose(p)}>{p.name}<small>{p.area}</small></button></li>)}
          <li><button type="button" onClick={() => choose({ name: query, area: '', ...spot })}>Use "{query}"<small>{spot ? 'Pins it on the map where you are now' : "Won't show on the map yet"}</small></button></li>
        </ul>
      )}
    </fieldset>
  );
}

export default function LogPint({ group, reload, go }) {
  const [step, setStep] = useState('photo');
  const [photo, setPhoto] = useState(null);
  const [fit, setFit] = useState({ zoom: 1, x: 0, y: 0 });
  const [shot, setShot] = useState(null);
  const [line, setLine] = useState(36);
  const [withIds, setWithIds] = useState([]);
  const [withOther, setWithOther] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const recent = useMemo(() => {
    const places = new Map(group.places.map((p) => [p.id, p]));
    return [...new Set(group.pints.map((p) => p.placeId))].slice(0, 5).map((id) => places.get(id)).filter(Boolean);
  }, [group]);
  // Still in the same pub as your last pint? Then it is already picked.
  const [place, setPlace] = useState(() => {
    const last = group.pints.find((p) => p.mine);
    return last && Date.now() - last.at < 6 * 3600000 ? group.places.find((p) => p.id === last.placeId) ?? null : null;
  });

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { setPhoto({ url, img }); setFit({ zoom: 1, x: 0, y: 0 }); setLine(36); setStep('fit'); };
    img.onerror = () => { URL.revokeObjectURL(url); setError("That photo won't open here. Try a JPEG or PNG."); };
    img.src = url;
  }

  // Redrawing the photo makes it small, and drops hidden data such as GPS.
  function crop() {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d');
    c.fillStyle = '#17110f';
    c.fillRect(0, 0, W, H);
    const { w, h } = sizeOf(photo, fit.zoom);
    c.drawImage(photo.img, (0.5 + fit.x - w / 2) * W, (0.5 + fit.y - h / 2) * H, w * W, h * H);
    setShot(canvas.toDataURL('image/jpeg', 0.8));
    setStep('mark');
  }

  async function post() {
    if (!place) return setError('Pick where you are first.');
    setBusy(true);
    setError('');
    try {
      await api('pints', { body: { place, withIds, withOther, ...(shot && { photo: shot.split(',')[1], line }) } });
      await reload();
      go('');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const mates = group.members.filter((m) => m.id !== group.me.id);
  const score = scoreFor(line);
  const cancel = <button type="button" className="icon" aria-label="Cancel" onClick={() => go('')}><Icon name="close" /></button>;

  if (step === 'photo') {
    return (
      <div className="screen foam" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="bar">{cancel}<h1>Log a pint</h1></div>
        <div className="pad" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
          <label className="pick" style={{ flex: 1, minHeight: 300, borderRadius: 22, background: '#17110f', color: '#f6efdf', padding: 24 }}>
            <GTile line={50} size={180} />
            <span style={{ fontFamily: 'var(--display)', fontSize: 32, lineHeight: 1.05 }}>Add your split photo</span>
            <span className="muted">Take your first sip, then get the G and the beer line in the shot.</span>
            <input id="photo" type="file" accept="image/*" onChange={choose} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="cta line" onClick={() => { setShot(null); setStep('details'); }}>Just count it, no split</button>
        </div>
      </div>
    );
  }

  if (step === 'fit' || step === 'mark') {
    return (
      <div className="screen foam">
        <div className="bar">{cancel}<h1>{step === 'fit' ? 'Line up the G' : 'Mark the split'}</h1></div>
        {step === 'fit'
          ? <Fit photo={photo} fit={fit} setFit={setFit} onNext={crop} onAnother={() => setStep('photo')} />
          : <Mark shot={shot} line={line} setLine={setLine} onBack={() => setStep('fit')} onNext={() => setStep('details')} />}
      </div>
    );
  }

  return (
    <div className="screen" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="bar">
        <button type="button" className="icon" aria-label="Back" onClick={() => setStep(shot ? 'mark' : 'photo')}><Icon name="back" /></button>
        {!shot && <h1>Count this pint</h1>}
      </div>
      {shot && (
        <div className="scored">
          <GTile line={line} size={148} />
          <div><div className="big">{score}</div><h1 style={{ fontSize: 32, marginTop: 10 }}>{rankName(score)}</h1><p className="muted">{verdict(line)}</p></div>
        </div>
      )}
      <div className="panel foam">
        <PlacePicker recent={recent} place={place} setPlace={setPlace} />
        <fieldset>
          <legend>Who's with you?</legend>
          {mates.length > 0 && (
            <div className="chips">
              {mates.map((m) => <button key={m.id} type="button" className="pill" aria-pressed={withIds.includes(m.id)} onClick={() => setWithIds(withIds.includes(m.id) ? withIds.filter((id) => id !== m.id) : [...withIds, m.id])}>{m.name}</button>)}
            </div>
          )}
          <input id="with-other" className="text" type="text" aria-label="Someone not in the group" placeholder="Someone not in the group" maxLength={60} autoComplete="off" value={withOther} onChange={(e) => setWithOther(e.target.value)} />
        </fieldset>
        <div style={{ marginTop: 'auto', display: 'grid', gap: 10 }}>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="cta" disabled={busy} onClick={post}>{busy ? 'Posting...' : 'Post this pint'}</button>
        </div>
      </div>
    </div>
  );
}
