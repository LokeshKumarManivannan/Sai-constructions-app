import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { JourneyCard } from '@/features/customer/JourneyCard';
import { callNumber } from '@/lib/share';
import { useApi } from '@/lib/useApi';
import type { Customer, Invite, Project } from '@/lib/types';
import { BigButton, Card, IconLabel, StatusChip, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { font, space } from '@/ui/theme';

import { SECTIONS, SectionTiles, type Section } from './ProjectHome';

const BEFORE_CONTRACT: Section[] = ['quote', 'documents', 'details'];

/** Project landing before the contract is signed: who the customer is, then where the quote stands with the next
 *  thing to do. Money, work, team and handover tiles appear once the contract is signed. */
export function PreContractHome({ project: p, onOpen }: { project: Project; onOpen: (s: Section) => void }) {
  const { t } = useTranslation();
  const customer = useApi<Customer>(`/customers/${p.customer_id}`);
  const invites = useApi<Invite[]>(`/projects/${p.id}/invites`);
  const c = customer.data;
  const joined = invites.data?.some((i) => i.status === 'accepted');

  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: font.hero, fontWeight: '700' }}>{p.name}</Text>
      </View>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}>
          <Title>{t('owner.customer')}</Title>
          {invites.data && <StatusChip label={joined ? t('invite.st_accepted') : t('invite.st_sent')} tone={joined ? 'good' : 'warn'} />}
        </View>
        <Text style={{ fontSize: font.title, fontWeight: '700' }}>{c?.name ?? p.customer_name}</Text>
        {c && <IconLabel icon="call">{c.phone}</IconLabel>}
        {!!c?.alt_phone && <IconLabel icon="call-outline">{c.alt_phone}</IconLabel>}
        {!!(c?.address || p.site_address) && <IconLabel icon="location">{p.site_address || c?.address}</IconLabel>}
        {!!p.plot_size && <IconLabel icon="resize">{p.plot_size}</IconLabel>}
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {c && (
            <View style={{ flex: 1 }}>
              <BigButton label={t('owner.call')} icon="call" variant="secondary" onPress={() => callNumber(c.phone)} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <BigButton label={t('owner.customerPage')} icon="person" variant="secondary" onPress={() => router.push(`/owner/customers/${p.customer_id}`)} />
          </View>
        </View>
        {invites.data && !joined && <Text style={{ fontSize: 13 }}>{t('owner.notJoinedHint')}</Text>}
      </Card>

      <JourneyCard projectId={p.id} viewer="owner" onOwnerAction={(w) => onOpen(w)} />

      <SectionTiles sections={SECTIONS.filter((s) => BEFORE_CONTRACT.includes(s.key))} onOpen={onOpen} />
    </>
  );
}
