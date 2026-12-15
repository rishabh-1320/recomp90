import { useState } from 'react';
import { View } from 'react-native';
import type { TrendPoint } from '@/engine';
import { C } from './theme';
import { T, Row } from './kit';
import { dayMonth } from './format';

/** Scale weigh-ins as dots, smoothed trend as a line of small segments. No chart library. */
export function WeightChart({ points, height = 140 }: { points: TrendPoint[]; height?: number }) {
  const [w, setW] = useState(0);
  const pts = points.slice(-90);
  const vals = pts.flatMap((p) => (p.raw != null ? [p.raw, p.trend] : [p.trend]));
  if (pts.length < 2 || !vals.length) return null;
  const max = Math.max(...vals) + 0.3;
  const min = Math.min(...vals) - 0.3;
  const y = (v: number) => height - ((v - min) / (max - min)) * height;
  const x = (i: number) => (pts.length === 1 ? 0 : (i / (pts.length - 1)) * w);
  return (
    <View style={{ gap: 4 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, position: 'relative' }}>
        {w > 0 &&
          pts.map((p, i) => {
            if (i === 0) return null;
            const x1 = x(i - 1), y1 = y(pts[i - 1].trend), x2 = x(i), y2 = y(p.trend);
            const len = Math.hypot(x2 - x1, y2 - y1);
            const angle = Math.atan2(y2 - y1, x2 - x1);
            return (
              <View
                key={`t${i}`}
                style={{ position: 'absolute', left: (x1 + x2) / 2 - len / 2, top: (y1 + y2) / 2 - 1.5, width: len, height: 3, backgroundColor: C.blue, borderRadius: 2, transform: [{ rotate: `${angle}rad` }] }}
              />
            );
          })}
        {w > 0 &&
          pts.map((p, i) =>
            p.raw != null ? <View key={`r${i}`} style={{ position: 'absolute', left: x(i) - 3, top: y(p.raw) - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: C.muted }} /> : null,
          )}
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <T k="muted">{dayMonth(pts[0].date)}</T>
        <T k="muted">
          {min.toFixed(1)}–{max.toFixed(1)} kg
        </T>
        <T k="muted">{dayMonth(pts[pts.length - 1].date)}</T>
      </Row>
      <T k="muted">Dots: scale readings. Line: trend (what the coach uses).</T>
    </View>
  );
}
