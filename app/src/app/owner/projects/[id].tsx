import { useState } from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RemoveProjectCard } from '@/features/project/RemoveProjectCard';
import { QuoteSection } from '@/features/quotes/QuoteSection';

import { ProjectExpenses } from '@/features/books/ProjectExpenses';
import { DocumentList } from '@/features/documents/DocumentList';
import { HandoverSection } from '@/features/documents/HandoverSection';
import { ChangeOrderList } from '@/features/changeOrders/ChangeOrderList';
import { PaymentsSection } from '@/features/payments/PaymentsSection';
import { ProgressTimeline } from '@/features/progress/ProgressTimeline';
import { TradeBoard } from '@/features/progress/TradeBoard';
import { InviteSection } from '@/features/project/InviteSection';
import { MilestonesSection } from '@/features/project/MilestonesSection';
import { OverviewSection } from '@/features/project/OverviewSection';
import { PreContractHome } from '@/features/project/PreContractHome';
import { ProjectHome, SECTIONS, type Section } from '@/features/project/ProjectHome';
import { TeamSection } from '@/features/project/TeamSection';
import { useApi } from '@/lib/useApi';
import type { Project } from '@/lib/types';
import { BigButton, ErrorText, Loading, Screen } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

export default function OwnerProject() {
  const { t } = useTranslation();
  const { id, tab: startTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { data: project, error, reload } = useApi<Project>(`/projects/${id}`);
  const valid = SECTIONS.some((s) => s.key === startTab);
  const [section, setSection] = useState<Section | null>(valid ? (startTab as Section) : null);

  if (!project) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: section ? t(`project.s_${section}`) : project.name }} />
      {section === null ? (
        <>
          {project.status === 'quote' ? <PreContractHome project={project} onOpen={setSection} /> : <ProjectHome project={project} onOpen={setSection} />}
          <RemoveProjectCard project={project} onChanged={reload} />
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setSection(null)}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 14, height: 40 },
            pressed && { opacity: 0.8 },
          ]}
        >
          <Ionicons name="arrow-back" size={18} color={colors.ink} />
          <Text style={{ fontWeight: '600' }} numberOfLines={1}>
            {project.name}
          </Text>
        </Pressable>
      )}
      {section === 'details' && (
        <>
          <OverviewSection project={project} onChanged={reload} />
          <InviteSection projectId={project.id} />
        </>
      )}
      {section === 'quote' && <QuoteSection project={project} onProjectChanged={reload} />}
      {section === 'money' && <PaymentsSection projectId={project.id} />}
      {section === 'extra' && (
        <>
          <BigButton
            label={t('extra.add')}
            icon="add-circle"
            onPress={() => router.push({ pathname: '/owner/extra', params: { projectId: project.id } })}
          />
          <ChangeOrderList projectId={project.id} viewer="owner" />
        </>
      )}
      {section === 'progress' && (
        <>
          <BigButton
            label={t('progress.add')}
            icon="camera"
            onPress={() => router.push({ pathname: '/owner/update', params: { projectId: project.id } })}
          />
          <TradeBoard projectId={project.id} editable />
          <ProgressTimeline projectId={project.id} />
        </>
      )}
      {section === 'expenses' && <ProjectExpenses projectId={project.id} />}
      {section === 'milestones' && <MilestonesSection project={project} />}
      {section === 'documents' && (
        <>
          <BigButton
            label={t('docs.upload')}
            icon="cloud-upload"
            onPress={() => router.push({ pathname: '/owner/document', params: { projectId: project.id } })}
          />
          <DocumentList projectId={project.id} viewer="owner" />
        </>
      )}
      {section === 'handover' && <HandoverSection projectId={project.id} viewer="owner" />}
      {section === 'team' && <TeamSection projectId={project.id} />}
    </Screen>
  );
}
