import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SupervisorCard } from '@/features/team/SupervisorCard';
import { SupervisorForm } from '@/features/team/SupervisorForm';
import { useApi } from '@/lib/useApi';
import type { Supervisor } from '@/lib/types';
import { BigButton, Card, Empty, Screen, Title } from '@/ui/components';

export default function Supervisors() {
  const { t } = useTranslation();
  const { data, reload } = useApi<Supervisor[]>('/supervisors');
  const [adding, setAdding] = useState(false);
  const [formKey, setFormKey] = useState(0);

  return (
    <Screen>
      {adding ? (
        <Card>
          <Title>{t('owner.newSupervisor')}</Title>
          <SupervisorForm
            key={formKey}
            onDone={() => { setAdding(false); setFormKey((k) => k + 1); reload(); }}
            onCancel={() => setAdding(false)}
          />
        </Card>
      ) : (
        <BigButton label={t('owner.newSupervisor')} icon="person-add" onPress={() => setAdding(true)} />
      )}
      {data?.length === 0 && !adding && <Empty icon="people">{t('sup.none')}</Empty>}
      {data?.map((s) => <SupervisorCard key={s.id} s={s} onChanged={reload} />)}
    </Screen>
  );
}
