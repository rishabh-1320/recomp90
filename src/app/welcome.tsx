import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { setFlag } from '@/data/repo';
import { Btn, Screen, T } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function WelcomeScreen() {
  const db = useSQLiteContext();
  return (
    <Screen
      edges={['top', 'bottom']}
      footer={
        <View style={{ gap: S.sm }}>
          <Btn
            title="Get started"
            onPress={async () => {
              await setFlag(db, 'welcomeDone', '1');
              router.replace('/');
            }}
          />
          <Btn kind="ghost" title="I have a backup" onPress={() => router.push({ pathname: '/restore', params: { fresh: '1' } })} />
        </View>
      }>
      <View style={{ marginTop: 80, gap: S.md }}>
        <T k="label" color={C.accent}>Recomp90</T>
        <T k="display" style={{ fontSize: 40, lineHeight: 46 }}>Your coach, on your phone.</T>
        <T k="muted">Gym, runs and food in one plan that adjusts to you. No account. Everything stays on this phone.</T>
        <T k="muted">New phone? Tap I have a backup to bring your data back.</T>
      </View>
    </Screen>
  );
}
