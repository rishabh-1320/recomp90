import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { connectHealth, openHealthSettings } from '@/integrations/health';
import { useDevices } from '@/state/devices';
import { Btn, Card, Loading, PageHeader, Screen, Seg, T, Title } from '@/ui/kit';
import { C, F } from '@/ui/theme';

type Kind = 'scale' | 'watch' | 'phone';

const STEPS: Record<Kind, { title: string; sub: string }[]> = {
  scale: [
    { title: 'Pair scale in its own app', sub: 'e.g. HealthifyMe' },
    { title: 'Turn on Health Connect there', sub: 'Share weight and body fat' },
    { title: 'Allow Recomp90 to read', sub: 'Weight, body fat, water' },
  ],
  watch: [
    { title: 'Pair watch in its own app', sub: 'e.g. Garmin Connect, Zepp' },
    { title: 'Turn on Health Connect there', sub: 'Share exercise, heart rate, sleep' },
    { title: 'Allow Recomp90 to read', sub: 'Runs, distance, sleep, resting heart rate' },
  ],
  phone: [
    { title: 'Open Health Connect', sub: 'Built into Android 14+' },
    { title: 'Allow Recomp90 to read', sub: 'Steps' },
  ],
};
const NOTE: Record<Kind, string> = {
  scale: 'Scale → its app → Health Connect → Recomp90. No direct Bluetooth.',
  watch: 'Watch → its app → Health Connect → Recomp90. Runs arrive after the watch syncs.',
  phone: 'Your phone counts steps on its own. No extra app needed.',
};

/** Connect a device: the 2–3 steps through Health Connect, then ask for read access. */
export default function AddDevice() {
  const p = useLocalSearchParams<{ kind?: Kind }>();
  const [kind, setKind] = useState<Kind>(p.kind ?? 'scale');
  const { db, engine, s, load } = useDevices();
  if (!s) return <Loading />;

  const connect = async () => {
    if (s.hc !== 'ready') {
      Alert.alert('Health Connect', s.hc === 'unsupported' ? 'Health Connect is on Android phones only.' : 'Install or update Health Connect from the Play Store first.');
      return;
    }
    try {
      const n = await connectHealth(db);
      await load();
      await engine.refresh();
      if (!n) Alert.alert('No access granted', 'Allow at least weight for the coach to use your scale.');
      else router.replace('/devices');
    } catch (e) {
      Alert.alert('Could not connect', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen header={<PageHeader over="Devices" />} footer={<Btn title="Allow access" onPress={connect} />}>
      <Title title={kind === 'scale' ? 'Connect a smart scale' : kind === 'watch' ? 'Connect a watch' : 'Use this phone'} />
      <Seg
        options={[
          { value: 'scale', label: 'Scale' },
          { value: 'watch', label: 'Watch' },
          { value: 'phone', label: 'Phone' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Card>
        {STEPS[kind].map((st, i) => (
          <View key={st.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 4 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(94,234,212,0.14)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.accent, fontFamily: F.head, fontSize: 14 }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontFamily: F.medium, fontSize: 15 }}>{st.title}</Text>
              <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 13 }}>{st.sub}</Text>
            </View>
          </View>
        ))}
      </Card>
      <T k="small" color={C.muted}>
        {NOTE[kind]}
      </T>
      <Btn kind="secondary" title="Open Health Connect" onPress={openHealthSettings} />
    </Screen>
  );
}
