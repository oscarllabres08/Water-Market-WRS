import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../theme';
import { Text } from './Text';

type TabDef = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
};

const TABS: TabDef[] = [
  { key: 'index', label: 'Home', icon: 'home-outline', iconActive: 'home' },
  { key: 'order', label: 'Order', icon: 'water-outline', iconActive: 'water' },
  { key: 'rewards', label: 'Vouchers', icon: 'ticket-outline', iconActive: 'ticket' },
  { key: 'profile', label: 'Profile', icon: 'person-outline', iconActive: 'person' },
];

const PILL_W = 60;
const PILL_H = 32;

function TabButton({
  label,
  iconName,
  iconActiveName,
  isFocused,
  onPress,
}: {
  label: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconActiveName: keyof typeof Ionicons.glyphMap;
  isFocused: boolean;
  onPress: () => void;
}) {
  const focus = useSharedValue(isFocused ? 1 : 0);

  useEffect(() => {
    focus.value = withSpring(isFocused ? 1 : 0, { damping: 16, stiffness: 260, mass: 0.6 });
  }, [isFocused, focus]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: focus.value,
    transform: [{ scaleX: interpolate(focus.value, [0, 1], [0.5, 1]) }],
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, gap: 4 }}
    >
      <View style={{ width: PILL_W, height: PILL_H, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              width: PILL_W,
              height: PILL_H,
              borderRadius: PILL_H / 2,
              backgroundColor: theme.colors.primarySoft,
            },
            pillStyle,
          ]}
        />
        <Ionicons
          name={isFocused ? iconActiveName : iconName}
          size={22}
          color={isFocused ? theme.colors.primary : theme.colors.subtle}
        />
      </View>
      <Text
        variant="caption"
        weight={isFocused ? 'bold' : 'semibold'}
        numberOfLines={1}
        style={{
          color: isFocused ? theme.colors.primary : theme.colors.tabInactiveLabel,
          textAlign: 'center',
          width: '100%',
          paddingHorizontal: 2,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function AnimatedTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const focusedOptions = descriptors[state.routes[state.index]?.key]?.options;
  const hidden = (focusedOptions?.tabBarStyle as { display?: string } | undefined)?.display === 'none';
  if (hidden) return null;

  return (
    <View
      style={{
        backgroundColor: theme.colors.tabBar,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: 8 + Math.max(insets.bottom, 0),
        ...theme.shadow.raised,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {state.routes.map((route, index) => {
          const options = descriptors[route.key]?.options;
          const label =
            options?.tabBarLabel?.toString() ??
            (typeof options?.title === 'string' ? options.title : undefined) ??
            route.name;
          const isFocused = state.index === index;
          const def = TABS.find((t) => t.key === route.name);
          if (!def) return null;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name as never);
          };

          return (
            <TabButton
              key={route.key}
              label={label}
              iconName={def.icon}
              iconActiveName={def.iconActive}
              isFocused={isFocused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}
