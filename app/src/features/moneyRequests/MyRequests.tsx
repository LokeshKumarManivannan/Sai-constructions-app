import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { showDate } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import type { MoneyRequest } from '@/lib/types';
import { BigButton, Card, IconLabel, Muted, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font } from '@/ui/theme';

import { RequestStatus } from './statusChip';

/** Supervisor's own requests: waiting ones can be withdrawn. */
export function MyRequests({ items, onChanged }: { items: MoneyRequest[]; onChanged: () => void }) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <>
      <Title>{t('mreq.mine')}</Title>
      {items.map((r) => (
        <Card key={r.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: font.title, fontWeight: '700' }}>{formatINR(r.amount_paise)}</Text>
            <RequestStatus status={r.status} />
          </View>
          <IconLabel icon="home">{`${r.project_name} · ${showDate(r.created_at.slice(0, 10))}`}</IconLabel>
          <Muted>{r.reason}</Muted>
          {r.status === 'given' && r.given_paise != null && r.given_paise !== r.amount_paise && (
            <Muted>{t('mreq.gaveLess', { amount: formatINR(r.given_paise) })}</Muted>
          )}
          {r.status === 'given' && <Muted>{t('mreq.confirmBelow')}</Muted>}
          {r.status === 'declined' && r.decline_note && <Muted>{`${t('mreq.ownerSaid')}: ${r.decline_note}`}</Muted>}
          {r.status === 'pending' && (
            <BigButton
              label={t('mreq.withdraw')}
              variant="secondary"
              icon="close"
              onPress={async () => {
                await api(`/money-requests/${r.id}/cancel`, { method: 'POST' });
                onChanged();
              }}
            />
          )}
        </Card>
      ))}
    </>
  );
}
