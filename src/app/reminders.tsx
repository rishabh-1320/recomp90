import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getFlag, setFlag, setKv } from '@/data/repo';
import { applyReminders, DEFAULT_REMINDERS, loadReminders, type Reminder } from '@/integrations/reminders';
import { Btn, Card, ListRow, Loading, PageHeader, Screen, Sep, Sheet, Stepper, T, Title, Toggle } from '@/ui/kit';
import { clock } from '@/ui/format';
import { C } from '@/ui/theme';

const time = (r: Reminder) => clock(r.hour * 60 + r.minute, r.hour >= 21);

/** Day-clock reminders: one master switch, each alert on or off, tap to change the time. */
export default function Reminders() {
  const db = useSQLiteContext();
  const [list, setList] = useState<Reminder[] | null>(null);
  const [on, setOn] = useState(false);
  const [edit, setEdit] = useState<Reminder | null>(null);

  const load = useCallback(async () => {
    setList(await loadReminders(db));
    setOn(!!(await getFlag(db, 'remindersOn')));
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  if (!list) return <Loading />;

  const save = async (next: Reminder[], master = on) => {
    setList(next);
    await setKv(db, 'reminders', next);
    if (!master) return;
    const res = await applyReminders(next);
    if (!res.ok && res.reason) Alert.alert('Reminders', res.reason);
  };
  const setMaster = async (v: boolean) => {
    const res = await applyReminders(v ? list : list.map((r) => ({ ...r, enabled: false })));
    if (v && !res.ok) {
      if (res.reason) Alert.alert('Reminders', res.reason);
      return;
    }
    await setFlag(db, 'remindersOn', v ? '1' : null);
    setOn(v);
  };
  const patch = (id: string, p: Partial<Reminder>) => save(list.map((r) => (r.id === id ? { ...r, ...p } : r)));

  return (
    <Screen header={<PageHeader />}>
      <Title title="Reminders" sub="Nudges from your day clock. Tap one to change its time." />
      <Card pad={false}>
        <ListRow title="Reminders" sub={on ? `${list.filter((r) => r.enabled).length} on` : 'All off'} trail={<Toggle on={on} onChange={setMaster} />} />
      </Card>
      <Card pad={false} style={{ opacity: on ? 1 : 0.55 }}>
        {list.map((r, i) => (
          <View key={r.id}>
            {i ? <Sep /> : null}
            <ListRow title={r.title} sub={r.weekday != null ? `${time(r)} · Mondays` : time(r)} chevron={false} onPress={() => setEdit(r)} trail={<Toggle on={r.enabled} onChange={(v) => patch(r.id, { enabled: v })} />} />
          </View>
        ))}
      </Card>
      <Btn kind="ghost" title="Reset to plan times" onPress={() => save(DEFAULT_REMINDERS)} />
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.title} sub={edit?.body} footer={<Btn title="Done" onPress={() => setEdit(null)} />}>
        {edit ? (
          (() => {
            const r = list.find((x) => x.id === edit.id)!;
            return (
              <View style={{ gap: 10 }}>
                <T k="small" color={C.soft}>{time(r)}</T>
                <Stepper value={r.hour} step={1} onChange={(v) => patch(r.id, { hour: ((Math.round(v) % 24) + 24) % 24 })} unit="h" />
                <Stepper value={r.minute} step={5} onChange={(v) => patch(r.id, { minute: ((Math.round(v) % 60) + 60) % 60 })} unit="min" />
              </View>
            );
          })()
        ) : null}
      </Sheet>
    </Screen>
  );
}
