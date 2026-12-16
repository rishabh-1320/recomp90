import { View } from 'react-native';
import { pullupCountdown } from '@/engine';
import { useEngine } from '@/state/engine';
import { assistSeries } from '@/state/stats';
import { Card, Hero, Loading, Meter, Num, PageHeader, Screen, T, Title } from '@/ui/kit';
import { Bars } from '@/ui/charts';
import { C } from '@/ui/theme';

const STEP = 2.5;

/** Pull-up path: machine assistance steps from start to none. */
export default function PullupPath() {
  const { input } = useEngine();
  if (!input) return <Loading />;
  const xs = assistSeries(input);
  const cd = pullupCountdown(input.sessions, input.today);
  const start = Math.max(xs[0]?.kg ?? 30, 10);
  const now = xs.at(-1)?.kg ?? start;
  const steps: number[] = [];
  for (let v = start; v > 0; v -= STEP) steps.push(Math.round(v * 10) / 10);
  steps.push(0);
  const hi = steps.findIndex((v) => v <= now);
  const label = (v: number, i: number) => (v === 0 ? 'None' : i === 0 || v === now || v % 10 === 0 ? `${v}` : '');
  const last = xs.at(-1);
  const need = 3;
  const good = last ? Math.min(need, last.sets8) : 0;
  const next = Math.max(0, now - STEP);

  return (
    <Screen header={<PageHeader />}>
      <Title eyebrow="The machine helps less each step" title="Your first pull-up" />
      <Hero>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <T k="muted">Machine help now</T>
            <Num value={xs.length ? String(now) : '–'} unit="kg" size={34} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T k="muted">About</T>
            <Num value={cd?.weeksLeft != null ? String(cd.weeksLeft) : '–'} unit="weeks to go" size={34} color={C.tealLight} />
          </View>
        </View>
      </Hero>
      <Card>
        <Bars values={steps.map((v) => start - v + STEP)} labels={steps.map(label)} hi={hi} />
        <T k="small" color={C.muted}>
          Each bar is one step. Less help = harder. Bright = where you are.
        </T>
      </Card>
      <Card title="To unlock the next step">
        <Meter label="Sets of 8 reps" value={good} target={need} unit="sets" color={C.accent} fmt={(v) => String(v)} />
        <T k="small" color={C.soft}>
          {!last ? 'Log an assisted pull-up session to start the path.' : good >= need ? `Done. Next session uses ${next} kg help.` : `One more good session and help drops to ${next} kg.`}
        </T>
      </Card>
    </Screen>
  );
}
