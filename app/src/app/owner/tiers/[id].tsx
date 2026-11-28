import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { MoneyField } from '@/features/quotes/fields';
import { ExtrasEditor, SectionsEditor } from '@/features/quotes/SectionsEditor';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { Tier } from '@/lib/types';
import { BigButton, Card, ErrorText, Field, Loading, Screen, SectionTitle } from '@/ui/components';

export default function EditTier() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useApi<Tier[]>('/quote-tiers');
  const [tier, setTier] = useState<Tier | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data && !tier) setTier(data.find((x) => x.id === id) ?? null);
  }, [data, id, tier]);

  if (!tier) return <Loading />;
  const set = (patch: Partial<Tier>) => { setTier({ ...tier, ...patch }); setSaved(false); };

  async function save() {
    setBusy(true);
    setError(null);
    try {
      setTier(await api<Tier>(`/quote-tiers/${tier!.id}`, { method: 'PUT', body: tier }));
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Field label={t('quote.tierName')} value={tier.name} onChangeText={(v) => set({ name: v })} />
        <MoneyField label={t('quote.ratePerSqft')} paise={tier.rate_per_sqft_paise} onChange={(p) => set({ rate_per_sqft_paise: p ?? 0 })} />
        <Field label={t('owner.notes')} value={tier.note} onChangeText={(v) => set({ note: v })} multiline />
      </Card>
      <SectionTitle icon="list">{t('quote.included')}</SectionTitle>
      <SectionsEditor sections={tier.sections} onChange={(sections) => set({ sections })} />
      <SectionTitle icon="remove-circle-outline">{t('quote.notIncluded')}</SectionTitle>
      <ExtrasEditor extras={tier.extras} onChange={(extras) => set({ extras })} />
      <ErrorText>{error}</ErrorText>
      <BigButton label={saved ? t('quote.saved') : t('common.save')} icon="checkmark" busy={busy} onPress={save} />
      <BigButton
        label={t('quote.removeTier')}
        icon="trash"
        variant="danger"
        onPress={async () => {
          await api(`/quote-tiers/${tier.id}`, { method: 'DELETE' });
          router.back();
        }}
      />
    </Screen>
  );
}
