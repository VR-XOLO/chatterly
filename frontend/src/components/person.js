// Whole class names, because Tailwind only finds those.
const TILES = ['bg-tile-1', 'bg-tile-2', 'bg-tile-3', 'bg-tile-4', 'bg-tile-5', 'bg-tile-6'];
const NAMES = [
  'text-name-1',
  'text-name-2',
  'text-name-3',
  'text-name-4',
  'text-name-5',
  'text-name-6',
];

function numberOf(name) {
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  // Without mixing, the last few letters decide too much.
  return ((hash ^ (hash >>> 15)) >>> 0) % TILES.length;
}

/** Everyone keeps one colour, for the tile without a photo and for the name in groups. */
export const tileColour = (name) => TILES[numberOf(name)];
export const nameColour = (name) => NAMES[numberOf(name)];
