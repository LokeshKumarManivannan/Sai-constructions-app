import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { formatINR } from '@/lib/money';
import { useApi } from '@/lib/useApi';
import type { Project, Trade } from '@/lib/types';
import { BigNumber, TileBackground, Card, StatusChip, TickBar } from '@/ui/components';
import { Logo } from '@/ui/Logo';
import { projectTone } from '@/ui/status';
import { Text } from '@/ui/Text';
import { colors, font, lift, radius, space } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
export type Section = 'quote' | 'money' | 'extra' | 'progress' | 'expenses' | 'documents' | 'handover' | 'team' | 'milestones' | 'details';

export const SECTIONS: { key: Section; icon: IconName }[] = [
  { key: 'quote', icon: 'document-text-outline' },
  { key: 'money', icon: 'arrow-down-circle-outline' },
  { key: 'expenses', icon: 'arrow-up-circle-outline' },
  { key: 'progress', icon: 'images-outline' },
  { key: 'documents', icon: 'folder-open-outline' },
  { key: 'extra', icon: 'construct-outline' },
  { key: 'milestones', icon: 'calendar-outline' },
  { key: 'team', icon: 'people-outline' },
  { key: 'handover', icon: 'key-outline' },
  { key: 'details', icon: 'settings-outline' },
];

type Row = { trade: Trade; state: 'not_started' | 'ongoing' | 'done' };

/** Project at a glance: site photo, money received of the total, which work is going on, and every section as a tile. */
export function ProjectHome({ project: p, onOpen }: { project: Project; onOpen: (s: Section) => void }) {
  const { t } = useTranslation();
  const board = useApi<Row[]>(`/projects/${p.id}/trades`);
  const share = p.total_due_paise > 0 ? p.received_paise / p.total_due_paise : 0;
  const working = (board.data ?? []).filter((r) => r.state !== 'not_started');

  return (
    <>
      <View style={[{ height: 190, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.tile }, lift]}>
        {p.cover_url ? (
          <Image source={{ uri: p.cover_url }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <>
            <TileBackground />
            <View style={{ position: 'absolute', right: -6, top: 10, opacity: 0.22 }}>
              <Logo size={160} onDark />
            </View>
          </>
        )}
        <View style={{ position: 'absolute', top: space.m, left: space.m, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: radius.pill }}>
          <StatusChip label={t(`status.${p.status}`)} tone={projectTone[p.status]} />
        </View>
      </View>

      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: font.hero, fontWeight: '700' }}>{p.name}</Text>
        <Pressable onPress={() => router.push(`/owner/customers/${p.customer_id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="person-outline" size={15} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: font.small }} numberOfLines={1}>
            {[p.customer_name, p.site_address, p.site_code].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
      </View>

      <Card onPress={() => onOpen('money')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: colors.muted, fontSize: font.small }}>{t('project.receivedOfTotal', { total: formatINR(p.total_due_paise) })}</Text>
          <View style={{ backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: colors.brandText, fontSize: 13, fontWeight: '600' }}>{Math.round(share * 100)}%</Text>
          </View>
        </View>
        <BigNumber value={formatINR(p.received_paise).replace('₹', '').trim()} unit="₹" unitBefore size={44} />
        <TickBar fraction={share} color={colors.brand} />
        <Text style={{ color: colors.muted, fontSize: font.small }}>
          {t('project.stillToCollect', { amount: formatINR(Math.max(0, p.total_due_paise - p.received_paise)) })}
        </Text>
      </Card>

      <Card onPress={() => onOpen('progress')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: font.title - 2, fontWeight: '700' }}>{t('work.title')}</Text>
          <Text style={{ color: colors.brand, fontWeight: '600' }}>{t('project.change')}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(board.data ?? []).map((r) => (
            <View
              key={r.trade}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                height: 34,
                borderRadius: radius.pill,
                backgroundColor: r.state === 'ongoing' ? colors.ink : r.state === 'done' ? colors.goodBg : colors.bg,
              }}
            >
              <Ionicons
                name={r.state === 'done' ? 'checkmark-circle' : r.state === 'ongoing' ? 'construct' : 'ellipse-outline'}
                size={15}
                color={r.state === 'ongoing' ? colors.brandText : r.state === 'done' ? colors.good : colors.muted}
              />
              <Text style={{ fontSize: 14, fontWeight: '500', color: r.state === 'ongoing' ? colors.brandText : r.state === 'done' ? colors.good : colors.muted }}>
                {t(`trade.${r.trade}`)}
              </Text>
            </View>
          ))}
        </View>
        {board.data && working.length === 0 && <Text style={{ color: colors.muted, fontSize: font.small }}>{t('project.nothingStarted')}</Text>}
      </Card>

      <SectionTiles sections={SECTIONS} onOpen={onOpen} />
    </>
  );
}

/** The section tiles (Quote, Money received, …) in two columns. */
export function SectionTiles({ sections, onOpen }: { sections: { key: Section; icon: IconName }[]; onOpen: (s: Section) => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {sections.map((s) => (
        <Pressable
          key={s.key}
          accessibilityRole="button"
          onPress={() => onOpen(s.key)}
          style={({ pressed }) => [
            { width: '48%', flexGrow: 1, backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 10, minHeight: 104 },
            lift,
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={s.icon} size={21} color={colors.ink} />
            </View>
            <Ionicons name="arrow-forward" size={18} color={colors.muted} />
          </View>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: font.body, fontWeight: '600' }} numberOfLines={1}>
              {t(`project.s_${s.key}`)}
            </Text>
            <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>
              {t(`project.d_${s.key}`)}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}
