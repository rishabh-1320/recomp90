import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getFlag } from '@/data/repo';
import { formatBytes } from '@/data/backupPlan';
import { backupLog, folderBackups, type FolderFile, type LogRow } from '@/integrations/autobackup';
import { Card, ListRow, PageHeader, Screen, Sep, T, Tag, Title } from '@/ui/kit';
import { whenLabel } from '@/ui/format';
import { C } from '@/ui/theme';

const KIND: Record<LogRow['kind'], string> = { auto: 'Auto', manual: 'Back up now', export: 'Shared file', restore: 'Restored', snapshot: 'Copy before restore' };

/** Every backup attempt. Tap a saved backup to restore it. */
export default function BackupLogScreen() {
  const db = useSQLiteContext();
  const [rows, setRows] = useState<LogRow[]>([]);
  const [files, setFiles] = useState<FolderFile[]>([]);
  useFocusEffect(
    useCallback(() => {
      (async () => {
        setRows(await backupLog(db, 40));
        setFiles(folderBackups(await getFlag(db, 'backupDir')));
      })();
    }, [db]),
  );

  return (
    <Screen header={<PageHeader />}>
      <Title title="Backup log" sub="Tap a backup to restore it." />
      <Card pad={false}>
        {rows.length === 0 ? (
          <View style={{ padding: 20 }}>
            <T k="muted">No backups yet.</T>
          </View>
        ) : null}
        {rows.map((r, i) => {
          const file = r.ok && r.target ? files.find((f) => f.name === r.target) : undefined;
          const sub = r.error ?? [KIND[r.kind], r.bytes ? formatBytes(r.bytes) : null, r.rows ? `${r.rows} logs` : null].filter(Boolean).join(' · ');
          return (
            <View key={r.id}>
              {i ? <Sep /> : null}
              <ListRow
                title={whenLabel(r.at)}
                sub={sub}
                chevron={!!file}
                onPress={file ? () => router.push({ pathname: '/restore', params: { uri: file.uri, name: file.name } }) : undefined}
                trail={<Tag text={r.ok ? 'OK' : 'Failed'} color={r.ok ? C.accent : C.red} />}
              />
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}
