import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ExtraLine } from '@/lib/types';
import { BigButton, Field, Muted } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

import { MoneyField } from './fields';

/** Not included / charged separately, with optional rates (extra points, cement per bag…). */
export function ExtrasEditor({ extras, onChange }: { extras: ExtraLine[]; onChange: (e: ExtraLine[]) => void }) {
  const { t } = useTranslation();
  const set = (i: number, e: ExtraLine) => onChange(extras.map((x, j) => (j === i ? e : x)));
  return (
    <>
      <Muted>{t('quote.extrasHint')}</Muted>
      {extras.map((e, i) => (
        <View key={`${i}-${extras.length}`} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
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
    </>
  );
}
