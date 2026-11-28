import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { rupeesToPaise } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { ProjectSite } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Field, Muted, Screen } from '@/ui/components';

/** Supervisor asks the owner for petty cash for one of their sites. */
export default function AskForMoney() {
  const { t } = useTranslation();
  const sites = useApi<ProjectSite[]>('/projects');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ss = sites.data ?? [];
  const site = projectId ?? (ss.length === 1 ? ss[0].id : null);

  async function send() {
    const paise = rupeesToPaise(amount);
    if (!paise) return setError(t('owner.invalidAmount'));
    setBusy(true);
    setError(null);
    try {
      await api('/money-requests', { method: 'POST', body: { project_id: site, amount_paise: paise, reason: reason.trim() } });
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card>
        {ss.length > 1 && (
          <>
            <Muted>{t('mymoney.site')}</Muted>
            <ChipPicker options={ss.map((s) => s.id)} value={site} onChange={setProjectId} labelOf={(id) => ss.find((s) => s.id === id)?.name ?? ''} />
          </>
        )}
        <Field label={t('books.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Field label={t('mreq.forWhat')} value={reason} onChangeText={setReason} placeholder={t('mreq.forWhatHint')} />
        <Muted>{t('mreq.askNote')}</Muted>
        <ErrorText>{error}</ErrorText>
        <BigButton label={t('mreq.send')} icon="paper-plane" onPress={send} busy={busy} disabled={!site || !amount || !reason.trim()} />
      </Card>
    </Screen>
  );
}
