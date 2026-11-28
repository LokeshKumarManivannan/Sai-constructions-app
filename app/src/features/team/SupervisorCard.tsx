import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { callNumber } from '@/lib/share';
import type { Supervisor } from '@/lib/types';
import { BigButton, Card, ErrorText, IconLabel, Muted, StatusChip, Title } from '@/ui/components';
import { space } from '@/ui/theme';

import { textSupervisorInvite } from './inviteSupervisor';
import { SupervisorForm } from './SupervisorForm';

/** Only the last 4 characters of an ID are shown on the list; the full number is in Edit. */
const masked = (n: string) => `•••• ${n.slice(-4)}`;

export function SupervisorCard({ s, onChanged }: { s: Supervisor; onChanged: () => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'view' | 'edit' | 'remove'>('view');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<'sms' | 'copied' | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/supervisors/${s.id}`, { method: 'DELETE' });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (mode === 'edit') {
    return (
      <Card>
        <Title>{t('sup.edit')}</Title>
        <SupervisorForm existing={s} onDone={() => { setMode('view'); onChanged(); }} onCancel={() => setMode('view')} />
      </Card>
    );
  }

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}>
        <Title>{s.full_name}</Title>
        <StatusChip label={t(`sup.role.${s.work_role}`)} tone="neutral" />
      </View>
      <IconLabel icon="call">{s.phone}</IconLabel>
      {s.id_type && s.id_number && <IconLabel icon="card">{`${t(`sup.id.${s.id_type}`)} ${masked(s.id_number)}`}</IconLabel>}
      {mode === 'remove' ? (
        <>
          <Muted>{t('sup.removeSure', { name: s.full_name })}</Muted>
          <BigButton label={t('sup.removeYes')} icon="person-remove" variant="danger" busy={busy} onPress={remove} />
          <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setMode('view')} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <View style={{ flex: 1 }}>
            <BigButton label={t('common.call')} icon="call" variant="secondary" onPress={() => callNumber(s.phone)} />
          </View>
          <View style={{ flex: 1 }}>
            <BigButton label={t('sup.edit')} icon="create" variant="secondary" onPress={() => setMode('edit')} />
          </View>
          <View style={{ flex: 1 }}>
            <BigButton label={t('common.remove')} icon="person-remove" variant="danger" onPress={() => setMode('remove')} />
          </View>
        </View>
      )}
      {mode === 'view' && (
        <BigButton label={t('sup.sendInvite')} icon="chatbox-ellipses" variant="secondary" onPress={async () => setSent(await textSupervisorInvite(s, t))} />
      )}
      {sent && <Muted>{sent === 'sms' ? t('owner.smsOpened') : t('owner.smsCopied')}</Muted>}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
