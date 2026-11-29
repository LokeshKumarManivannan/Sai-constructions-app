import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AgreementCard } from '@/features/agreements/AgreementCard';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Catalog, Project, Quote } from '@/lib/types';
import { BigButton, Card, ErrorText, Loading, Muted, Title } from '@/ui/components';

import { QuoteBuilder } from './QuoteBuilder';
import { QuoteView } from './QuoteView';

/** Owner's Quote section: make and send the quote; the customer chooses; make the final quote; then the agreement. */
export function QuoteSection({ project, onProjectChanged }: { project: Project; onProjectChanged: () => void }) {
  const { t } = useTranslation();
  const quotes = useApi<Quote[]>(`/projects/${project.id}/quotes`);
  const catalog = useApi<Catalog>('/catalog');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  if (!quotes.data || !catalog.data) return <Loading />;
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
        <Muted>{t('quote.makeHint')}</Muted>
        <ErrorText>{error}</ErrorText>
        <BigButton label={t('quote.make')} icon="document-text" busy={busy} onPress={() => newVersion({})} />
      </Card>
    );
  }

  if (latest.status === 'draft') return <QuoteBuilder key={latest.id} quote={latest} catalog={catalog.data} onChanged={() => void quotes.reload()} />;

  const final = latest.data.final;
  const chosenTier = latest.customer_tier ? latest.data.tier_names?.[String(latest.customer_tier)] : null;
  return (
    <>
      {latest.status === 'changes_requested' && (
        <Card>
          <Title>{t('quote.customerChose')}</Title>
          {chosenTier && <Muted>{t('quote.customerTier', { tier: chosenTier })}</Muted>}
          {latest.customer_choices?.map((c, i) => (
            <Muted key={i}>{`• ${c.item}: ${c.add ? `${c.option} · ${t('quote.tierN', { n: c.tier })}` : t('quote.notNeeded')}`}</Muted>
          ))}
          {latest.customer_note && <Muted>{`“${latest.customer_note}”`}</Muted>}
          {(latest.customer_tier || latest.customer_choices?.length) && (
            <BigButton label={t('quote.makeFinal')} icon="checkmark-done" busy={busy} onPress={() => newVersion({ use_customer_choices: true })} />
          )}
          <BigButton label={t('quote.revise')} icon="create" variant="secondary" busy={busy} onPress={() => newVersion({})} />
        </Card>
      )}
      {latest.status === 'sent' && (
        <Card>
          <Muted>{final ? t('quote.waitingAccept') : t('quote.waitingChoice')}</Muted>
          {final &&
            (sure ? (
              <>
                <Muted>{t('quote.markAcceptedSure', { amount: formatINR(latest.total_paise) })}</Muted>
                <BigButton label={t('quote.markAcceptedYes')} icon="checkmark-done" busy={busy} onPress={() => run(() => api(`/quotes/${latest.id}/accept`, { method: 'POST' }))} />
                <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setSure(false)} />
              </>
            ) : (
              <BigButton label={t('quote.markAccepted')} icon="checkmark-circle" variant="secondary" onPress={() => setSure(true)} />
            ))}
          <BigButton label={t('quote.revise')} icon="create" variant="secondary" busy={busy} onPress={() => newVersion({})} />
        </Card>
      )}
      {latest.status === 'accepted' && (
        <>
          <Card>
            <Title>{t('quote.acceptedTitle')}</Title>
            <Muted>{t('quote.acceptedNote', { amount: formatINR(latest.total_paise) })}</Muted>
          </Card>
          <AgreementCard project={project} onProjectChanged={onProjectChanged} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
      <QuoteView quote={latest} />
      {older.length > 0 && (
        <Card>
          <Title>{t('quote.olderVersions')}</Title>
          {older.map((q) => (
            <Muted key={q.id}>{`v${q.version}${q.data.final ? ` · ${t('quote.final')}` : ''} · ${formatINR(q.total_paise)} · ${t(`quote.st_${q.status}`)}`}</Muted>
          ))}
        </Card>
      )}
    </>
  );
}
