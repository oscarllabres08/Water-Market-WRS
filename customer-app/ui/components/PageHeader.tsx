import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { Text } from './Text';
import { theme } from '../theme';

/** Large in-page title used at the top of tab screens. */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  right,
  style,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12 }, style]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {eyebrow ? (
          <Text variant="caption" weight="bold" style={{ color: theme.colors.primary, letterSpacing: 0.6, textTransform: 'uppercase' }}>
            {eyebrow}
          </Text>
        ) : null}
        <Text variant="h1" numberOfLines={1} style={{ marginTop: eyebrow ? 2 : 0 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="muted" numberOfLines={2} style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** Small uppercase label above a group of cards / rows. */
export function SectionLabel({ children, right, style }: { children: string; right?: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 8, paddingHorizontal: 4 }, style]}>
      <Text variant="caption" weight="bold" style={{ flex: 1, color: theme.colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>
        {children}
      </Text>
      {right}
    </View>
  );
}
