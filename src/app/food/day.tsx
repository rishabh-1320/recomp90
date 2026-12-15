import { Stack, useLocalSearchParams } from 'expo-router';
import { today } from '@/data/repo';
import { FoodDay } from '@/ui/FoodDay';
import { shortDate } from '@/ui/format';

export default function PastFoodDay() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const d = date ?? today();
  return (
    <>
      <Stack.Screen options={{ title: shortDate(d) }} />
      <FoodDay date={d} />
    </>
  );
}
