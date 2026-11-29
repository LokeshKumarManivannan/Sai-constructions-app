import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { showDate } from '@/lib/dates';
import { openUrl } from '@/lib/share';
import { useApi } from '@/lib/useApi';
import type { Agreement, AgreementDetails, AgreementStatus, Project } from '@/lib/types';
import { BigButton, Card, ErrorText, Loading, Muted, StatusChip, Title, type Tone } from '@/ui/components';

import { AgreementForm } from './AgreementForm';

const TONE: Record<AgreementStatus, Tone> = { draft: 'neutral', ready: 'warn', signed: 'good', void: 'bad' };

/** Owner, after the quote is accepted: prepare the agreement PDF, check it, send it to the customer. */
export function AgreementCard({ project, onProjectChanged }: { project: Project; onProjectChanged: () => void }) {
  const { t } = useTranslation();
  const list = useApi<Agreement[]>(`/projects/${project.id}/agreements`);
  const [form, setForm] = useState<AgreementDetails | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!list.data) return <Loading />;
  const a = list.data.find((x) => x.status !== 'void');

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await list.reload();
      onProjectChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function openForm() {
    setBusy('form');
    setError(null);
    try {
      setForm(a ? a.details : await api<AgreementDetails>(`/projects/${project.id}/agreement-defaults`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (form)
    return (
      <AgreementForm
        initial={form}
        busy={busy === 'make'}
        onCancel={() => setForm(null)}
        onSubmit={(d) => run('make', async () => { await api(`/projects/${project.id}/agreements`, { method: 'POST', body: d }); setForm(null); })}
      />
    );

  return (
    <Card>
      <Title>{t('agr.title')}</Title>
      {!a ? (
        <>
          <Muted>{t('agr.prepareHint')}</Muted>
          <BigButton label={t('agr.prepare')} icon="document-text" busy={busy === 'form'} onPress={openForm} />
        </>
      ) : (
        <>
          <StatusChip label={`${a.number} · ${t(`agr.st_${a.status}`)}`} tone={TONE[a.status]} />
          <Muted>{a.status === 'draft' ? t('agr.draftNote') : a.status === 'ready' ? t('agr.readyNote', { date: showDate((a.ready_at ?? a.created_at).slice(0, 10)) }) : t('agr.signedNote')}</Muted>
          {a.pdf_url && <BigButton label={t('agr.openPdf')} icon="document" variant="secondary" onPress={() => openUrl(a.pdf_url!)} />}
          {a.status === 'draft' && (
            <>
              <BigButton label={t('agr.edit')} icon="create" variant="secondary" busy={busy === 'form'} onPress={openForm} />
              <BigButton label={t('agr.send')} icon="paper-plane" busy={busy === 'send'} onPress={() => run('send', () => api(`/agreements/${a.id}/send`, { method: 'POST' }))} />
            </>
          )}
          {a.status === 'ready' && project.status === 'quote' && (
            <BigButton label={t('quote.markSigned')} icon="create" busy={busy === 'signed'} onPress={() => run('signed', () => api(`/projects/${project.id}`, { method: 'PATCH', body: { status: 'contract_signed' } }))} />
          )}
          {a.status !== 'signed' && (
            <BigButton label={t('agr.void')} icon="close-circle" variant="danger" busy={busy === 'void'} onPress={() => run('void', () => api(`/agreements/${a.id}/void`, { method: 'POST' }))} />
          )}
          <Muted>{t('agr.verifyNote')}</Muted>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
