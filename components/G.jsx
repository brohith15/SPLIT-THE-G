const PATH = 'M70 -60A92 92 0 1 0 92 10L20 10';

// A G drawn twice, dark on foam and pale on stout, cut at the beer line.
function SplitG({ box, y, g, low = '#17110f' }) {
  const [x, top, w, h] = box;
  const cut = Math.max(top, Math.min(top + h, y));
  const letter = (stroke) => <path d={PATH} transform={g} fill="none" stroke={stroke} strokeWidth="52" />;
  return (
    <>
      <rect x={x} y={top} width={w} height={h} fill="#f6efdf" />
      {letter('#17110f')}
      <svg x={x} y={cut} width={w} height={top + h - cut} viewBox={`${x} ${cut} ${w} ${top + h - cut}`}>
        <rect x={x} y={top} width={w} height={h} fill={low} />
        {letter('#f6efdf')}
      </svg>
    </>
  );
}

export function HeroG({ average }) {
  const y = 228 + Math.round((100 - (average ?? 100)) * 0.7);
  return (
    <svg viewBox="0 0 390 424" aria-hidden="true">
      <SplitG box={[0, 0, 390, 424]} y={y} g="translate(272 228) scale(1.24 1.34)" />
    </svg>
  );
}

// A pint filled to where it was split, or full if nobody marked it.
export function Glass({ line }) {
  const y = line === null ? 14 : Math.max(14, Math.min(82, 45 + (line - 50) * 0.92));
  const side = (at) => 3 + (at * 6) / 86;
  const band = (from, to) => `M${side(from)} ${from}H${60 - side(from)}L${60 - side(to)} ${to}H${side(to)}Z`;
  return (
    <svg className="glass" viewBox="0 0 60 90" aria-hidden="true">
      <path d="M1 0H59L52 90H8Z" fill="#d5e4e6" />
      <path d={band(y - 9, y + 0.5)} fill="#f6efdf" />
      <path d={band(y, 87)} fill="#17110f" />
      <path d={PATH} transform="translate(30 45) scale(.15 .16)" fill="none" stroke="#c79a45" strokeWidth="52" />
    </svg>
  );
}

// `line` is the same 0 to 100 reading as the photo, where 41 is the height of the G.
export function GTile({ line, size = 84 }) {
  return (
    <svg className="tile" viewBox="-140 -140 280 280" width={size} height={size} aria-hidden="true">
      <SplitG box={[-140, -140, 280, 280]} y={((line - 50) / 41) * 220} g="scale(.86 .93)" low="#3b2a23" />
    </svg>
  );
}

const icons = {
  pint: 'M6 3H18L16.5 21H7.5ZM6.5 9H17.5',
  board: 'M3 21V12H9V21M9 21V4H15V21M15 21V9H21V21Z',
  map: 'M12 21C7 15 5 12.5 5 9.5A7 7 0 0 1 19 9.500C19 12.5 17 15 12 21ZM12 7.200A2.3 2.3 0 1 0 12 11.800A2.3 2.3 0 1 0 12 7.2',
  close: 'M5 5L19 19M19 5L5 19',
  back: 'M15 5L8 12L15 19',
  drag: 'M8 9L12 5L16 9M8 15L12 19L16 15',
  camera: 'M3 7H7.500L9 4.500H15L16.5 7H21V19H3ZM12 9A3.7 3.7 0 1 0 12 16.400A3.7 3.7 0 1 0 12 9'
};

export function Icon({ name, size = 24 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={size > 40 ? 1.4 : 2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}
