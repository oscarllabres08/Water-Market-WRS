import type { ComponentProps, ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../theme';
import { Text } from './Text';

export function EmptyState({
  icon,
  title,
  message,
  action,
  style,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  message?: string;
  action?: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 }, style]}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: theme.colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 14,
        }}
      >
        <Ionicons name={icon} size={32} color={theme.colors.primary} />
      </View>
      <Text variant="h2" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {message ? (
        <Text variant="muted" style={{ textAlign: 'center', marginTop: 6, maxWidth: 300 }}>
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 18, alignSelf: 'stretch', alignItems: 'center' }}>{action}</View> : null}
    </View>
  );
}
