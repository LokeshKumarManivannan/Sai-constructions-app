import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { showDate } from '@/lib/dates';
import { openUrl } from '@/lib/share';
import type { Agreement } from '@/lib/types';
import { BigButton, Card, ErrorText, Field, Muted, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, space } from '@/ui/theme';

/** Customer: read the agreement, type full name, tick "I have read and agree", sign.
 *  In-app signature (name, time, phone, document fingerprint) until Aadhaar eSign is connected. */
export function SignAgreement({ agreement: a, defaultName, onSigned }: { agreement: Agreement; defaultName: string; onSigned: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(defaultName);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (a.status === 'signed')
    return (
      <Card>
        <Title>{t('agr.signedTitle')}</Title>
        <Muted>{t('agr.signedOn', { n: a.number, date: a.signed_at ? showDate(a.signed_at.slice(0, 10)) : '' })}</Muted>
        {a.pdf_url && <BigButton label={t('agr.read')} icon="document-text" variant="secondary" onPress={() => openUrl(a.pdf_url!)} />}
      </Card>
    );

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      await api(`/agreements/${a.id}/sign`, { method: 'POST', body: { name: name.trim(), agree } });
      onSigned();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Title>{t('agr.signTitle')}</Title>
      <Muted>{t('agr.customerReady', { n: a.number })}</Muted>
      {a.pdf_url && <BigButton label={t('agr.read')} icon="document-text" variant="secondary" onPress={() => openUrl(a.pdf_url!)} />}
      <Field label={t('agr.yourFullName')} value={name} onChangeText={setName} autoCapitalize="words" />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agree }} onPress={() => setAgree(!agree)} style={{ flexDirection: 'row', gap: space.s, alignItems: 'center', paddingVertical: 6 }}>
        <Ionicons name={agree ? 'checkbox' : 'square-outline'} size={28} color={agree ? colors.good : colors.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '600' }}>{t('agr.iAgree')}</Text>
        </View>
      </Pressable>
      <Muted>{t('agr.signNote')}</Muted>
      <ErrorText>{error}</ErrorText>
      <BigButton label={t('agr.signNow')} icon="create" busy={busy} disabled={!agree || name.trim().length < 2} onPress={() => void sign()} />
    </Card>
  );
}
