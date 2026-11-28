import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { showDate } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { openUrl } from '@/lib/share';
import type { AreaLine, Quote, QuoteData, QuoteStatus, TierItem } from '@/lib/types';
import { Card, Muted, SectionTitle, StatusChip, Title, type Tone } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

import { phaseDates, quoteTotals, sqft } from './plans';

const TONE: Record<QuoteStatus, Tone> = { draft: 'neutral', sent: 'warn', changes_requested: 'bad', accepted: 'good', superseded: 'neutral' };
const ftIn = (ft: number, inch: number) => `${ft}'${inch ? `${inch}"` : ''}`;
const dims = (a: AreaLine) => (a.len_ft || a.wid_ft ? `${ftIn(a.len_ft, a.len_in)} × ${ftIn(a.wid_ft, a.wid_in)}` : '');

function Line({ label, sub, value, strong }: { label: string; sub?: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: strong ? '700' : '500' }}>{label}</Text>
        {!!sub && <Text style={{ color: colors.muted, fontSize: 13 }}>{sub}</Text>}
      </View>
      <Text style={{ fontWeight: strong ? '800' : '600', fontSize: strong ? font.title : font.body }}>{value}</Text>
    </View>
  );
}

function Item({ it }: { it: TierItem }) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', gap: space.s, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {it.photo_url ? (
        <Pressable onPress={() => openUrl(it.photo_url!)}>
          <Image source={{ uri: it.photo_url }} style={{ width: 64, height: 64, borderRadius: 12 }} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '600' }}>{it.name}</Text>
        {!!it.brand && <Text style={{ color: colors.brandDeep, fontWeight: '600', fontSize: 14 }}>{it.brand}</Text>}
        {!!it.spec && <Text style={{ color: colors.muted, fontSize: 14 }}>{it.spec}</Text>}
        {it.allowance_paise ? <Text style={{ fontSize: 13 }}>{t('quote.includedUpTo', { amount: formatINR(it.allowance_paise) })}</Text> : null}
        {it.link && (
          <Pressable onPress={() => openUrl(it.link!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 }}>
            <Ionicons name="open-outline" size={15} color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: '600', fontSize: 14 }}>{t('quote.viewProduct')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** The quote as the customer reads it: price, what is included (with photos and links), timeline, payment plan. */
export function QuoteView({ quote, data: draft }: { quote: Quote; data?: QuoteData }) {
  const { t } = useTranslation();
  const d = draft ?? quote.data;
  const tot = quoteTotals(d);
  const dates = phaseDates(d.start_date, d.phases);
  const weeks = d.phases.reduce((s, p) => s + p.weeks, 0);

  return (
    <View style={{ gap: space.m }}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Muted>{t('quote.versionOf', { v: quote.version, tier: d.tier_name })}</Muted>
          <StatusChip label={t(`quote.st_${quote.status}`)} tone={TONE[quote.status]} />
        </View>
        <Text style={{ fontSize: font.big, fontWeight: '800' }}>{formatINR(tot.total)}</Text>
        {quote.sent_at && <Muted>{t('quote.sentOn', { date: showDate(quote.sent_at.slice(0, 10)), days: d.valid_days })}</Muted>}
      </Card>

      <SectionTitle icon="calculator-outline">{t('quote.price')}</SectionTitle>
      <Card>
        {d.areas.map((a, i) => (
          <Line key={i} label={a.label} sub={dims(a)} value={`${sqft(a)} ${t('quote.sqft')}`} />
        ))}
        {d.areas.length > 0 && (
          <Line label={t('quote.builtUp', { sqft: tot.built })} sub={t('quote.atRate', { rate: formatINR(d.rate_per_sqft_paise) })} value={formatINR(tot.area)} />
        )}
        {d.fixed.map((f, i) => (
          <Line key={i} label={f.label} sub={f.note} value={formatINR(f.amount_paise)} />
        ))}
        {d.discount_paise > 0 && <Line label={t('quote.discount')} sub={d.discount_note} value={`− ${formatINR(d.discount_paise)}`} />}
        <Line label={t('quote.total')} value={formatINR(tot.total)} strong />
      </Card>

      <SectionTitle icon="list">{t('quote.included')}</SectionTitle>
      <Muted>{t('quote.allowanceNote')}</Muted>
      {d.sections.map((s, i) => (
        <Card key={i}>
          <Title>{s.title}</Title>
          {s.items.map((it, j) => <Item key={j} it={it} />)}
        </Card>
      ))}

      {d.extras.length > 0 && (
        <>
          <SectionTitle icon="remove-circle-outline">{t('quote.notIncluded')}</SectionTitle>
          <Card>
            {d.extras.map((e, i) => (
              <Line key={i} label={e.name} sub={e.note} value={e.rate_paise ? `${formatINR(e.rate_paise)} ${e.unit}`.trim() : ''} />
            ))}
          </Card>
        </>
      )}

      {d.phases.length > 0 && (
        <>
          <SectionTitle icon="calendar-outline">{t('quote.timeline')}</SectionTitle>
          <Card>
            <Muted>{t('quote.tentative', { months: Math.round((weeks / 4.33) * 10) / 10 })}</Muted>
            {d.phases.map((p, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start', paddingVertical: 6 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.brandDeep }}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600' }}>{p.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    {dates ? `${showDate(dates[i].from)} – ${showDate(dates[i].to)} · ` : ''}
                    {t('quote.weeks', { n: p.weeks })}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}

      {d.payment.rows.length > 0 && (
        <>
          <SectionTitle icon="wallet-outline">{t('quote.paymentPlan')}</SectionTitle>
          <Card>
            {d.payment.kind === 'every_days' && d.payment.every_days && <Muted>{t('quote.everyNote', { n: d.payment.every_days })}</Muted>}
            {d.payment.rows.map((r, i) => (
              <Line
                key={i}
                label={r.percent != null ? `${r.label} · ${r.percent}%` : r.label}
                sub={[r.when, r.due_date ? showDate(r.due_date) : ''].filter(Boolean).join(' · ')}
                value={formatINR(r.amount_paise)}
              />
            ))}
          </Card>
        </>
      )}

      {!!d.notes && (
        <Card>
          <Muted>{d.notes}</Muted>
        </Card>
      )}
    </View>
  );
}

export function quoteTone(s: QuoteStatus): Tone {
  return TONE[s];
}

