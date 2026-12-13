import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { theme } from '../theme';
import { Button } from './Button';
import { Text } from './Text';
import { TextField } from './TextField';

export function CancelOrderModal({
  visible,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (visible) setReason('');
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }}>
      <Pressable
        onPress={() => { if (!busy) onClose(); }}
        style={{ flex: 1, backgroundColor: 'rgba(11,27,58,0.55)', justifyContent: 'center', padding: theme.spacing.md }}
      >
        <Pressable
          onPress={() => {}}
          style={{
            width: '100%',
            maxWidth: 420,
            alignSelf: 'center',
            borderRadius: 18,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: theme.colors.border,
            padding: 16,
            gap: 12,
          }}
        >
          <Text weight="extrabold" style={{ fontSize: 18 }}>
            Cancel this order?
          </Text>
          <Text variant="muted" style={{ lineHeight: 20 }}>
            You can add a reason. The store will see it. This cannot be undone.
          </Text>
          <TextField
            label="Reason (optional)"
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. Ordered the wrong item"
            multiline
            numberOfLines={3}
            editable={!busy}
            inputStyle={{ minHeight: 80, textAlignVertical: 'top' }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button variant="ghost" title="Keep order" onPress={onClose} disabled={busy} />
            </View>
            <View style={{ flex: 1 }}>
              <Button variant="danger" title="Cancel order" loading={busy} onPress={() => onConfirm(reason.trim())} disabled={busy} />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
