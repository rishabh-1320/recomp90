import { useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { setOverrides } from '@/data/repo';
import { router } from 'expo-router';
import { eveningFallback, missedGymOptions, TEMPLATES, type TemplateId } from '@/engine';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Row, Screen, Stepper, T } from '@/ui/kit';
import { C } from '@/ui/theme';
import { dayLabel } from '@/ui/format';

export default function RescheduleScreen() {
  const db = useSQLiteContext();
  const { output, input, refresh } = useEngine();
  const [finish, setFinish] = useState(20);
  const [bed, setBed] = useState(23);
  if (!output || !input) return null;

  const missed = output.week.filter((d) => d.slot.kind === 'gym' && d.status === 'missed');
  const todayGym = output.week.find((d) => d.date === output.today && d.slot.kind === 'gym' && d.status !== 'done');
  const gymDates = output.week.filter((d) => d.slot.kind === 'gym' && (d.status === 'done' || d.status === 'planned')).map((d) => d.date);
  const ev = eveningFallback({ finishHour: finish, bedHour: bed });

  return (
    <Screen edges={['bottom']}>
      {todayGym ? (
        <Card>
          <T k="h3">Missed this morning? Train tonight?</T>
          <T k="label">Finish by (24 h)</T>
          <Stepper value={finish} step={0.5} min={12} onChange={setFinish} unit="h" />
          <T k="label">Bedtime (24 h)</T>
          <Stepper value={bed} step={0.5} min={18} onChange={setBed} unit="h" />
          <T color={ev.allowed ? C.accent : C.red}>{ev.explanation}</T>
        </Card>
      ) : null}

      {missed.length === 0 ? (
        <Card>
          <T k="h3">No missed gym sessions this week</T>
          <T k="muted">Short on time today? Use Express 35 min on the Today screen. Missed a run? Skip it and protect the long run.</T>
        </Card>
      ) : (
        missed.map((d) => {
          const tid = (d.slot as { templateId: TemplateId }).templateId;
          const opts = missedGymOptions({ missedDate: d.date, templateId: tid, layout: input.profile.weekLayout, restDay: input.profile.restDay, gymDates });
          return (
            <Card key={d.date}>
              <T k="h3">
                {TEMPLATES[tid].name} on {dayLabel(d.date)} was missed
              </T>
              {opts.map((o) => (
                <Card key={o.label} style={{ backgroundColor: C.cardAlt }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T k="h3">{o.label}</T>
                    {o.recommended ? <Chip label="Recommended" selected onPress={() => {}} /> : null}
                  </Row>
                  <T k="muted">{o.explanation}</T>
                  <Btn
                    small
                    title={o.id === 'skip' ? 'Skip it' : 'Move it'}
                    onPress={async () => {
                      const orig = { kind: 'gym' as const, templateId: tid };
                      await setOverrides(
                        db,
                        o.id === 'skip'
                          ? { [d.date]: { slot: orig, reason: 'skipped' } }
                          : { [d.date]: { slot: orig, reason: 'movedAway' }, [o.toDate!]: { slot: orig, reason: 'movedHere', note: `Moved from ${dayLabel(d.date)}` } },
                      );
                      await refresh();
                      router.back();
                    }}
                  />
                </Card>
              ))}
              <T k="muted">Never two full-body days in a row, and Monday stays rest.</T>
            </Card>
          );
        })
      )}
      <Btn kind="ghost" title="Close" onPress={() => router.back()} />
    </Screen>
  );
}
