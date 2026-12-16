import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getFlag } from '@/data/repo';
import { grantedTypes, healthStatus, HC_PERMISSIONS, type HcStatus } from '@/integrations/health';
import { useEngine } from './engine';

export interface DeviceState {
  hc: HcStatus;
  on: boolean;
  granted: string[];
  total: number;
  lastSync: string | null;
}

/** Health Connect status, granted permissions and last sync, refreshed on focus. */
export function useDevices() {
  const db = useSQLiteContext();
  const engine = useEngine();
  const [s, setS] = useState<DeviceState | null>(null);
  const load = useCallback(async () => {
    const hc = await healthStatus();
    setS({ hc, on: !!(await getFlag(db, 'healthConnect')), granted: hc === 'ready' ? await grantedTypes() : [], total: HC_PERMISSIONS.length, lastSync: await getFlag(db, 'healthLastSync') });
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  return { db, engine, s, load };
}

export const hm = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};
