import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';

import { Text } from './Text';
import { colors, lift, radius } from './theme';

/** Floating pill tab bar from the reference designs: the active tab is a dark pill with its label. */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 12), alignItems: 'center' }}>
      <View style={[{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.pill, padding: 6, gap: 4 }, lift, { shadowOpacity: 0.12, elevation: 6 }]}>
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const active = state.index === i;
          const color = active ? colors.brandText : colors.ink;
          const label = typeof options.title === 'string' ? options.title : route.name;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!active && !e.defaultPrevented) navigateToTab(route.key);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 52,
                paddingHorizontal: active ? 18 : 14,
                borderRadius: radius.pill,
                backgroundColor: active ? colors.ink : 'transparent',
              }}
            >
              {options.tabBarIcon?.({ focused: active, color, size: 24 })}
              {active && <Text style={{ color, fontWeight: '600', fontSize: 15 }}>{label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
