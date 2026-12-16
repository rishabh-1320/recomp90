import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { EXERCISES, PATTERN_NAME, type Exercise } from '@/engine';
import { Card, Chip, ListRow, PageHeader, Screen, Sep, Title } from '@/ui/kit';
import { ExPic, Icon } from '@/ui/icons';
import { C, F } from '@/ui/theme';

const GROUPS: { id: string; label: string; test: (e: Exercise) => boolean }[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'legs', label: 'Legs', test: (e) => e.region === 'lower' },
  { id: 'push', label: 'Push', test: (e) => ['horizontalPush', 'inclinePush', 'verticalPush', 'fly', 'tricepExt', 'lateralRaise'].includes(e.pattern) },
  { id: 'pull', label: 'Pull', test: (e) => ['verticalPull', 'horizontalPull', 'curl'].includes(e.pattern) },
  { id: 'core', label: 'Core', test: (e) => e.region === 'core' },
];

/** Exercise library: every exercise with a picture and how-to. */
export default function Library() {
  const [q, setQ] = useState('');
  const [g, setG] = useState('all');
  const list = Object.values(EXERCISES)
    .filter((e) => GROUPS.find((x) => x.id === g)!.test(e))
    .filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen header={<PageHeader />}>
      <Title title="Exercise library" sub={`${Object.keys(EXERCISES).length} exercises with how-to`} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder }}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search exercises" placeholderTextColor={C.muted} style={{ flex: 1, color: C.text, fontFamily: F.body, fontSize: 15 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {GROUPS.map((x) => (
          <Chip key={x.id} label={x.label} selected={g === x.id} onPress={() => setG(x.id)} />
        ))}
      </View>
      <Card pad={false}>
        {list.map((e, i) => (
          <View key={e.id}>
            {i ? <Sep /> : null}
            <ListRow pic={<ExPic pattern={e.pattern} size={44} />} title={e.name} sub={PATTERN_NAME[e.pattern]} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id } })} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
