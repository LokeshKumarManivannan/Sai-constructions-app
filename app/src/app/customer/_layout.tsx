import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RoleGate } from '@/auth/RoleGate';
import { headerOptions } from '@/ui/header';
import { HomeLeft } from '@/ui/HomeLeft';

export default function CustomerLayout() {
  const { t } = useTranslation();
  return (
    <RoleGate role="customer">
      <Stack screenOptions={{ ...headerOptions, headerLeft: () => <HomeLeft home="/customer/home" /> }}>
        <Stack.Screen name="home" options={{ title: '', headerLeft: () => null }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="pay" options={{ title: t('payments.logCustomer') }} />
        <Stack.Screen name="quote" options={{ title: t('quote.title') }} />
        <Stack.Screen name="notifications" options={{ title: t('notify.title') }} />
      </Stack>
    </RoleGate>
  );
}
