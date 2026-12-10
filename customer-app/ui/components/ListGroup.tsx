import { Children, Fragment, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../theme';
import { Text } from './Text';

type IonIconName = ComponentProps<typeof Ionicons>['name'];

/** White rounded container that draws inset dividers between its rows. */
export function ListGroup({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.card,
          borderRadius: theme.radius.xl,
          borderWidth: 1,
          borderColor: theme.colors.border,
          overflow: 'hidden',
          ...theme.shadow.card,
        },
        style,
      ]}
    >
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={{ height: 1, backgroundColor: theme.colors.border, marginLeft: 66 }} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export function ListRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  tint = theme.colors.primary,
  tintBg = theme.colors.primarySoft,
  destructive,
  right,
  showChevron = true,
}: {
  icon: IonIconName;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  tint?: string;
  tintBg?: string;
  destructive?: boolean;
  right?: ReactNode;
  showChevron?: boolean;
}) {
  const ink = destructive ? theme.colors.danger : tint;
  const inkBg = destructive ? theme.colors.dangerSoft : tintBg;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      android_ripple={{ color: 'rgba(11,58,150,0.06)' }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 13,
        paddingHorizontal: 14,
        backgroundColor: pressed ? theme.colors.surfaceMuted : 'transparent',
      })}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          backgroundColor: inkBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={19} color={ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="semibold" style={{ color: destructive ? theme.colors.danger : theme.colors.text }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" style={{ color: theme.colors.muted, marginTop: 1 }} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="label" weight="regular" style={{ color: theme.colors.muted }} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right}
      {onPress && showChevron && !destructive ? (
        <Ionicons name="chevron-forward" size={18} color={theme.colors.subtle} />
      ) : null}
    </Pressable>
  );
}
