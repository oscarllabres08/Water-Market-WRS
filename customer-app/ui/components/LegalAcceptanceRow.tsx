import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Text } from './Text';
import { theme } from '../theme';

type Props = {
  checked: boolean;
  onToggle: () => void;
};

export function LegalAcceptanceRow({ checked, onToggle }: Props) {
  const router = useRouter();

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: checked ? 'rgba(0,116,240,0.35)' : theme.colors.border,
        backgroundColor: checked ? theme.colors.primarySoft : theme.colors.surfaceMuted,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 7,
          marginTop: 1,
          borderWidth: checked ? 0 : 1.5,
          borderColor: theme.colors.subtle,
          backgroundColor: checked ? theme.colors.primary : '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
      </View>
      <Text style={{ flex: 1, lineHeight: 20, fontSize: 13, color: theme.colors.text }}>
        I agree to the{' '}
        <Text weight="bold" style={{ color: theme.colors.primary, fontSize: 13 }} onPress={() => router.push('/legal/terms')}>
          Terms & Conditions
        </Text>{' '}
        and{' '}
        <Text weight="bold" style={{ color: theme.colors.primary, fontSize: 13 }} onPress={() => router.push('/legal/privacy')}>
          Privacy Policy
        </Text>
        .
      </Text>
    </Pressable>
  );
}
