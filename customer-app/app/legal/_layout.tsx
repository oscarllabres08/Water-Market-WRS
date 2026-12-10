import { Stack } from 'expo-router';

import { theme } from '../../ui/theme';

export default function LegalLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: theme.colors.bg },
        headerTintColor: theme.colors.primaryDark,
        headerShadowVisible: false,
        animation: 'slide_from_right',
        animationDuration: 280,
        headerBackButtonDisplayMode: 'minimal',
        headerTitleStyle: {
          fontFamily: theme.font.extrabold,
          fontSize: 18,
          color: theme.colors.navyDeep,
        },
        contentStyle: { backgroundColor: theme.colors.bg },
      }}
    >
      <Stack.Screen name="terms" options={{ title: 'Terms & Conditions' }} />
      <Stack.Screen name="privacy" options={{ title: 'Privacy Policy' }} />
    </Stack>
  );
}
