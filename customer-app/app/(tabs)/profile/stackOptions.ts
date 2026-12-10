import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { theme } from '../../../ui/theme';

export function profileSubpageScreenOptions(title: string): NativeStackNavigationOptions {
  return {
    headerShown: true,
    title,
    headerStyle: { backgroundColor: theme.colors.bg },
    headerTintColor: theme.colors.primaryDark,
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
    headerTitleStyle: {
      fontFamily: theme.font.extrabold,
      fontSize: 18,
      color: theme.colors.navyDeep,
    },
    contentStyle: { backgroundColor: theme.colors.bg },
  };
}
