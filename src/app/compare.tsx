import { Image, Share, Text, View } from 'react-native';
import { useEngine } from '@/state/engine';
import { dayNumber, easyPaceSeries, measureSpan, weightSeries } from '@/state/stats';
import { Card, Loading, PageHeader, Screen, Sep, T, Title } from '@/ui/kit';
import { dayMonth, pace } from '@/ui/format';
import { C, F } from '@/ui/theme';

interface Line {
  label: string;
  from: string;
  to: string;
  delta: string;
  good: boolean | null;
}

/** Day 1 vs today: key numbers side by side, first and latest photos, Share. */
export default function Compare() {
  const { input, output } = useEngine();
  if (!input || !output) return <Loading />;
  const p = input.profile;
  const day = dayNumber(input);
  const lines: Line[] = [];
  const ws = weightSeries(input);
  if (ws.length) {
    const now = ws.at(-1)!.avg;
    const d = now - p.startWeightKg;
    lines.push({ label: 'Weight', from: `${p.startWeightKg.toFixed(1)} kg`, to: now.toFixed(1), delta: `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`, good: d <= 0 });
  }
  const waist = measureSpan(input, 'waistCm');
  if (waist && waist.firstDate !== waist.date) {
    const d = waist.last - waist.first;
    lines.push({ label: 'Waist', from: `${waist.first.toFixed(1)} cm`, to: waist.last.toFixed(1), delta: `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`, good: d <= 0 });
  }
  const bench = output.lifts.find((l) => l.exerciseId === 'bb_bench');
  if (bench && bench.points.length > 1) {
    const a = bench.points[0].e1rm;
    const b = bench.points.at(-1)!.e1rm;
    lines.push({ label: 'Bench max', from: `${a.toFixed(0)} kg`, to: b.toFixed(0), delta: `${b >= a ? '+' : '−'}${Math.abs(b - a).toFixed(0)}`, good: b >= a });
  }
  const ps = easyPaceSeries(input);
  if (ps.length > 1) {
    const s = Math.round((ps.at(-1)!.pace - ps[0].pace) * 60);
    lines.push({ label: 'Easy pace', from: pace(ps[0].pace), to: pace(ps.at(-1)!.pace), delta: `${s > 0 ? '+' : '−'}${Math.abs(s)} s`, good: s <= 0 });
  }
  const photos = input.measurements.filter((m) => m.photos?.length);
  const first = photos[0];
  const last = photos.length > 1 ? photos.at(-1) : undefined;

  const share = () =>
    Share.share({
      message: `Recomp90 · Day 1 vs Day ${day}\n` + (lines.length ? lines.map((l) => `${l.label}: ${l.from} → ${l.to} (${l.delta})`).join('\n') : 'Just getting started.'),
    });

  return (
    <Screen header={<PageHeader action="Share" onAction={share} />}>
      <Title eyebrow={`${day} days of work`} title="Day 1 vs today" />
      {first ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[first, last ?? first].map((m, i) => (
            <View key={i} style={{ flex: 1, gap: 6 }}>
              <Image source={{ uri: m.photos![0] }} style={{ width: '100%', aspectRatio: 0.75, borderRadius: 16, backgroundColor: C.cardAlt }} />
              <T k="small" color={C.muted}>{`Day ${dayNumber(input, m.date)} · ${dayMonth(m.date)}`}</T>
            </View>
          ))}
        </View>
      ) : (
        <Card>
          <T k="muted">{`Day 1 · ${dayMonth(p.programStart)}. Add photos in Body log to see them side by side.`}</T>
        </Card>
      )}
      <Card pad={false}>
        {lines.length === 0 ? (
          <View style={{ padding: 20 }}>
            <T k="muted">Numbers appear after a few weigh-ins, workouts and runs.</T>
          </View>
        ) : null}
        {lines.map((l, i) => (
          <View key={l.label}>
            {i ? <Sep /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, gap: 8 }}>
              <Text style={{ flex: 1, color: C.text, fontFamily: F.medium, fontSize: 15 }}>{l.label}</Text>
              <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 14 }}>{l.from} →</Text>
              <Text style={{ color: C.text, fontFamily: F.head, fontSize: 16, minWidth: 48, textAlign: 'right' }}>{l.to}</Text>
              <Text style={{ color: l.good ? C.accent : C.yellow, fontFamily: F.semi, fontSize: 13, minWidth: 48, textAlign: 'right' }}>{l.delta}</Text>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
