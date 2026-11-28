import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { BooksCard } from '@/features/books/BooksCard';
import { ProjectCard } from '@/features/project/ProjectCard';
import { useApi } from '@/lib/useApi';
import type { Project } from '@/lib/types';
import { BigButton, Empty, ErrorText, Field, Loading, Screen, SectionTitle } from '@/ui/components';

// Owner home: money at a glance, then every project.
export default function OwnerHome() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const { data, error, loading } = useApi<Project[]>(showArchived ? '/projects?archived=true' : '/projects');
  const needle = q.trim().toLowerCase();
  const projects = (data ?? []).filter(
    (p) => !needle || p.name.toLowerCase().includes(needle) || p.customer_name.toLowerCase().includes(needle),
  );

  return (
    <Screen>
      <BooksCard />
      <SectionTitle icon={showArchived ? 'archive' : 'business'}>{showArchived ? t('remove.archivedList') : t('owner.projects')}</SectionTitle>
      <BigButton label={t('owner.newProject')} icon="add-circle" onPress={() => router.push('/owner/projects/new')} />
      {(data?.length ?? 0) > 3 && <Field label={t('owner.searchProjects')} value={q} onChangeText={setQ} />}
      <ErrorText>{error}</ErrorText>
      {loading && !data && <Loading />}
      {data?.length === 0 && <Empty icon="construct">{showArchived ? t('remove.noArchived') : t('owner.noProjectsYet')}</Empty>}
      {projects.map((p) => (
        <ProjectCard key={p.id} p={p} />
      ))}
      <BigButton
        label={showArchived ? t('remove.backToProjects') : t('remove.showArchived')}
        icon={showArchived ? 'arrow-back' : 'archive-outline'}
        variant="secondary"
        onPress={() => setShowArchived(!showArchived)}
      />
    </Screen>
  );
}
