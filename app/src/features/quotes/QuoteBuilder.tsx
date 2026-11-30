import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import type { AreaLine, Catalog, PayRow, Pick, Quote, QuoteData } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Field, Muted, Title } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

import { MoneyField, NumField } from './fields';
import { applyTier, choose, DEFAULT_PHASES, defaultQty, quoteTotals, sqft } from './plans';
import { PickRow, QuoteView } from './QuoteView';
import { TierEditor } from './TierEditor';

const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];
const STEPS = ['house', 'tiers', 'extras', 'payment', 'timeline', 'review'] as const;
type Step = (typeof STEPS)[number];

function Remove({ onPress, label }: { onPress: () => void; label?: string }) {
  const { t } = useTranslation();
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={{ color: colors.bad, fontSize: font.small }}>{label ?? t('common.remove')}</Text>
    </Pressable>
  );
}

/** A site extra the owner adds (sump, borewell…): pick the size / type and quantity. */
function AddonControls({ p, d, onChange }: { p: Pick; d: QuoteData; onChange: (p: Pick) => void }) {
  const { t } = useTranslation();
  const opt = p.alternatives?.find((o) => o.name === p.option) ?? p.alternatives?.[0];
  if (!opt) return null;
  return (
    <View style={{ gap: space.xs, paddingTop: space.xs }}>
      {p.alternatives!.length > 1 && <ChipPicker options={p.alternatives!.map((o) => o.name)} value={p.option} onChange={(o) => onChange(choose(p, o, p.tier))} labelOf={(o) => o} />}
      <ChipPicker
        options={opt.variants.map((v) => String(v.tier))}
        value={String(p.tier)}
        onChange={(tr) => onChange(choose(p, p.option, Number(tr)))}
        labelOf={(tr) => {
          const v = opt.variants[Number(tr) - 1];
          return `${v.model || v.brand} · ${formatINR(v.price_paise)}`;
        }}
      />
      {p.per !== 'fixed' && (
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }}>
          <View style={{ width: 110 }}>
            <NumField key={`${p.qty_manual}`} label={t('quote.qty', { per: t(`quote.unit_${p.per}`) })} value={p.qty_manual ? p.qty : 0} onChange={(n) => onChange({ ...p, qty: n, qty_manual: n > 0 })} />
          </View>
          <Muted>{p.qty_manual ? t('quote.qtyTyped') : t('quote.qtyFromPlan', { n: defaultQty(p.per, d) })}</Muted>
        </View>
      )}
    </View>
  );
}

/** Owner: the house (floors, size and rate of each floor, rooms) → the three tiers → site extras → payment plan →
 *  timeline → review and send.
 *  The customer chooses the tier and the options; the owner sets the prices and what each tier includes. */
export function QuoteBuilder({ quote, catalog, onChanged }: { quote: Quote; catalog: Catalog; onChanged: () => void }) {
  const { t } = useTranslation();
  const [d, setD] = useState<QuoteData>(quote.data);
  const [step, setStep] = useState(quote.data.final ? STEPS.length - 1 : 0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const key: Step = STEPS[step];
  const set = (patch: Partial<QuoteData>) => setD((x) => ({ ...x, ...patch }));
  const tot = useMemo(() => quoteTotals(d), [d]);
  const pl = d.plan;
  // One row per floor with the remembered rate; rows follow the floor count and stilt, keeping what was typed.
  const floorRows = (plan: typeof pl, areas: AreaLine[]): AreaLine[] => {
    const want = [...(plan.stilt ? ['Stilt / parking'] : []), ...FLOOR_NAMES.slice(0, plan.floors), ...(plan.floors > 1 ? ['Head room'] : [])];
    const std = new Set(['Stilt / parking', 'Head room', ...FLOOR_NAMES]);
    const rate = (label: string) => d.rate_defaults?.[label] ?? d.rate_defaults?.['Ground floor'] ?? areas[0]?.rate_paise ?? 0;
    return [
      ...want.map((label) => areas.find((a) => a.label === label) ?? { label, len_ft: 0, len_in: 0, wid_ft: 0, wid_in: 0, sqft: 0, rate_paise: rate(label) }),
      ...areas.filter((a) => !std.has(a.label)),
    ];
  };
  const setPlan = (patch: Partial<typeof pl>) => {
    const plan = { ...pl, ...patch };
    set('floors' in patch || 'stilt' in patch ? { plan, areas: floorRows(plan, d.areas) } : { plan });
  };
  useEffect(() => {
    if (!d.areas.length) set({ areas: floorRows(pl, []) });
    // first open of a new quote only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setArea = (i: number, patch: Partial<AreaLine>) => set({ areas: d.areas.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  async function save(body: QuoteData = d): Promise<QuoteData | null> {
    setError(null);
    try {
      const q = await api<Quote>(`/quotes/${quote.id}`, { method: 'PUT', body });
      setD(q.data);
      return q.data;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }

  async function go(to: number) {
    setBusy('nav');
    let body = d;
    // leaving the house page: suggest a window count if none typed
    if (key === 'house' && !pl.windows) body = { ...body, plan: { ...pl, windows: pl.bedrooms * 2 + pl.kitchens + pl.floors * 2 } };
    const ok = (await save(body)) !== null;
    setBusy(null);
    if (ok) setStep(Math.max(0, Math.min(STEPS.length - 1, to)));
  }

  async function addAddon(itemId: string) {
    setBusy('addon');
    if ((await save()) === null) return setBusy(null);
    try {
      const q = await api<Quote>(`/quotes/${quote.id}/addons/${itemId}`, { method: 'POST' });
      setD(q.data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    setBusy('send');
    if ((await save()) === null) return setBusy(null);
    try {
      await api(`/quotes/${quote.id}/send`, { method: 'POST' });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const setPick = (orig: Pick, p: Pick | null) =>
    set({ picks: p ? d.picks.map((x) => (x.item === orig.item && x.group === orig.group ? p : x)) : d.picks.filter((x) => !(x.item === orig.item && x.group === orig.group)) });
  const setStage = (i: number, r: PayRow) => set({ payment: { ...d.payment, rows: d.payment.rows.map((x, j) => (j === i ? r : x)) } });
  const pct = d.payment.rows.reduce((s, r) => s + (r.percent ?? 0), 0);

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Muted>{t(d.final ? 'quote.finalStepOf' : 'quote.stepOf', { n: step + 1, total: STEPS.length, v: quote.version })}</Muted>
          <Text style={{ fontWeight: '800', fontSize: font.title }}>{formatINR(tot.total)}</Text>
        </View>
        <Title>{t(`quote.s2_${key}`)}</Title>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {STEPS.map((s, i) => (
            <Pressable
              key={s}
              onPress={() => void go(i)}
              style={{ paddingHorizontal: 10, height: 30, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: i === step ? colors.ink : i < step ? colors.brandSoft : colors.bg }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: i === step ? colors.brandText : colors.text }}>{`${i + 1}. ${t(`quote.s2_${s}`)}`}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Card>

      {key === 'house' && (
        <>
          <Card>
            <Title>{t('quote.h_area')}</Title>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <View style={{ flex: 1 }}><NumField label={t('quote.plotLen')} value={pl.plot_len_ft} onChange={(n) => setPlan({ plot_len_ft: n })} /></View>
              <View style={{ flex: 1 }}><NumField label={t('quote.plotWid')} value={pl.plot_wid_ft} onChange={(n) => setPlan({ plot_wid_ft: n })} /></View>
            </View>
            {pl.plot_len_ft > 0 && pl.plot_wid_ft > 0 && <Muted>{t('quote.plotArea', { sqft: Math.round(pl.plot_len_ft * pl.plot_wid_ft), ground: ((pl.plot_len_ft * pl.plot_wid_ft) / 2400).toFixed(2) })}</Muted>}
            <Muted>{t('quote.floorsQ')}</Muted>
            <ChipPicker options={['1', '2', '3', '4']} value={String(pl.floors)} onChange={(f) => setPlan({ floors: Number(f) })} labelOf={(f) => t(`quote.floors_${f}`)} />
            <ChipPicker options={['no', 'yes']} value={pl.stilt ? 'yes' : 'no'} onChange={(v) => setPlan({ stilt: v === 'yes' })} labelOf={(v) => (v === 'yes' ? t('quote.withStilt') : t('quote.noStilt'))} />
          </Card>

          <Card>
            <Title>{t('quote.h_floors')}</Title>
            <Muted>{t('quote.floorsHint')}</Muted>
            {d.areas.map((a, i) => (
              <View key={`${i}-${d.areas.length}`} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Field label={t('quote.floor')} value={a.label} onChangeText={(v) => setArea(i, { label: v })} />
                <View style={{ flexDirection: 'row', gap: space.xs }}>
                  {(['len_ft', 'len_in', 'wid_ft', 'wid_in'] as const).map((k) => (
                    <View key={k} style={{ flex: 1 }}>
                      <NumField label={t(`quote.${k}`)} value={a[k]} onChange={(n) => setArea(i, { [k]: n })} />
                    </View>
                  ))}
                </View>
                <MoneyField label={t('quote.floorRate')} paise={a.rate_paise || null} onChange={(p) => setArea(i, { rate_paise: p ?? 0 })} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '700' }}>{`${sqft(a)} ${t('quote.sqft')} · ${formatINR(sqft(a) * (a.rate_paise ?? 0))}`}</Text>
                  <Remove onPress={() => set({ areas: d.areas.filter((_, j) => j !== i) })} />
                </View>
              </View>
            ))}
            <BigButton label={t('quote.addFloorRow')} icon="add" variant="secondary" onPress={() => set({ areas: [...d.areas, { label: '', len_ft: 0, len_in: 0, wid_ft: 0, wid_in: 0, sqft: 0, rate_paise: d.areas[0]?.rate_paise ?? 0 }] })} />
            {d.areas.length > 1 && d.areas[0].rate_paise > 0 && (
              <BigButton label={t('quote.sameRateAll', { rate: formatINR(d.areas[0].rate_paise) })} icon="copy" variant="secondary" onPress={() => set({ areas: d.areas.map((a) => ({ ...a, rate_paise: d.areas[0].rate_paise })) })} />
            )}
            <Text style={{ fontWeight: '800' }}>{t('quote.builtUp', { sqft: tot.built })}</Text>
          </Card>

          <Card>
            <Title>{t('quote.h_rooms')}</Title>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <View style={{ flex: 1 }}><NumField label={t('quote.bedrooms')} value={pl.bedrooms} onChange={(n) => setPlan({ bedrooms: Math.round(n) })} /></View>
              <View style={{ flex: 1 }}><NumField label={t('quote.bathrooms')} value={pl.bathrooms} onChange={(n) => setPlan({ bathrooms: Math.round(n) })} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <View style={{ flex: 1 }}><NumField label={t('quote.kitchens')} value={pl.kitchens} onChange={(n) => setPlan({ kitchens: Math.round(n) })} /></View>
              <View style={{ flex: 1 }}><NumField label={t('quote.windows')} value={pl.windows} onChange={(n) => setPlan({ windows: Math.round(n) })} /></View>
            </View>
            <Muted>{t('quote.windowsHint')}</Muted>
          </Card>

          <Card>
            <Muted>{t('quote.tierPremiumsNote', { t2: formatINR(d.premiums?.['2'] ?? 0), t3: formatINR(d.premiums?.['3'] ?? 0) })}</Muted>
            {[1, 2, 3].map((lv) => (
              <View key={lv} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text>{d.tier_names?.[String(lv)] ?? `Tier ${lv}`}</Text>
                <Text style={{ fontWeight: '700' }}>{formatINR(tot.tiers[String(lv)] ?? 0)}</Text>
              </View>
            ))}
          </Card>
        </>
      )}

      {key === 'extras' && (
        <>
          <Card>
            <Muted>{t('quote.extrasStepHint')}</Muted>
            {d.picks.filter((p) => p.addon).map((p) => (
              <PickRow key={p.item} p={p} d={d} right={<><AddonControls p={p} d={d} onChange={(np) => setPick(p, np)} /><Remove onPress={() => setPick(p, null)} /></>} />
            ))}
            {catalog.items.filter((i) => i.addon && !d.picks.some((p) => p.item === i.name && p.group === i.group)).map((it) => (
              <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600' }}>{it.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>{t('quote.from', { amount: formatINR(Math.min(...it.options.flatMap((o) => o.variants.map((v) => v.price_paise)))) })}</Text>
                </View>
                <Pressable disabled={busy === 'addon'} onPress={() => void addAddon(it.id)} style={{ paddingHorizontal: 14, height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.ink }}>
                  <Text style={{ color: colors.brandText, fontWeight: '600' }}>{t('quote.add')}</Text>
                </Pressable>
              </View>
            ))}
          </Card>
          <Card>
            <Title>{t('quote.otherItems')}</Title>
            <Muted>{t('quote.otherItemsHint')}</Muted>
            {d.fixed.map((f, i) => (
              <View key={`${i}-${d.fixed.length}`} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Field label={t('quote.itemName')} value={f.label} onChangeText={(v) => set({ fixed: d.fixed.map((x, j) => (j === i ? { ...x, label: v } : x)) })} />
                <MoneyField label={t('books.amount')} paise={f.amount_paise} onChange={(p) => set({ fixed: d.fixed.map((x, j) => (j === i ? { ...x, amount_paise: p ?? 0 } : x)) })} />
                <Remove onPress={() => set({ fixed: d.fixed.filter((_, j) => j !== i) })} />
              </View>
            ))}
            <BigButton label={t('quote.addOther')} icon="add" variant="secondary" onPress={() => set({ fixed: [...d.fixed, { label: '', note: '', amount_paise: 0 }] })} />
            <MoneyField label={t('quote.discount')} paise={d.discount_paise || null} onChange={(p) => set({ discount_paise: p ?? 0 })} />
            {d.discount_paise > 0 && <Field label={t('quote.discountNote')} value={d.discount_note} onChangeText={(v) => set({ discount_note: v })} />}
          </Card>
        </>
      )}

      {key === 'tiers' && <TierEditor d={d} totals={tot.tiers} onChange={setD} />}

      {key === 'timeline' && (
        <Card>
          <DateField label={t('quote.startDate')} initial={d.start_date} onChange={(v) => set({ start_date: v || null })} />
          {d.phases.length === 0 && <BigButton label={t('quote.useTypicalPhases')} icon="sparkles" variant="secondary" onPress={() => set({ phases: DEFAULT_PHASES })} />}
          {d.phases.map((p, i) => (
            <View key={`${i}-${d.phases.length}`} style={{ flexDirection: 'row', gap: space.xs, alignItems: 'flex-end' }}>
              <View style={{ flex: 3 }}>
                <Field label={`${i + 1}`} value={p.name} onChangeText={(v) => set({ phases: d.phases.map((x, j) => (j === i ? { ...x, name: v } : x)) })} />
              </View>
              <View style={{ flex: 1 }}>
                <NumField label={t('quote.weeksShort')} value={p.weeks} onChange={(n) => set({ phases: d.phases.map((x, j) => (j === i ? { ...x, weeks: n || 1 } : x)) })} />
              </View>
              <View style={{ paddingBottom: 14 }}>
                <Remove onPress={() => set({ phases: d.phases.filter((_, j) => j !== i) })} />
              </View>
            </View>
          ))}
          {d.phases.length > 0 && (
            <>
              <Muted>{t('quote.totalWeeks', { n: d.phases.reduce((s, p) => s + p.weeks, 0) })}</Muted>
              <BigButton label={t('quote.addPhase')} icon="add" variant="secondary" onPress={() => set({ phases: [...d.phases, { name: '', weeks: 2 }] })} />
            </>
          )}
        </Card>
      )}

      {key === 'payment' && (
        <Card>
          <ChipPicker
            options={['stages', 'biweekly', 'monthly']}
            value={d.payment.kind === 'monthly' || d.payment.kind === 'biweekly' ? d.payment.kind : 'stages'}
            labelOf={(c) => t(`quote.plan2_${c}`)}
            onChange={(c) =>
              set({
                payment:
                  c === 'stages'
                    ? { ...d.payment, kind: 'stages' }
                    : { ...d.payment, kind: c as 'monthly' | 'biweekly', advance_percent: d.payment.advance_percent ?? 10, count: d.payment.kind === c ? d.payment.count : c === 'monthly' ? 12 : 24 },
              })
            }
          />
          {d.payment.kind === 'monthly' || d.payment.kind === 'biweekly' ? (
            <>
              <Muted>{t(d.payment.kind === 'monthly' ? 'quote.monthlyNote' : 'quote.biweeklyNote')}</Muted>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <View style={{ flex: 1 }}><NumField label={t('quote.advancePct')} value={d.payment.advance_percent ?? 10} onChange={(n) => set({ payment: { ...d.payment, advance_percent: n } })} /></View>
                <View style={{ flex: 1 }}><NumField label={t(d.payment.kind === 'monthly' ? 'quote.months' : 'quote.instalments')} value={d.payment.count ?? 12} onChange={(n) => set({ payment: { ...d.payment, count: Math.max(1, Math.round(n)) } })} /></View>
              </View>
              {!d.start_date && <Muted>{t('quote.needStart')}</Muted>}
            </>
          ) : (
            <>
              {d.payment.rows.map((r, i) => (
                <View key={`${i}-${d.payment.rows.length}`} style={{ flexDirection: 'row', gap: space.xs, alignItems: 'flex-end', paddingBottom: space.xs, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flex: 3 }}><Field label={r.when || r.label} value={r.label} onChangeText={(v) => setStage(i, { ...r, label: v })} /></View>
                  <View style={{ width: 64 }}><NumField label="%" value={r.percent ?? 0} onChange={(n) => setStage(i, { ...r, percent: n })} /></View>
                  <View style={{ paddingBottom: 14 }}><Remove onPress={() => set({ payment: { ...d.payment, rows: d.payment.rows.filter((_, j) => j !== i) } })} /></View>
                </View>
              ))}
              <BigButton label={t('quote.addPayRow')} icon="add" variant="secondary" onPress={() => set({ payment: { ...d.payment, rows: [...d.payment.rows, { label: '', when: '', percent: 0, amount_paise: 0, due_date: null }] } })} />
              <Text style={{ fontWeight: '600', color: Math.round(pct) === 100 ? colors.good : colors.bad }}>{t('quote.pctTotal', { n: Math.round(pct * 10) / 10 })}</Text>
            </>
          )}
          <Muted>{t('quote.planAmountsNote')}</Muted>
          {tot.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 14 }}>{`${r.label}${r.due_date ? ` · ${r.due_date.split('-').reverse().join('/')}` : ''}`}</Text>
              <Text style={{ fontWeight: '700', fontSize: 14 }}>{formatINR(r.amount_paise)}</Text>
            </View>
          ))}
        </Card>
      )}

      {key === 'review' && (
        <>
          <Muted>{d.final ? t('quote.reviewFinal') : t('quote.reviewHint')}</Muted>
          <QuoteView quote={quote} data={d} onPickTier={d.final ? undefined : (lv) => setD(applyTier(d, lv))} />
        </>
      )}

      <ErrorText>{error}</ErrorText>
      {key === 'review' ? (
        <BigButton label={d.final ? t('quote.sendFinal') : t('quote.send')} icon="paper-plane" busy={busy === 'send'} disabled={tot.total <= 0} onPress={send} />
      ) : (
        <BigButton label={t('quote.next', { step: t(`quote.s2_${STEPS[step + 1]}`) })} icon="arrow-forward" busy={busy === 'nav'} onPress={() => void go(step + 1)} />
      )}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {step > 0 && <View style={{ flex: 1 }}><BigButton label={t('quote.back')} icon="arrow-back" variant="secondary" onPress={() => void go(step - 1)} /></View>}
        <View style={{ flex: 1 }}><BigButton label={t('quote.saveDraft')} icon="save" variant="secondary" busy={busy === 'save'} onPress={async () => { setBusy('save'); await save(); setBusy(null); }} /></View>
      </View>
      {key === 'review' && (
        <BigButton label={t('quote.discard')} icon="trash" variant="danger" onPress={async () => { await api(`/quotes/${quote.id}`, { method: 'DELETE' }); onChanged(); }} />
      )}
    </>
  );
}
