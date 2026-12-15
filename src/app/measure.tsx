import { useCallback, useState } from 'react';
import { Alert, Image, Platform, ScrollView } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import type { Measurement } from '@/engine';
import { allMeasurements, saveMeasurement, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, NumInput, Row, Screen, T } from '@/ui/kit';
import { C, S } from '@/ui/theme';
import { dayMonth } from '@/ui/format';

type NumKey = Exclude<keyof Measurement, 'date' | 'photos'>;

const BODY: { key: NumKey; label: string; unit: string }[] = [
  { key: 'waistCm', label: 'Waist (navel)', unit: 'cm' },
  { key: 'chestCm', label: 'Chest', unit: 'cm' },
  { key: 'armCm', label: 'Arm (flexed)', unit: 'cm' },
  { key: 'thighCm', label: 'Thigh', unit: 'cm' },
  { key: 'hipsCm', label: 'Hips', unit: 'cm' },
  { key: 'bodyFatPct', label: 'Body fat (scale)', unit: '%' },
  { key: 'muscleKg', label: 'Muscle mass (scale)', unit: 'kg' },
];

const BENCH: { key: NumKey; label: string; unit: string; lowerIsBetter?: boolean }[] = [
  { key: 'maxPushups', label: 'Max push-ups', unit: 'reps' },
  { key: 'maxPullups', label: 'Max pull-ups', unit: 'reps' },
  { key: 'pullupAssistKg', label: 'Pull-up assist used', unit: 'kg', lowerIsBetter: true },
  { key: 'fiveKMin', label: '5 km time', unit: 'min', lowerIsBetter: true },
  { key: 'deadHangSec', label: 'Dead hang', unit: 'sec' },
];

const stamp = () => Date.now().toString(36);

const LOWER_BETTER = new Set<NumKey>(['waistCm', 'hipsCm', 'bodyFatPct', 'pullupAssistKg', 'fiveKMin']);

function firstAndLatest(ms: Measurement[], key: NumKey): { first?: number; latest?: number } {
  const xs = ms.filter((m) => m[key] != null);
  return { first: xs[0]?.[key] as number | undefined, latest: xs[xs.length - 1]?.[key] as number | undefined };
}

export default function MeasureScreen() {
  const db = useSQLiteContext();
  const { refresh } = useEngine();
  const [all, setAll] = useState<Measurement[]>([]);
  const date = today();
  const current = all.find((m) => m.date === date) ?? { date };

  const load = useCallback(async () => setAll(await allMeasurements(db)), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const set = async (key: NumKey, v: number) => {
    await saveMeasurement(db, { date, [key]: v });
    await load();
    await refresh();
  };

  const addPhoto = async (camera: boolean) => {
    try {
      const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Permission needed', 'Allow access to add progress photos.');
      const res = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: 3 });
      if (res.canceled) return;
      const photos = [...(current.photos ?? [])];
      if (Platform.OS === 'web') {
        photos.push(...res.assets.map((a) => a.uri));
      } else {
        // Copy into the app's own storage so photos survive gallery clean-ups. They never leave the phone.
        const dir = new Directory(Paths.document, 'photos');
        if (!dir.exists) dir.create({ intermediates: true });
        for (const a of res.assets) {
          const dest = new File(dir, `${date}-${stamp()}.jpg`);
          await new File(a.uri).copy(dest);
          photos.push(dest.uri);
        }
      }
      await saveMeasurement(db, { date, photos });
      await load();
    } catch (e) {
      Alert.alert('Photo failed', e instanceof Error ? e.message : String(e));
    }
  };

  const withPhotos = all.filter((m) => m.photos?.length);
  const firstPhotos = withPhotos[0];
  const lastPhotos = withPhotos.length > 1 ? withPhotos[withPhotos.length - 1] : undefined;

  const row = (f: { key: NumKey; label: string; unit: string }) => (
    <Row key={f.key} style={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <T style={{ flex: 1 }}>{f.label}</T>
      <NumInput value={(current[f.key] as number | undefined) ?? null} onChange={(v) => set(f.key, v)} unit={f.unit} width={72} />
    </Row>
  );

  const compare = [...BODY, ...BENCH]
    .map((f) => ({ f, ...firstAndLatest(all, f.key) }))
    .filter((x) => x.first != null && x.latest != null && all.filter((m) => m[x.f.key] != null).length > 1);

  return (
    <Screen edges={['bottom']}>
      <T k="muted">Weekly: waist on Monday, fasted. Full set + photos every 2 weeks and in test weeks. Same light, same pose.</T>

      <Card>
        <T k="label">Measurements · {dayMonth(date)}</T>
        {BODY.map(row)}
      </Card>

      <Card>
        <T k="label">Benchmarks (Day 1 and test weeks)</T>
        {BENCH.map(row)}
      </Card>

      <Card>
        <T k="label">Progress photos</T>
        <T k="muted">Stored only in this app on your phone. Not in backups.</T>
        <Row>
          <Btn small title="Take photo" onPress={() => addPhoto(true)} />
          <Btn small kind="secondary" title="From gallery" onPress={() => addPhoto(false)} />
        </Row>
        {current.photos?.length ? (
          <ScrollView horizontal contentContainerStyle={{ gap: S.sm }}>
            {current.photos.map((u) => (
              <Image key={u} source={{ uri: u }} style={{ width: 96, height: 128, borderRadius: 8 }} />
            ))}
          </ScrollView>
        ) : null}
      </Card>

      {compare.length || lastPhotos ? (
        <Card accent={C.blue}>
          <T k="h3">Day 1 vs now</T>
          {compare.map(({ f, first, latest }) => {
            const d = Math.round((latest! - first!) * 10) / 10;
            const good = d === 0 ? null : LOWER_BETTER.has(f.key) ? d < 0 : d > 0;
            return (
              <Row key={f.key} style={{ justifyContent: 'space-between' }}>
                <T>{f.label}</T>
                <T color={good == null ? C.muted : good ? C.accent : C.yellow}>
                  {first} → {latest} {f.unit} ({d > 0 ? '+' : ''}
                  {d})
                </T>
              </Row>
            );
          })}
          {firstPhotos && lastPhotos ? (
            <Row>
              <Image source={{ uri: firstPhotos.photos![0] }} style={{ flex: 1, aspectRatio: 0.75, borderRadius: 8 }} />
              <Image source={{ uri: lastPhotos.photos![0] }} style={{ flex: 1, aspectRatio: 0.75, borderRadius: 8 }} />
            </Row>
          ) : null}
          {firstPhotos && lastPhotos ? <T k="muted">{dayMonth(firstPhotos.date)} vs {dayMonth(lastPhotos.date)}</T> : null}
        </Card>
      ) : null}

      <Btn kind="ghost" title="Done" onPress={() => router.back()} />
    </Screen>
  );
}
