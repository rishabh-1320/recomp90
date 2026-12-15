import { today } from '@/data/repo';
import { FoodDay } from '@/ui/FoodDay';

export default function FoodScreen() {
  return <FoodDay date={today()} />;
}
