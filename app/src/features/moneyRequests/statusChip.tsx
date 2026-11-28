import { useTranslation } from 'react-i18next';

import type { MoneyRequestStatus } from '@/lib/types';
import { StatusChip, type Tone } from '@/ui/components';

const TONE: Record<MoneyRequestStatus, Tone> = { pending: 'warn', given: 'good', declined: 'bad', cancelled: 'neutral' };

export function RequestStatus({ status }: { status: MoneyRequestStatus }) {
  const { t } = useTranslation();
  return <StatusChip label={t(`mreq.s_${status}`)} tone={TONE[status]} />;
}
