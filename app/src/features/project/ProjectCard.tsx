import { Image, Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { formatINR } from '@/lib/money';
import type { Project } from '@/lib/types';
import { TileBackground, StatusChip, TickBar } from '@/ui/components';
import { Logo } from '@/ui/Logo';
import { projectTone } from '@/ui/status';
import { Text } from '@/ui/Text';
import { colors, font, lift, radius, space } from '@/ui/theme';

/** A project as a photo card (latest site photo, or brick pattern), with money received of the total. */
export function ProjectCard({ p, href }: { p: Project; href?: Href }) {
  const { t } = useTranslation();
  const share = p.total_due_paise > 0 ? p.received_paise / p.total_due_paise : 0;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href ?? `/owner/projects/${p.id}`)}
      style={({ pressed }) => [{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.tile, height: 230 }, lift, pressed && { opacity: 0.92 }]}
    >
      {p.cover_url ? (
        <Image source={{ uri: p.cover_url }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
      ) : (
        <>
          <TileBackground />
          <View style={{ position: 'absolute', right: -10, top: 6, opacity: 0.22 }}>
            <Logo size={150} onDark />
          </View>
        </>
      )}
      <View style={{ position: 'absolute', top: space.m, left: space.m }}>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: radius.pill }}>
          <StatusChip label={t(`status.${p.status}`)} tone={projectTone[p.status]} />
        </View>
      </View>
      <View
        style={{
          position: 'absolute',
          left: 10,
          right: 10,
          bottom: 10,
          borderRadius: 18,
          padding: space.m,
          gap: 6,
          backgroundColor: 'rgba(90,35,12,0.5)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.16)',
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.s }}>
          <Text style={{ color: colors.brandText, fontSize: font.title, fontWeight: '700', flex: 1 }} numberOfLines={1}>
            {p.name}
          </Text>
          {p.total_due_paise > 0 && <Text style={{ color: colors.brandText, fontSize: font.title, fontWeight: '700' }}>{Math.round(share * 100)}%</Text>}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
          <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 13, flex: 1 }} numberOfLines={1}>
            {[p.customer_name, p.site_address].filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 13 }} numberOfLines={1}>
            {t('home.receivedOf', { got: formatINR(p.received_paise), total: formatINR(p.total_due_paise) })}
          </Text>
        </View>
        <TickBar fraction={share} ticks={40} height={14} color={colors.brandText} track="rgba(255,255,255,0.25)" />
      </View>
    </Pressable>
  );
}
