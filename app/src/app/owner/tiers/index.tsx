import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Tier } from '@/lib/types';
import { BigButton, Card, IconLabel, Loading, Muted, Screen, Title } from '@/ui/components';

/** The owner's spec packages. Each quote starts from one and can then be changed for that customer. */
export default function Tiers() {
  const { t } = useTranslation();
  const { data, reload } = useApi<Tier[]>('/quote-tiers');
  if (!data) return <Loading />;
  const count = (x: Tier) => x.sections.reduce((n, s) => n + s.items.length, 0);
  return (
    <Screen>
      <Muted>{t('quote.tiersHint')}</Muted>
      {data.map((x) => (
        <Card key={x.id} onPress={() => router.push({ pathname: '/owner/tiers/[id]', params: { id: x.id } })}>
          <Title>{x.name}</Title>
          <IconLabel icon="pricetag">{x.rate_per_sqft_paise ? t('quote.perSqft', { amount: formatINR(x.rate_per_sqft_paise) }) : t('quote.noRate')}</IconLabel>
          <IconLabel icon="list">{t('quote.itemsCount', { n: count(x), s: x.sections.length })}</IconLabel>
          {!!x.note && <Muted>{x.note}</Muted>}
        </Card>
      ))}
      <BigButton
        label={t('quote.newTier')}
        icon="add-circle"
        variant="secondary"
        onPress={async () => {
          const base = data[0];
          const created = await api<Tier>('/quote-tiers', {
            method: 'POST',
            body: { name: `Tier ${data.length + 1}`, rate_per_sqft_paise: 0, note: '', sections: base?.sections ?? [], extras: base?.extras ?? [] },
          });
          await reload();
          router.push({ pathname: '/owner/tiers/[id]', params: { id: created.id } });
        }}
      />
    </Screen>
  );
}
