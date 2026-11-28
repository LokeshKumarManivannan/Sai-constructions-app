import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { showDate } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import type { Project, Summary } from '@/lib/types';
import { BigNumber, Card, Muted, SpeakButton, TickBar } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

/** Money: the balance big, paid of total as a tick bar, then the next payment as a dark card. */
export function SummaryCard({ s, project, showCash = false }: { s: Summary; project?: Project; showCash?: boolean }) {
  const { t } = useTranslation();
  const nd = s.next_due;
  const paidShare = s.total_due_paise > 0 ? Math.min(s.paid_paise / s.total_due_paise, 1) : 0;
  const spoken = [
    `${t('payments.total')} ${formatINR(s.total_due_paise)}`,
    ...(s.approved_extras_paise > 0
      ? [t('payments.breakdown', { contract: formatINR(s.contract_value_paise), extras: formatINR(s.approved_extras_paise) })]
      : []),
    `${t('payments.paid')} ${formatINR(s.paid_paise)}`,
    `${t('payments.outstanding')} ${formatINR(s.outstanding_paise)}`,
    nd ? `${t('payments.nextPayment')} ${formatINR(nd.amount_paise)} ${t('payments.for')} ${nd.name}` : t('payments.noneDue'),
  ].join('. ');

  return (
    <>
      <Card>
        {project && (
          <Text style={{ fontSize: font.title, fontWeight: '700' }} numberOfLines={2}>
            {project.name}
          </Text>
        )}
        <Text style={{ color: colors.muted, fontSize: font.small }}>{t('payments.outstanding')}</Text>
        <BigNumber value={formatINR(s.outstanding_paise).replace('₹', '').trim()} unit="₹" unitBefore size={44} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
          <Text style={{ color: colors.muted, fontSize: font.small }}>{t('payments.paidOf', { paid: formatINR(s.paid_paise), total: formatINR(s.total_due_paise) })}</Text>
          <View style={{ backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: colors.brandText, fontSize: 13, fontWeight: '600' }}>{Math.round(paidShare * 100)}%</Text>
          </View>
        </View>
        <TickBar fraction={paidShare} color={colors.brand} />
        {s.approved_extras_paise > 0 && (
          <Text style={{ fontSize: font.small, fontWeight: '600' }}>
            {t('payments.breakdown', { contract: formatINR(s.contract_value_paise), extras: formatINR(s.approved_extras_paise) })}
          </Text>
        )}
        <SpeakButton text={spoken} />
      </Card>

      {showCash && (
        <Muted>
          {t('payments.cashReceived')}: {formatINR(s.cash_received_paise)} / {formatINR(s.cash_limit_paise)}
        </Muted>
      )}

      {nd ? (
        <View style={{ backgroundColor: colors.ink, borderRadius: radius.card, padding: 20, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Ionicons name="calendar-outline" size={18} color={colors.brandText} />
            <Text style={{ fontSize: font.small, color: 'rgba(255,255,255,0.75)' }}>{t('payments.nextPayment')}</Text>
          </View>
          <Text style={{ fontSize: font.big, fontWeight: '700', color: colors.brandText }}>{formatINR(nd.amount_paise)}</Text>
          <Text style={{ fontSize: font.body, color: colors.brandText }}>
            {t('payments.for')}: {nd.name}
          </Text>
          {nd.due_date && (
            <View style={{ alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5, marginTop: 6 }}>
              <Text style={{ fontSize: 13, color: colors.brandText, fontWeight: '600' }}>
                {t('payments.dueBy')}: {showDate(nd.due_date)}
              </Text>
            </View>
          )}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: colors.goodBg, borderRadius: radius.card, padding: space.m }}>
          <Ionicons name="happy" size={24} color={colors.good} />
          <Text style={{ fontSize: font.body, fontWeight: '700', color: colors.good }}>{t('payments.noneDue')}</Text>
        </View>
      )}
    </>
  );
}
