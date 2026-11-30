import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SignAgreement } from '@/features/agreements/SignAgreement';
import { useMyProject } from '@/features/customer/useMyProject';
import { CustomerChooser, diffChoices } from '@/features/quotes/CustomerChooser';
import { applyTier, quoteTotals } from '@/features/quotes/plans';
import { QuotePager } from '@/features/quotes/QuotePager';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Agreement, Pick, Quote, QuoteData } from '@/lib/types';
import { BigButton, Card, Empty, ErrorText, Field, Loading, Muted, Screen, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font } from '@/ui/theme';

/** Customer: the quote page by page (overview → sections → money → timeline → decide).
 *  They can change the tier and options and ask for an updated quote; on the final quote, accept.
 *  After accepting: wait for the agreement, then sign it here. */
export default function CustomerQuote() {
  const { t } = useTranslation();
  const { project } = useMyProject();
  const quotes = useApi<Quote[]>(project ? `/projects/${project.id}/quotes` : null);
  const agreements = useApi<Agreement[]>(project ? `/projects/${project.id}/agreements` : null);
  const [mine, setMine] = useState<QuoteData | null>(null);
  const [asking, setAsking] = useState(false);
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = quotes.data?.[0];
  useEffect(() => {
    if (q && q.status === 'sent') setMine(q.data);
  }, [q]);

  if (!quotes.data) return <Loading />;
  if (!q) return <Screen><Empty icon="hourglass-outline">{t('journey.awaiting_quoteNow')}</Empty></Screen>;
  const agreement = agreements.data?.find((a) => a.status === 'ready' || a.status === 'signed');

  async function post(path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${q!.id}/${path}`, { method: 'POST', body });
      setAsking(false);
      setSure(false);
      setNote('');
      await quotes.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // sent: the customer's working copy — change tier / options, then accept (final) or ask for an updated quote
  if (q.status === 'sent' && mine) {
    const tierChanged = mine.tier_level !== q.data.tier_level;
    const base = q.data.final && !tierChanged ? q.data : applyTier(q.data, mine.tier_level);
    const choices = diffChoices(base.picks, mine.picks);
    const changed = (q.data.final && tierChanged) || choices.length > 0;
    const total = quoteTotals(mine).total;
    const setPick = (orig: Pick, p: Pick | null) =>
      setMine({ ...mine, picks: p ? mine.picks.map((x) => (x.item === orig.item && x.group === orig.group ? p : x)) : mine.picks.filter((x) => !(x.item === orig.item && x.group === orig.group)) });
    const sendChanges = () => post('changes', { tier_level: mine.tier_level, choices, note: note.trim() });

    const last = (
      <Card>
        <Title>{q.data.final ? t('quote.finalReady') : t('quote.yourChoice', { tier: mine.tier_name })}</Title>
        <Text style={{ fontSize: font.big, fontWeight: '800' }}>{formatINR(total)}</Text>
        <Muted>{changed ? t('quote.nChanges', { n: choices.length + (tierChanged ? 1 : 0) }) : q.data.final ? t('quote.finalHint') : t('quote.noChangeYet')}</Muted>
        {q.data.final && !changed && !asking ? (
          sure ? (
            <>
              <Muted>{t('quote.acceptSure', { amount: formatINR(q.total_paise) })}</Muted>
              <BigButton label={t('quote.acceptYes')} icon="checkmark-done" busy={busy} onPress={() => post('accept')} />
              <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setSure(false)} />
            </>
          ) : (
            <>
              <BigButton label={t('quote.accept')} icon="checkmark-circle" onPress={() => setSure(true)} />
              <BigButton label={t('quote.askChanges')} icon="chatbox-ellipses" variant="secondary" onPress={() => setAsking(true)} />
            </>
          )
        ) : (
          <>
            <Field label={changed ? t('quote.noteOptional') : t('quote.whatChange')} value={note} onChangeText={setNote} multiline />
            <BigButton label={t('quote.requestUpdated')} icon="paper-plane" busy={busy} disabled={q.data.final && !changed && !note.trim()} onPress={() => void sendChanges()} />
            {q.data.final && (
              <BigButton label={t('common.cancel')} variant="secondary" onPress={() => { setAsking(false); setMine(q.data); setNote(''); }} />
            )}
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </Card>
    );

    return (
      <Screen>
        <Card>
          <Title>{t('quote.forYou')}</Title>
          <Muted>{q.data.final ? t('quote.finalPagesHint') : t('quote.chooseHint')}</Muted>
        </Card>
        <QuotePager
          quote={q}
          data={mine}
          onPickTier={q.data.final ? undefined : (lv) => setMine(applyTier(q.data, lv))}
          controls={(p) => {
            const orig = mine.picks.find((x) => x.item === p.item && x.group === p.group) ?? p;
            return <CustomerChooser p={p} d={mine} onChange={(np) => setPick(orig, np)} onRemove={p.addon ? () => setPick(orig, null) : undefined} />;
          }}
          last={last}
          lastLabel={q.data.final ? t('quote.pg_accept') : t('quote.pg_request')}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      {q.status === 'changes_requested' && (
        <Card>
          <Title>{t('quote.youSent')}</Title>
          {q.customer_tier && <Muted>{t('quote.customerTier', { tier: q.data.tier_names?.[String(q.customer_tier)] })}</Muted>}
          {q.customer_choices?.map((c, i) => <Muted key={i}>{`• ${c.item}: ${c.add ? `${c.option} · ${t('quote.tierN', { n: c.tier })}` : t('quote.notNeeded')}`}</Muted>)}
          {q.customer_note && <Muted>{`“${q.customer_note}”`}</Muted>}
          <Muted>{t('quote.ownerWillFinalise')}</Muted>
        </Card>
      )}
      {q.status === 'accepted' &&
        (agreement ? (
          <SignAgreement agreement={agreement} defaultName={project?.customer_name ?? ''} onSigned={() => void agreements.reload()} />
        ) : (
          <Card>
            <Title>{t('quote.youAccepted')}</Title>
            <Muted>{t('journey.agreement_preparingNow')}</Muted>
          </Card>
        ))}
      <QuotePager quote={q} />
    </Screen>
  );
}
