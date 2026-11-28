import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Project, Quote, Tier } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Loading, Muted, StatusChip, Title } from '@/ui/components';

import { QuoteBuilder } from './QuoteBuilder';
import { quoteTone, QuoteView } from './QuoteView';

/** Owner's Quote section in a project: make, edit, send, revise; record a yes; see old versions. */
export function QuoteSection({ project, onProjectChanged }: { project: Project; onProjectChanged: () => void }) {
  const { t } = useTranslation();
  const quotes = useApi<Quote[]>(`/projects/${project.id}/quotes`);
  const tiers = useApi<Tier[]>('/quote-tiers');
  const [tierId, setTierId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  if (!quotes.data || !tiers.data) return <Loading />;
  const [latest, ...older] = quotes.data;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await quotes.reload();
      onProjectChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setSure(false);
    }
  }
  const newVersion = (body: object) => run(() => api(`/projects/${project.id}/quotes`, { method: 'POST', body }));

  if (!latest) {
    return (
      <Card>
        <Title>{t('quote.makeTitle')}</Title>
        <Muted>{t('quote.pickTier')}</Muted>
        <ChipPicker options={tiers.data.map((x) => x.id)} value={tierId} onChange={setTierId} labelOf={(id) => tiers.data!.find((x) => x.id === id)?.name ?? ''} />
        <ErrorText>{error}</ErrorText>
        <BigButton label={t('quote.make')} icon="document-text" busy={busy} disabled={!tierId} onPress={() => newVersion({ tier_id: tierId })} />
      </Card>
    );
  }

  return (
    <>
      {latest.status === 'draft' ? (
        <QuoteBuilder key={latest.id} quote={latest} tiers={tiers.data} onChanged={() => void quotes.reload()} />
      ) : (
        <>
          {latest.status === 'changes_requested' && (
            <Card>
              <Title>{t('quote.customerAsked')}</Title>
              <Muted>{latest.customer_note}</Muted>
            </Card>
          )}
          {latest.status === 'accepted' && (
            <Card>
              <Title>{t('quote.acceptedTitle')}</Title>
              <Muted>{t('quote.acceptedNote', { amount: formatINR(latest.total_paise) })}</Muted>
              {project.status === 'quote' && (
                <BigButton
                  label={t('quote.markSigned')}
                  icon="create"
                  busy={busy}
                  onPress={() => run(() => api(`/projects/${project.id}`, { method: 'PATCH', body: { status: 'contract_signed' } }))}
                />
              )}
            </Card>
          )}
          {(latest.status === 'sent' || latest.status === 'changes_requested') && (
            <Card>
              {latest.status === 'sent' &&
                (sure ? (
                  <>
                    <Muted>{t('quote.markAcceptedSure', { amount: formatINR(latest.total_paise) })}</Muted>
                    <BigButton label={t('quote.markAcceptedYes')} icon="checkmark-done" busy={busy} onPress={() => run(() => api(`/quotes/${latest.id}/accept`, { method: 'POST' }))} />
                    <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setSure(false)} />
                  </>
                ) : (
                  <>
                    <Muted>{t('quote.waitingCustomer')}</Muted>
                    <BigButton label={t('quote.markAccepted')} icon="checkmark-circle" variant="secondary" onPress={() => setSure(true)} />
                  </>
                ))}
              <BigButton label={t('quote.revise')} icon="create" busy={busy} onPress={() => newVersion({})} />
              <Muted>{t('quote.changeTier')}</Muted>
              <ChipPicker options={tiers.data.map((x) => x.id)} value={null} onChange={(id) => newVersion({ tier_id: id })} labelOf={(id) => tiers.data!.find((x) => x.id === id)?.name ?? ''} />
            </Card>
          )}
          <ErrorText>{error}</ErrorText>
          <QuoteView quote={latest} />
        </>
      )}
      {older.length > 0 && (
        <Card>
          <Title>{t('quote.olderVersions')}</Title>
          {older.map((q) => (
            <Muted key={q.id}>{`v${q.version} · ${formatINR(q.total_paise)} · ${t(`quote.st_${q.status}`)}${q.customer_note ? ` · “${q.customer_note}”` : ''}`}</Muted>
          ))}
          {older[0] && <StatusChip label={t(`quote.st_${older[0].status}`)} tone={quoteTone(older[0].status)} />}
        </Card>
      )}
    </>
  );
}
