import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthContext';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { BooksSummary } from '@/lib/types';
import { BigNumber, Card, TickBar } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, lift, radius, serifItalic, space } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function greeting(t: (k: string) => string) {
  const h = new Date().getHours();
  return h < 12 ? t('owner.morning') : h < 17 ? t('owner.afternoon') : t('owner.evening');
}

/** ₹12,40,000 -> { value: "12,40,000" } so the rupee sign can be drawn small. */
const digits = (paise: number) => formatINR(paise).replace('₹', '').trim();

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

/** Owner home top: what customers still owe, this month in and out, what needs doing, quick actions. */
export function BooksCard() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data } = useApi<BooksSummary>('/books/summary');
  const received = (data?.sites ?? []).reduce((a, s) => a + s.received_paise, 0);
  const toCollect = data?.to_collect_paise ?? 0;
  const collected = received + toCollect > 0 ? received / (received + toCollect) : 0;

  return (
    <View style={{ gap: space.l }}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: colors.muted, fontSize: font.body }}>
          {greeting(t)}, {user?.full_name?.split(' ')[0]}
        </Text>
        <BigNumber value={digits(toCollect)} unit="₹" unitBefore />
        <Text style={{ fontSize: font.hero, fontWeight: '700' }}>
          {t('home.stillTo')}{' '}
          <Text style={{ fontSize: font.hero + 6, fontFamily: i18n.language === 'ta' ? undefined : serifItalic, fontWeight: i18n.language === 'ta' ? '700' : '400' }}>
            {t('home.collect')}
          </Text>
        </Text>
      </View>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: colors.muted, fontSize: font.small }}>{t('home.collectedSoFar')}</Text>
          <View style={{ backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text style={{ color: colors.brandText, fontSize: 13, fontWeight: '600' }}>{Math.round(collected * 100)}%</Text>
          </View>
        </View>
        <TickBar fraction={collected} />
        <View style={{ flexDirection: 'row', marginTop: space.xs }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: font.title, fontWeight: '700' }}>{formatINR(data?.received_month_paise ?? 0)}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{t('books.receivedMonth')}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: font.title, fontWeight: '700' }}>{formatINR(data?.spent_month_paise ?? 0)}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{t('books.spentMonth')}</Text>
          </View>
        </View>
      </Card>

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
