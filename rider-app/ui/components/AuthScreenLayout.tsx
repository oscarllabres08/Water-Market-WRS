import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { Screen } from './Screen';
import { Text } from './Text';
import { theme } from '../theme';

type AuthScreenLayoutProps = PropsWithChildren<{
  logo: ImageSourcePropType;
  kicker: string;
  brand: string;
  tagline: string;
  highlights: string[];
  title: string;
  subtitle: string;
  footer?: ReactNode;
}>;

/** Branded login/register: gradient hero plus a form sheet that still scrolls above the keyboard. */
export function AuthScreenLayout({
  logo,
  kicker,
  brand,
  tagline,
  highlights,
  title,
  subtitle,
  children,
  footer,
}: AuthScreenLayoutProps) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardOpen(true);
      setKeyboardInset(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardOpen(false);
      setKeyboardInset(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const logoBox = keyboardOpen ? 64 : 104;

  return (
    <Screen style={{ padding: 0, maxWidth: undefined }} backgroundColor={theme.colors.primaryDark}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={{ flex: 1, width: '100%' }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 6 : 0}
      >
        <ScrollView
          style={{ flex: 1, backgroundColor: theme.colors.card }}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <LinearGradient
            colors={theme.gradient.hero}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={{
              paddingHorizontal: 24,
              paddingTop: keyboardOpen ? 12 : 28,
              paddingBottom: keyboardOpen ? 40 : 56,
              overflow: 'hidden',
            }}
          >
            <View pointerEvents="none" style={[decorCircle, { width: 220, height: 220, top: -80, right: -60, backgroundColor: 'rgba(0,183,245,0.30)' }]} />
            <View pointerEvents="none" style={[decorCircle, { width: 140, height: 140, bottom: -50, left: -40, backgroundColor: 'rgba(255,255,255,0.08)' }]} />

            <Animated.View entering={FadeInUp.duration(380)} style={{ alignItems: 'center' }}>
              <View
                style={{
                  width: logoBox,
                  height: logoBox,
                  borderRadius: logoBox / 2,
                  backgroundColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 4,
                  borderColor: 'rgba(255,255,255,0.35)',
                  overflow: 'hidden',
                }}
              >
                <Image
                  source={logo}
                  style={{ width: logoBox * 0.82, height: logoBox * 0.82 }}
                  resizeMode="contain"
                  accessibilityLabel="WaterMarket"
                  accessibilityIgnoresInvertColors
                />
              </View>
              {keyboardOpen ? null : (
                <Text
                  variant="caption"
                  weight="bold"
                  style={{ marginTop: 16, color: '#B8E8FF', letterSpacing: 1.4, textTransform: 'uppercase' }}
                >
                  {kicker}
                </Text>
              )}
              <Text weight="extrabold" style={{ marginTop: keyboardOpen ? 10 : 4, color: '#FFFFFF', fontSize: keyboardOpen ? 20 : 28, lineHeight: keyboardOpen ? 26 : 34 }}>
                {brand}
              </Text>
              {keyboardOpen ? null : (
                <Text style={{ marginTop: 6, color: 'rgba(255,255,255,0.84)', textAlign: 'center', lineHeight: 21, fontSize: 14, maxWidth: 320 }}>
                  {tagline}
                </Text>
              )}
            </Animated.View>

            {keyboardOpen ? null : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 18 }}>
                {highlights.map((item) => (
                  <View
                    key={item}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.2)',
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={13} color="#7FE0FF" />
                    <Text variant="caption" weight="semibold" style={{ color: '#FFFFFF' }}>
                      {item}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </LinearGradient>

          <Animated.View
            entering={FadeInDown.duration(420).delay(80)}
            style={{
              flexGrow: 1,
              marginTop: -28,
              backgroundColor: theme.colors.card,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              paddingHorizontal: 22,
              paddingTop: 26,
              paddingBottom: Math.max(theme.spacing.xl, keyboardInset + 16),
            }}
          >
            <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
              <Text variant="h1">{title}</Text>
              <Text variant="muted" style={{ marginTop: 4, fontSize: 14, lineHeight: 20 }}>
                {subtitle}
              </Text>
              <View style={{ marginTop: 20, gap: 14 }}>{children}</View>
              {footer ? <View style={{ marginTop: 18 }}>{footer}</View> : null}
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const decorCircle = { position: 'absolute' as const, borderRadius: 999 };

/** "Don't have an account? Create one" style link row for auth footers. */
export function AuthFooterLink({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', paddingVertical: 6 }}>
      <Text variant="muted" style={{ fontSize: 14 }}>
        {prompt}{' '}
      </Text>
      <Pressable onPress={onPress} hitSlop={10} accessibilityRole="link">
        <Text weight="bold" style={{ color: theme.colors.primary, fontSize: 14 }}>
          {action}
        </Text>
      </Pressable>
    </View>
  );
}
