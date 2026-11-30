import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { BooksCard } from '@/features/books/BooksCard';
import { ProjectCard } from '@/features/project/ProjectCard';
import { useApi } from '@/lib/useApi';
import type { Project, ProjectStatus } from '@/lib/types';
import { Text } from '@/ui/Text';
import { colors, family, font, lift, radius } from '@/ui/theme';
import { Logo } from '@/ui/Logo';
import { BigButton, TileBackground, ChipPicker, Empty, ErrorText, Field, Loading, Screen } from '@/ui/components';

// Owner home: money at a glance, then every project.
export default function OwnerHome() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const { data, error, loading } = useApi<Project[]>(showArchived ? '/projects?archived=true' : '/projects');
  const [stage, setStage] = useState<'all' | ProjectStatus>('all');
  const needle = q.trim().toLowerCase();
  const projects = (data ?? []).filter(
    (p) =>
      (stage === 'all' || p.status === stage) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.customer_name.toLowerCase().includes(needle)),
  );
  const stages = ['all', ...new Set((data ?? []).map((p) => p.status))] as ('all' | ProjectStatus)[];

  return (
    <Screen>
      <View style={[{ borderRadius: radius.card, backgroundColor: colors.tile, overflow: 'hidden', alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 16 }, lift]}>
        <TileBackground />
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
          <Logo size={78} />
        </View>
        <Text style={{ fontFamily: family.heavy, fontSize: 26, color: colors.tileText }}>Sai Constructions</Text>
      </View>
      <BooksCard />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <Text style={{ fontSize: font.title + 2, fontWeight: '700' }}>{showArchived ? t('remove.archivedList') : t('owner.projects')}</Text>
        {!showArchived && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/owner/projects/new')}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 14, height: 38 }, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="add" size={18} color={colors.brandText} />
            <Text style={{ color: colors.brandText, fontWeight: '600' }}>{t('home.new')}</Text>
          </Pressable>
        )}
      </View>
      {stages.length > 2 && <ChipPicker options={stages} value={stage} onChange={setStage} labelOf={(s) => (s === 'all' ? t('home.allSites') : t(`status.${s}`))} scroll />}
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
