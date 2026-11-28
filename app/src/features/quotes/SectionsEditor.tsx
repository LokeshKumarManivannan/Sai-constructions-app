import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { PhotoPicker } from '@/features/files/PhotoPicker';
import { formatINR } from '@/lib/money';
import type { ExtraLine, TierItem, TierSection } from '@/lib/types';
import { BigButton, Card, Field, Muted } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

import { MoneyField } from './fields';

const blankItem = (): TierItem => ({ name: '', spec: '', brand: '', allowance_paise: null, link: null, photo_file_id: null });

function ItemRow({ item, onEdit }: { item: TierItem; onEdit: () => void }) {
  const { t } = useTranslation();
  const sub = [item.brand, item.allowance_paise ? t('quote.upTo', { amount: formatINR(item.allowance_paise) }) : ''].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onEdit} style={({ pressed }) => [{ flexDirection: 'row', gap: space.s, alignItems: 'center', paddingVertical: 8 }, pressed && { opacity: 0.7 }]}>
      {item.photo_url ? (
        <Image source={{ uri: item.photo_url }} style={{ width: 44, height: 44, borderRadius: 10 }} />
      ) : (
        <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="image-outline" size={20} color={colors.muted} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '600' }} numberOfLines={1}>{item.name || t('quote.newItem')}</Text>
        {!!sub && <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>{sub}</Text>}
      </View>
      {item.link && <Ionicons name="link" size={18} color={colors.muted} />}
      <Ionicons name="create-outline" size={20} color={colors.ink} />
    </Pressable>
  );
}

function ItemForm({ item, onChange, onRemove, onDone }: { item: TierItem; onChange: (i: TierItem) => void; onRemove: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space.s, padding: space.s, borderRadius: radius.control, backgroundColor: colors.bg }}>
      <Field label={t('quote.itemName')} value={item.name} onChangeText={(v) => onChange({ ...item, name: v })} />
      <Field label={t('quote.brand')} value={item.brand} onChangeText={(v) => onChange({ ...item, brand: v })} />
      <Field label={t('quote.spec')} value={item.spec} onChangeText={(v) => onChange({ ...item, spec: v })} multiline />
      <MoneyField label={t('quote.allowance')} paise={item.allowance_paise} onChange={(p) => onChange({ ...item, allowance_paise: p })} />
      <Field label={t('quote.link')} value={item.link ?? ''} onChangeText={(v) => onChange({ ...item, link: v || null })} autoCapitalize="none" placeholder="https://" />
      {item.photo_url && <Image source={{ uri: item.photo_url }} style={{ width: 120, height: 120, borderRadius: 12 }} />}
      <PhotoPicker projectId={null} label={item.photo_file_id ? t('quote.changePhoto') : t('quote.addPhoto')} onUploaded={(ids) => onChange({ ...item, photo_file_id: ids[0] ?? null, photo_url: null })} />
      <BigButton label={t('quote.doneItem')} icon="checkmark" variant="secondary" onPress={onDone} />
      <BigButton label={t('quote.removeItem')} icon="trash" variant="danger" onPress={onRemove} />
    </View>
  );
}

/** What is included: sections of items, each with brand, allowance, link and photo. */
export function SectionsEditor({ sections, onChange }: { sections: TierSection[]; onChange: (s: TierSection[]) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null); // "section:item"
  const setSection = (si: number, s: TierSection) => onChange(sections.map((x, i) => (i === si ? s : x)));

  return (
    <>
      {sections.map((s, si) => (
        <Card key={si}>
          <Field label={t('quote.sectionTitle')} value={s.title} onChangeText={(v) => setSection(si, { ...s, title: v })} />
          {s.items.map((it, ii) =>
            open === `${si}:${ii}` ? (
              <ItemForm
                key={ii}
                item={it}
                onChange={(n) => setSection(si, { ...s, items: s.items.map((x, j) => (j === ii ? n : x)) })}
                onRemove={() => { setSection(si, { ...s, items: s.items.filter((_, j) => j !== ii) }); setOpen(null); }}
                onDone={() => setOpen(null)}
              />
            ) : (
              <ItemRow key={ii} item={it} onEdit={() => setOpen(`${si}:${ii}`)} />
            ),
          )}
          <BigButton
            label={t('quote.addItem')}
            icon="add"
            variant="secondary"
            onPress={() => { setSection(si, { ...s, items: [...s.items, blankItem()] }); setOpen(`${si}:${s.items.length}`); }}
          />
          {s.items.length === 0 && (
            <BigButton label={t('quote.removeSection')} icon="trash" variant="danger" onPress={() => onChange(sections.filter((_, i) => i !== si))} />
          )}
        </Card>
      ))}
      <BigButton label={t('quote.addSection')} icon="add-circle" variant="secondary" onPress={() => onChange([...sections, { title: t('quote.newSection'), items: [] }])} />
    </>
  );
}

/** Not included / charged separately, with optional rates (extra points, cement per bag…). */
export function ExtrasEditor({ extras, onChange }: { extras: ExtraLine[]; onChange: (e: ExtraLine[]) => void }) {
  const { t } = useTranslation();
  const set = (i: number, e: ExtraLine) => onChange(extras.map((x, j) => (j === i ? e : x)));
  return (
    <Card>
      <Muted>{t('quote.extrasHint')}</Muted>
      {extras.map((e, i) => (
        <View key={i} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Field label={t('quote.extraName')} value={e.name} onChangeText={(v) => set(i, { ...e, name: v })} />
          <Field label={t('quote.extraNote')} value={e.note} onChangeText={(v) => set(i, { ...e, note: v })} />
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}>
              <MoneyField label={t('quote.rate')} paise={e.rate_paise} onChange={(p) => set(i, { ...e, rate_paise: p })} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={t('quote.unit')} value={e.unit} onChangeText={(v) => set(i, { ...e, unit: v })} placeholder={t('quote.unitHint')} />
            </View>
          </View>
          <Pressable onPress={() => onChange(extras.filter((_, j) => j !== i))}>
            <Text style={{ color: colors.bad, fontSize: font.small }}>{t('common.remove')}</Text>
          </Pressable>
        </View>
      ))}
      <BigButton label={t('quote.addExtra')} icon="add" variant="secondary" onPress={() => onChange([...extras, { name: '', note: '', rate_paise: null, unit: '' }])} />
    </Card>
  );
}
