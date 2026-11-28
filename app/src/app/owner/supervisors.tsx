import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { textSupervisorInvite } from '@/features/team/inviteSupervisor';
import { SupervisorCard } from '@/features/team/SupervisorCard';
import { SupervisorForm } from '@/features/team/SupervisorForm';
import { useApi } from '@/lib/useApi';
import type { Supervisor } from '@/lib/types';
import { BigButton, Card, Empty, Muted, Screen, Title } from '@/ui/components';

export default function Supervisors() {
  const { t } = useTranslation();
  const { data, reload } = useApi<Supervisor[]>('/supervisors');
  const [adding, setAdding] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [sent, setSent] = useState<{ name: string; how: 'sms' | 'copied' } | null>(null);

  return (
    <Screen>
      {adding ? (
        <Card>
          <Title>{t('owner.newSupervisor')}</Title>
          <SupervisorForm
            key={formKey}
            onDone={async (s) => {
              setAdding(false);
              setFormKey((k) => k + 1);
              reload();
              // The supervisor exists either way; if the text fails, "Send login link" on the card retries.
              const how = await textSupervisorInvite(s, t).catch(() => null);
              if (how) setSent({ name: s.full_name, how });
            }}
            onCancel={() => setAdding(false)}
          />
        </Card>
      ) : (
        <BigButton label={t('owner.newSupervisor')} icon="person-add" onPress={() => setAdding(true)} />
      )}
      {sent && (
        <Card>
          <Muted>{`${sent.name}: ${sent.how === 'sms' ? t('owner.smsOpened') : t('owner.smsCopied')}`}</Muted>
        </Card>
      )}
      {data?.length === 0 && !adding && <Empty icon="people">{t('sup.none')}</Empty>}
      {data?.map((s) => <SupervisorCard key={s.id} s={s} onChanged={reload} />)}
    </Screen>
  );
}
