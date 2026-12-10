import { Pressable, ScrollView, View } from 'react-native';
import { theme } from '../theme';
import { Text } from './Text';

export type ChipTab = { key: string; label: string };

export function ChipTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: ChipTab[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 6 }}>
        {tabs.map((t) => {
          const active = t.key === value;
          return (
            <Pressable
              key={t.key}
              onPress={() => onChange(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => ({
                minHeight: 38,
                paddingVertical: 8,
                paddingHorizontal: 16,
                borderRadius: theme.radius.pill,
                borderWidth: 1,
                borderColor: active ? theme.colors.primary : theme.colors.border,
                backgroundColor: active ? theme.colors.primary : theme.colors.card,
                justifyContent: 'center',
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text variant="label" weight="bold" style={{ color: active ? theme.colors.onPrimary : theme.colors.muted }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
