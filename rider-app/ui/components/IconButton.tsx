import type { ComponentProps } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../theme';
import { Text } from './Text';

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  badge = 0,
  tone = 'surface',
  size = 44,
  style,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  accessibilityLabel: string;
  badge?: number;
  /** `surface` = white card button, `glass` = translucent for dark/gradient backgrounds. */
  tone?: 'surface' | 'glass';
  size?: number;
  style?: ViewStyle;
}) {
  const glass = tone === 'glass';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: glass ? 'rgba(255,255,255,0.16)' : theme.colors.card,
          borderWidth: 1,
          borderColor: glass ? 'rgba(255,255,255,0.24)' : theme.colors.border,
          opacity: pressed ? 0.75 : 1,
        },
        glass ? null : theme.shadow.card,
        style,
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.48)} color={glass ? '#FFFFFF' : theme.colors.primaryDark} />
      {badge > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -2,
            right: -2,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 4,
            borderRadius: 9,
            backgroundColor: theme.colors.danger,
            borderWidth: 2,
            borderColor: glass ? theme.colors.primaryDark : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text weight="extrabold" style={{ color: '#fff', fontSize: 10, lineHeight: 12 }}>
            {badge > 99 ? '99+' : String(badge)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
