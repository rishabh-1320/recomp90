import { useState } from 'react';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { openHealthSettings, syncHealth } from '@/integrations/health';
import { hm, useDevices } from '@/state/devices';
import { Btn, Card, Hero, ListRow, Loading, PageHeader, Screen, Sep, T, Tag, Title } from '@/ui/kit';
import { shortDate } from '@/ui/format';
import { C } from '@/ui/theme';

/** Devices: none / connected / permission off. The app works without any. */
export default function Devices() {
  const { db, engine, s, load } = useDevices();
  const [busy, setBusy] = useState(false);
  if (!s || !engine.input) return <Loading />;
  const input = engine.input;
  const connected = s.hc === 'ready' && s.on && s.granted.length > 0;
  const weightOff = connected && !s.granted.includes('Weight');
  const scale = [...input.checkIns].reverse().find((c) => c.weightSource === 'scale');
  const watchRun = [...input.runs].reverse().find((r) => r.id.startsWith('hc-'));
  const steps = input.checkIns.find((c) => c.date === input.today)?.steps;

  const sync = async () => {
    setBusy(true);
    try {
      const r = await syncHealth(db, 7);
      await engine.refresh();
      await load();
      Alert.alert('Synced', `${r.fields} values filled, ${r.runsImported} run(s) imported.`);
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!connected)
    return (
      <Screen header={<PageHeader action="Add" onAction={() => router.push('/devices/add')} />} footer={<Btn title="Connect a device" onPress={() => router.push('/devices/add')} />}>
        <Title title="Devices" />
        <Hero eyebrow="Nothing connected" sub="The app works without devices. Connect a scale or watch to skip typing." />
        {s.hc !== 'ready' ? (
          <Card accent={C.yellow}>
            <T k="small" color={C.soft}>
              {s.hc === 'unsupported' ? 'Health Connect is on Android phones only.' : s.hc === 'needsUpdate' ? 'Update Health Connect from the Play Store first.' : 'Health Connect is not on this phone. Install it from the Play Store.'}
            </T>
          </Card>
        ) : null}
        <Card pad={false}>
          <ListRow icon="scale" title="Smart scale" sub="Weight and body fat" onPress={() => router.push({ pathname: '/devices/add', params: { kind: 'scale' } })} />
          <Sep />
          <ListRow icon="watch" title="Watch or tracker" sub="Runs, heart rate, sleep, steps" onPress={() => router.push({ pathname: '/devices/add', params: { kind: 'watch' } })} />
          <Sep />
          <ListRow icon="phone" title="This phone" sub="Steps only" onPress={() => router.push({ pathname: '/devices/add', params: { kind: 'phone' } })} />
        </Card>
      </Screen>
    );

  return (
    <Screen header={<PageHeader action="Add" onAction={() => router.push('/devices/add')} />}>
      <Title title="Devices" />
      {weightOff ? (
        <Hero tone="warn" eyebrow="Access is off" sub="Health Connect access is off. Weigh-ins won't arrive.">
          <T k="small" color={C.soft}>
            Open Health Connect → App permissions → Recomp90 → allow Weight.
          </T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn grow small title="Open settings" onPress={openHealthSettings} />
            <Btn grow small kind="secondary" title="Enter weight by hand" onPress={() => router.push('/weight')} />
          </View>
        </Hero>
      ) : null}
      <Card pad={false}>
        <ListRow icon="link" title="Health Connect" sub={`${s.granted.length} of ${s.total} permissions`} trail={<Tag text="On" />} onPress={openHealthSettings} />
        <Sep />
        <ListRow
          icon="scale"
          title="Smart scale"
          sub={scale ? `Weight ${scale.weightKg} kg · ${scale.date === input.today ? 'today' : shortDate(scale.date)}${scale.weighTime ? ` ${hm(scale.weighTime)}` : ''}` : 'No reading yet'}
          trail={<Tag text={weightOff ? 'Blocked' : scale ? 'Synced' : 'Waiting'} color={weightOff ? C.red : scale ? C.accent : C.muted} />}
          onPress={() => router.push('/devices/scale')}
        />
        <Sep />
        <ListRow icon="watch" title="Watch" sub={watchRun ? `Runs · last ${shortDate(watchRun.date)}` : 'No runs yet'} trail={<Tag text={watchRun ? 'Synced' : 'Waiting'} color={watchRun ? C.accent : C.muted} />} />
        <Sep />
        <ListRow icon="phone" title="Phone steps" sub={steps != null ? `${steps.toLocaleString('en-IN')} today` : 'No steps yet today'} trail={<Tag text={steps != null ? 'Synced' : 'Waiting'} color={steps != null ? C.accent : C.muted} />} />
      </Card>
      <Btn kind="secondary" title={busy ? 'Syncing…' : 'Sync now'} disabled={busy} onPress={sync} />
      <T k="small" color={C.muted} style={{ textAlign: 'center' }}>
        {`Syncs on open${s.lastSync ? ` · last ${hm(s.lastSync)}` : ''}`}
      </T>
      <Card pad={false}>
        <ListRow title="Data priority" sub="What you type by hand always wins" right="Manual entries win" />
      </Card>
    </Screen>
  );
}
