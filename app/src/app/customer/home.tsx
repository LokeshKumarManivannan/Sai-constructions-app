import { Pressable, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthContext';
import { setCurrentProject } from '@/features/customer/currentProject';
import { useMyProject } from '@/features/customer/useMyProject';
import { TileBackground, Empty, ErrorText, Loading, Screen, StatusChip } from '@/ui/components';
import { Logo } from '@/ui/Logo';
import { projectTone } from '@/ui/status';
import { Text } from '@/ui/Text';
import { colors, family, font, lift, radius, space } from '@/ui/theme';

/** Customer home: the company up top, then each of their houses. Tapping a house opens it; the logo comes back here. */
export default function CustomerHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { projects, error, loading } = useMyProject();
  const { height } = useWindowDimensions();

  return (
    <Screen>
      <View style={[{ minHeight: Math.max(260, height * 0.42), borderRadius: radius.card, backgroundColor: colors.tile, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: space.m, padding: space.l }, lift]}>
        <TileBackground />
        <View style={{ width: 128, height: 128, borderRadius: 64, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
          <Logo size={104} />
        </View>
        <Text style={{ fontFamily: family.heavy, fontSize: 30, color: colors.tileText, textAlign: 'center' }}>Sai Constructions</Text>
        <Text style={{ color: colors.tileText, opacity: 0.75, fontSize: font.body, textAlign: 'center' }}>{t('chome.welcome', { name: user?.full_name?.split(' ')[0] ?? '' })}</Text>
      </View>

      <Text style={{ fontSize: font.title + 2, fontWeight: '700', marginTop: space.s }}>{projects.length > 1 ? t('chome.yourHouses') : t('chome.yourHouse')}</Text>
      <ErrorText>{error}</ErrorText>
      {loading && <Loading />}
      {!loading && projects.length === 0 && <Empty icon="home-outline">{t('chome.none')}</Empty>}
      {projects.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => {
            setCurrentProject(p.id);
            router.push('/customer');
          }}
          style={({ pressed }) => [{ backgroundColor: colors.card, borderRadius: radius.card, padding: space.m, gap: space.s, flexDirection: 'row', alignItems: 'center' }, lift, pressed && { opacity: 0.85 }]}
        >
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="home" size={24} color={colors.brandDeep} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: font.body + 1, fontWeight: '700' }} numberOfLines={1}>{p.name}</Text>
            {!!p.site_address && <Text style={{ color: colors.muted, fontSize: font.small }} numberOfLines={1}>{p.site_address}</Text>}
            <View style={{ alignSelf: 'flex-start' }}>
              <StatusChip label={t(`status.${p.status}`)} tone={projectTone[p.status]} />
            </View>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.muted} />
        </Pressable>
      ))}
    </Screen>
  );
}
