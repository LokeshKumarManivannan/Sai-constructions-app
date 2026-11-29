import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMyProject } from '@/features/customer/useMyProject';
import { CustomerChooser, diffChoices } from '@/features/quotes/CustomerChooser';
import { applyTier, quoteTotals } from '@/features/quotes/plans';
import { QuoteView } from '@/features/quotes/QuoteView';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { openUrl } from '@/lib/share';
import { useApi } from '@/lib/useApi';
import type { Agreement, Pick, Quote, QuoteData } from '@/lib/types';
import { BigButton, Card, Empty, ErrorText, Field, Loading, Muted, Screen, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font } from '@/ui/theme';

/** Customer: compare the three tiers, choose one, change only what they want, send. Then accept the final quote. */
export default function CustomerQuote() {
  const { t } = useTranslation();
  const { project } = useMyProject();
  const quotes = useApi<Quote[]>(project ? `/projects/${project.id}/quotes` : null);
  const agreements = useApi<Agreement[]>(project ? `/projects/${project.id}/agreements` : null);
  const [mine, setMine] = useState<QuoteData | null>(null);
  const [mode, setMode] = useState<'view' | 'accept' | 'changes'>('view');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = quotes.data?.[0];
  useEffect(() => {
    if (q && q.status === 'sent' && !q.data.final) setMine(q.data);
  }, [q]);

  if (!quotes.data) return <Loading />;
  if (!q) return <Screen><Empty icon="document-text-outline">{t('quote.noneYet')}</Empty></Screen>;
  const older = quotes.data.slice(1);
  const agreement = agreements.data?.[0];

  async function post(path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${q!.id}/${path}`, { method: 'POST', body });
      setMode('view');
      await quotes.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // choosing: the customer's working copy
  if (q.status === 'sent' && !q.data.final && mine) {
    const base = applyTier(q.data, mine.tier_level);
    const choices = diffChoices(base.picks, mine.picks);
    const total = quoteTotals(mine).total;
    const setPick = (orig: Pick, p: Pick | null) =>
      setMine({ ...mine, picks: p ? mine.picks.map((x) => (x.item === orig.item && x.group === orig.group ? p : x)) : mine.picks.filter((x) => !(x.item === orig.item && x.group === orig.group)) });
    return (
      <Screen>
        <Card>
          <Title>{t('quote.forYou')}</Title>
          <Muted>{t('quote.chooseHint')}</Muted>
        </Card>
        <QuoteView
          quote={q}
          data={mine}
          onPickTier={(lv) => setMine(applyTier(q.data, lv))}
          controls={(p) => {
            const orig = mine.picks.find((x) => x.item === p.item && x.group === p.group) ?? p;
            return <CustomerChooser p={p} d={mine} onChange={(np) => setPick(orig, np)} onRemove={p.addon ? () => setPick(orig, null) : undefined} />;
          }}
        />
        <Card>
          <Title>{t('quote.yourChoice', { tier: mine.tier_name })}</Title>
          <Text style={{ fontSize: font.big, fontWeight: '800' }}>{formatINR(total)}</Text>
          <Muted>{choices.length ? t('quote.nChanges', { n: choices.length }) : t('quote.noChangeYet')}</Muted>
          <Field label={t('quote.noteOptional')} value={note} onChangeText={setNote} multiline />
          <ErrorText>{error}</ErrorText>
          <BigButton label={t('quote.sendChoice')} icon="paper-plane" busy={busy} onPress={() => post('changes', { tier_level: mine.tier_level, choices, note: note.trim() })} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {q.status === 'sent' && q.data.final && (
        <Card>
          <Title>{t('quote.finalReady')}</Title>
          {mode === 'accept' ? (
            <>
              <Muted>{t('quote.acceptSure', { amount: formatINR(q.total_paise) })}</Muted>
              <BigButton label={t('quote.acceptYes')} icon="checkmark-done" busy={busy} onPress={() => post('accept')} />
              <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setMode('view')} />
            </>
          ) : mode === 'changes' ? (
            <>
              <Field label={t('quote.whatChange')} value={note} onChangeText={setNote} multiline />
              <BigButton label={t('quote.sendChanges')} icon="paper-plane" busy={busy} disabled={!note.trim()} onPress={() => post('changes', { note: note.trim() })} />
              <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setMode('view')} />
            </>
          ) : (
            <>
              <Muted>{t('quote.finalHint')}</Muted>
              <BigButton label={t('quote.accept')} icon="checkmark-circle" onPress={() => setMode('accept')} />
              <BigButton label={t('quote.askChanges')} icon="chatbox-ellipses" variant="secondary" onPress={() => setMode('changes')} />
            </>
          )}
          <ErrorText>{error}</ErrorText>
        </Card>
      )}
      {q.status === 'changes_requested' && (
        <Card>
          <Title>{t('quote.youSent')}</Title>
          {q.customer_tier && <Muted>{t('quote.customerTier', { tier: q.data.tier_names?.[String(q.customer_tier)] })}</Muted>}
          {q.customer_choices?.map((c, i) => <Muted key={i}>{`• ${c.item}: ${c.add ? `${c.option} · ${t('quote.tierN', { n: c.tier })}` : t('quote.notNeeded')}`}</Muted>)}
          {q.customer_note && <Muted>{`“${q.customer_note}”`}</Muted>}
          <Muted>{t('quote.ownerWillFinalise')}</Muted>
        </Card>
      )}
      {q.status === 'accepted' && (
        <Card>
          <Title>{t('quote.youAccepted')}</Title>
          {agreement ? (
            <>
              <Muted>{t('agr.customerReady', { n: agreement.number })}</Muted>
              {agreement.pdf_url && <BigButton label={t('agr.read')} icon="document-text" onPress={() => openUrl(agreement.pdf_url!)} />}
              <Muted>{t('agr.customerNext')}</Muted>
            </>
          ) : (
            <Muted>{t('quote.nextSign')}</Muted>
          )}
        </Card>
      )}
      <QuoteView quote={q} />
      {older.length > 0 && (
        <Card>
          <Title>{t('quote.olderVersions')}</Title>
          {older.map((o) => <Muted key={o.id}>{`v${o.version} · ${formatINR(o.total_paise)} · ${t(`quote.st_${o.status}`)}`}</Muted>)}
        </Card>
      )}
    </Screen>
  );
}
