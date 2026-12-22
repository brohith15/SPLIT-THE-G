// The photo is cropped so the G fills a fixed box, 29.5% to 70.5% of the way down.
// `line` is where the black starts, as a % from the top. 50 is the middle of the G.
export const G_TOP = 29.5;
export const G_HEIGHT = 41;

export function scoreFor(line) {
  return Math.max(0, Math.round(100 - Math.abs(line - 50) * 3));
}

export function rankName(score) {
  if (score >= 95) return 'Dead centre';
  if (score >= 85) return 'Clean split';
  if (score >= 70) return 'Grand';
  if (score >= 50) return 'Near enough';
  return 'Missed the G';
}

export function verdict(line) {
  const gap = line - 50;
  if (scoreFor(line) >= 95) return 'Right on the middle';
  if (gap > 0) return gap > 8 ? 'Drank too deep' : 'A touch too deep';
  return gap < -8 ? 'Another good sip needed' : 'A small sip short';
}
