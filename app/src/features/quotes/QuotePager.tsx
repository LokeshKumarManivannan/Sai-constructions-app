import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Pick, Quote, QuoteData } from '@/lib/types';
import { BigButton } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, radius, space } from '@/ui/theme';

import { ExtrasSection, GroupSection, hasExtras, MoneySection, OverviewSection, quoteGroups, TimelineSection } from './QuoteView';

type Page = { key: string; label: string; body: ReactNode };

/** The quote one page at a time: Overview → one page per section → Extras → Money → Timeline → the last page
 *  (`last`, e.g. Accept / Request updated quote). Tabs on top jump anywhere; Back / Next at the bottom. */
export function QuotePager({
  quote,
  data,
  controls,
  onPickTier,
  last,
  lastLabel,
}: {
  quote: Quote;
  data?: QuoteData;
  controls?: (p: Pick) => ReactNode;
  onPickTier?: (level: number) => void;
  last?: ReactNode;
  lastLabel?: string;
}) {
  const { t } = useTranslation();
  const d = data ?? quote.data;
  const sec = { quote, d, controls, onPickTier };
  const pages: Page[] = [
    { key: 'overview', label: t('quote.pg_overview'), body: <OverviewSection {...sec} /> },
    ...quoteGroups(d).map((g) => ({ key: `g:${g}`, label: g, body: <GroupSection {...sec} group={g} /> })),
    ...(hasExtras(d) ? [{ key: 'extras', label: t('quote.pg_extras'), body: <ExtrasSection {...sec} /> }] : []),
    { key: 'money', label: t('quote.pg_money'), body: <MoneySection {...sec} /> },
    { key: 'timeline', label: t('quote.pg_timeline'), body: <TimelineSection {...sec} /> },
    ...(last ? [{ key: 'last', label: lastLabel ?? t('quote.pg_accept'), body: last }] : []),
  ];
  const [i, setI] = useState(0);
  const at = Math.min(i, pages.length - 1);
  const go = (n: number) => setI(Math.max(0, Math.min(pages.length - 1, n)));

  return (
    <View style={{ gap: space.m }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {pages.map((p, n) => (
          <Pressable
            key={p.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: n === at }}
            onPress={() => go(n)}
            style={{ paddingHorizontal: 12, height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: n === at ? colors.ink : n < at ? colors.brandSoft : colors.card, borderWidth: 1, borderColor: n === at ? colors.ink : colors.border }}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: n === at ? colors.brandText : colors.text }}>{`${n + 1}. ${p.label}`}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {pages[at].body}

      <View style={{ flexDirection: 'row', gap: space.s }}>
        {at > 0 && (
          <View style={{ flex: 1 }}>
            <BigButton label={t('quote.back')} icon="arrow-back" variant="secondary" onPress={() => go(at - 1)} />
          </View>
        )}
        {at < pages.length - 1 && (
          <View style={{ flex: 2 }}>
            <BigButton label={t('quote.nextPage', { page: pages[at + 1].label })} icon="arrow-forward" onPress={() => go(at + 1)} />
          </View>
        )}
      </View>
    </View>
  );
}
