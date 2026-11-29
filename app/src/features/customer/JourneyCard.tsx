import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useApi } from '@/lib/useApi';
import { BigButton, Card, Muted, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

/** Before work starts: where the customer stands, in plain steps, and the one thing to do next. */
const STEPS = ['awaiting_quote', 'quote_ready', 'final_ready', 'agreement_preparing', 'sign_agreement', 'signed'] as const;
type Step = (typeof STEPS)[number] | 'changes_sent' | 'work' | 'handed_over';
// "changes sent" sits between the first quote and the final one
const POS: Record<string, number> = { changes_sent: 1 };

export function JourneyCard({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const j = useApi<{ step: Step }>(`/projects/${projectId}/journey`);
  const step = j.data?.step;
  if (!step || step === 'work' || step === 'handed_over') return null;
  const at = POS[step] ?? STEPS.indexOf(step as (typeof STEPS)[number]);
  const action = step === 'quote_ready' || step === 'final_ready' ? 'seeQuote' : step === 'sign_agreement' ? 'signNow' : step === 'changes_sent' || step === 'agreement_preparing' ? 'seeQuote' : null;

  return (
    <Card>
      <Muted>{t('journey.title')}</Muted>
      <Title>{t(`journey.${step}`)}</Title>
      <Muted>{t(`journey.${step}Now`)}</Muted>
      {action && <BigButton label={t(`journey.${action}`)} icon={action === 'signNow' ? 'create' : 'document-text'} onPress={() => router.push('/customer/quote')} />}
      <View style={{ gap: 4, marginTop: space.s }}>
        {STEPS.map((s, i) => {
          const done = i < at || step === 'signed';
          const now = i === at && step !== 'signed';
          return (
            <View key={s} style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
              <Ionicons name={done ? 'checkmark-circle' : now ? 'radio-button-on' : 'ellipse-outline'} size={22} color={done ? colors.good : now ? colors.brand : colors.border} />
              <Text style={{ fontSize: font.body, fontWeight: now ? '800' : '500', color: done || now ? colors.text : colors.muted }}>{t(`journey.${s}`)}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
