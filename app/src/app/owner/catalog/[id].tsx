import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PhotoPicker } from '@/features/files/PhotoPicker';
import { MoneyField } from '@/features/quotes/fields';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { Catalog, CatalogItem, CatalogOption, CatalogVariant, Per } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Field, Loading, Muted, Screen, SectionTitle, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

const PERS: Per[] = ['sqft', 'bathroom', 'bedroom', 'kitchen', 'window', 'floor', 'fixed', 'running_ft'];
const blankVariant = (tier: number): CatalogVariant => ({ tier, brand: '', model: '', spec: '', price_paise: 0, photo_file_id: null, photo_link: null, link: null });
const blankOption = (name: string): CatalogOption => ({ name, variants: [1, 2, 3].map(blankVariant) });

function VariantForm({ v, onChange }: { v: CatalogVariant; onChange: (v: CatalogVariant) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs, padding: space.s, borderRadius: radius.control, backgroundColor: colors.bg }}>
      <Pressable onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {v.photo_url ? <Image source={{ uri: v.photo_url }} style={{ width: 36, height: 36, borderRadius: 8 }} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700' }}>{t('quote.tierN', { n: v.tier })}</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>{[v.brand, v.model].filter(Boolean).join(' · ') || t('quote.notSet')}</Text>
        </View>
        <Text style={{ fontSize: font.small, color: colors.brand, fontWeight: '600' }}>{open ? t('quote.close') : t('quote.edit')}</Text>
      </Pressable>
      {open && (
        <>
          <Field label={t('quote.brand')} value={v.brand} onChangeText={(x) => onChange({ ...v, brand: x })} />
          <Field label={t('quote.model')} value={v.model} onChangeText={(x) => onChange({ ...v, model: x })} />
          <Field label={t('quote.spec')} value={v.spec} onChangeText={(x) => onChange({ ...v, spec: x })} multiline />
          <MoneyField label={t('quote.pricePerUnit')} paise={v.price_paise} onChange={(p) => onChange({ ...v, price_paise: p ?? 0 })} />
          <Field label={t('quote.link')} value={v.link ?? ''} onChangeText={(x) => onChange({ ...v, link: x || null })} autoCapitalize="none" placeholder="https://" />
          <Field label={t('quote.photoLink')} value={v.photo_link ?? ''} onChangeText={(x) => onChange({ ...v, photo_link: x || null })} autoCapitalize="none" placeholder="https://" />
          <PhotoPicker projectId={null} label={t('quote.orUploadPhoto')} onUploaded={(ids) => onChange({ ...v, photo_file_id: ids[0] ?? null, photo_url: null })} />
        </>
      )}
    </View>
  );
}

/** Edit one catalog item: what it is, how it is counted, its options and what each option is in tiers 1–3. */
export default function CatalogItemScreen() {
  const { t } = useTranslation();
  const { id, group } = useLocalSearchParams<{ id: string; group?: string }>();
  const { data } = useApi<Catalog>('/catalog');
  const [it, setIt] = useState<CatalogItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isNew = id === 'new';

  useEffect(() => {
    if (!data || it) return;
    setIt(
      isNew
        ? { id: 'new', group: group ?? data.groups[0], name: '', per: 'fixed', addon: false, tiered: true, note: '', standard: {}, options: [blankOption(t('quote.standardOption'))] }
        : data.items.find((x) => x.id === id) ?? null,
    );
  }, [data, id, isNew, group, it, t]);

  if (!it) return <Loading />;
  const set = (patch: Partial<CatalogItem>) => setIt({ ...it, ...patch });
  const setOption = (i: number, o: CatalogOption) => set({ options: it.options.map((x, j) => (j === i ? o : x)) });

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body = { group: it!.group, name: it!.name, per: it!.per, addon: it!.addon, tiered: it!.tiered, note: it!.note, standard: it!.standard, options: it!.options };
      await api(isNew ? '/catalog/items' : `/catalog/items/${it!.id}`, { method: isNew ? 'POST' : 'PUT', body });
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Field label={t('quote.groupName')} value={it.group} onChangeText={(v) => set({ group: v })} />
        <Field label={t('quote.itemName')} value={it.name} onChangeText={(v) => set({ name: v })} />
        <Muted>{t('quote.countedHow')}</Muted>
        <ChipPicker options={PERS} value={it.per} onChange={(per) => set({ per })} labelOf={(p) => t(`quote.per_${p}`)} />
        <Muted>{t('quote.inRateOrAddon')}</Muted>
        <ChipPicker options={['in', 'addon']} value={it.addon ? 'addon' : 'in'} onChange={(v) => set({ addon: v === 'addon' })} labelOf={(v) => (v === 'addon' ? t('quote.addon') : t('quote.inRate'))} />
        {!it.addon && (
          <>
            <Muted>{t('quote.customerChoosesQ')}</Muted>
            <ChipPicker options={['yes', 'no']} value={it.tiered ? 'yes' : 'no'} onChange={(v) => set({ tiered: v === 'yes' })} labelOf={(v) => (v === 'yes' ? t('quote.customerChooses') : t('quote.standardAll'))} />
          </>
        )}
        <Field label={t('owner.notes')} value={it.note} onChangeText={(v) => set({ note: v })} />
      </Card>

      {!it.addon && it.tiered && it.options.length > 1 && (
        <Card>
          <Title>{t('quote.standardPerTier')}</Title>
          {[1, 2, 3].map((tier) => (
            <View key={tier} style={{ gap: space.xs }}>
              <Muted>{t('quote.tierN', { n: tier })}</Muted>
              <ChipPicker
                options={it.options.map((o) => o.name)}
                value={it.standard[String(tier)] ?? it.options[0].name}
                onChange={(name) => set({ standard: { ...it.standard, [String(tier)]: name } })}
                labelOf={(n) => n}
              />
            </View>
          ))}
        </Card>
      )}

      {it.options.map((o, i) => (
        <View key={i} style={{ gap: space.s }}>
          <SectionTitle icon="options-outline">{`${t('quote.option')} ${i + 1}`}</SectionTitle>
          <Card>
            <Field label={t('quote.optionName')} value={o.name} onChangeText={(v) => setOption(i, { ...o, name: v })} />
            {o.variants.map((v, k) => (
              <VariantForm key={k} v={v} onChange={(nv) => setOption(i, { ...o, variants: o.variants.map((x, j) => (j === k ? nv : x)) })} />
            ))}
            {it.options.length > 1 && (
              <Pressable onPress={() => set({ options: it.options.filter((_, j) => j !== i) })}>
                <Text style={{ color: colors.bad }}>{t('quote.removeOption')}</Text>
              </Pressable>
            )}
          </Card>
        </View>
      ))}
      <BigButton label={t('quote.addOption')} icon="add" variant="secondary" onPress={() => set({ options: [...it.options, blankOption(`${t('quote.option')} ${it.options.length + 1}`)] })} />
      <ErrorText>{error}</ErrorText>
      <BigButton label={t('common.save')} icon="checkmark" busy={busy} disabled={!it.name.trim() || !it.group.trim()} onPress={save} />
      {!isNew && (
        <BigButton
          label={t('quote.removeItemFromCatalog')}
          icon="trash"
          variant="danger"
          onPress={async () => {
            await api(`/catalog/items/${it.id}`, { method: 'DELETE' });
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
