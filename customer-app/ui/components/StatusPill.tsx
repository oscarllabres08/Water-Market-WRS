import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { orderStatusMeta } from '../orderStatus';
import { Text } from './Text';

export function StatusPill({ status }: { status: string }) {
  const meta = orderStatusMeta(status);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: meta.bg,
        alignSelf: 'flex-start',
      }}
    >
      <Ionicons name={meta.icon} size={13} color={meta.ink} />
      <Text variant="caption" weight="bold" style={{ color: meta.ink }}>
        {meta.label}
      </Text>
    </View>
  );
}
