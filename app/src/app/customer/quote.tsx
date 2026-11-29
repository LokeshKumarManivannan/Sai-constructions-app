import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMyProject } from '@/features/customer/useMyProject';
import { CustomerChooser, diffChoices } from '@/features/quotes/CustomerChooser';
import { quoteTotals } from '@/features/quotes/plans';
import { QuoteView } from '@/features/quotes/QuoteView';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import { openUrl } from '@/lib/share';
import type { Agreement, Pick, Quote, QuoteData } from '@/lib/types';
import { BigButton, Card, Empty, ErrorText, Field, Loading, Muted, Screen, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font } from '@/ui/theme';

/** Customer reads the quote, can change options item by item and see the total move, then accepts or sends choices. */
export default function CustomerQuote() {
  const { t } = useTranslation();
  const { project } = useMyProject();
  const quotes = useApi<Quote[]>(project ? `/projects/${project.id}/quotes` : null);
  const agreements = useApi<Agreement[]>(project ? `/projects/${project.id}/agreements` : null);
  const agreement = agreements.data?.[0];
  const [mode, setMode] = useState<'view' | 'customise' | 'accept' | 'changes'>('view');
  const [mine, setMine] = useState<QuoteData | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!quotes.data) return <Loading />;
  const [q, ...older] = quotes.data;
  if (!q) return <Screen><Empty icon="document-text-outline">{t('quote.noneYet')}</Empty></Screen>;

  const choices = mine ? diffChoices(q.data.picks, mine.picks) : [];
  const myTotal = mine ? quoteTotals(mine).total : q.total_paise;

  async function post(path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${q.id}/${path}`, { method: 'POST', body });
      setMode('view');
      setMine(null);
      await quotes.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const setPick = (p: Pick | null, orig: Pick) =>
    setMine((m) => (m ? { ...m, picks: p ? m.picks.map((x) => (x.item === orig.item && x.group === orig.group ? p : x)) : m.picks.filter((x) => !(x.item === orig.item && x.group === orig.group)) } : m));

  return (
    <Screen>
      {q.status === 'sent' && mode !== 'customise' && (
        <Card>
          <Title>{t('quote.forYou')}</Title>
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
              <Muted>{t('quote.readFirst')}</Muted>
              <BigButton label={t('quote.accept')} icon="checkmark-circle" onPress={() => setMode('accept')} />
              <BigButton label={t('quote.customise')} icon="options" variant="secondary" onPress={() => { setMine(q.data); setMode('customise'); }} />
              <BigButton label={t('quote.askChanges')} icon="chatbox-ellipses" variant="secondary" onPress={() => setMode('changes')} />
            </>
          )}
          <ErrorText>{error}</ErrorText>
        </Card>
      )}

      {mode === 'customise' && mine && (
        <Card>
          <Title>{t('quote.customiseTitle')}</Title>
          <Muted>{t('quote.customiseHint')}</Muted>
          <Text style={{ fontSize: font.big, fontWeight: '800' }}>{formatINR(myTotal)}</Text>
          <Muted>{myTotal === q.total_paise ? t('quote.noChangeYet') : t('quote.wasTotal', { amount: formatINR(q.total_paise), n: choices.length })}</Muted>
          <Field label={t('quote.noteOptional')} value={note} onChangeText={setNote} multiline />
          <ErrorText>{error}</ErrorText>
          <BigButton label={t('quote.sendChoices')} icon="paper-plane" busy={busy} disabled={!choices.length} onPress={() => post('changes', { note: note.trim(), choices })} />
          <BigButton label={t('common.cancel')} variant="secondary" onPress={() => { setMine(null); setMode('view'); }} />
        </Card>
      )}

      {q.status === 'changes_requested' && (
        <Card>
          <Title>{t('quote.youAsked')}</Title>
          {q.customer_note && <Muted>{q.customer_note}</Muted>}
          {q.customer_choices?.map((c, i) => <Muted key={i}>{`• ${c.item}: ${c.add ? `${c.option} · ${t('quote.tierN', { n: c.tier })}` : t('quote.notNeeded')}`}</Muted>)}
          <Muted>{t('quote.ownerWillRevise')}</Muted>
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

      {mode === 'customise' && mine ? (
        <QuoteView
          quote={q}
          data={mine}
          controls={(p) => {
            const orig = q.data.picks.find((x) => x.item === p.item && x.group === p.group) ?? p;
            return <CustomerChooser p={p} d={mine} onChange={(np) => setPick(np, orig)} onRemove={p.addon ? () => setPick(null, orig) : undefined} />;
          }}
        />
      ) : (
        <QuoteView quote={q} />
      )}

      {older.length > 0 && (
        <Card>
          <Title>{t('quote.olderVersions')}</Title>
          {older.map((o) => <Muted key={o.id}>{`v${o.version} · ${formatINR(o.total_paise)} · ${t(`quote.st_${o.status}`)}`}</Muted>)}
        </Card>
      )}
    </Screen>
  );
}
