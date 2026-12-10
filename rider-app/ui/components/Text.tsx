import type { PropsWithChildren } from 'react';
import { Text as RNText, StyleSheet, type TextProps, type TextStyle } from 'react-native';
import { theme } from '../theme';

type Variant = 'display' | 'h1' | 'title' | 'h2' | 'body' | 'muted' | 'label' | 'caption' | 'chip';
type Weight = 'regular' | 'semibold' | 'bold' | 'extrabold';

const VARIANT_STYLE: Record<Variant, { fontSize: number; lineHeight: number; color: string; letterSpacing?: number }> = {
  display: { fontSize: 30, lineHeight: 36, color: theme.colors.navyDeep, letterSpacing: -0.4 },
  h1: { fontSize: 26, lineHeight: 32, color: theme.colors.navyDeep, letterSpacing: -0.3 },
  title: { fontSize: 22, lineHeight: 28, color: theme.colors.text, letterSpacing: -0.2 },
  h2: { fontSize: 17, lineHeight: 23, color: theme.colors.text, letterSpacing: -0.1 },
  body: { fontSize: 15, lineHeight: 21, color: theme.colors.text },
  muted: { fontSize: 13, lineHeight: 19, color: theme.colors.muted },
  label: { fontSize: 13, lineHeight: 18, color: theme.colors.text },
  caption: { fontSize: 12, lineHeight: 16, color: theme.colors.subtle },
  chip: { fontSize: 12, lineHeight: 16, color: theme.colors.text },
};

function defaultWeight(variant: Variant): Weight {
  if (variant === 'display' || variant === 'h1') return 'extrabold';
  if (variant === 'title' || variant === 'h2' || variant === 'label' || variant === 'chip') return 'semibold';
  return 'regular';
}

export function Text({
  children,
  variant = 'body',
  weight,
  style,
  ...rest
}: PropsWithChildren<TextProps & { variant?: Variant; weight?: Weight }>) {
  const fontFamily = theme.font[weight ?? defaultWeight(variant)];
  const base = VARIANT_STYLE[variant];
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  // A custom fontSize without its own lineHeight would clip against the variant's lineHeight.
  const resolvedBase =
    flat?.fontSize != null && flat.fontSize !== base.fontSize && flat.lineHeight == null
      ? { ...base, lineHeight: undefined }
      : base;
  return (
    <RNText {...rest} style={[resolvedBase, { fontFamily }, style]}>
      {children}
    </RNText>
  );
}
