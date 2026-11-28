import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { FloatingTabBar } from '@/ui/FloatingTabBar';
import { HeaderTitle, headerOptions } from '@/ui/header';
import { colors } from '@/ui/theme';

// Four big tabs, icon + word (UX rule 2).
export default function CustomerTabs() {
  const { t } = useTranslation();
  const icon =
    (name: ComponentProps<typeof Ionicons>['name']) =>
    ({ color }: { color: ColorValue }) => <Ionicons name={name} size={24} color={color as string} />;

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        ...headerOptions,
        headerTitle: () => <HeaderTitle title={t('company')} />,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('customer.money'), tabBarIcon: icon('wallet-outline') }} />
      <Tabs.Screen name="progress" options={{ title: t('customer.progress'), tabBarIcon: icon('images-outline') }} />
      <Tabs.Screen name="documents" options={{ title: t('customer.documents'), tabBarIcon: icon('document-text-outline') }} />
      <Tabs.Screen name="help" options={{ title: t('customer.help'), tabBarIcon: icon('call-outline') }} />
    </Tabs>
  );
}
