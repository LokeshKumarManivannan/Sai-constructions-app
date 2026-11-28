import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthContext';
import { useApi } from '@/lib/useApi';
import type { BooksSummary, MoneyRequest } from '@/lib/types';
import { Text } from '@/ui/Text';
import { colors, font, lift, radius, space } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function greeting(t: (k: string) => string) {
  const h = new Date().getHours();
  return h < 12 ? t('owner.morning') : h < 17 ? t('owner.afternoon') : t('owner.evening');
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 8 }, pressed && { opacity: 0.7 }]}>
      <View style={[{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }, lift]}>
        <Ionicons name={icon} size={24} color={colors.ink} />
      </View>
      <Text style={{ fontSize: 13, fontWeight: '500', textAlign: 'center' }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Owner home top: greeting, what needs fixing, quick actions. No totals here: anyone can glance at the screen. */
export function BooksCard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data } = useApi<BooksSummary>('/books/summary');
  const reqs = useApi<MoneyRequest[]>('/money-requests');
  const waiting = reqs.data?.length ?? 0;

  return (
    <View style={{ gap: space.l }}>
      <Text style={{ color: colors.muted, fontSize: font.body + 2 }}>
        {greeting(t)}, <Text style={{ fontSize: font.body + 2, fontWeight: '600' }}>{user?.full_name?.split(' ')[0]}</Text>
      </Text>

      {waiting > 0 && (
        <Pressable
          onPress={() => router.push('/owner/money-requests')}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: colors.brand, borderRadius: radius.pill, paddingVertical: 14, paddingHorizontal: 18 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons name="hand-left" size={20} color={colors.brandText} />
          <Text style={{ flex: 1, color: colors.brandText, fontWeight: '600', fontSize: font.body }}>{t('mreq.waitingPill', { n: waiting })}</Text>
          <Ionicons name="arrow-forward" size={20} color={colors.brandText} />
        </Pressable>
      )}

      {data && data.untagged_count > 0 && (
        <Pressable
          onPress={() => router.push('/owner/untagged')}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: colors.ink, borderRadius: radius.pill, paddingVertical: 14, paddingHorizontal: 18 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons name="receipt-outline" size={20} color={colors.brandText} />
          <Text style={{ flex: 1, color: colors.brandText, fontWeight: '600', fontSize: font.body }}>{t('books.fixUntagged', { n: data.untagged_count })}</Text>
          <Ionicons name="arrow-forward" size={20} color={colors.brandText} />
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Action icon="arrow-down" label={t('books.moneyIn')} onPress={() => router.push('/owner/payment')} />
        <Action icon="arrow-up" label={t('books.paySomeone')} onPress={() => router.push('/owner/pay-out')} />
        <Action icon="stats-chart-outline" label={t('books.ledger')} onPress={() => router.push('/owner/books')} />
        <Action icon="business-outline" label={t('home.bank')} onPress={() => router.push('/owner/bank')} />
      </View>
    </View>
  );
}
