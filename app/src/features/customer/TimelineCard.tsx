import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { phaseDates } from '@/features/quotes/plans';
import { showDate, today } from '@/lib/dates';
import { useApi } from '@/lib/useApi';
import type { Quote } from '@/lib/types';
import { Card } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

/** The building timeline from the quote (accepted one first), folded to one line; tap to see every phase. */
export function TimelineCard({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const quotes = useApi<Quote[]>(`/projects/${projectId}/quotes`);
  const [open, setOpen] = useState(false);
  const q = quotes.data?.find((x) => x.status === 'accepted') ?? quotes.data?.[0];
  const phases = q?.data.phases ?? [];
  if (!phases.length) return null;
  const dates = phaseDates(q!.data.start_date, phases);
  const weeks = phases.reduce((s, p) => s + p.weeks, 0);
  const now = dates ? dates.findIndex((d) => d.to >= today()) : -1;

  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Ionicons name="calendar-outline" size={22} color={colors.brand} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: font.title - 2, fontWeight: '700' }}>{t('customer.timeline')}</Text>
          <Text style={{ color: colors.muted, fontSize: font.small }}>
            {dates ? `${showDate(dates[0].from)} – ${showDate(dates[dates.length - 1].to)} · ` : ''}
            {t('quote.tentative', { months: Math.round((weeks / 4.33) * 10) / 10 })}
          </Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={colors.muted} />
      </Pressable>
      {open &&
        phases.map((p, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: space.s, alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i < now ? colors.good : i === now ? colors.brand : colors.track }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: i === now ? '800' : '600' }}>{p.name}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {dates ? `${showDate(dates[i].from)} – ${showDate(dates[i].to)} · ` : ''}
                {t('quote.weeks', { n: p.weeks })}
              </Text>
            </View>
          </View>
        ))}
    </Card>
  );
}
