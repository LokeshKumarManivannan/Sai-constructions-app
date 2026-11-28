import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import type { PayRow, Quote, QuoteData, Tier } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Field, Muted, SectionTitle } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

import { MoneyField, NumField } from './fields';
import { DEFAULT_PHASES, everyDaysPlan, quoteTotals, refreshPlan, sqft, stagePlan, STAGE_PRESET } from './plans';
import { QuoteView } from './QuoteView';
import { ExtrasEditor, SectionsEditor } from './SectionsEditor';

const FLOORS = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Head room', 'Stilt / parking'];
type PlanChoice = 'stages' | 'every15' | 'every30' | 'custom';

function Remove({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={{ color: colors.bad, fontSize: font.small }}>{t('common.remove')}</Text>
    </Pressable>
  );
}

/** Owner fills in a draft quote: tier, measurements, other items, timeline, payment plan. */
export function QuoteBuilder({ quote, tiers, onChanged }: { quote: Quote; tiers: Tier[]; onChanged: () => void }) {
  const { t } = useTranslation();
  const [d, setD] = useState<QuoteData>(quote.data);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [editSpec, setEditSpec] = useState(false);
  const [installments, setInstallments] = useState({ advance: d.payment.advance_percent ?? 10, count: d.payment.count ?? 12 });

  const set = (patch: Partial<QuoteData>) => {
    setD((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const tot = useMemo(() => quoteTotals(d), [d]);

  // generated plans follow the total as measurements and items change
  useEffect(() => {
    if (d.payment.kind === 'custom' || !d.payment.rows.length) return;
    const next = refreshPlan(d.payment, tot.total, d.start_date);
    if (JSON.stringify(next.rows) !== JSON.stringify(d.payment.rows)) setD((x) => ({ ...x, payment: next }));
  }, [tot.total, d.start_date]); // eslint-disable-line react-hooks/exhaustive-deps

  const choice: PlanChoice =
    d.payment.kind === 'every_days' ? (d.payment.every_days === 15 ? 'every15' : 'every30') : d.payment.kind === 'custom' ? 'custom' : 'stages';

  function pickPlan(c: PlanChoice) {
    if (c === 'stages') set({ payment: stagePlan(tot.total) });
    else if (c === 'custom') set({ payment: { ...d.payment, kind: 'custom' } });
    else set({ payment: everyDaysPlan(tot.total, d.start_date, c === 'every15' ? 15 : 30, installments.advance, installments.count) });
  }

  const setRow = (i: number, r: PayRow) => {
    const rows = d.payment.rows.map((x, j) => (j === i ? r : x));
    set({ payment: d.payment.kind === 'stages' ? refreshPlan({ ...d.payment, rows }, tot.total, d.start_date) : { ...d.payment, rows } });
  };

  async function save(): Promise<boolean> {
    setBusy('save');
    setError(null);
    try {
      const q = await api<Quote>(`/quotes/${quote.id}`, { method: 'PUT', body: d });
      setD(q.data);
      setDirty(false);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    if (!(await save())) return;
    setBusy('send');
    try {
      await api(`/quotes/${quote.id}/send`, { method: 'POST' });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const planOff = tot.planned - tot.total;

  if (preview) {
    return (
      <>
        <BigButton label={t('quote.backToEdit')} icon="create" variant="secondary" onPress={() => setPreview(false)} />
        <QuoteView quote={quote} data={d} />
      </>
    );
  }

  return (
    <>
      <Card>
        <Muted>{t('quote.draftOf', { v: quote.version })}</Muted>
        <Text style={{ fontSize: font.big, fontWeight: '800' }}>{formatINR(tot.total)}</Text>
        <Muted>{t('quote.summaryLine', { sqft: tot.built, rate: formatINR(d.rate_per_sqft_paise), fixed: formatINR(tot.fixed) })}</Muted>
        <BigButton label={t('quote.preview')} icon="eye" variant="secondary" onPress={() => setPreview(true)} />
      </Card>

      <SectionTitle icon="layers-outline">{t('quote.tier')}</SectionTitle>
      <Card>
        <ChipPicker
          options={tiers.map((x) => x.id)}
          value={d.tier_id}
          labelOf={(id) => tiers.find((x) => x.id === id)?.name ?? ''}
          onChange={(id) => {
            const tr = tiers.find((x) => x.id === id)!;
            set({ tier_id: tr.id, tier_name: tr.name, rate_per_sqft_paise: tr.rate_per_sqft_paise, sections: tr.sections, extras: tr.extras });
          }}
        />
        <MoneyField key={d.tier_id ?? 'rate'} label={t('quote.ratePerSqft')} paise={d.rate_per_sqft_paise} onChange={(p) => set({ rate_per_sqft_paise: p ?? 0 })} />
        <BigButton label={editSpec ? t('quote.hideSpec') : t('quote.editSpec')} icon="list" variant="secondary" onPress={() => setEditSpec(!editSpec)} />
      </Card>
      {editSpec && (
        <>
          <SectionsEditor sections={d.sections} onChange={(sections) => set({ sections })} />
          <ExtrasEditor extras={d.extras} onChange={(extras) => set({ extras })} />
        </>
      )}

      <SectionTitle icon="resize-outline">{t('quote.areas')}</SectionTitle>
      <Card>
        {d.areas.map((a, i) => (
          <View key={i} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Field label={t('quote.floor')} value={a.label} onChangeText={(v) => set({ areas: d.areas.map((x, j) => (j === i ? { ...x, label: v } : x)) })} />
              </View>
            </View>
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
        <Muted>{t('quote.addFloor')}</Muted>
        <ChipPicker
          options={FLOORS}
          value={null}
          labelOf={(f) => `+ ${f}`}
          onChange={(f) => set({ areas: [...d.areas, { label: f, len_ft: 0, len_in: 0, wid_ft: 0, wid_in: 0, sqft: 0 }] })}
        />
      </Card>

      <SectionTitle icon="add-circle-outline">{t('quote.otherItems')}</SectionTitle>
      <Card>
        <Muted>{t('quote.otherItemsHint')}</Muted>
        {d.fixed.map((f, i) => (
          <View key={i} style={{ gap: space.xs, paddingBottom: space.s, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Field label={t('quote.itemName')} value={f.label} onChangeText={(v) => set({ fixed: d.fixed.map((x, j) => (j === i ? { ...x, label: v } : x)) })} />
            <MoneyField label={t('books.amount')} paise={f.amount_paise} onChange={(p) => set({ fixed: d.fixed.map((x, j) => (j === i ? { ...x, amount_paise: p ?? 0 } : x)) })} />
            <Remove onPress={() => set({ fixed: d.fixed.filter((_, j) => j !== i) })} />
          </View>
        ))}
        <BigButton label={t('quote.addOther')} icon="add" variant="secondary" onPress={() => set({ fixed: [...d.fixed, { label: '', note: '', amount_paise: 0 }] })} />
        <MoneyField label={t('quote.discount')} paise={d.discount_paise || null} onChange={(p) => set({ discount_paise: p ?? 0 })} />
        {d.discount_paise > 0 && <Field label={t('quote.discountNote')} value={d.discount_note} onChangeText={(v) => set({ discount_note: v })} />}
      </Card>

      <SectionTitle icon="calendar-outline">{t('quote.timeline')}</SectionTitle>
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

      <SectionTitle icon="wallet-outline">{t('quote.paymentPlan')}</SectionTitle>
      <Card>
        <ChipPicker<PlanChoice>
          options={['stages', 'every15', 'every30', 'custom']}
          value={d.payment.rows.length ? choice : null}
          labelOf={(c) => t(`quote.plan_${c}`)}
          onChange={pickPlan}
        />
        {d.payment.kind === 'every_days' && d.payment.rows.length > 0 && (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <NumField label={t('quote.advancePct')} value={installments.advance} onChange={(n) => setInstallments((x) => ({ ...x, advance: n }))} />
            </View>
            <View style={{ flex: 1 }}>
              <NumField label={t('quote.instalments')} value={installments.count} onChange={(n) => setInstallments((x) => ({ ...x, count: Math.max(1, Math.round(n)) }))} />
            </View>
            <View style={{ flex: 1, paddingBottom: 2 }}>
              <BigButton label={t('quote.apply')} variant="secondary" onPress={() => pickPlan(choice)} />
            </View>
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
                      <View style={{ flex: 1 }}>
                        <NumField label="%" value={r.percent ?? 0} onChange={(n) => setRow(i, { ...r, percent: n })} />
                      </View>
                      <Text style={{ flex: 2, fontWeight: '700', paddingBottom: 14 }}>{formatINR(r.amount_paise)}</Text>
                    </>
                  ) : (
                    <View style={{ flex: 1 }}>
                      <MoneyField label={t('books.amount')} paise={r.amount_paise} onChange={(p) => setRow(i, { ...r, amount_paise: p ?? 0 })} />
                    </View>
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
          <BigButton
            label={t('quote.addPayRow')}
            icon="add"
            variant="secondary"
            onPress={() => set({ payment: { ...d.payment, rows: [...d.payment.rows, { label: '', when: '', percent: d.payment.kind === 'stages' ? 0 : null, amount_paise: 0, due_date: null }] } })}
          />
        )}
        {d.payment.rows.length > 0 && (
          <Text style={{ fontWeight: '600', color: planOff === 0 ? colors.good : colors.bad }}>
            {planOff === 0
              ? t('quote.planOk')
              : t('quote.planOff', { planned: formatINR(tot.planned), total: formatINR(tot.total), pct: d.payment.kind === 'stages' ? d.payment.rows.reduce((s, r) => s + (r.percent ?? 0), 0) : '' })}
          </Text>
        )}
        {d.payment.kind === 'stages' && d.payment.rows.length > 0 && <Muted>{t('quote.stagesHint', { n: STAGE_PRESET.length })}</Muted>}
      </Card>

      <Card>
        <Field label={t('owner.notes')} value={d.notes} onChangeText={(v) => set({ notes: v })} multiline />
        <NumField label={t('quote.validDays')} value={d.valid_days} onChange={(n) => set({ valid_days: Math.max(1, Math.round(n)) })} />
      </Card>

      <ErrorText>{error}</ErrorText>
      <BigButton label={dirty ? t('quote.saveDraft') : t('quote.saved')} icon="save" variant="secondary" busy={busy === 'save'} onPress={() => void save()} />
      <BigButton label={t('quote.send')} icon="paper-plane" busy={busy === 'send'} disabled={tot.total <= 0 || planOff !== 0 || !d.payment.rows.length} onPress={send} />
      <BigButton
        label={t('quote.discard')}
        icon="trash"
        variant="danger"
        onPress={async () => {
          await api(`/quotes/${quote.id}`, { method: 'DELETE' });
          onChanged();
        }}
      />
    </>
  );
}
