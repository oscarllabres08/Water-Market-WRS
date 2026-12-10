import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, type PressableProps, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { theme } from '../theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

type Props = PressableProps & {
  variant?: Variant;
  size?: Size;
  title?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  /** Shows a spinner and blocks presses. */
  loading?: boolean;
};

const SIZE: Record<Size, { minHeight: number; paddingHorizontal: number; fontSize: number; radius: number }> = {
  sm: { minHeight: 38, paddingHorizontal: 14, fontSize: 14, radius: 12 },
  md: { minHeight: 50, paddingHorizontal: 18, fontSize: 16, radius: 14 },
  lg: { minHeight: 56, paddingHorizontal: 20, fontSize: 17, radius: 16 },
};

export function Button({
  variant = 'primary',
  size = 'md',
  title,
  leadingIcon,
  trailingIcon,
  loading = false,
  children,
  style,
  disabled,
  ...rest
}: PropsWithChildren<Props>) {
  const scale = useSharedValue(1);
  const blocked = !!disabled || loading;
  const dims = SIZE[size];

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const colors = (() => {
    if (variant === 'danger') {
      return { bg: theme.colors.dangerSoft, border: 'transparent', text: theme.colors.danger };
    }
    if (variant === 'secondary') {
      return { bg: theme.colors.primarySoft, border: 'transparent', text: theme.colors.primary };
    }
    if (variant === 'ghost') {
      return { bg: theme.colors.card, border: theme.colors.border, text: theme.colors.primaryDark };
    }
    return { bg: theme.colors.primary, border: 'transparent', text: theme.colors.onPrimary };
  })();

  const basePressableStyle = {
    minHeight: dims.minHeight,
    borderRadius: dims.radius,
    overflow: 'hidden' as const,
    paddingVertical: 10,
    paddingHorizontal: dims.paddingHorizontal,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: colors.bg,
    borderWidth: variant === 'ghost' ? 1.5 : 0,
    borderColor: colors.border,
    opacity: disabled && !loading ? 0.5 : 1,
  };

  const wrapperStyle = typeof style === 'function' ? undefined : style;
  const pressableStyle = typeof style === 'function' ? style : undefined;

  return (
    <Animated.View
      style={[
        animatedStyle,
        variant === 'primary' && !blocked ? { borderRadius: dims.radius, ...shadowFor(theme.colors.primary) } : null,
        wrapperStyle,
      ]}
    >
      <Pressable
        {...rest}
        disabled={blocked}
        accessibilityRole="button"
        accessibilityState={{ disabled: blocked, busy: loading }}
        android_ripple={
          variant === 'primary'
            ? { color: 'rgba(255,255,255,0.22)', borderless: false }
            : variant === 'danger'
              ? { color: 'rgba(229,72,77,0.16)', borderless: false }
              : { color: 'rgba(11,58,150,0.1)', borderless: false }
        }
        onPressIn={(e) => {
          scale.value = withSpring(0.97, { damping: 14, stiffness: 340 });
          rest.onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.value = withSpring(1, { damping: 12, stiffness: 260 });
          rest.onPressOut?.(e);
        }}
        style={
          pressableStyle
            ? (state) => [basePressableStyle, pressableStyle(state)]
            : [basePressableStyle, typeof style === 'function' ? undefined : style]
        }
      >
        {variant === 'primary' ? (
          <LinearGradient
            colors={theme.gradient.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
            pointerEvents="none"
          />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {loading ? <ActivityIndicator size="small" color={colors.text} /> : leadingIcon}
          {typeof title === 'string' ? (
            <Text
              weight="bold"
              numberOfLines={1}
              style={{
                color: colors.text,
                fontSize: dims.fontSize,
                lineHeight: Platform.OS === 'android' ? dims.fontSize + 4 : dims.fontSize + 2,
                textAlign: 'center',
                ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
              }}
            >
              {title}
            </Text>
          ) : null}
          {children}
          {loading ? null : trailingIcon}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function shadowFor(color: string) {
  return Platform.select({
    android: {},
    default: { shadowColor: color, shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  });
}
