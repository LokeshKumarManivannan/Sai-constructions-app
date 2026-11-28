import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthContext';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { Text } from './Text';
import { colors, space } from './theme';

/** Language toggle + logout, shown in every header (UX rule 1). */
export function HeaderActions() {
  const { t, i18n } = useTranslation();
  const { setLanguage, signOut, user } = useAuth();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginRight: space.m }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setLanguage(i18n.language === 'ta' ? 'en' : 'ta')}
        accessibilityLabel={t('common.language')}
        style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.card }}
      >
        <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 15, lineHeight: 20 }}>{i18n.language === 'ta' ? 'En' : 'த'}</Text>
      </Pressable>
      {(user?.role === 'customer' || user?.role === 'owner') && <NotificationBell viewer={user.role} />}
      {user && (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.logout')} onPress={signOut} hitSlop={10}>
          <Ionicons name="log-out-outline" size={23} color={colors.ink} />
        </Pressable>
      )}
    </View>
  );
}
