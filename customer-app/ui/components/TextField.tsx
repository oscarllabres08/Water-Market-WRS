import { useState, type ComponentProps } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { defaultInputPlaceholder } from '../../lib/inputPlaceholder';
import { theme } from '../theme';
import { Text } from './Text';

export function TextField({
  label,
  style,
  inputStyle,
  secureTextEntry,
  passwordToggleable,
  placeholder,
  editable,
  icon,
  error,
  hint,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & {
  label: string;
  inputStyle?: TextInputProps['style'];
  /** Eye icon toggles masking (use with passwords). */
  passwordToggleable?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  error?: string | null;
  hint?: string;
}) {
  const [obscured, setObscured] = useState(true);
  const [focused, setFocused] = useState(false);
  const resolvedPlaceholder = placeholder ?? defaultInputPlaceholder(label, editable);
  const usePasswordToggle = passwordToggleable || secureTextEntry;
  const isMultiline = !!rest.multiline;
  const readOnly = editable === false;

  const borderColor = error ? theme.colors.danger : focused ? theme.colors.primary : theme.colors.border;
  const iconColor = error ? theme.colors.danger : focused ? theme.colors.primary : theme.colors.subtle;

  return (
    <View style={[{ gap: 6 }, style as any]}>
      <Text variant="label" style={{ color: theme.colors.text }}>
        {label}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: isMultiline ? 'flex-start' : 'center',
          minHeight: 50,
          borderRadius: theme.radius.md,
          borderWidth: focused || error ? 1.5 : 1,
          borderColor,
          backgroundColor: readOnly ? theme.colors.surfaceMuted : focused ? '#FFFFFF' : theme.colors.inputBg,
          paddingLeft: icon ? 12 : 0,
        }}
      >
        {icon ? (
          <Ionicons name={icon} size={18} color={iconColor} style={isMultiline ? { marginTop: 15 } : undefined} />
        ) : null}
        <TextInput
          {...rest}
          editable={editable}
          placeholder={resolvedPlaceholder}
          placeholderTextColor={theme.colors.subtle}
          secureTextEntry={usePasswordToggle ? obscured : secureTextEntry}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              flex: 1,
              minHeight: 48,
              paddingVertical: 12,
              paddingHorizontal: icon ? 10 : 14,
              color: readOnly ? theme.colors.muted : theme.colors.text,
              fontFamily: theme.font.regular,
              fontSize: 15,
              borderWidth: 0,
              ...(isMultiline ? { textAlignVertical: 'top' as const } : {}),
              // Avoid ugly default focus outline on web (square corners).
              outlineStyle: 'none',
            } as any,
            inputStyle as any,
          ]}
        />
        {usePasswordToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={obscured ? 'Show password' : 'Hide password'}
            hitSlop={10}
            onPress={() => setObscured((o) => !o)}
            style={{ paddingHorizontal: 12, paddingVertical: 10 }}
          >
            <Ionicons name={obscured ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="alert-circle" size={14} color={theme.colors.danger} />
          <Text variant="caption" style={{ color: theme.colors.danger, flex: 1 }}>
            {error}
          </Text>
        </View>
      ) : hint ? (
        <Text variant="caption">{hint}</Text>
      ) : null}
    </View>
  );
}
