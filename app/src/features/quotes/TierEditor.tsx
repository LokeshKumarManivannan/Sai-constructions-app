import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { formatINR } from '@/lib/money';
import type { CatalogVariant, QuoteData } from '@/lib/types';
import { BigButton, Field, Muted } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

import { MoneyField } from './fields';
import { choose, standardFor, variantOf } from './plans';

/** Owner: the three tiers, each opens into its groups and items; any item can be edited for this project only. */
export function TierEditor({ d, totals, onChange }: { d: QuoteData; totals: Record<string, number>; onChange: (d: QuoteData) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const groups = [...new Set(d.picks.filter((p) => !p.addon).map((p) => p.group))];

  function editVariant(item: string, group: string, option: string, tier: number, patch: Partial<CatalogVariant>) {
    onChange({
      ...d,
      picks: d.picks.map((p) => {
        if (p.item !== item || p.group !== group) return p;
        const alternatives = p.alternatives!.map((o) => (o.name !== option ? o : { ...o, variants: o.variants.map((v) => (v.tier === tier ? { ...v, ...patch } : v)) }));
        const next = { ...p, alternatives };
        return choose(next, p.option, p.tier); // refresh what is shown if this was the chosen one
      }),
    });
  }

  return (
    <View style={{ gap: space.s }}>
      <Muted>{t('quote.tiersEditHint')}</Muted>
      {[1, 2, 3].map((lv) => (
        <View key={lv} style={{ borderRadius: radius.card, backgroundColor: colors.card, borderWidth: 1, borderColor: open === lv ? colors.ink : colors.border, overflow: 'hidden' }}>
          <Pressable onPress={() => setOpen(open === lv ? null : lv)} style={{ padding: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', fontSize: font.body }}>{d.tier_names?.[String(lv)] ?? `Tier ${lv}`}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {(d.premiums?.[String(lv)] ? t('quote.tierAdds', { amount: formatINR(d.premiums[String(lv)]) }) : t('quote.tierBase')) + ` · ${formatINR(totals[String(lv)] ?? 0)}`}
              </Text>
            </View>
            <Ionicons name={open === lv ? 'chevron-up' : 'chevron-down'} size={20} color={colors.ink} />
          </Pressable>
          {open === lv &&
            groups.map((g) => (
              <View key={g} style={{ paddingHorizontal: space.m, paddingBottom: space.s }}>
                <Text style={{ fontWeight: '700', marginTop: space.s }}>{g}</Text>
                {d.picks.filter((p) => !p.addon && p.group === g).map((p) => {
                  const [opt, tier] = standardFor(p, lv);
                  const v = variantOf(p, opt, tier);
                  const key = `${lv}|${p.group}|${p.item}`;
                  return (
                    <View key={key} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 }}>
                      <Pressable onPress={() => setEditing(editing === key ? null : key)} style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
                        {v?.photo_url ? <Image source={{ uri: v.photo_url }} style={{ width: 40, height: 40, borderRadius: 8 }} /> : <Ionicons name="image-outline" size={22} color={colors.muted} />}
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontWeight: '600', fontSize: 14 }}>{p.item}</Text>
                          <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>{[opt, v?.brand, v?.model].filter(Boolean).join(' · ')}</Text>
                        </View>
                        {!p.tiered && <Text style={{ fontSize: 11, color: colors.muted }}>{t('quote.standardAll')}</Text>}
                        <Ionicons name="create-outline" size={18} color={colors.ink} />
                      </Pressable>
                      {editing === key && v && (
                        <View style={{ gap: space.xs, padding: space.s, borderRadius: radius.control, backgroundColor: colors.bg }}>
                          <Muted>{p.tiered ? t('quote.editThisTier', { tier: d.tier_names?.[String(lv)] }) : t('quote.editAllTiers')}</Muted>
                          <Field label={t('quote.brand')} value={v.brand} onChangeText={(x) => editVariant(p.item, p.group, opt, tier, { brand: x })} />
                          <Field label={t('quote.model')} value={v.model} onChangeText={(x) => editVariant(p.item, p.group, opt, tier, { model: x })} />
                          <Field label={t('quote.spec')} value={v.spec} onChangeText={(x) => editVariant(p.item, p.group, opt, tier, { spec: x })} multiline />
                          <MoneyField label={t('quote.pricePerUnit')} paise={v.price_paise} onChange={(x) => editVariant(p.item, p.group, opt, tier, { price_paise: x ?? 0 })} />
                          <Field label={t('quote.photoLink')} value={v.photo_link ?? ''} onChangeText={(x) => editVariant(p.item, p.group, opt, tier, { photo_link: x || null })} autoCapitalize="none" />
                          <BigButton label={t('quote.doneItem')} icon="checkmark" variant="secondary" onPress={() => setEditing(null)} />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ))}
        </View>
      ))}
    </View>
  );
}
