import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { showDate } from '@/lib/dates';
import { formatINR, rupeesToPaise } from '@/lib/money';
import { callNumber } from '@/lib/share';
import { OUT_MODES, type MoneyRequest, type OutMode } from '@/lib/types';
import { BigButton, Card, ChipPicker, ErrorText, Field, IconLabel, Muted, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font, space } from '@/ui/theme';

import { RequestStatus } from './statusChip';

const paiseToRupees = (p: number) => String(p / 100);

/** Owner: one supervisor's request. "Give money" records the petty-cash advance in the same step. */
export function RequestCard({ r, onChanged }: { r: MoneyRequest; onChanged: () => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'view' | 'give' | 'decline'>('view');
  const [amount, setAmount] = useState(paiseToRupees(r.amount_paise));
  const [how, setHow] = useState<OutMode | null>(null);
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(path: string, body: object) {
    setBusy(true);
    setError(null);
    try {
      await api(`/money-requests/${r.id}/${path}`, { method: 'POST', body });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function give() {
    const paise = rupeesToPaise(amount);
    if (!paise) return setError(t('owner.invalidAmount'));
    void post('give', { mode: how, amount_paise: paise, bank_txn_id: ref.trim() || null });
  }

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: font.title, fontWeight: '700' }}>{formatINR(r.amount_paise)}</Text>
        <RequestStatus status={r.status} />
      </View>
      <IconLabel icon="person">{r.supervisor_name}</IconLabel>
      <IconLabel icon="home">{`${r.project_name} · ${showDate(r.created_at.slice(0, 10))}`}</IconLabel>
      <Muted>{r.reason}</Muted>

      {r.status !== 'pending' ? null : mode === 'give' ? (
        <>
          <Title>{t('mreq.giveTitle')}</Title>
          <Field label={t('books.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Muted>{t('books.mode')}</Muted>
          <ChipPicker options={OUT_MODES} value={how} onChange={setHow} labelOf={(m) => t(`omode.${m}`)} />
          {how && how !== 'cash' && <Field label={t('books.txnId')} value={ref} onChangeText={setRef} />}
          <ErrorText>{error}</ErrorText>
          <BigButton label={t('mreq.markGiven')} icon="checkmark-done" busy={busy} disabled={!how || !amount} onPress={give} />
          <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setMode('view')} />
        </>
      ) : mode === 'decline' ? (
        <>
          <Field label={t('mreq.declineWhy')} value={note} onChangeText={setNote} />
          <ErrorText>{error}</ErrorText>
          <BigButton label={t('mreq.declineYes')} icon="close-circle" variant="danger" busy={busy} onPress={() => post('decline', { note: note.trim() || null })} />
          <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setMode('view')} />
        </>
      ) : (
        <>
          <BigButton label={t('mreq.give')} icon="cash" onPress={() => setMode('give')} />
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}>
              <BigButton label={t('common.call')} icon="call" variant="secondary" onPress={() => callNumber(r.supervisor_phone)} />
            </View>
            <View style={{ flex: 1 }}>
              <BigButton label={t('mreq.decline')} icon="close" variant="danger" onPress={() => setMode('decline')} />
            </View>
          </View>
        </>
      )}
    </Card>
  );
}
