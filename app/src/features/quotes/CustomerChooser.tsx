import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { formatINR } from '@/lib/money';
import type { Choice, Pick, QuoteData } from '@/lib/types';
import { ChipPicker } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, radius, space } from '@/ui/theme';

import { qtyOf } from './plans';

/** The pick for an option + tier, from the alternatives copied into the sent quote. */
export function choose(p: Pick, option: string, tier: number): Pick {
  const v = p.alternatives!.find((o) => o.name === option)!.variants[tier - 1];
  return { ...p, option, tier, brand: v.brand, model: v.model, spec: v.spec, price_paise: v.price_paise, photo_file_id: v.photo_file_id, photo_link: v.photo_link, link: v.link, photo_url: v.photo_url };
}

/** What changed from the sent quote, as the choices the server expects. */
export function diffChoices(sent: Pick[], mine: Pick[]): Choice[] {
  const out: Choice[] = [];
  for (const p of sent) {
    const m = mine.find((x) => x.group === p.group && x.item === p.item);
    if (!m) out.push({ group: p.group, item: p.item, option: p.option, tier: p.tier, add: false });
    else if (m.option !== p.option || m.tier !== p.tier) out.push({ group: m.group, item: m.item, option: m.option, tier: m.tier, add: true });
  }
  return out;
}

/** Customer: "Change" under an item opens the other options and tiers with photos and the price difference. */
export function CustomerChooser({ p, d, onChange, onRemove }: { p: Pick; d: QuoteData; onChange: (p: Pick) => void; onRemove?: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!p.alternatives?.length) return null;
  const opt = p.alternatives.find((o) => o.name === p.option) ?? p.alternatives[0];
  const qty = qtyOf(p, d);
  const extra = (price: number) => Math.round((p.addon ? price : price - p.standard_price_paise) * qty);

  if (!open)
    return (
      <View style={{ flexDirection: 'row', gap: space.m, paddingTop: 4 }}>
        <Pressable onPress={() => setOpen(true)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="swap-horizontal" size={16} color={colors.ink} />
          <Text style={{ fontWeight: '700', fontSize: 14 }}>{t('quote.change')}</Text>
        </Pressable>
        {onRemove && (
          <Pressable onPress={onRemove} hitSlop={8}>
            <Text style={{ color: colors.bad, fontSize: 14 }}>{t('quote.dontNeed')}</Text>
          </Pressable>
        )}
      </View>
    );

  return (
    <View style={{ gap: space.s, paddingTop: space.xs }}>
      {p.alternatives.length > 1 && (
        <ChipPicker options={p.alternatives.map((o) => o.name)} value={p.option} onChange={(o) => onChange(choose(p, o, p.tier))} labelOf={(o) => o} />
      )}
      {opt.variants.map((v) => {
        const on = v.tier === p.tier;
        const x = extra(v.price_paise);
        return (
          <Pressable
            key={v.tier}
            onPress={() => onChange(choose(p, opt.name, v.tier))}
            style={{ flexDirection: 'row', gap: space.s, alignItems: 'center', padding: space.s, borderRadius: radius.control, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.border, backgroundColor: colors.card }}
          >
            {v.photo_url ? <Image source={{ uri: v.photo_url }} style={{ width: 44, height: 44, borderRadius: 8 }} /> : <Ionicons name="image-outline" size={22} color={colors.muted} />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', fontSize: 14 }}>{t('quote.tierN', { n: v.tier })}</Text>
              <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={2}>{[v.brand, v.model].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text style={{ fontWeight: '700', fontSize: 13, color: x === 0 && !p.addon ? colors.good : colors.text }}>
              {p.addon ? formatINR(x) : x === 0 ? t('quote.inc') : `${x > 0 ? '+' : '−'} ${formatINR(Math.abs(x))}`}
            </Text>
            {on && <Ionicons name="checkmark-circle" size={20} color={colors.ink} />}
          </Pressable>
        );
      })}
      <Pressable onPress={() => setOpen(false)} hitSlop={8}>
        <Text style={{ fontWeight: '600', fontSize: 14, color: colors.brand }}>{t('quote.doneChoosing')}</Text>
      </Pressable>
    </View>
  );
}
