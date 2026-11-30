import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Logo } from './Logo';
import { colors } from './theme';

/** Top-left of every header: back (when there is somewhere to go back to) and the company logo, which goes home. */
export function HomeLeft({ home, back = true }: { home: Href; back?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 10, marginRight: 6 }}>
      {back && router.canGoBack() && (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.home')}
        onPress={() => (router.canDismiss() ? router.dismissTo(home) : router.replace(home))}
        hitSlop={6}
        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}
      >
        <Logo size={28} />
      </Pressable>
    </View>
  );
}
