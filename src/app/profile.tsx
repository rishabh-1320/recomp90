import { useCallback, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import type { Profile, TunableParams } from '@/engine';
import { getParams, getParamsVersion, getProfile, listParamVersions, saveParams, saveProfile, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, ListRow, Loading, PageHeader, Q, Screen, Sep, Sheet, Stepper, T, Tag, Title } from '@/ui/kit';
import { dayMonth, n0 } from '@/ui/format';
import { C, F } from '@/ui/theme';

/** Profile and targets, the engine's tunable settings, and every dated settings change. */
export default function ProfileScreen() {
  const db = useSQLiteContext();
  const { input, output, refresh } = useEngine();
  const [params, setParams] = useState<TunableParams | null>(null);
  const [versions, setVersions] = useState<{ version: number; created_at: string; reason: string }[]>([]);
  const [edit, setEdit] = useState<Profile | null>(null);

  const load = useCallback(async () => {
    setParams(await getParams(db));
    setVersions(await listParamVersions(db));
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  if (!input || !output || !params) return <Loading />;
  const p = input.profile;
  const age = new Date().getFullYear() - p.birthYear;
  const gym = output.week.find((d) => d.slot.kind !== 'run') ?? output.week[0];
  const run = output.week.find((d) => d.slot.kind === 'run');

  const saveEdit = async () => {
    if (!edit) return;
    await saveProfile(db, edit);
    setEdit(null);
    await refresh();
  };
  const updateParams = async (patch: Partial<TunableParams>, reason: string) => {
    setParams(await saveParams(db, { ...params, ...patch }, reason));
    setVersions(await listParamVersions(db));
    await refresh();
  };
  const rollback = async (v: number) => {
    const old = await getParamsVersion(db, v);
    if (old) await updateParams(old, `rollback to v${v}`);
  };
  const restart = () =>
    Alert.alert('Restart program?', 'Week 1 assessment starts again today. Your logs are kept.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restart',
        style: 'destructive',
        onPress: async () => {
          await saveProfile(db, { ...(await getProfile(db)), programStart: today() });
          await refresh();
        },
      },
    ]);

  const rows: [string, string][] = [
    ['Age · height', `${age} · ${p.heightCm}`],
    ['Start weight', `${p.startWeightKg.toFixed(1)} kg`],
    ['Goal pace', `−${(p.lossRatePerWeek * p.startWeightKg).toFixed(1)} / wk`],
    ['Gym days kcal', n0(gym.kcalTarget)],
    ['Run days kcal', run ? n0(run.kcalTarget) : '–'],
    ['Protein', `${gym.proteinTarget} g`],
    ['Fibre', '25–30 g'],
  ];

  return (
    <Screen header={<PageHeader action="Edit" onAction={() => setEdit({ ...p })} />}>
      <Title eyebrow={`Started ${dayMonth(p.programStart)}`} title={p.name || 'Profile'} />
      <Card pad={false}>
        {rows.map(([k, v], i) => (
          <View key={k}>
            {i ? <Sep /> : null}
            <ListRow title={k} right={v} rightColor={C.text} />
          </View>
        ))}
      </Card>
      <T k="small" color={C.muted}>
        Calories follow your weight trend and the 2-week review. Edit the inputs; the coach works out the targets.
      </T>

      <Card title="Coach settings">
        <T k="small" color={C.soft}>Lifting minutes per session</T>
        <Stepper value={params.sessionBudgetMin} step={1} min={20} onChange={(v) => updateParams({ sessionBudgetMin: v }, 'You: session length')} unit="min" />
        <T k="small" color={C.soft}>Reps-left correction</T>
        <Stepper value={params.rirBias} step={0.5} min={-2} onChange={(v) => updateParams({ rirBias: v }, 'You: reps-left correction')} />
        <T k="small" color={C.soft}>Build weeks before a deload</T>
        <Stepper value={params.blockAccumulationWeeks} step={1} min={3} onChange={(v) => updateParams({ blockAccumulationWeeks: Math.min(6, Math.round(v)) }, 'You: block length')} unit="weeks" />
      </Card>

      <Card title="Settings history" pad={false}>
        <View style={{ paddingHorizontal: 20 }}>
          <T k="small" color={C.muted}>
            Every target change, dated. Restore any version.
          </T>
        </View>
        {versions.slice(0, 12).map((v, i) => (
          <View key={v.version}>
            {i ? <Sep /> : null}
            <ListRow
              title={`v${v.version} · ${dayMonth(v.created_at.slice(0, 10))}`}
              sub={v.reason}
              trail={v.version === params.version ? <Tag text="Current" /> : <Btn small kind="ghost" title="Restore" onPress={() => rollback(v.version)} />}
            />
          </View>
        ))}
      </Card>

      <Btn kind="danger" title="Restart program from today" onPress={restart} />

      <Sheet
        visible={!!edit}
        onClose={() => setEdit(null)}
        title="Edit profile"
        footer={<Btn title="Save" onPress={saveEdit} />}>
        {edit ? (
          <>
            <Q>Name</Q>
            <TextInput value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} placeholder="Your name" placeholderTextColor={C.dim} style={{ color: C.text, fontFamily: F.body, fontSize: 16, borderWidth: 1, borderColor: C.controlBorder, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }} />
            <Q>Birth year</Q>
            <Stepper value={edit.birthYear} step={1} onChange={(v) => setEdit({ ...edit, birthYear: Math.round(v) })} />
            <Q>Height</Q>
            <Stepper value={edit.heightCm} step={1} onChange={(v) => setEdit({ ...edit, heightCm: v })} unit="cm" />
            <Q>Start weight</Q>
            <Stepper value={edit.startWeightKg} step={0.5} onChange={(v) => setEdit({ ...edit, startWeightKg: v })} unit="kg" />
            <Q sub="% of body weight per week">Goal pace</Q>
            <Stepper value={Math.round(edit.lossRatePerWeek * 1000) / 10} step={0.1} min={0} onChange={(v) => setEdit({ ...edit, lossRatePerWeek: Math.min(1, v) / 100 })} unit="%" />
            <Q>Protein</Q>
            <Stepper value={edit.proteinTargetG} step={5} onChange={(v) => setEdit({ ...edit, proteinTargetG: v })} unit="g" />
            <Q>Run-day extra carbs</Q>
            <Stepper value={edit.runDayCarbBumpKcal} step={50} min={0} onChange={(v) => setEdit({ ...edit, runDayCarbBumpKcal: v })} unit="kcal" />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
