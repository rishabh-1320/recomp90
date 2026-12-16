import { Pressable, Text, View } from 'react-native';
import Tabs, { type BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Icon, type IconName } from '@/ui/icons';
import { C, F } from '@/ui/theme';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Today', icon: 'today' },
  { name: 'week', label: 'Train', icon: 'train' },
  { name: 'food', label: 'Food', icon: 'food' },
  { name: 'progress', label: 'Progress', icon: 'progress' },
  { name: 'settings', label: 'Coach', icon: 'coach' },
];

/** Floating glass tab bar: 5 tabs, icon and label, the current one on a Bone pill. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(insets.bottom, 12) + 4 }}>
      <View
        style={{
          height: 68,
          borderRadius: 34,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-around',
          paddingHorizontal: 6,
          backgroundColor: 'rgba(16,22,26,0.94)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.1)',
          boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
        }}>
        {state.routes.map((r, i) => {
          const t = TABS.find((x) => x.name === r.name);
          if (!t) return null;
          const on = state.index === i;
          return (
            <Pressable
              key={r.key}
              accessibilityRole="tab"
              accessibilityLabel={t.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                if (!on) navigateToTab(r.key);
              }}
              style={{ height: 52, minWidth: 60, paddingHorizontal: 10, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? C.primary : 'transparent' }}>
              <Icon name={t.icon} size={21} color={on ? C.primaryText : C.muted} />
              <Text style={{ fontSize: 11, fontFamily: F.semi, color: on ? C.primaryText : C.muted }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
