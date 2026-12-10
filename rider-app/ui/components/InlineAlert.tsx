import type { ComponentProps, ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../theme';
import { Text } from './Text';

type Tone = 'error' | 'success' | 'info' | 'warning';

const TONES: Record<Tone, { bg: string; ink: string; icon: ComponentProps<typeof Ionicons>['name'] }> = {
  error: { bg: theme.colors.dangerSoft, ink: theme.colors.danger, icon: 'alert-circle' },
  success: { bg: theme.colors.successSoft, ink: theme.colors.successInk, icon: 'checkmark-circle' },
  info: { bg: theme.colors.primarySoft, ink: theme.colors.primaryDark, icon: 'information-circle' },
  warning: { bg: theme.colors.warningSoft, ink: theme.colors.warningInk, icon: 'warning' },
};

export function InlineAlert({
  tone = 'error',
  title,
  message,
  action,
  style,
}: {
  tone?: Tone;
  title?: string;
  message: string;
  action?: ReactNode;
  style?: ViewStyle;
}) {
  const t = TONES[tone];
  return (
    <View
      accessibilityRole="alert"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 10,
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: theme.radius.md,
          backgroundColor: t.bg,
        },
        style,
      ]}
    >
      <Ionicons name={t.icon} size={18} color={t.ink} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <Text variant="label" weight="bold" style={{ color: t.ink }}>
            {title}
          </Text>
        ) : null}
        <Text variant="label" weight={title ? 'regular' : 'semibold'} style={{ color: t.ink, lineHeight: 19 }}>
          {message}
        </Text>
        {action ? <View style={{ marginTop: 6 }}>{action}</View> : null}
      </View>
    </View>
  );
}
