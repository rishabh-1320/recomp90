import { View } from 'react-native';
import { openHealthSettings } from '@/integrations/health';
import { hm, useDevices } from '@/state/devices';
import { Btn, Card, Hero, ListRow, Loading, Num, PageHeader, Screen, Sep, T, Title } from '@/ui/kit';
import { shortDate } from '@/ui/format';
import { C } from '@/ui/theme';

/** Smart scale detail: last reading and which of its numbers the coach uses. */
export default function ScaleDetail() {
  const { engine, s } = useDevices();
  if (!s || !engine.input) return <Loading />;
  const input = engine.input;
  const r = [...input.checkIns].reverse().find((c) => c.weightSource === 'scale');
  const m = [...input.measurements].reverse().find((x) => x.bodyFatPct != null || x.hydrationPct != null);
  const metrics = [
    { title: 'Weight', sub: 'Drives the trend', right: r ? `${r.weightKg} kg` : '–' },
    { title: 'Body fat %', sub: 'Trend only', right: m?.bodyFatPct != null ? `${m.bodyFatPct}%` : '–' },
    { title: 'Body water', sub: 'Flags water shifts', right: m?.hydrationPct != null ? `${m.hydrationPct}%` : '–' },
    { title: 'Muscle mass', sub: 'Noisy · hidden', right: 'Hidden' },
  ];

  return (
    <Screen header={<PageHeader over={s.lastSync ? `Synced ${hm(s.lastSync)}` : 'Not synced yet'} />}>
      <Title title="Smart scale" />
      <Hero eyebrow="Last reading">
        <Num value={r?.weightKg != null ? r.weightKg.toFixed(1) : '–'} unit="kg" size={36} />
        <T k="small" color={C.soft}>
          {r ? `${r.date === input.today ? 'Today' : shortDate(r.date)}${r.weighTime ? ` ${hm(r.weighTime)}` : ''} · first reading of the day` : 'Weigh in once the scale app shares to Health Connect.'}
        </T>
      </Hero>
      <Card title="Use these readings" pad={false}>
        {metrics.map((x, i) => (
          <View key={x.title}>
            {i ? <Sep /> : null}
            <ListRow title={x.title} sub={x.sub} right={x.right} rightColor={x.right === 'Hidden' ? C.muted : C.text} />
          </View>
        ))}
      </Card>
      <Card title="Not syncing?">
        <T k="small" color={C.muted}>
          In the scale app, turn on Health Connect sharing for weight. Then open Health Connect and allow Recomp90 to read Weight. Manual entries always win.
        </T>
        <Btn small kind="secondary" title="Troubleshoot" onPress={openHealthSettings} />
      </Card>
    </Screen>
  );
}
