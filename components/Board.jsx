'use client';
import { useState } from 'react';
import { sinceMonthStart, tally, thisMonth } from '../lib/client.js';

const METRICS = [['pints', 'Pints'], ['split', 'Avg split'], ['pubs', 'Pubs']];

export default function Board({ group }) {
  const [metric, setMetric] = useState('pints');
  const [allTime, setAllTime] = useState(false);
  const pints = allTime ? group.pints : sinceMonthStart(group.pints);
  const period = allTime ? 'All time' : thisMonth();

  const ranks = group.members
    .map((m) => ({ id: m.id, name: m.id === group.me.id ? 'You' : m.name, value: tally(pints.filter((p) => p.memberId === m.id))[metric] }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const top = Math.max(1, ...ranks.map((r) => r.value ?? 0));

  const best = pints.filter((p) => p.score !== null).sort((a, b) => b.score - a.score || a.at - b.at)[0];
  const company = group.members
    .filter((m) => m.id !== group.me.id)
    .map((m) => ({
      name: m.name,
      count: pints.filter((p) => (p.mine && p.withIds.includes(m.id)) || (p.memberId === m.id && p.withIds.includes(group.me.id))).length
    }))
    .sort((a, b) => b.count - a.count)[0];

  return (
    <div className="screen tabbed red">
      <div className="pad board">
        <div className="split">
          <h1>Leaderboard</h1>
          <button type="button" className="pill" aria-label={`Showing ${period}. Switch to ${allTime ? thisMonth() : 'all time'}`} onClick={() => setAllTime(!allTime)}>{period}</button>
        </div>
        <div className="tabs" role="group" aria-label="Rank by">
          {METRICS.map(([id, label]) => <button key={id} type="button" aria-pressed={metric === id} onClick={() => setMetric(id)}>{label}</button>)}
        </div>
        <ol className="cols">
          {ranks.map((r) => (
            <li key={r.id} className={r.name === 'You' ? 'me' : undefined}>
              <div className="space">
                <div className="n">{r.value ?? '–'}</div>
                <div className="head" />
                <div className="stout" style={{ height: `${((r.value ?? 0) / top) * 78}%` }} />
              </div>
              <div className="label">{r.name}</div>
            </li>
          ))}
        </ol>
        <div className="facts">
          <div>Best split<strong>{best ? `${best.who}, ${best.score}` : 'Up for grabs'}</strong>{best ? `at ${best.place.name}` : 'Score one to take it'}</div>
          <div>Your best company<strong>{company?.count ? company.name : 'Nobody yet'}</strong>{company?.count ? `${company.count} ${company.count === 1 ? 'pint' : 'pints'} together` : 'Tag who you drink with'}</div>
        </div>
      </div>
    </div>
  );
}
