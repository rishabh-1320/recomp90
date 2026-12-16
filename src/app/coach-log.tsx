import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEngine } from '@/state/engine';
import { loadCoachLog, undoEntry, type Entry, type LogKind } from '@/state/coachlog';
import { Btn, Card, Loading, PageHeader, Screen, Seg, Sep, T, Title } from '@/ui/kit';
import { shortDate } from '@/ui/format';
import { C, F } from '@/ui/theme';

/** Every coach decision with its reason. Undo returns the old value where it can. */
export default function CoachLog() {
  const db = useSQLiteContext();
  const { output, refresh } = useEngine();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [kind, setKind] = useState<LogKind | 'all'>('all');
  const load = useCallback(async () => setRows(await loadCoachLog(db, 200)), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  if (!rows || !output) return <Loading />;
  const shown = rows.filter((r) => kind === 'all' || r.kind === kind);
  const undo = async (e: Entry) => {
    await undoEntry(db, e, output.reviewKey);
    await refresh();
    await load();
  };

  return (
    <Screen header={<PageHeader />}>
      <Title title="Coach log" sub="Every change shows why. Undo returns the old value." />
      <Seg
        options={[
          { value: 'all', label: 'All' },
          { value: 'train', label: 'Train' },
          { value: 'food', label: 'Food' },
          { value: 'plan', label: 'Plan' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Card pad={false}>
        {shown.length === 0 ? (
          <View style={{ padding: 20 }}>
            <T k="muted">No changes yet. They appear here as the coach adjusts your plan.</T>
          </View>
        ) : null}
        {shown.map((e, i) => (
          <View key={e.id}>
            {i ? <Sep /> : null}
            <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: C.text, fontFamily: F.medium, fontSize: 15 }}>{e.title}</Text>
                <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 13, lineHeight: 18 }}>{`${e.date === output.today ? 'Today' : shortDate(e.date)} · ${e.explanation}`}</Text>
              </View>
              {e.undo ? <Btn small kind="secondary" title="Undo" onPress={() => undo(e)} /> : null}
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
