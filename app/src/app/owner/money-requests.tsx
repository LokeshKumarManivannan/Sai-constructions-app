import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { RequestCard } from '@/features/moneyRequests/RequestCard';
import { useApi } from '@/lib/useApi';
import type { MoneyRequest } from '@/lib/types';
import { BigButton, Empty, Screen } from '@/ui/components';

export default function MoneyRequests() {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const { data, reload } = useApi<MoneyRequest[]>(`/money-requests?pending_only=${!all}`);
  return (
    <Screen>
      {data?.length === 0 && <Empty icon="hand-left-outline">{all ? t('mreq.noneAtAll') : t('mreq.none')}</Empty>}
      {data?.map((r) => <RequestCard key={r.id} r={r} onChanged={reload} />)}
      <BigButton label={all ? t('mreq.showWaiting') : t('mreq.showAll')} icon="list" variant="secondary" onPress={() => setAll(!all)} />
    </Screen>
  );
}
