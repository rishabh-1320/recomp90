import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { migrate } from '@/data/schema';
import { EngineProvider } from '@/state/engine';
import { C } from '@/ui/theme';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="recomp90.db" onInit={migrate}>
      <EngineProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bg },
            headerTintColor: C.text,
            contentStyle: { backgroundColor: C.bg },
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="workout/[id]" options={{ title: 'Workout' }} />
          <Stack.Screen name="check-in" options={{ title: 'Daily check-in', presentation: 'modal' }} />
          <Stack.Screen name="run-log" options={{ title: 'Log run', presentation: 'modal' }} />
          <Stack.Screen name="reschedule" options={{ title: 'Missed a session?', presentation: 'modal' }} />
          <Stack.Screen name="goals" options={{ title: 'Bi-weekly goals' }} />
          <Stack.Screen name="measure" options={{ title: 'Measurements & benchmarks' }} />
          <Stack.Screen name="connections" options={{ title: 'Reminders, backup & Health' }} />
        </Stack>
      </EngineProvider>
    </SQLiteProvider>
  );
}
