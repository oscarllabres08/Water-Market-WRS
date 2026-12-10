import { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../providers/AuthProvider';
import { KeyboardAwareScrollView } from '../../../ui/components/KeyboardAwareScrollView';
import { Screen } from '../../../ui/components/Screen';
import { Card } from '../../../ui/components/Card';
import { Text } from '../../../ui/components/Text';
import { TextField } from '../../../ui/components/TextField';
import { Button } from '../../../ui/components/Button';
import { InlineAlert } from '../../../ui/components/InlineAlert';
import { theme } from '../../../ui/theme';

export default function AccountSettingsScreen() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function changePassword() {
    if (!user?.email) {
      setError('Missing account email.');
      return;
    }
    setError(null);
    setSuccess(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    setSaving(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (verifyError) {
      setError('Current password is incorrect.');
      setSaving(false);
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) {
      setError(updateError.message);
      setSaving(false);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSuccess('Password updated successfully.');
    setSaving(false);
  }

  return (
    <Screen safeAreaEdges={['left', 'right']}>
      <KeyboardAwareScrollView contentContainerStyle={{ paddingBottom: theme.spacing.xl + 120 }}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: theme.spacing.md, backgroundColor: theme.colors.primarySoft }}>
            <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="key-outline" size={20} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h2">Change password</Text>
              <Text variant="muted" style={{ marginTop: 1 }}>
                Keep your rider account secure.
              </Text>
            </View>
          </View>

          <View style={{ padding: theme.spacing.md, gap: 14 }}>
            <TextField
              label="Current password"
              icon="lock-closed-outline"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Enter current password"
              passwordToggleable
            />
            <TextField
              label="New password"
              icon="lock-open-outline"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Enter new password"
              passwordToggleable
              hint={newPassword && newPassword.length < 6 ? `${6 - newPassword.length} more character(s) needed` : undefined}
            />
            <TextField
              label="Confirm password"
              icon="shield-checkmark-outline"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm new password"
              passwordToggleable
              error={confirmPassword && newPassword !== confirmPassword ? 'Passwords do not match yet.' : null}
            />
            {error ? <InlineAlert message={error} /> : null}
            {success ? <InlineAlert tone="success" message={success} /> : null}
            <Button title={saving ? 'Updating…' : 'Update password'} loading={saving} onPress={changePassword} />
          </View>
        </Card>
      </KeyboardAwareScrollView>
    </Screen>
  );
}

