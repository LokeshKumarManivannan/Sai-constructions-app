/**
 * Sai Constructions look: light grey canvas, white cards, near-black for the main action and big
 * numbers, bold orange (brick fired bright) for progress, highlights and the logo. Status colours
 * always pair with an icon (UX rule 4).
 */
export const colors = {
  bg: '#F0EFED', // canvas
  card: '#FFFFFF',
  text: '#111111', // ink
  muted: '#76716C',
  border: '#E3E0DC',
  brand: '#E8642C', // orange: progress, highlights, logo
  brandDeep: '#B9471A',
  brandText: '#FFFFFF',
  brandSoft: '#FBE6DB',
  ink: '#111111', // main buttons, selected chips, dark pills
  inkSoft: '#2A2723',
  tile: '#D8AC82', // light copper behind the logo and project tiles (glossy: see TileBackground)
  tileText: '#3B2414', // dark brown text on the tile
  accent: '#E8642C',
  accentSoft: '#FBE6DB',
  track: '#DDD9D4', // empty part of bars and ticks
  good: '#2F8F5B',
  goodBg: '#E3F2E9',
  warn: '#A8660F',
  warnBg: '#FBEFD9',
  bad: '#C2352B',
  badBg: '#FBE4E1',
};

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 };

export const font = {
  small: 14,
  body: 16,
  title: 20,
  hero: 28,
  big: 34, // money amounts
  display: 52, // the one big number on a screen
};

/** English: Inter (close to Apple's SF, free on every platform). Tamil: Catamaran, drawn for Tamil and
 *  Latin together with lining figures. Text picks the set for the current language. */
export const family = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  heavy: 'Inter_800ExtraBold',
};

export const tamilFamily: Record<keyof typeof family, string> = {
  regular: 'Catamaran_400Regular',
  medium: 'Catamaran_500Medium',
  semibold: 'Catamaran_600SemiBold',
  bold: 'Catamaran_700Bold',
  heavy: 'Catamaran_800ExtraBold',
};

/** One accent word in a headline ("₹12,40,000 to *collect*"), English only. */
export const serifItalic = 'InstrumentSerif_400Regular_Italic';

export const radius = { hero: 28, card: 24, control: 16, pill: 999 };

/** Cards float on the canvas with a hairline shadow instead of a border. */
export const lift = {
  shadowColor: '#14120F',
  shadowOpacity: 0.05,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
};

export const minTouch = 52; // buttons ≥ 48 px
