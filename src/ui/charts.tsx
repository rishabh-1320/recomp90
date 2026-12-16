import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { C, F } from './theme';

/** Trend line with soft area fill, light grid, x labels under. Dots are optional raw values. */
export function LineChart({ points, dots, labels, color = C.accent, height = 140, invert }: { points: number[]; dots?: (number | null)[]; labels?: string[]; color?: string; height?: number; invert?: boolean }) {
  const [w, setW] = useState(300);
  const all = [...points, ...((dots ?? []).filter((d) => d != null) as number[])];
  if (points.length < 2 || !all.length) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.03)' }}>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>A line appears after a few entries.</Text>
      </View>
    );
  }
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (hi - lo < 1e-6) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.15;
  lo -= pad;
  hi += pad;
  const n = Math.max(points.length, dots?.length ?? 0);
  const x = (i: number) => 6 + (i / Math.max(1, n - 1)) * (w - 12);
  const y = (v: number) => {
    const t = (v - lo) / (hi - lo);
    return 8 + (invert ? t : 1 - t) * (height - 16);
  };
  const d = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z`;
  return (
    <View style={{ gap: 6 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Svg width={w} height={height}>
        <Defs>
          <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.28} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {[0.25, 0.5, 0.75].map((g) => (
          <Line key={g} x1={0} x2={w} y1={height * g} y2={height * g} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
        ))}
        <Path d={area} fill="url(#fill)" />
        {(dots ?? []).map((v, i) => (v == null ? null : <Circle key={i} cx={x(i)} cy={y(v)} r={2.4} fill="rgba(255,255,255,0.35)" />))}
        <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r={5} fill={color} stroke={C.bg} strokeWidth={2} />
      </Svg>
      {labels?.length ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {labels.map((l, i) => (
            <Text key={`${l}${i}`} style={{ color: C.muted, fontSize: 11, fontFamily: F.body }}>
              {l}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Simple bars with labels under; `hi` index is bright, others dim. */
export function Bars({ values, labels, hi, color = C.accent, height = 110, valueLabels }: { values: number[]; labels: string[]; hi?: number; color?: string; height?: number; valueLabels?: string[] }) {
  const [w, setW] = useState(300);
  const max = Math.max(1, ...values);
  const n = values.length;
  const gap = 10;
  const bw = n ? (w - gap * (n - 1)) / n : 0;
  return (
    <View style={{ gap: 6 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Svg width={w} height={height}>
        {values.map((v, i) => {
          const h = Math.max(4, (v / max) * (height - 4));
          const on = hi == null || hi === i;
          return <Rect key={i} x={i * (bw + gap)} y={height - h} width={bw} height={h} rx={8} fill={color} opacity={on ? 1 : 0.28} />;
        })}
      </Svg>
      <View style={{ flexDirection: 'row', gap }}>
        {labels.map((l, i) => (
          <View key={`${l}${i}`} style={{ width: bw, alignItems: 'center' }}>
            {valueLabels?.[i] ? <Text style={{ color: C.soft, fontSize: 11, fontFamily: F.semi }}>{valueLabels[i]}</Text> : null}
            <Text numberOfLines={1} style={{ color: hi === i ? C.text : C.muted, fontSize: 11, fontFamily: F.body }}>
              {l}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
