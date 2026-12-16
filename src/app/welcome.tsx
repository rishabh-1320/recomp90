import { Text, View, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { Btn, Screen } from '@/ui/kit';
import { C, F, G } from '@/ui/theme';

/** First open: brand screen. Get started or restore a backup. */
export default function WelcomeScreen() {
  return (
    <Screen
      scroll={false}
      footer={
        <View style={{ gap: 10 }}>
          <Btn title="Get started" onPress={() => router.push('/setup')} />
          <Btn kind="ghost" title="I have a backup" onPress={() => router.push({ pathname: '/restore', params: { fresh: '1' } })} />
        </View>
      }>
      <View style={{ flex: 1, justifyContent: 'center', gap: 18, paddingHorizontal: 8 }}>
        <View style={[{ width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, { experimental_backgroundImage: G.hero } as ViewStyle]}>
          <Text style={{ color: C.text, fontFamily: F.head, fontSize: 26 }}>90</Text>
        </View>
        <Text style={{ color: C.tealLight, fontFamily: F.semi, fontSize: 13, letterSpacing: 2 }}>RECOMP90</Text>
        <Text style={{ color: C.text, fontFamily: F.head, fontSize: 44, lineHeight: 50, letterSpacing: -1.5 }}>Leaner, stronger, fitter.</Text>
        <Text style={{ color: C.soft, fontFamily: F.body, fontSize: 16, lineHeight: 24 }}>Training, food and recovery in one plan that adapts to you every week.</Text>
        <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 13, lineHeight: 19 }}>No account. Everything stays on this phone.</Text>
      </View>
    </Screen>
  );
}
