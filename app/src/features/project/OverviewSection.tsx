import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { showDate } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { openUrl } from '@/lib/share';
import { PROJECT_STATUSES, type Project, type ProjectStatus } from '@/lib/types';
import { BuildingProgress } from '@/ui/BuildingProgress';
import { SiteCodeCard } from './SiteCodeCard';
import { BigButton, Card, ChipPicker, IconLabel, Muted } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

export function OverviewSection({ project: p, onChanged }: { project: Project; onChanged: () => void }) {
  const { t } = useTranslation();

  async function setStatus(status: ProjectStatus) {
    await api(`/projects/${p.id}`, { method: 'PATCH', body: { status } });
    onChanged();
  }

  return (
    <>

      <Card>
        <IconLabel icon="location">{p.site_address || '—'}</IconLabel>
        {(p.plot_size || p.floors) && <IconLabel icon="business">{[p.plot_size, p.floors].filter(Boolean).join(', ')}</IconLabel>}
        {(p.start_date || p.target_end_date) && (
          <IconLabel icon="calendar">{`${showDate(p.start_date) || '?'} – ${showDate(p.target_end_date) || '?'}`}</IconLabel>
        )}
        {p.google_maps_url && (
          <BigButton label={t('common.openMap')} icon="map" variant="secondary" onPress={() => openUrl(p.google_maps_url!)} />
        )}
        <Muted>{t('owner.status')}</Muted>
        <ChipPicker options={PROJECT_STATUSES} value={p.status} onChange={setStatus} labelOf={(s) => t(`status.${s}`)} />
      </Card>
      <SiteCodeCard project={p} onChanged={onChanged} />
    </>
  );
}
