import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useApi } from '@/lib/useApi';
import type { PublicInvite } from '@/lib/types';
import { BigButton, Card, ErrorText, Loading, Muted, Screen, SpeakButton, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font } from '@/ui/theme';

export default function InviteLanding() {
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token: string }>();
  const { data, error, loading } = useApi<PublicInvite>(`/public/invites/${token}`);

  if (loading && !data) return <Loading />;

  if (error || !data?.usable) {
    return (
      <Screen>
        <ErrorText>{t('invite.invalid')}</ErrorText>
      </Screen>
    );
  }

  const lastDigits = data.phone_masked.slice(-4);
  return (
    <Screen>
      <Card>
        <Text style={{ fontSize: font.big, fontWeight: '800' }}>{t('invite.welcome')}</Text>
        <Muted>{t('invite.body')}</Muted>
        <Title>{data.project_name}</Title>
      </Card>
      <Card>
        <Title>{t('invite.whatTitle')}</Title>
        {(['what1', 'what2', 'what3', 'what4'] as const).map((k) => (
          <Muted key={k}>{`•  ${t(`invite.${k}`)}`}</Muted>
        ))}
      </Card>
      <Card>
        <Title>{t('invite.howTitle')}</Title>
        <Muted>{`1.  ${t('invite.how1')}`}</Muted>
        <Muted>{`2.  ${t('invite.how2', { last: lastDigits })}`}</Muted>
        <Muted>{`3.  ${t('invite.how3')}`}</Muted>
      </Card>
      <SpeakButton text={`${t('invite.welcome')} ${t('invite.body')} ${data.project_name}. ${t('invite.how2', { last: lastDigits })}. ${t('invite.how3')}`} />
      <BigButton label={t('invite.continue')} icon="arrow-forward" onPress={() => router.replace('/login')} />
    </Screen>
  );
}
