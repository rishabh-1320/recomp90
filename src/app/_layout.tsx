import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { Sora_600SemiBold } from '@expo-google-fonts/sora/600SemiBold';
import { Sora_700Bold } from '@expo-google-fonts/sora/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
// Defines the background backup task at module load (required by TaskManager).
import '@/integrations/autobackup';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { migrate } from '@/data/schema';
import { EngineProvider } from '@/state/engine';
import { C, F } from '@/ui/theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Sora_600SemiBold, Sora_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SQLiteProvider databaseName="recomp90.db" onInit={migrate}>
      <EngineProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bg },
            headerTitleStyle: { fontFamily: F.head },
            headerShadowVisible: false,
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
          <Stack.Screen name="connections" options={{ title: 'Reminders & Health' }} />
          <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="backup" options={{ title: 'Backup' }} />
          <Stack.Screen name="backup-log" options={{ title: 'Backup log' }} />
          <Stack.Screen name="restore" options={{ title: 'Restore' }} />
          <Stack.Screen name="food/meal" options={{ title: 'Meal' }} />
          <Stack.Screen name="food/add" options={{ title: 'Add food', presentation: 'modal' }} />
          <Stack.Screen name="food/recipe" options={{ title: 'My recipes' }} />
          <Stack.Screen name="food/out" options={{ title: 'Eating out' }} />
          <Stack.Screen name="food/history" options={{ title: 'Food history' }} />
          <Stack.Screen name="food/day" options={{ title: 'Food' }} />
          <Stack.Screen name="food/missed" options={{ title: 'Fill a missed day', presentation: 'modal' }} />
          <Stack.Screen name="food/plan" options={{ title: 'Why these targets' }} />
          <Stack.Screen name="food/mode" options={{ title: 'Diet mode', presentation: 'modal' }} />
        </Stack>
      </EngineProvider>
    </SQLiteProvider>
  );
}
