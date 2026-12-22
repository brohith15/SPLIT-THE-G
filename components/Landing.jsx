'use client';
import { useEffect, useRef, useState } from 'react';
import { rankName, scoreFor } from '../lib/score.js';

const FULL = 70;
const EMPTY = 440;
const MIDDLE = 250;
const HALF_G = 94;
const SPEED = 110; // drawing units a second: a full pint reaches the G in about a second and a half

// Same scale as a real photo, where half the G is 20.5% of the picture.
const scoreAt = (level) => scoreFor(50 + ((level - MIDDLE) / HALF_G) * 20.5);
const GLASS = 'M72 0H318L290 478H100Z';

export default function Landing({ onStart, onJoin }) {
  const [level, setLevel] = useState(FULL);
  const [phase, setPhase] = useState('ready');
  const frame = useRef(0);
  const began = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Worked out from the clock, so a phone that skips frames still scores you fairly.
  const levelNow = () => Math.min(EMPTY, FULL + ((performance.now() - began.current) / 1000) * SPEED);

  function drink() {
    if (phase === 'drinking') return;
    began.current = performance.now();
    setPhase('drinking');
    setLevel(FULL);
    const tick = () => {
      setLevel(levelNow());
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }
  function stop() {
    if (phase !== 'drinking') return;
    cancelAnimationFrame(frame.current);
    setLevel(levelNow());
    setPhase('done');
  }

  const score = scoreAt(level);
  return (
    <main className="shell">
      <div className="screen landing">
        <header aria-live="polite">
          <h1>{phase === 'done' ? `${score}. ${rankName(score)}` : 'Can you split the G?'}</h1>
          <p>{phase === 'done' ? 'Now do it with a real one.' : 'Let go when the black is halfway down it.'}</p>
        </header>
        <div className="bar-top">
          <svg viewBox="55 -4 280 496" role="img" aria-label="A pint with a G on the glass">
            <path d="M62 0H328L298 490H92Z" fill="#a9c9cf" />
            <svg x="0" y={level - 46} width="390" height="47" viewBox={`0 ${level - 46} 390 47`}><path d={GLASS} fill="#f6efdf" /></svg>
            <svg x="0" y={level} width="390" height={490 - level} viewBox={`0 ${level} 390 ${490 - level}`}><path d={GLASS} fill="#17110f" /></svg>
            <path d="M70 -60A92 92 0 1 0 92 10L20 10" transform="translate(195 250) scale(.72 .8)" fill="none" stroke="#c79a45" strokeWidth="52" />
            <path d="M84 12H100L122 466H110Z" fill="#fff" opacity=".35" />
          </svg>
        </div>
        <div className="choices">
          <button type="button" className="cta hold" onPointerDown={drink} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) drink(); }} onKeyUp={stop}>
            {phase === 'drinking' ? 'Let go to stop' : phase === 'done' ? 'Hold for another go' : 'Hold to drink'}
          </button>
          <div className="two">
            <button type="button" className="cta" style={{ background: 'var(--stout)', padding: 0 }} onClick={onStart}>Start a group</button>
            <button type="button" className="cta line" style={{ padding: 0 }} onClick={onJoin}>Join or sign in</button>
          </div>
        </div>
      </div>
    </main>
  );
}
