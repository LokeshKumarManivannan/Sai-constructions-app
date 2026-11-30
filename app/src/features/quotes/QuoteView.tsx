import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { showDate } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { openUrl } from '@/lib/share';
import type { AreaLine, Pick, Quote, QuoteData, QuoteStatus } from '@/lib/types';
import { Card, Muted, SectionTitle, StatusChip, Title, type Tone } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

import { phaseDates, pickAmount, qtyOf, quoteTotals, sqft } from './plans';


const TONE: Record<QuoteStatus, Tone> = { draft: 'neutral', sent: 'warn', changes_requested: 'bad', accepted: 'good', superseded: 'neutral' };
const ftIn = (ft: number, inch: number) => `${ft}'${inch ? `${inch}"` : ''}`;
const dims = (a: AreaLine) => (a.len_ft || a.wid_ft ? `${ftIn(a.len_ft, a.len_in)} × ${ftIn(a.wid_ft, a.wid_in)}` : '');

export function Line({ label, sub, value, strong }: { label: string; sub?: string; value: string; strong?: boolean }) {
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

/** One item as the customer sees it: photo, what it is, and whether it is included or costs extra. */
export function PickRow({ p, d, right }: { p: Pick; d: QuoteData; right?: React.ReactNode }) {
  const { t } = useTranslation();
  const amt = pickAmount(p, d);
  const qty = qtyOf(p, d);
  const label = p.addon ? formatINR(amt) : !p.tiered ? t('quote.standardAll') : amt === 0 ? t('quote.inc') : amt > 0 ? `+ ${formatINR(amt)}` : `− ${formatINR(-amt)}`;
  return (
    <View style={{ flexDirection: 'row', gap: space.s, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {p.photo_url ? (
        <Pressable onPress={() => openUrl(p.photo_url!)}>
          <Image source={{ uri: p.photo_url }} style={{ width: 64, height: 64, borderRadius: 12 }} />
        </Pressable>
      ) : (
        <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="image-outline" size={22} color={colors.muted} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
          <Text style={{ fontWeight: '600', flex: 1 }}>{p.item}</Text>
          <View style={{ borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: amt === 0 && !p.addon ? colors.goodBg : colors.brandSoft }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: amt === 0 && !p.addon ? colors.good : colors.brandDeep }}>{label}</Text>
          </View>
        </View>
        <Text style={{ color: colors.brandDeep, fontWeight: '600', fontSize: 14 }}>{[p.brand, p.model].filter(Boolean).join(' · ')}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {[p.option, p.spec, p.per !== 'sqft' && p.per !== 'fixed' ? `× ${qty} ${t(`quote.unit_${p.per}`)}` : ''].filter(Boolean).join(' · ')}
        </Text>
        {p.link && (
          <Pressable onPress={() => openUrl(p.link!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 }}>
            <Ionicons name="open-outline" size={15} color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: '600', fontSize: 14 }}>{t('quote.viewProduct')}</Text>
          </Pressable>
        )}
        {right}
      </View>
    </View>
  );
}

/** The three tiers side by side with their totals; tap one to see what it includes. */
function TierCompare({ d, totals, onPick, chosen }: { d: QuoteData; totals: Record<string, number>; onPick?: (level: number) => void; chosen?: number | null }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space.s }}>
      {[1, 2, 3].map((lv) => {
        const on = lv === d.tier_level;
        const prem = d.premiums?.[String(lv)] ?? 0;
        return (
          <Pressable
            key={lv}
            disabled={!onPick}
            onPress={() => onPick?.(lv)}
            style={{ borderRadius: radius.card, padding: space.m, backgroundColor: colors.card, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.border, gap: 2 }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', fontSize: font.body }}>{d.tier_names?.[String(lv)] ?? `Tier ${lv}`}</Text>
              {on && <Ionicons name="checkmark-circle" size={22} color={colors.ink} />}
            </View>
            <Text style={{ fontSize: font.title, fontWeight: '800' }}>{formatINR(totals[String(lv)] ?? 0)}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {chosen === lv ? t('quote.youChoseThis') : prem ? t('quote.tierAdds', { amount: formatINR(prem) }) : t('quote.tierBase')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type Sec = { quote: Quote; d: QuoteData; controls?: (p: Pick) => React.ReactNode; onPickTier?: (level: number) => void };

/** Headline: version, status, total, the house in one line; tiers to compare (and choose) before the final quote. */
export function OverviewSection({ quote, d, onPickTier }: Sec) {
  const { t } = useTranslation();
  const tot = quoteTotals(d);
  const pl = d.plan;
  const weeks = d.phases.reduce((s, p) => s + p.weeks, 0);
  const showTiers = !d.final && Object.keys(d.premiums ?? {}).length > 0;
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Muted>{d.final ? t('quote.finalOf', { v: quote.version, tier: d.tier_name }) : t('quote.versionOf', { v: quote.version, tier: d.tier_name })}</Muted>
          <StatusChip label={t(`quote.st_${quote.status}`)} tone={TONE[quote.status]} />
        </View>
        <Text style={{ fontSize: font.big, fontWeight: '800' }}>{formatINR(tot.total)}</Text>
        <Muted>{t('quote.planLine', { floors: t(`quote.floors_${Math.min(pl.floors, 4)}`), stilt: pl.stilt ? ` + ${t('quote.stilt')}` : '', bed: pl.bedrooms, bath: pl.bathrooms })}</Muted>
        {tot.built > 0 && <Muted>{t('quote.builtUp', { sqft: tot.built })}</Muted>}
        {weeks > 0 && <Muted>{t('quote.tentative', { months: Math.round((weeks / 4.33) * 10) / 10 })}</Muted>}
        {quote.sent_at && <Muted>{t('quote.sentOn', { date: showDate(quote.sent_at.slice(0, 10)), days: d.valid_days })}</Muted>}
      </Card>
      {showTiers && (
        <>
          <SectionTitle icon="layers-outline">{t('quote.chooseTier')}</SectionTitle>
          <Muted>{onPickTier ? t('quote.tapTier') : t('quote.tiersCompare')}</Muted>
          <TierCompare d={d} totals={tot.tiers} onPick={onPickTier} chosen={quote.customer_tier} />
        </>
      )}
    </>
  );
}

/** Floor-by-floor price, changes, extras, discount, total — then the payment plan. */
export function MoneySection({ d }: Sec) {
  const { t } = useTranslation();
  const tot = quoteTotals(d);
  const prem = d.premiums?.[String(d.tier_level)] ?? 0;
  const perFloor = d.areas.some((a) => a.rate_paise);
  return (
    <>
      <SectionTitle icon="calculator-outline">{t('quote.priceFor', { tier: d.tier_name })}</SectionTitle>
      <Card>
        {d.areas.map((a, i) => (
          <Line
            key={i}
            label={a.label}
            sub={[dims(a), perFloor ? `${sqft(a)} ${t('quote.sqft')} × ${formatINR(a.rate_paise + prem)}` : ''].filter(Boolean).join(' · ')}
            value={perFloor ? formatINR(sqft(a) * (a.rate_paise + prem)) : `${sqft(a)} ${t('quote.sqft')}`}
          />
        ))}
        <Line
          label={t('quote.builtUp', { sqft: tot.built })}
          sub={perFloor ? (prem ? t('quote.floorPlusTier', { amount: formatINR(prem) }) : t('quote.floorRates')) : t('quote.atRate', { rate: formatINR(d.rate_per_sqft_paise), tier: d.tier_name })}
          value={formatINR(tot.area)}
        />
        {tot.changes !== 0 && <Line label={t('quote.changesLine')} sub={t('quote.changesSub')} value={(tot.changes > 0 ? '+ ' : '− ') + formatINR(Math.abs(tot.changes))} />}
        {tot.addons > 0 && <Line label={t('quote.addonsLine')} value={formatINR(tot.addons)} />}
        {d.fixed.map((f, i) => <Line key={i} label={f.label} sub={f.note} value={formatINR(f.amount_paise)} />)}
        {d.discount_paise > 0 && <Line label={t('quote.discount')} sub={d.discount_note} value={`− ${formatINR(d.discount_paise)}`} />}
        <Line label={t('quote.total')} value={formatINR(tot.total)} strong />
      </Card>
      {tot.rows.length > 0 && (
        <>
          <SectionTitle icon="wallet-outline">{t('quote.paymentPlan')}</SectionTitle>
          <Card>
            {!d.final && <Muted>{t('quote.planFollowsTier')}</Muted>}
            {tot.rows.map((r, i) => (
              <Line key={i} label={r.percent != null ? `${r.label} · ${r.percent}%` : r.label} sub={[r.when, r.due_date ? showDate(r.due_date) : ''].filter(Boolean).join(' · ')} value={formatINR(r.amount_paise)} />
            ))}
          </Card>
        </>
      )}
    </>
  );
}

/** Groups of included items (Bathroom, Kitchen…), each a card with photos. */
export const quoteGroups = (d: QuoteData) => [...new Set(d.picks.filter((p) => !p.addon).map((p) => p.group))];

export function GroupSection({ d, group, controls }: Sec & { group: string }) {
  return (
    <Card>
      <Title>{group}</Title>
      {d.picks.filter((p) => !p.addon && p.group === group).map((p, i) => <PickRow key={i} p={p} d={d} right={controls?.(p)} />)}
    </Card>
  );
}

/** Site extras the customer pays for, and what is not included. */
export const hasExtras = (d: QuoteData) => d.picks.some((p) => p.addon) || d.extras.length > 0;

export function ExtrasSection({ d, controls }: Sec) {
  const { t } = useTranslation();
  const addons = d.picks.filter((p) => p.addon);
  return (
    <>
      {addons.length > 0 && (
        <>
          <SectionTitle icon="add-circle-outline">{t('quote.siteExtras')}</SectionTitle>
          <Card>{addons.map((p, i) => <PickRow key={i} p={p} d={d} right={controls?.(p)} />)}</Card>
        </>
      )}
      {d.extras.length > 0 && (
        <>
          <SectionTitle icon="remove-circle-outline">{t('quote.notIncluded')}</SectionTitle>
          <Card>
            {d.extras.map((e, i) => <Line key={i} label={e.name} sub={e.note} value={e.rate_paise ? `${formatINR(e.rate_paise)} ${e.unit}`.trim() : ''} />)}
          </Card>
        </>
      )}
    </>
  );
}

export function TimelineSection({ d }: Sec) {
  const { t } = useTranslation();
  const dates = phaseDates(d.start_date, d.phases);
  const weeks = d.phases.reduce((s, p) => s + p.weeks, 0);
  if (!d.phases.length) return <Muted>{t('quote.noTimeline')}</Muted>;
  return (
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
      {!!d.notes && (
        <Card>
          <Muted>{d.notes}</Muted>
        </Card>
      )}
    </>
  );
}

/** The whole quote on one scrolling page (owner review, older versions). Customers get QuotePager. */
export function QuoteView({ quote, data: draft, controls, onPickTier }: { quote: Quote; data?: QuoteData; controls?: (p: Pick) => React.ReactNode; onPickTier?: (level: number) => void }) {
  const { t } = useTranslation();
  const d = draft ?? quote.data;
  const sec = { quote, d, controls, onPickTier };
  return (
    <View style={{ gap: space.m }}>
      <OverviewSection {...sec} />
      <MoneySection {...sec} />
      <SectionTitle icon="list">{t('quote.includedIn', { tier: d.tier_name })}</SectionTitle>
      <Muted>{t('quote.includedNote')}</Muted>
      {quoteGroups(d).map((g) => <GroupSection key={g} {...sec} group={g} />)}
      <ExtrasSection {...sec} />
      {d.phases.length > 0 && <TimelineSection {...sec} />}
    </View>
  );
}

export function quoteTone(s: QuoteStatus): Tone {
  return TONE[s];
}
