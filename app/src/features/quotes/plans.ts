/** Quote maths shared by the builder and the viewer — the same rules as the server (app/services/quotes.py),
 *  so totals move live as people tap. The server always recomputes on save. */
import type { AreaLine, PayRow, Per, Phase, Pick, QuoteData } from '@/lib/types';

const ROUND = 1000 * 100; // plan amounts are rounded to ₹1,000; the last row takes the difference

export function sqft(a: AreaLine): number {
  if (a.len_ft || a.len_in || a.wid_ft || a.wid_in) return Math.floor((a.len_ft + a.len_in / 12) * (a.wid_ft + a.wid_in / 12) + 0.5);
  return a.sqft;
}

export function defaultQty(per: Per, d: QuoteData): number {
  const p = d.plan;
  switch (per) {
    case 'sqft':
      return d.areas.reduce((s, a) => s + sqft(a), 0);
    case 'bathroom':
      return p.bathrooms;
    case 'bedroom':
      return p.bedrooms;
    case 'kitchen':
      return p.kitchens;
    case 'window':
      return p.windows;
    case 'floor':
      return p.floors;
    case 'running_ft':
      return p.plot_len_ft && p.plot_wid_ft ? Math.max(Math.round(2 * (p.plot_len_ft + p.plot_wid_ft)) - 12, 0) : 0;
    default:
      return 1;
  }
}

export const qtyOf = (p: Pick, d: QuoteData) => (p.per === 'sqft' || !p.qty_manual ? defaultQty(p.per, d) : p.qty);

export function variantOf(p: Pick, option: string, tier: number) {
  return p.alternatives?.find((o) => o.name === option)?.variants[tier - 1];
}

/** The pick set to an option + tier, from the options copied into the quote. */
export function choose(p: Pick, option: string, tier: number): Pick {
  const v = variantOf(p, option, tier);
  if (!v) return p;
  return { ...p, option, tier, brand: v.brand, model: v.model, spec: v.spec, price_paise: v.price_paise, photo_file_id: v.photo_file_id, photo_link: v.photo_link, link: v.link, photo_url: v.photo_url };
}

/** [option, tier] that is standard for this item in tier `level`; fixed items always use tier 1. */
export function standardFor(p: Pick, level: number): [string, number] {
  const lv = p.tiered ? level : 1;
  return [p.standard_by_tier?.[String(lv)] || p.standard_option || p.alternatives?.[0]?.name || p.option, lv];
}

/** Keep each item's standard price in step with the tier (what is already in the sq.ft rate). */
function withStandards(d: QuoteData, level: number): Pick[] {
  return d.picks.map((p) => {
    if (p.addon || !p.alternatives?.length) return p;
    const [opt, lv] = standardFor(p, level);
    const base = p.tiered ? p : choose(p, opt, lv);
    return { ...base, standard_option: opt, standard_price_paise: variantOf(p, opt, lv)?.price_paise ?? p.price_paise };
  });
}

/** Show / choose a tier: every item goes to that tier's standard; add-ons stay. */
export function applyTier(d: QuoteData, level: number): QuoteData {
  const picks = d.picks.map((p) => (p.addon || !p.alternatives?.length ? p : choose(p, ...standardFor(p, level))));
  const next = { ...d, tier_level: level, tier_name: d.tier_names?.[String(level)] ?? d.tier_name, picks };
  return { ...next, picks: withStandards(next, level) };
}

export const pickAmount = (p: Pick, d: QuoteData) => Math.round((p.addon ? p.price_paise : p.price_paise - p.standard_price_paise) * qtyOf(p, d));

function areaFor(d: QuoteData, level: number): number {
  if (d.areas.some((a) => a.rate_paise) || Object.keys(d.premiums ?? {}).length) {
    const prem = d.premiums?.[String(level)] ?? 0;
    return d.areas.reduce((s, a) => s + sqft(a) * ((a.rate_paise ?? 0) + prem), 0);
  }
  return d.areas.reduce((s, a) => s + sqft(a), 0) * d.rate_per_sqft_paise;
}

export function quoteTotals(raw: QuoteData) {
  const d = { ...raw, picks: withStandards(raw, raw.tier_level) };
  const built = d.areas.reduce((s, a) => s + sqft(a), 0);
  const area = areaFor(d, d.tier_level);
  const changes = d.picks.filter((p) => !p.addon).reduce((s, p) => s + pickAmount(p, d), 0);
  const addons = d.picks.filter((p) => p.addon).reduce((s, p) => s + pickAmount(p, d), 0);
  const fixed = d.fixed.reduce((s, f) => s + f.amount_paise, 0);
  const base = addons + fixed - d.discount_paise;
  const total = Math.max(area + changes + base, 0);
  const tiers: Record<string, number> = {};
  for (const lv of [1, 2, 3]) tiers[String(lv)] = Math.max(areaFor(d, lv) + base, 0);
  return { built, area, changes, addons, fixed, total, tiers, rows: planRows(d, total) };
}

const addMonths = (iso: string, months: number) => {
  const [y, m, dd] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + months + 1, 0).getDate();
  const t = new Date(y, m - 1 + months, Math.min(dd, last));
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

/** Plan amounts: stages by percent, or monthly (advance + equal months). Always adds up to the total. */
export function planRows(d: QuoteData, total: number): PayRow[] {
  const p = d.payment;
  if ((p.kind === 'monthly' || p.kind === 'biweekly') && p.count) {
    const due = (k: number) => (!d.start_date ? null : p.kind === 'monthly' ? addMonths(d.start_date, k) : addDays(d.start_date, 14 * k));
    const word = p.kind === 'monthly' ? 'Month' : 'Instalment';
    const adv = Math.round((total * (p.advance_percent ?? 0)) / 100 / ROUND) * ROUND;
    const each = Math.floor((total - adv) / p.count / ROUND) * ROUND;
    const rows: PayRow[] = [{ label: 'Advance', when: 'At signing the agreement', percent: p.advance_percent, amount_paise: adv, due_date: d.start_date }];
    for (let k = 1; k <= p.count; k++)
      rows.push({ label: `${word} ${k}`, when: '', percent: null, amount_paise: k === p.count ? total - adv - each * (p.count - 1) : each, due_date: due(k) });
    return rows;
  }
  if (p.kind === 'stages' && p.rows.length) {
    let used = 0;
    return p.rows.map((r, i) => {
      const amt = i === p.rows.length - 1 ? total - used : Math.round((total * (r.percent ?? 0)) / 100 / ROUND) * ROUND;
      used += amt;
      return { ...r, amount_paise: amt };
    });
  }
  return p.rows;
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

export const paiseToRupees = (p: number | null | undefined) => (p ? String(p / 100) : '');
