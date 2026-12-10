import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { sanitizeAuthPassword } from '../../lib/authInputSecurity';
import {
  customerUsernameEmail,
  sanitizeCustomerUsername,
  usernameTakenMessage,
  validateCompleteName,
  validateCustomerPassword,
  validateCustomerUsername,
} from '../../lib/customerUsername';
import { LEGAL_VERSION } from '../../lib/legalContent';
import { setLegalOnboardingAccepted } from '../../lib/legalOnboarding';
import { supabase } from '../../lib/supabase';
import { AuthFooterLink, AuthScreenLayout } from '../../ui/components/AuthScreenLayout';
import { TextField } from '../../ui/components/TextField';
import { Button } from '../../ui/components/Button';
import { InlineAlert } from '../../ui/components/InlineAlert';
import { LegalAcceptanceRow } from '../../ui/components/LegalAcceptanceRow';

const authLogo = require('../../assets/logo.png');

export default function SignUpScreen() {
  const router = useRouter();
  const [completeName, setCompleteName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      const name = validateCompleteName(completeName);
      if (!name.ok) {
        setError(name.error);
        return;
      }
      const user = validateCustomerUsername(username);
      if (!user.ok) {
        setError(user.error);
        return;
      }
      const pass = validateCustomerPassword(password);
      if (!pass.ok) {
        setError(pass.error);
        return;
      }
      const confirm = validateCustomerPassword(confirmPassword);
      if (!confirm.ok) {
        setError(confirm.error);
        return;
      }
      if (pass.value !== confirm.value) {
        setError('Passwords do not match.');
        return;
      }
      if (!accepted) {
        setError('Please agree to the Terms & Conditions and Privacy Policy to create an account.');
        return;
      }

      const { data: taken, error: takenErr } = await supabase.rpc('customer_username_taken', {
        p_username: user.value,
      });
      if (!takenErr && taken === true) {
        setError('That username is already used. Please choose another.');
        return;
      }

      const acceptedAt = await setLegalOnboardingAccepted();
      const { data, error: err } = await supabase.auth.signUp({
        email: customerUsernameEmail(user.value),
        password: pass.value,
        options: {
          data: {
            display_name: name.value,
            username: user.value,
            terms_accepted_at: acceptedAt,
            privacy_policy_version: LEGAL_VERSION,
          },
        },
      });
      if (err) throw err;

      if (data.user?.id) {
        const withUsername = await supabase
          .from('profiles')
          .update({
            display_name: name.value,
            username: user.value,
          })
          .eq('user_id', data.user.id);
        if (withUsername.error) {
          const missingColumn = /username/i.test(withUsername.error.message) && /column|schema/i.test(withUsername.error.message);
          if (!missingColumn) throw withUsername.error;
          const fallback = await supabase
            .from('profiles')
            .update({ display_name: name.value })
            .eq('user_id', data.user.id);
          if (fallback.error) throw fallback.error;
        }
      }

      router.replace('/(tabs)');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Register failed';
      setError(usernameTakenMessage(msg) ?? msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      logo={authLogo}
      kicker="Water refilling and ice"
      brand="WaterMarket"
      tagline="Create an account with a username. No email needed."
      highlights={['Saved address', 'Order history', 'Live updates']}
      title="Create account"
      subtitle="Enter your name and a username to get started."
      footer={<AuthFooterLink prompt="Already have an account?" action="Log in" onPress={() => router.replace('/(auth)/sign-in')} />}
    >
      <View style={{ gap: 14 }}>
          <TextField
            label="Complete name"
            icon="person-outline"
            value={completeName}
            onChangeText={setCompleteName}
            placeholder="Juan Dela Cruz"
            autoCapitalize="words"
            maxLength={80}
          />
          <TextField
            label="Username"
            icon="at-outline"
            value={username}
            onChangeText={(t) => setUsername(sanitizeCustomerUsername(t))}
            placeholder="juan123"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            hint="3–20 letters, numbers, or underscores. You'll use this to log in."
          />
          <TextField
            label="Password"
            icon="lock-closed-outline"
            value={password}
            onChangeText={(t) => setPassword(sanitizeAuthPassword(t))}
            placeholder="Create a password"
            autoCapitalize="none"
            autoCorrect={false}
            passwordToggleable
            maxLength={128}
          />
          <TextField
            label="Confirm password"
            icon="shield-checkmark-outline"
            value={confirmPassword}
            onChangeText={(t) => setConfirmPassword(sanitizeAuthPassword(t))}
            placeholder="Confirm your password"
            autoCapitalize="none"
            autoCorrect={false}
            passwordToggleable
            maxLength={128}
          />
          <LegalAcceptanceRow checked={accepted} onToggle={() => setAccepted((v) => !v)} />
          {error ? <InlineAlert message={error} /> : null}
          <Button title={loading ? 'Creating account…' : 'Create account'} loading={loading} disabled={!accepted} onPress={submit} />
      </View>
    </AuthScreenLayout>
  );
}