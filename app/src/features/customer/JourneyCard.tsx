import { useTranslation } from 'react-i18next';

import { useApi } from '@/lib/useApi';
import type { Trade } from '@/lib/types';
import { BigButton } from '@/ui/components';
import { StatusSteps, type StepItem } from '@/ui/StatusSteps';

/** The whole job as one status card, from the first quote to handover. Same steps for the customer and the
 *  owner; the words and the button differ (the owner's button opens the place where he does the next thing). */
const STEPS = ['awaiting_quote', 'quote_ready', 'agreement_preparing', 'sign_agreement', 'signed', 'work', 'handed_over'] as const;
type Step = (typeof STEPS)[number] | 'changes_sent' | 'final_ready'; // the last two: quotes from before customers finalised themselves
const ICONS: Record<(typeof STEPS)[number], StepItem['icon']> = {
  awaiting_quote: 'person-add-outline',
  quote_ready: 'document-text-outline',
  agreement_preparing: 'create-outline',
  sign_agreement: 'pencil-outline',
  signed: 'ribbon-outline',
  work: 'construct-outline',
  handed_over: 'key-outline',
};
type Row = { trade: Trade; state: 'not_started' | 'ongoing' | 'done'; step: string | null };
export type OwnerTarget = 'quote' | 'progress';

export function JourneyCard({ projectId, viewer = 'customer', onOwnerAction, onCustomerAction }: {
  projectId: string;
  viewer?: 'customer' | 'owner';
  onOwnerAction?: (where: OwnerTarget) => void;
  onCustomerAction?: () => void;
}) {
  const { t } = useTranslation();
  const j = useApi<{ step: Step; dates: Record<string, string | null> }>(`/projects/${projectId}/journey`);
  const step = j.data?.step;
  const working = step === 'work';
  const trades = useApi<Row[]>(working ? `/projects/${projectId}/trades` : null);
  if (!step) return null;

  const o = viewer === 'owner' ? 'o_' : '';
  const at = step === 'changes_sent' || step === 'final_ready' ? 1 : STEPS.indexOf(step);
  const doneAll = step === 'handed_over';
  const nowWork = (trades.data ?? [])
    .filter((r) => r.state === 'ongoing')
    .map((r) => `${t(`trade.${r.trade}`)}${r.step ? ` · ${t(`work.step_${r.step}`)}` : ''}`)
    .join(', ');

  const items: StepItem[] = STEPS.map((s, i) => ({
    key: s,
    icon: ICONS[s],
    label: i === at && (step === 'changes_sent' || step === 'final_ready') ? t(`journey.${o}${step}`) : t(`journey.${o}${s}`),
    date: j.data?.dates[s] ?? null,
    note: i === at ? (working ? (nowWork ? t('journey.workNow', { what: nowWork }) : t(viewer === 'owner' ? 'journey.o_workNow' : 'journey.workNowDefault')) : t(`journey.${o}${step}Now`)) : undefined,
  }));

  let action = null;
  if (viewer === 'owner' && onOwnerAction) {
    const ownerBtn: Partial<Record<Step, [string, OwnerTarget]>> = {
      awaiting_quote: ['startQuote', 'quote'],
      changes_sent: ['makeFinal', 'quote'],
      agreement_preparing: ['prepareAgreement', 'quote'],
      signed: ['startWork', 'progress'],
      work: ['updateWork', 'progress'],
    };
    const b = ownerBtn[step];
    if (b) action = <BigButton label={t(`journey.${b[0]}`)} icon="arrow-forward" onPress={() => onOwnerAction(b[1])} />;
  } else if (viewer === 'customer' && onCustomerAction) {
    const custBtn: Partial<Record<Step, string>> = { quote_ready: 'seeQuote', final_ready: 'seeQuote', changes_sent: 'seeQuote', sign_agreement: 'signNow' };
    if (custBtn[step]) action = <BigButton label={t(`journey.${custBtn[step]}`)} icon={step === 'sign_agreement' ? 'create' : 'document-text'} onPress={onCustomerAction} />;
  }

  return (
    <StatusSteps
      eyebrow={t(`journey.${o}title`)}
      title={items[at]?.label ?? ''}
      steps={items}
      current={at}
      doneAll={doneAll}
      progressLabel={doneAll ? t('journey.allDone') : t('journey.stepOf', { n: at + 1, total: STEPS.length })}
      action={action}
    />
  );
}
