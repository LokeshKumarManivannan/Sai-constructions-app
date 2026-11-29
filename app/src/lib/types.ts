// Mirrors backend/app/schemas.py. Money is integer paise.
export type Role = 'owner' | 'supervisor' | 'customer';
export type Language = 'en' | 'ta';
export type Trade = 'civil' | 'painting' | 'carpentry' | 'plumbing' | 'electrical';
export type ProjectStatus = 'quote' | 'contract_signed' | 'in_progress' | 'handed_over' | 'closed';
export type MilestoneStatus = 'pending' | 'done' | 'payment_due' | 'paid';

export const TRADES: Trade[] = ['civil', 'painting', 'carpentry', 'plumbing', 'electrical'];
export const PROJECT_STATUSES: ProjectStatus[] = ['quote', 'contract_signed', 'in_progress', 'handed_over', 'closed'];

export interface User {
  id: string;
  phone: string;
  full_name: string;
  role: Role;
  language: Language;
}

export type WorkRole = 'mason' | 'electrician' | 'plumber' | 'carpenter' | 'painter' | 'architect' | 'engineer' | 'other';
export type IdType = 'aadhaar' | 'pan' | 'licence' | 'other';

export interface Supervisor extends User {
  work_role: WorkRole;
  id_type: IdType | null;
  id_number: string | null;
  login_link: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  alt_phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  project_count: number;
}

export interface Project {
  id: string;
  customer_id: string;
  customer_name: string;
  name: string;
  site_code: string | null;
  site_address: string;
  google_maps_url: string | null;
  plot_size: string | null;
  floors: string | null;
  status: ProjectStatus;
  contract_value_paise: number;
  start_date: string | null;
  target_end_date: string | null;
  milestones_total: number;
  milestones_done: number;
  archived_at?: string | null;
  has_money?: boolean;
  cover_url: string | null;
  received_paise: number;
  total_due_paise: number;
}

export interface ProjectSite {
  id: string;
  name: string;
  site_address: string;
  google_maps_url: string | null;
  status: ProjectStatus;
  my_trades: Trade[];
}

export interface Milestone {
  id: string;
  project_id: string;
  seq: number;
  name: string;
  amount_due_paise: number;
  due_date: string | null;
  status: MilestoneStatus;
}

export interface Assignment {
  id: string;
  project_id: string;
  user_id: string;
  user_name: string;
  user_phone: string;
  trade: Trade;
  active: boolean;
}

export interface Invite {
  id: string;
  project_id: string;
  phone: string;
  status: 'sent' | 'accepted' | 'revoked';
  expires_at: string;
  link: string;
}

export interface PublicInvite {
  company: string;
  project_name: string;
  phone_masked: string;
  usable: boolean;
}

// ---------- payments (phase 2) ----------
export type PaymentMode = 'upi' | 'bank_transfer' | 'cheque' | 'cash';
export type PaymentStatus = 'unconfirmed' | 'confirmed' | 'disputed' | 'void';
export const PAYMENT_MODES: PaymentMode[] = ['upi', 'bank_transfer', 'cheque', 'cash'];

export interface Payment {
  id: string;
  project_id: string;
  milestone_id: string | null;
  milestone_name: string | null;
  amount_paise: number;
  mode: PaymentMode;
  reference: string | null;
  paid_on: string;
  note: string | null;
  proof_url: string | null;
  logged_by_role: Role;
  logged_by_name: string;
  status: PaymentStatus;
  confirmed_at: string | null;
  dispute_reason: string | null;
  receipt_no: number | null;
  corrects_id: string | null;
  created_at: string;
  can_confirm: boolean;
}

export interface Summary {
  contract_value_paise: number;
  approved_extras_paise: number;
  total_due_paise: number;
  paid_paise: number;
  outstanding_paise: number;
  awaiting_confirmation: number;
  cash_received_paise: number;
  cash_limit_paise: number;
  next_due: { milestone_id: string; name: string; amount_paise: number; due_date: string | null } | null;
}

export interface Receipt {
  company: string;
  receipt_no: number;
  project_name: string;
  customer_name: string;
  site_address: string;
  amount_paise: number;
  mode: PaymentMode;
  reference: string | null;
  paid_on: string;
  milestone_name: string | null;
  confirmed_at: string;
}

// ---------- change orders (phase 3) ----------
export type ChangeOrderStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'in_progress' | 'done';

export interface ChangeOrder {
  id: string;
  project_id: string;
  trade: Trade | null;
  title: string;
  description: string;
  amount_paise: number;
  photo_urls: string[];
  status: ChangeOrderStatus;
  version: number;
  revises_id: string | null;
  sent_at: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string | null;
  created_at: string;
}

// ---------- progress (phase 4) ----------
export interface ProgressUpdate {
  id: string;
  project_id: string;
  trade: Trade;
  milestone_id: string | null;
  milestone_name: string | null;
  note: string;
  photo_urls: string[];
  taken_at: string;
  lat: number | null;
  lng: number | null;
  posted_by_name: string;
}

// ---------- internal books (phase 5) ----------
export type PayeeType = 'labour' | 'supplier' | 'supervisor' | 'other';
export type ExpenseCategory = 'labour' | 'material' | 'supplier' | 'transport' | 'equipment' | 'other' | 'advance';
export type OutMode = 'bank' | 'upi' | 'cash';
export const PAYEE_TYPES: PayeeType[] = ['labour', 'supplier', 'supervisor', 'other'];
export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['labour', 'material', 'supplier', 'transport', 'equipment', 'other', 'advance'];
export const OUT_MODES: OutMode[] = ['bank', 'upi', 'cash'];

export interface Payee {
  id: string;
  name: string;
  phone: string | null;
  type: PayeeType;
  user_id: string | null;
  default_project_id: string | null;
  default_category: ExpenseCategory | null;
  total_paid_paise: number;
}

export interface Expense {
  id: string;
  project_id: string | null;
  project_name: string | null;
  payee_id: string;
  payee_name: string;
  payee_type: PayeeType | null;
  category: ExpenseCategory | null;
  trade: Trade | null;
  amount_paise: number;
  mode: OutMode;
  bank_txn_id: string | null;
  reason: string | null;
  bill_file_id: string | null;
  bill_url: string | null;
  paid_on: string;
  spent_from_advance_of: string | null;
  recipient_confirmed_at: string | null;
  status: 'active' | 'void';
  corrects_id: string | null;
  tagged: boolean;
  created_at: string;
}

export interface CashEntry {
  on_date: string;
  direction: 'in' | 'out';
  amount_paise: number;
  label: string;
  kind: string;
  ref_id: string;
  balance_paise: number;
}

export interface BooksSummary {
  sites: {
    project_id: string;
    project_name: string;
    received_paise: number;
    spent_paise: number;
    net_paise: number;
    contract_paise: number;
    extras_paise: number;
    expected_margin_paise: number;
  }[];
  received_paise: number;
  spent_paise: number;
  cash_in_hand_paise: number;
  untagged_count: number;
  received_month_paise: number;
  spent_month_paise: number;
  to_collect_paise: number;
}

export interface MyMoney {
  received: Expense[];
  advance: { given_paise: number; spent_paise: number; holding_paise: number };
  my_spends: Expense[];
}

// ---------- documents & handover (phase 6) ----------
export type DocGroup = 'property' | 'approvals' | 'technical' | 'utilities' | 'contract' | 'internal';
export const DOC_TYPES: Record<DocGroup, string[]> = {
  property: ['patta', 'chitta', 'ec', 'sale_deed', 'property_tax'],
  approvals: ['approved_plan', 'building_permit', 'completion_certificate'],
  technical: ['architectural_drawing', 'structural_drawing', 'soil_test', 'as_built_drawing'],
  utilities: ['eb_connection', 'water_connection', 'sewage_connection'],
  contract: ['quote', 'signed_agreement', 'change_order_approval', 'payment_receipt'],
  internal: ['supplier_bill', 'internal_note'],
};
export const DOC_GROUPS = Object.keys(DOC_TYPES) as DocGroup[];

export interface DocumentItem {
  id: string;
  project_id: string;
  group: DocGroup;
  doc_type: string;
  title: string;
  version: number;
  visibility: 'customer' | 'internal';
  url: string | null;
  content_type: string;
  versions: number;
  created_at: string;
}

export interface HandoverItem {
  id: string;
  seq: number;
  item: string;
  quantity: string | null;
  note: string | null;
  photo_url: string | null;
  checked: boolean;
}

export interface Handover {
  items: HandoverItem[];
  all_checked: boolean;
  signed_by_name: string | null;
  signed_at: string | null;
}

export type BankStatus = 'to_explain' | 'done' | 'personal';

export interface BankTxn {
  id: string;
  txn_date: string;
  amount_paise: number;
  direction: 'debit' | 'credit';
  narration: string;
  raw_line: string;
  balance_paise: number | null;
  verified: boolean;
  ref: string | null;
  counterparty: string | null;
  source: 'statement' | 'sms';
  status: BankStatus;
  auto_matched: boolean;
  linked: { kind: 'expense' | 'payment' | 'cash'; id: string; label: string } | null;
  suggestion: {
    kind: 'expense' | 'receipt' | 'cash';
    payee_id: string | null;
    payee_name: string | null;
    project_id: string | null;
    project_name: string | null;
    category: ExpenseCategory | null;
    milestone_id: string | null;
    why: 'memory' | 'site_code' | 'customer_name' | 'atm' | null;
  } | null;
  reviewed_at: string | null;
}

export interface BankSummary {
  to_explain: number;
  month_total: number;
  month_explained: number;
  last_statement_date: string | null;
  statement_due: boolean;
  gaps: [string, string][];
}

export interface BankImport {
  rows: number;
  added: number;
  duplicates: number;
  matched: number;
  to_explain: number;
  first_date: string | null;
  last_date: string | null;
  verified: boolean;
}

export type MoneyRequestStatus = 'pending' | 'given' | 'declined' | 'cancelled';

export interface MoneyRequest {
  id: string;
  supervisor_id: string;
  supervisor_name: string;
  supervisor_phone: string;
  project_id: string;
  project_name: string;
  amount_paise: number;
  given_paise: number | null;
  reason: string;
  status: MoneyRequestStatus;
  decline_note: string | null;
  decided_at: string | null;
  expense_id: string | null;
  created_at: string;
}

// ---------- catalog and quotes ----------
export type Per = 'sqft' | 'bathroom' | 'bedroom' | 'kitchen' | 'window' | 'floor' | 'fixed' | 'running_ft';
export interface CatalogVariant {
  tier: number;
  brand: string;
  model: string;
  spec: string;
  price_paise: number;
  photo_file_id: string | null;
  photo_link: string | null;
  link: string | null;
  photo_url?: string | null;
}
export interface CatalogOption {
  name: string;
  variants: CatalogVariant[];
}
export interface CatalogItem {
  id: string;
  group: string;
  name: string;
  per: Per;
  addon: boolean;
  tiered: boolean;
  note: string;
  standard: Record<string, string>;
  options: CatalogOption[];
}
export interface ExtraLine {
  name: string;
  note: string;
  rate_paise: number | null;
  unit: string;
}
export interface TierInfo {
  id: string;
  level: number;
  name: string;
  premium_per_sqft_paise: number;
  note: string;
  extras: ExtraLine[];
}
export interface Catalog {
  tiers: TierInfo[];
  groups: string[];
  items: CatalogItem[];
}
export interface Plan {
  plot_len_ft: number;
  plot_wid_ft: number;
  floors: number;
  stilt: boolean;
  bedrooms: number;
  bathrooms: number;
  kitchens: number;
  windows: number;
}
export interface AreaLine {
  label: string;
  len_ft: number;
  len_in: number;
  wid_ft: number;
  wid_in: number;
  sqft: number;
  rate_paise: number;
}
export interface Pick {
  item_id: string | null;
  group: string;
  item: string;
  per: Per;
  addon: boolean;
  tiered: boolean;
  standard_by_tier: Record<string, string>;
  qty: number;
  qty_manual: boolean;
  option: string;
  tier: number;
  brand: string;
  model: string;
  spec: string;
  price_paise: number;
  standard_option: string;
  standard_price_paise: number;
  photo_file_id: string | null;
  photo_link: string | null;
  link: string | null;
  photo_url?: string | null;
  alternatives?: CatalogOption[];
}
export interface FixedLine {
  label: string;
  note: string;
  amount_paise: number;
}
export interface Phase {
  name: string;
  weeks: number;
}
export interface PayRow {
  label: string;
  amount_paise: number;
  percent: number | null;
  when: string;
  due_date: string | null;
}
export type PlanKind = 'stages' | 'biweekly' | 'monthly' | 'every_days' | 'custom';
export interface PaymentPlan {
  kind: PlanKind;
  every_days: number | null;
  advance_percent: number | null;
  count: number | null;
  rows: PayRow[];
}
export interface QuoteData {
  tier_level: number;
  tier_name: string;
  tier_names: Record<string, string>;
  premiums: Record<string, number>;
  final: boolean;
  rate_defaults: Record<string, number>;
  rate_per_sqft_paise: number;
  plan: Plan;
  areas: AreaLine[];
  picks: Pick[];
  extras: ExtraLine[];
  fixed: FixedLine[];
  discount_paise: number;
  discount_note: string;
  start_date: string | null;
  phases: Phase[];
  payment: PaymentPlan;
  valid_days: number;
  notes: string;
}
export type QuoteStatus = 'draft' | 'sent' | 'changes_requested' | 'accepted' | 'superseded';
export interface Quote {
  id: string;
  project_id: string;
  version: number;
  status: QuoteStatus;
  data: QuoteData;
  total_paise: number;
  built_up_sqft: number;
  area_paise: number;
  changes_paise: number;
  addons_paise: number;
  fixed_paise: number;
  payment_total_paise: number;
  sent_at: string | null;
  decided_at: string | null;
  customer_note: string | null;
  customer_choices: Choice[] | null;
  customer_tier: number | null;
  tier_totals: Record<string, number>;
  created_at: string;
}
export interface Choice {
  group: string;
  item: string;
  option: string;
  tier: number;
  add: boolean;
}

// ---------- agreements ----------
export interface Party {
  name: string;
  relation: string;
  age: number | null;
  address: string;
}
export interface AgreementDetails {
  agreement_date: string;
  place: string;
  contractor: Party;
  business_name: string;
  owner: Party;
  site_address: string;
  survey_no: string;
  terms: string[];
  witnesses: { name: string; address: string }[];
}
export type AgreementStatus = 'draft' | 'ready' | 'signed' | 'void';
export interface Agreement {
  id: string;
  project_id: string;
  number: string;
  status: AgreementStatus;
  details: AgreementDetails;
  fingerprint: string | null;
  verify_code: string;
  verify_url: string;
  pdf_url: string | null;
  ready_at: string | null;
  signed_at: string | null;
  created_at: string;
}
