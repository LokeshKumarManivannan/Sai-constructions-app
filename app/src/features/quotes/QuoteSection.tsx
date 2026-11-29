import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Catalog, Project, Quote } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Loading, Muted, StatusChip, Title } from '@/ui/components';

import { QuoteBuilder } from './QuoteBuilder';
import { quoteTone, QuoteView } from './QuoteView';

/** Owner's Quote section in a project: make, edit, send, revise; record a yes; see old versions. */
export function QuoteSection({ project, onProjectChanged }: { project: Project; onProjectChanged: () => void }) {
  const { t } = useTranslation();
  const quotes = useApi<Quote[]>(`/projects/${project.id}/quotes`);
  const catalog = useApi<Catalog>('/catalog');
  const [level, setLevel] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  if (!quotes.data || !catalog.data) return <Loading />;
  const tiers = catalog.data.tiers;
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
        <ChipPicker options={tiers.map((x) => String(x.level))} value={level ? String(level) : null} onChange={(l) => setLevel(Number(l))} labelOf={(l) => tiers.find((x) => String(x.level) === l)?.name ?? ''} />
        <Muted>{t('quote.tierLaterNote')}</Muted>
        <ErrorText>{error}</ErrorText>
        <BigButton label={t('quote.make')} icon="document-text" busy={busy} disabled={!level} onPress={() => newVersion({ tier_level: level })} />
      </Card>
    );
  }

  return (
    <>
      {latest.status === 'draft' ? (
        <QuoteBuilder key={latest.id} quote={latest} catalog={catalog.data} onChanged={() => void quotes.reload()} />
      ) : (
        <>
          {latest.status === 'changes_requested' && (
            <Card>
              <Title>{t('quote.customerAsked')}</Title>
              {latest.customer_note && <Muted>{latest.customer_note}</Muted>}
              {latest.customer_choices?.map((c, i) => (
                <Muted key={i}>{`• ${c.item}: ${c.add ? `${c.option} · ${t('quote.tierN', { n: c.tier })}` : t('quote.notNeeded')}`}</Muted>
              ))}
              {!!latest.customer_choices?.length && (
                <BigButton label={t('quote.reviseWithChoices')} icon="checkmark-done" busy={busy} onPress={() => newVersion({ use_customer_choices: true })} />
              )}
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
              <ChipPicker options={tiers.map((x) => String(x.level))} value={null} onChange={(l) => newVersion({ tier_level: Number(l) })} labelOf={(l) => tiers.find((x) => String(x.level) === l)?.name ?? ''} />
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
