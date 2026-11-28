/** Quote maths shared by the builder and the viewer. The server recomputes totals; these only preview them. */
import type { AreaLine, PayRow, Phase, PaymentPlan, QuoteData } from '@/lib/types';

export function sqft(a: AreaLine): number {
  if (a.len_ft || a.len_in || a.wid_ft || a.wid_in) return Math.floor((a.len_ft + a.len_in / 12) * (a.wid_ft + a.wid_in / 12) + 0.5);
  return a.sqft;
}

export function quoteTotals(d: QuoteData) {
  const built = d.areas.reduce((s, a) => s + sqft(a), 0);
  const area = built * d.rate_per_sqft_paise;
  const fixed = d.fixed.reduce((s, f) => s + f.amount_paise, 0);
  const total = Math.max(area + fixed - d.discount_paise, 0);
  const planned = d.payment.rows.reduce((s, r) => s + r.amount_paise, 0);
  return { built, area, fixed, total, planned };
}

/** Typical G+2 house; the owner edits names and weeks per project. */
export const DEFAULT_PHASES: Phase[] = [
  { name: 'Foundation and basement', weeks: 5 },
  { name: 'Ground floor columns and roof slab', weeks: 4 },
  { name: 'First floor columns and roof slab', weeks: 4 },
  { name: 'Second floor columns and roof slab', weeks: 4 },
  { name: 'Head room and parapet', weeks: 2 },
  { name: 'Brick work', weeks: 5 },
  { name: 'Electrical and plumbing lines', weeks: 3 },
  { name: 'Plastering', weeks: 5 },
  { name: 'Flooring and tiles', weeks: 4 },
  { name: 'Doors, windows and fittings', weeks: 3 },
  { name: 'Painting', weeks: 3 },
  { name: 'Cleaning and handover', weeks: 1 },
];

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + Math.round(days));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Same date each month (31 Jan -> 28 Feb). */
const addMonths = (iso: string, months: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + months + 1, 0).getDate();
  const t = new Date(y, m - 1 + months, Math.min(d, last));
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

/** Tentative from/to dates per phase, back to back from the start date. */
export function phaseDates(start: string | null, phases: Phase[]): { from: string; to: string }[] | null {
  if (!start) return null;
  let at = start;
  return phases.map((p) => {
    const from = at;
    at = addDays(at, p.weeks * 7);
    return { from, to: addDays(at, -1) };
  });
}

/** Stage-wise plan: percent of the total at each stage (a common pattern; the owner changes it). */
export const STAGE_PRESET: { label: string; when: string; percent: number }[] = [
  { label: 'Advance', when: 'At signing the agreement', percent: 10 },
  { label: 'Foundation', when: 'When foundation and basement are done', percent: 15 },
  { label: 'Ground floor roof', when: 'When the ground floor roof slab is laid', percent: 15 },
  { label: 'First floor roof', when: 'When the first floor roof slab is laid', percent: 15 },
  { label: 'Second floor roof', when: 'When the second floor roof slab is laid', percent: 10 },
  { label: 'Brick work', when: 'When brick work is done', percent: 10 },
  { label: 'Plastering', when: 'When plastering is done', percent: 10 },
  { label: 'Flooring', when: 'When flooring is done', percent: 10 },
  { label: 'Handover', when: 'At handover', percent: 5 },
];

/** Amounts from percents, rounded to ₹1,000; the last row takes the difference so the plan always adds up exactly. */
const ROUND = 1000 * 100;
export function applyPercents(rows: PayRow[], total: number): PayRow[] {
  let used = 0;
  return rows.map((r, i) => {
    const amt = i === rows.length - 1 ? total - used : Math.round((total * (r.percent ?? 0)) / 100 / ROUND) * ROUND;
    used += amt;
    return { ...r, amount_paise: amt };
  });
}

export function stagePlan(total: number): PaymentPlan {
  const rows = STAGE_PRESET.map((s) => ({ label: s.label, when: s.when, percent: s.percent, amount_paise: 0, due_date: null }));
  return { kind: 'stages', every_days: null, advance_percent: null, count: null, rows: applyPercents(rows, total) };
}

/** Advance, then equal instalments every N days from the start date (rounded to ₹1,000; last one takes the rest). */
export function everyDaysPlan(total: number, start: string | null, everyDays: number, advancePercent: number, count: number): PaymentPlan {
  const advance = Math.round((total * advancePercent) / 100 / ROUND) * ROUND;
  const each = Math.floor((total - advance) / count / ROUND) * ROUND;
  const rows: PayRow[] = [{ label: 'Advance', when: 'At signing the agreement', percent: advancePercent, amount_paise: advance, due_date: start }];
  for (let k = 1; k <= count; k++) {
    rows.push({
      label: `Instalment ${k}`,
      when: '',
      percent: null,
      amount_paise: k === count ? total - advance - each * (count - 1) : each,
      due_date: start ? (everyDays === 30 ? addMonths(start, k) : addDays(start, everyDays * k)) : null,
    });
  }
  return { kind: 'every_days', every_days: everyDays, advance_percent: advancePercent, count, rows };
}

/** Keep a generated plan in step with the total when areas, rate or items change. */
export function refreshPlan(p: PaymentPlan, total: number, start: string | null): PaymentPlan {
  if (p.kind === 'stages') return { ...p, rows: applyPercents(p.rows, total) };
  if (p.kind === 'every_days' && p.every_days && p.count) return everyDaysPlan(total, start, p.every_days, p.advance_percent ?? 0, p.count);
  return p;
}

export const paiseToRupees = (p: number | null | undefined) => (p ? String(p / 100) : '');
