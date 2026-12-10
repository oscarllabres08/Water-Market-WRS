import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { LEGAL_LAST_UPDATED, LEGAL_WELCOME_SUMMARY } from '../../lib/legalContent';
import { setLegalOnboardingAccepted } from '../../lib/legalOnboarding';
import { Screen } from '../../ui/components/Screen';
import { Card } from '../../ui/components/Card';
import { Text } from '../../ui/components/Text';
import { Button } from '../../ui/components/Button';
import { InlineAlert } from '../../ui/components/InlineAlert';
import { LegalAcceptanceRow } from '../../ui/components/LegalAcceptanceRow';
import { theme } from '../../ui/theme';

const authLogo = require('../../assets/logo.png');

export default function LegalWelcomeScreen() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function continueToLogin() {
    setError(null);
    if (!accepted) {
      setError('Please agree to the Terms & Conditions and Privacy Policy to continue.');
      return;
    }
    setBusy(true);
    try {
      await setLegalOnboardingAccepted();
      router.replace('/(auth)/sign-in');
    } catch {
      setError('Could not save your preference. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        style={{ flex: 1 }}
        bounces={false}
        alwaysBounceVertical={false}
        overScrollMode="never"
        contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: theme.spacing.xl, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(380)} style={{ alignItems: 'center', paddingTop: 12 }}>
          <View
            style={{
              width: 132,
              height: 132,
              borderRadius: 66,
              backgroundColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              ...theme.shadow.card,
            }}
          >
            <Image
              source={authLogo}
              style={{ width: 110, height: 110 }}
              resizeMode="contain"
              accessibilityLabel="WaterMarket"
              accessibilityIgnoresInvertColors
            />
          </View>
          <Text variant="display" style={{ textAlign: 'center', marginTop: 18 }}>
            Welcome to WaterMarket
          </Text>
          <Text variant="muted" style={{ marginTop: 6, textAlign: 'center', fontSize: 14, lineHeight: 21, maxWidth: 320 }}>
            Clean water and ice, delivered. Before you start, here's how we handle your information.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(420).delay(80)}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <LinearGradient
              colors={[theme.colors.primarySoft, 'rgba(0,183,245,0.04)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: theme.spacing.md }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="shield-checkmark" size={20} color={theme.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="h2">Your privacy matters</Text>
                <Text variant="caption" style={{ marginTop: 1 }}>
                  Last updated: {LEGAL_LAST_UPDATED}
                </Text>
              </View>
            </LinearGradient>

            <View style={{ padding: theme.spacing.md, gap: 12 }}>
              {LEGAL_WELCOME_SUMMARY.map((line) => (
                <View key={line} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                  <Ionicons name="checkmark-circle" size={18} color={theme.colors.success} style={{ marginTop: 1 }} />
                  <Text style={{ flex: 1, lineHeight: 20, fontSize: 14, color: theme.colors.muted }}>{line}</Text>
                </View>
              ))}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  title="Read Terms"
                  leadingIcon={<Ionicons name="document-text-outline" size={16} color={theme.colors.primary} />}
                  onPress={() => router.push('/legal/terms')}
                  style={{ flex: 1, minWidth: 130 }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  title="Read Privacy"
                  leadingIcon={<Ionicons name="lock-closed-outline" size={16} color={theme.colors.primary} />}
                  onPress={() => router.push('/legal/privacy')}
                  style={{ flex: 1, minWidth: 130 }}
                />
              </View>
            </View>
          </Card>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(420).delay(160)} style={{ gap: 12 }}>
          <LegalAcceptanceRow checked={accepted} onToggle={() => setAccepted((v) => !v)} />
          {error ? <InlineAlert message={error} /> : null}
          <Button
            size="lg"
            title="Get started"
            loading={busy}
            disabled={!accepted}
            trailingIcon={<Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
            onPress={() => void continueToLogin()}
          />
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}
