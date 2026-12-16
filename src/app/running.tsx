import { Text, View } from 'react-native';
import { useEngine } from '@/state/engine';
import { dateTicks, easyPaceSeries, longRunsByWeek } from '@/state/stats';
import { Card, Loading, Num, PageHeader, Screen, T, Title } from '@/ui/kit';
import { Bars, LineChart } from '@/ui/charts';
import { dayMonth, pace } from '@/ui/format';
import { C, F } from '@/ui/theme';

/** Running: easy pace over time (faster at the same effort) and weekly long-run distance. */
export default function RunningProgress() {
  const { input } = useEngine();
  if (!input) return <Loading />;
  const s = easyPaceSeries(input);
  const long = longRunsByWeek(input, 6);
  const diff = s.length > 1 ? Math.round((s[0].pace - s.at(-1)!.pace) * 60) : null;
  const hiLong = long.length - 1;

  return (
    <Screen header={<PageHeader />}>
      <Title eyebrow="Getting fitter at the same effort" title="Running" />
      <Card title="Easy pace">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Num value={s.length ? pace(s.at(-1)!.pace) : '–'} unit="per km" size={34} />
          {diff != null ? (
            <Text style={{ color: diff >= 0 ? C.accent : C.yellow, fontFamily: F.semi, fontSize: 14 }}>
              {Math.abs(diff)} s {diff >= 0 ? 'faster' : 'slower'} <Text style={{ color: C.muted, fontFamily: F.body }}>than Day 1</Text>
            </Text>
          ) : null}
        </View>
        {s.length >= 2 ? <LineChart points={s.map((p) => p.pace)} labels={dateTicks(s.map((p) => p.date), 4, dayMonth)} color={C.blue} invert /> : <T k="muted">Two easy runs draw the line.</T>}
        <T k="small" color={C.muted}>
          Line going up = faster at an easy effort.
        </T>
      </Card>
      <Card title="Long run distance (km)">
        <Bars values={long.map((l) => l.km)} labels={long.map((l) => l.label)} hi={hiLong} color={C.blue} valueLabels={long.map((l) => (l.km ? l.km.toFixed(1) : ''))} />
      </Card>
    </Screen>
  );
}
