import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { colors, family, serifItalic, tamilFamily } from './theme';

type Face = keyof typeof family;
const byWeight: Record<string, Face> = {
  '100': 'regular',
  '200': 'regular',
  '300': 'regular',
  '400': 'regular',
  normal: 'regular',
  '500': 'medium',
  '600': 'semibold',
  '700': 'bold',
  bold: 'bold',
  '800': 'heavy',
  '900': 'heavy',
};
const faceOf = Object.fromEntries(
  (Object.keys(family) as Face[]).flatMap((f) => [
    [family[f], f],
    [tamilFamily[f], f],
  ]),
) as Record<string, Face>;

/**
 * App-wide Text: picks the face for fontWeight (custom fonts on Android ignore fontWeight) from Inter in
 * English or Catamaran in Tamil. Big sizes get tighter letter spacing, like the reference designs.
 */
export function Text({ style, ...props }: TextProps) {
  const { i18n } = useTranslation();
  const tamil = i18n.language === 'ta';
  const flat = StyleSheet.flatten(style) ?? {};
  const set = tamil ? tamilFamily : family;
  const face: Face = (flat.fontFamily && faceOf[flat.fontFamily]) || byWeight[String(flat.fontWeight ?? '400')] || 'regular';
  const serif = flat.fontFamily === serifItalic && !tamil;
  const fontFamily = serif ? serifItalic : set[face];
  const size = flat.fontSize ?? 16;
  // Tamil script needs room above and below; Latin can sit tighter.
  const lineHeight = flat.lineHeight ?? Math.round(size * (tamil ? 1.35 : size >= 28 ? 1.12 : 1.3));
  const letterSpacing = flat.letterSpacing ?? (tamil || serif ? 0 : size >= 40 ? -1.6 : size >= 26 ? -0.6 : size >= 20 ? -0.3 : 0);
  return <RNText {...props} style={[{ color: colors.text }, flat, { fontFamily, fontWeight: undefined, lineHeight, letterSpacing }]} />;
}
