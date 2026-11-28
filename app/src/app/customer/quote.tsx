import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMyProject } from '@/features/customer/useMyProject';
import { QuoteView } from '@/features/quotes/QuoteView';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Quote } from '@/lib/types';
import { BigButton, Card, Empty, ErrorText, Field, Loading, Muted, Screen, Title } from '@/ui/components';

/** Customer reads the quote and says yes, or asks for changes. */
export default function CustomerQuote() {
  const { t } = useTranslation();
  const { project } = useMyProject();
  const quotes = useApi<Quote[]>(project ? `/projects/${project.id}/quotes` : null);
  const [mode, setMode] = useState<'view' | 'accept' | 'changes'>('view');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!quotes.data) return <Loading />;
  const [q, ...older] = quotes.data;
  if (!q) return <Screen><Empty icon="document-text-outline">{t('quote.noneYet')}</Empty></Screen>;

  async function post(path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${q.id}/${path}`, { method: 'POST', body });
      setMode('view');
      await quotes.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      {q.status === 'sent' && (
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
              <BigButton label={t('quote.askChanges')} icon="chatbox-ellipses" variant="secondary" onPress={() => setMode('changes')} />
            </>
          )}
          <ErrorText>{error}</ErrorText>
        </Card>
      )}
      {q.status === 'changes_requested' && (
        <Card>
          <Title>{t('quote.youAsked')}</Title>
          <Muted>{q.customer_note}</Muted>
          <Muted>{t('quote.ownerWillRevise')}</Muted>
        </Card>
      )}
      {q.status === 'accepted' && (
        <Card>
          <Title>{t('quote.youAccepted')}</Title>
          <Muted>{t('quote.nextSign')}</Muted>
        </Card>
      )}
      <QuoteView quote={q} />
      {older.length > 0 && (
        <Card>
          <Title>{t('quote.olderVersions')}</Title>
          {older.map((o) => (
            <Muted key={o.id}>{`v${o.version} · ${formatINR(o.total_paise)} · ${t(`quote.st_${o.status}`)}`}</Muted>
          ))}
        </Card>
      )}
    </Screen>
  );
}
