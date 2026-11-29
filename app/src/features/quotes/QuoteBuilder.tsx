import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import type { Catalog, CatalogItem, PayRow, Pick, Quote, QuoteData } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Field, Muted, Title } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

import { MoneyField, NumField } from './fields';
import { DEFAULT_PHASES, defaultQty, everyDaysPlan, makePick, quoteTotals, refreshPlan, sqft, stagePlan, STAGE_PRESET } from './plans';
import { PickRow, QuoteView } from './QuoteView';

type PlanChoice = 'stages' | 'every15' | 'every30' | 'custom';
const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];

function Remove({ onPress, label }: { onPress: () => void; label?: string }) {
  const { t } = useTranslation();
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={{ color: colors.bad, fontSize: font.small }}>{label ?? t('common.remove')}</Text>
    </Pressable>
  );
}

/** Option / tier / quantity controls for one item. */
function PickControls({ it, p, d, onChange }: { it: CatalogItem; p: Pick; d: QuoteData; onChange: (p: Pick) => void }) {
  const { t } = useTranslation();
  const level = d.tier_level;
  const diff = (opt: string, tier: number) => {
    const v = it.options.find((o) => o.name === opt)!.variants[tier - 1].price_paise;
    return it.addon ? v : v - p.standard_price_paise;
  };
  const changed = !it.addon && (p.option !== p.standard_option || p.tier !== level);
  return (
    <View style={{ gap: space.xs, paddingTop: space.xs }}>
      {it.options.length > 1 && (
        <ChipPicker options={it.options.map((o) => o.name)} value={p.option} onChange={(o) => onChange(makePick(it, o, p.tier, level, p))} labelOf={(o) => o} />
      )}
      <ChipPicker
        options={['1', '2', '3']}
        value={String(p.tier)}
        onChange={(tr) => onChange(makePick(it, p.option, Number(tr), level, p))}
        labelOf={(tr) => {
          const x = diff(p.option, Number(tr));
          return `${t('quote.tierN', { n: tr })}${it.addon ? ` ${formatINR(x)}` : x === 0 ? '' : ` ${x > 0 ? '+' : '−'}${formatINR(Math.abs(x))}`}`;
        }}
      />
      {it.per !== 'sqft' && it.per !== 'fixed' && (
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }}>
          <View style={{ width: 110 }}>
            <NumField key={`${p.qty_manual}`} label={t('quote.qty', { per: t(`quote.unit_${it.per}`) })} value={p.qty_manual ? p.qty : 0} onChange={(n) => onChange({ ...p, qty: n, qty_manual: n > 0 })} />
          </View>
          <Muted>{p.qty_manual ? t('quote.qtyTyped') : t('quote.qtyFromPlan', { n: defaultQty(it.per, d) })}</Muted>
        </View>
      )}
      {changed && <Remove label={t('quote.backToStandard')} onPress={() => onChange(makePick(it, p.standard_option, level, level, p))} />}
    </View>
  );
}

/** Step-by-step draft quote: plan → area → tier → each group → add-ons → other → timeline → payment → review. */
export function QuoteBuilder({ quote, catalog, onChanged }: { quote: Quote; catalog: Catalog; onChanged: () => void }) {
  const { t } = useTranslation();
  const [d, setD] = useState<QuoteData>(quote.data);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [installments, setInstallments] = useState({ advance: d.payment.advance_percent ?? 10, count: d.payment.count ?? 12 });

  const groups = catalog.groups.filter((g) => catalog.items.some((i) => i.group === g && !i.addon));
  const steps = ['plan', 'areas', 'tier', ...groups.map((g) => `g:${g}`), 'addons', 'other', 'timeline', 'payment', 'review'];
  const key = steps[step];
  const stepName = (k: string) => (k.startsWith('g:') ? k.slice(2) : t(`quote.step_${k}`));

  const set = (patch: Partial<QuoteData>) => setD((x) => ({ ...x, ...patch }));
  const tot = useMemo(() => quoteTotals(d), [d]);
  const pl = d.plan;
  const setPlan = (patch: Partial<typeof pl>) => set({ plan: { ...pl, ...patch } });

  useEffect(() => {
    if (d.payment.kind === 'custom' || !d.payment.rows.length) return;
    const next = refreshPlan(d.payment, tot.total, d.start_date);
    if (JSON.stringify(next.rows) !== JSON.stringify(d.payment.rows)) setD((x) => ({ ...x, payment: next }));
  }, [tot.total, d.start_date]); // eslint-disable-line react-hooks/exhaustive-deps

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
    // leaving the plan step: suggest a window count and one row per floor
    if (key === 'plan') {
      if (!pl.windows) body = { ...body, plan: { ...pl, windows: pl.bedrooms * 2 + pl.kitchens + pl.floors * 2 } };
      if (!d.areas.length) {
        const rows = [...(pl.stilt ? ['Stilt / parking'] : []), ...FLOOR_NAMES.slice(0, pl.floors), ...(pl.floors > 1 ? ['Head room'] : [])];
        body = { ...body, areas: rows.map((label) => ({ label, len_ft: 0, len_in: 0, wid_ft: 0, wid_in: 0, sqft: 0 })) };
      }
    }
    const ok = (await save(body)) !== null;
    setBusy(null);
    if (ok) setStep(Math.max(0, Math.min(steps.length - 1, to)));
  }

  async function pickTier(level: number) {
    if (level === d.tier_level) return;
    setBusy('tier');
    if ((await save()) === null) return setBusy(null);
    try {
      const q = await api<Quote>(`/quotes/${quote.id}/tier/${level}`, { method: 'POST' });
      setD(q.data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const setPick = (it: CatalogItem, p: Pick | null) => {
    const others = d.picks.filter((x) => !(x.item === it.name && x.group === it.group));
    const idx = d.picks.findIndex((x) => x.item === it.name && x.group === it.group);
    if (!p) return set({ picks: others });
    const picks = [...d.picks];
    if (idx >= 0) picks[idx] = p;
    else picks.push(p);
    set({ picks });
  };
  const pickFor = (it: CatalogItem) => d.picks.find((x) => x.item === it.name && x.group === it.group);

  const choice: PlanChoice = d.payment.kind === 'every_days' ? (d.payment.every_days === 15 ? 'every15' : 'every30') : d.payment.kind === 'custom' ? 'custom' : 'stages';
  function pickPlan(c: PlanChoice) {
    if (c === 'stages') set({ payment: stagePlan(tot.total) });
    else if (c === 'custom') set({ payment: { ...d.payment, kind: 'custom' } });
    else set({ payment: everyDaysPlan(tot.total, d.start_date, c === 'every15' ? 15 : 30, installments.advance, installments.count) });
  }
  const setRow = (i: number, r: PayRow) => {
    const rows = d.payment.rows.map((x, j) => (j === i ? r : x));
    set({ payment: d.payment.kind === 'stages' ? refreshPlan({ ...d.payment, rows }, tot.total, d.start_date) : { ...d.payment, rows } });
  };
  const planOff = tot.planned - tot.total;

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

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Muted>{t('quote.stepOf', { n: step + 1, total: steps.length, v: quote.version })}</Muted>
          <Text style={{ fontWeight: '800', fontSize: font.title }}>{formatINR(tot.total)}</Text>
        </View>
        <Title>{stepName(key)}</Title>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {steps.map((s, i) => (
            <Pressable
              key={s}
              onPress={() => void go(i)}
              style={{ paddingHorizontal: 10, height: 30, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: i === step ? colors.ink : i < step ? colors.brandSoft : colors.bg }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: i === step ? colors.brandText : colors.text }}>{`${i + 1}. ${stepName(s)}`}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Card>

      {key === 'plan' && (
        <Card>
          <Muted>{t('quote.plotSize')}</Muted>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}><NumField label={t('quote.plotLen')} value={pl.plot_len_ft} onChange={(n) => setPlan({ plot_len_ft: n })} /></View>
            <View style={{ flex: 1 }}><NumField label={t('quote.plotWid')} value={pl.plot_wid_ft} onChange={(n) => setPlan({ plot_wid_ft: n })} /></View>
          </View>
          {pl.plot_len_ft > 0 && pl.plot_wid_ft > 0 && <Muted>{t('quote.plotArea', { sqft: Math.round(pl.plot_len_ft * pl.plot_wid_ft), ground: (pl.plot_len_ft * pl.plot_wid_ft / 2400).toFixed(2) })}</Muted>}
          <Muted>{t('quote.floorsQ')}</Muted>
          <ChipPicker options={['1', '2', '3', '4']} value={String(pl.floors)} onChange={(f) => setPlan({ floors: Number(f) })} labelOf={(f) => t(`quote.floors_${f}`)} />
          <ChipPicker options={['no', 'yes']} value={pl.stilt ? 'yes' : 'no'} onChange={(v) => setPlan({ stilt: v === 'yes' })} labelOf={(v) => (v === 'yes' ? t('quote.withStilt') : t('quote.noStilt'))} />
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
      )}

      {key === 'areas' && (
        <Card>
          <Muted>{t('quote.areasHint')}</Muted>
          {d.areas.map((a, i) => (
            <View key={`${i}-${d.areas.length}`} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Field label={t('quote.floor')} value={a.label} onChangeText={(v) => set({ areas: d.areas.map((x, j) => (j === i ? { ...x, label: v } : x)) })} />
              <View style={{ flexDirection: 'row', gap: space.xs }}>
                {(['len_ft', 'len_in', 'wid_ft', 'wid_in'] as const).map((k) => (
                  <View key={k} style={{ flex: 1 }}>
                    <NumField label={t(`quote.${k}`)} value={a[k]} onChange={(n) => set({ areas: d.areas.map((x, j) => (j === i ? { ...x, [k]: n } : x)) })} />
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontWeight: '700' }}>{`${sqft(a)} ${t('quote.sqft')}`}</Text>
                <Remove onPress={() => set({ areas: d.areas.filter((_, j) => j !== i) })} />
              </View>
            </View>
          ))}
          <BigButton label={t('quote.addFloorRow')} icon="add" variant="secondary" onPress={() => set({ areas: [...d.areas, { label: '', len_ft: 0, len_in: 0, wid_ft: 0, wid_in: 0, sqft: 0 }] })} />
          <Text style={{ fontWeight: '800' }}>{t('quote.builtUp', { sqft: tot.built })}</Text>
        </Card>
      )}

      {key === 'tier' &&
        catalog.tiers.map((x) => {
          const on = x.level === d.tier_level;
          return (
            <Pressable key={x.id} onPress={() => void pickTier(x.level)}>
              <Card style={on ? { borderWidth: 2, borderColor: colors.ink } : undefined}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Title>{x.name}</Title>
                  {on && <Text style={{ fontWeight: '700', color: colors.good }}>{t('quote.chosen')}</Text>}
                </View>
                <Text style={{ fontWeight: '700' }}>{t('quote.perSqft', { amount: formatINR(x.rate_per_sqft_paise) })}</Text>
                <Muted>{x.note}</Muted>
                <Text style={{ fontSize: font.title, fontWeight: '800' }}>{`≈ ${formatINR(tot.built * x.rate_per_sqft_paise)}`}</Text>
                <Muted>{t('quote.forArea', { sqft: tot.built })}</Muted>
              </Card>
            </Pressable>
          );
        })}
      {key === 'tier' && <Muted>{t('quote.tierResetNote')}</Muted>}

      {key.startsWith('g:') && (
        <Card>
          <Muted>{t('quote.groupHint', { tier: d.tier_name })}</Muted>
          {catalog.items.filter((i) => i.group === key.slice(2) && !i.addon).map((it) => {
            const p = pickFor(it);
            if (!p) return <BigButton key={it.id} label={`${t('quote.add')} ${it.name}`} icon="add" variant="secondary" onPress={() => setPick(it, makePick(it, it.standard[String(d.tier_level)] ?? it.options[0].name, d.tier_level, d.tier_level))} />;
            return <PickRow key={it.id} p={p} d={d} right={<PickControls it={it} p={p} d={d} onChange={(np) => setPick(it, np)} />} />;
          })}
        </Card>
      )}

      {key === 'addons' && (
        <Card>
          <Muted>{t('quote.addonsHint')}</Muted>
          {catalog.items.filter((i) => i.addon).map((it) => {
            const p = pickFor(it);
            if (!p)
              return (
                <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '600' }}>{it.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>{t('quote.from', { amount: formatINR(Math.min(...it.options.flatMap((o) => o.variants.map((v) => v.price_paise)))) })}</Text>
                  </View>
                  <Pressable onPress={() => setPick(it, makePick(it, it.options[0].name, d.tier_level, d.tier_level))} style={{ paddingHorizontal: 14, height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.ink }}>
                    <Text style={{ color: colors.brandText, fontWeight: '600' }}>{t('quote.add')}</Text>
                  </Pressable>
                </View>
              );
            return (
              <PickRow key={it.id} p={p} d={d} right={<><PickControls it={it} p={p} d={d} onChange={(np) => setPick(it, np)} /><Remove onPress={() => setPick(it, null)} /></>} />
            );
          })}
        </Card>
      )}

      {key === 'other' && (
        <Card>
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
          <Field label={t('owner.notes')} value={d.notes} onChangeText={(v) => set({ notes: v })} multiline />
          <NumField label={t('quote.validDays')} value={d.valid_days} onChange={(n) => set({ valid_days: Math.max(1, Math.round(n)) })} />
        </Card>
      )}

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
          <ChipPicker<PlanChoice> options={['stages', 'every15', 'every30', 'custom']} value={d.payment.rows.length ? choice : null} labelOf={(c) => t(`quote.plan_${c}`)} onChange={pickPlan} />
          {d.payment.kind === 'every_days' && d.payment.rows.length > 0 && (
            <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}><NumField label={t('quote.advancePct')} value={installments.advance} onChange={(n) => setInstallments((x) => ({ ...x, advance: n }))} /></View>
              <View style={{ flex: 1 }}><NumField label={t('quote.instalments')} value={installments.count} onChange={(n) => setInstallments((x) => ({ ...x, count: Math.max(1, Math.round(n)) }))} /></View>
              <View style={{ flex: 1, paddingBottom: 2 }}><BigButton label={t('quote.apply')} variant="secondary" onPress={() => pickPlan(choice)} /></View>
            </View>
          )}
          {d.payment.kind === 'every_days' && !d.start_date && <Muted>{t('quote.needStart')}</Muted>}
          {d.payment.rows.map((r, i) => (
            <View key={`${d.payment.kind}-${i}-${d.payment.rows.length}`} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {d.payment.kind === 'every_days' ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '600' }}>{`${r.label}${r.due_date ? ` · ${r.due_date.split('-').reverse().join('/')}` : ''}`}</Text>
                  <Text style={{ fontWeight: '700' }}>{formatINR(r.amount_paise)}</Text>
                </View>
              ) : (
                <>
                  <Field label={t('quote.payLabel')} value={r.label} onChangeText={(v) => setRow(i, { ...r, label: v })} />
                  <Field label={t('quote.payWhen')} value={r.when} onChangeText={(v) => setRow(i, { ...r, when: v })} />
                  <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }}>
                    {d.payment.kind === 'stages' ? (
                      <>
                        <View style={{ flex: 1 }}><NumField label="%" value={r.percent ?? 0} onChange={(n) => setRow(i, { ...r, percent: n })} /></View>
                        <Text style={{ flex: 2, fontWeight: '700', paddingBottom: 14 }}>{formatINR(r.amount_paise)}</Text>
                      </>
                    ) : (
                      <View style={{ flex: 1 }}><MoneyField label={t('books.amount')} paise={r.amount_paise} onChange={(p) => setRow(i, { ...r, amount_paise: p ?? 0 })} /></View>
                    )}
                    <View style={{ paddingBottom: 14 }}>
                      <Remove onPress={() => set({ payment: refreshPlan({ ...d.payment, rows: d.payment.rows.filter((_, j) => j !== i) }, tot.total, d.start_date) })} />
                    </View>
                  </View>
                </>
              )}
            </View>
          ))}
          {d.payment.kind !== 'every_days' && d.payment.rows.length > 0 && (
            <BigButton label={t('quote.addPayRow')} icon="add" variant="secondary" onPress={() => set({ payment: { ...d.payment, rows: [...d.payment.rows, { label: '', when: '', percent: d.payment.kind === 'stages' ? 0 : null, amount_paise: 0, due_date: null }] } })} />
          )}
          {d.payment.rows.length > 0 && (
            <Text style={{ fontWeight: '600', color: planOff === 0 ? colors.good : colors.bad }}>
              {planOff === 0 ? t('quote.planOk') : t('quote.planOff', { planned: formatINR(tot.planned), total: formatINR(tot.total), pct: d.payment.kind === 'stages' ? d.payment.rows.reduce((s, r) => s + (r.percent ?? 0), 0) : '' })}
            </Text>
          )}
          {d.payment.kind === 'stages' && d.payment.rows.length > 0 && <Muted>{t('quote.stagesHint', { n: STAGE_PRESET.length })}</Muted>}
        </Card>
      )}

      {key === 'review' && <QuoteView quote={quote} data={d} />}

      <ErrorText>{error}</ErrorText>
      {key === 'review' ? (
        <>
          <BigButton label={t('quote.send')} icon="paper-plane" busy={busy === 'send'} disabled={tot.total <= 0 || planOff !== 0 || !d.payment.rows.length} onPress={send} />
          {(planOff !== 0 || !d.payment.rows.length) && <Muted>{t('quote.fixPlanFirst')}</Muted>}
        </>
      ) : (
        <BigButton label={t('quote.next', { step: stepName(steps[step + 1]) })} icon="arrow-forward" busy={busy === 'nav' || busy === 'tier'} onPress={() => void go(step + 1)} />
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
