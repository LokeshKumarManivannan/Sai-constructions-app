import { useWindowDimensions, View } from 'react-native';

import { HeaderActions } from './HeaderActions';
import { Logo } from './Logo';
import { Text } from './Text';
import { colors, family } from './theme';

/** Light header on the canvas, used by every stack. */
export const headerOptions = {
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.ink,
  headerTitleStyle: { fontFamily: family.semibold, fontSize: 17, color: colors.ink },
  headerShadowVisible: false,
  headerRight: () => <HeaderActions />,
  contentStyle: { backgroundColor: colors.bg },
};

/** Company mark: the arch on a cement tile, then the name. */
export function Wordmark({ size = 20, light = true }: { size?: number; light?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: size * 2, height: size * 2, borderRadius: size, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
        <Logo size={size * 1.7} />
      </View>
      <Text style={{ fontFamily: family.heavy, fontSize: size, color: light ? colors.brandText : colors.ink }}>Sai Constructions</Text>
    </View>
  );
}

/** Small mark for header titles. */
export function HeaderTitle({ title, logo = true }: { title: string; logo?: boolean }) {
  // Leave room for the language, bell and logout buttons on the right (and the menu on the left).
  const { width } = useWindowDimensions();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: Math.max(160, width - 170) }}>
      {logo && (
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
          <Logo size={26} />
        </View>
      )}
      <Text style={{ fontFamily: family.bold, fontSize: 17, color: colors.ink, flexShrink: 1 }} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
