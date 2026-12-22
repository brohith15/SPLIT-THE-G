'use client';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';

export default function PubMap({ group }) {
  const pubs = useMemo(() => {
    const byPlace = new Map();
    for (const p of group.pints) byPlace.set(p.placeId, [...(byPlace.get(p.placeId) || []), p]);
    return group.places
      .map((place) => {
        const pints = byPlace.get(place.id) || [];
        const best = pints.filter((p) => p.score !== null).sort((a, b) => b.score - a.score)[0];
        return { ...place, count: pints.length, best };
      })
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [group]);
  const pinned = useMemo(() => pubs.filter((p) => p.lat !== null), [pubs]);
  const unpinned = pubs.filter((p) => p.lat === null).reduce((n, p) => n + p.count, 0);
  const [picked, setPicked] = useState(null);
  const pub = pinned.find((p) => p.id === picked) ?? pinned[0];

  const box = useRef(null);
  const map = useRef(null);
  const [ready, setReady] = useState(null);

  useEffect(() => {
    let gone = false;
    import('leaflet').then(({ default: L }) => {
      if (gone || !box.current) return;
      map.current = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([53.3438, -6.2636], 13);
      map.current.attributionControl.setPrefix(false).setPosition('topright');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map.current);
      setReady({ L, layer: L.layerGroup().addTo(map.current) });
    });
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);

  const spots = pinned.map((p) => p.id).join();
  useEffect(() => {
    if (ready && map.current && pinned.length) {
      map.current.fitBounds(pinned.map((p) => [p.lat, p.lng]), { padding: [60, 60], maxZoom: 16, animate: false });
    }
    // Only when the set of pubs changes, so a refresh never moves the map under your finger.
  }, [ready, spots]); // eslint-disable-line

  useEffect(() => {
    if (!ready || !map.current) return;
    ready.layer.clearLayers();
    for (const p of pinned) {
      const icon = ready.L.divIcon({
        className: '', iconSize: [48, 48], iconAnchor: [24, 56],
        html: `<div class="pin${p.id === pub?.id ? ' on' : ''}"><span>${Number(p.count)}</span></div>`
      });
      ready.L.marker([p.lat, p.lng], { icon, title: p.name, alt: `${p.name}, ${p.count} pints`, zIndexOffset: p.id === pub?.id ? 1000 : 0 })
        .on('click', () => setPicked(p.id)).addTo(ready.layer);
    }
  }, [ready, pinned, pub?.id]);

  return (
    <div className="screen tabbed mapscreen">
      <header><h1>Where we drank</h1></header>
      <div className="map" ref={box} role="region" aria-label="Map of pubs" />
      <div className="sheet" aria-live="polite">
        {pub ? (
          <>
            <h2 style={{ fontSize: 32 }}>{pub.name}</h2>
            <p className="muted">{pub.area}</p>
            <div className="pair">
              <div><b>{pub.count}</b>{pub.count === 1 ? 'pint' : 'pints'} between us</div>
              <div><b>{pub.best?.score ?? '–'}</b>{pub.best ? `best split, by ${pub.best.mine ? 'you' : pub.best.who}` : 'no splits here yet'}</div>
            </div>
          </>
        ) : (
          <><h2>No pubs pinned yet</h2><p className="muted">Pick a pub when you log a pint and it shows up here.</p></>
        )}
        {unpinned > 0 && <p className="muted" style={{ marginTop: 14 }}>{unpinned} more at places that aren't on the map.</p>}
      </div>
    </div>
  );
}
