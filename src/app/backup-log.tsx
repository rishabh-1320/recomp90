import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getFlag } from '@/data/repo';
import { formatBytes } from '@/data/backupPlan';
import { backupLog, folderBackups, type FolderFile, type LogRow } from '@/integrations/autobackup';
import { Card, Row, Screen, T } from '@/ui/kit';
import { whenLabel } from '@/ui/format';
import { C, S } from '@/ui/theme';

const KIND: Record<LogRow['kind'], string> = { auto: 'Automatic', manual: 'Back up now', export: 'Shared file', restore: 'Restored', snapshot: 'Copy before restore' };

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
    <Screen edges={['bottom']}>
      <T k="muted">Every backup attempt. Tap a saved backup to restore it.</T>
      {rows.length === 0 ? (
        <Card>
          <T k="muted">No backups yet.</T>
        </Card>
      ) : null}
      <Card style={{ gap: 0 }}>
        {rows.map((r, i) => {
          const file = r.ok && r.target ? files.find((f) => f.name === r.target) : undefined;
          return (
            <Pressable
              key={r.id}
              disabled={!file}
              accessibilityRole={file ? 'button' : undefined}
              onPress={() => file && router.push({ pathname: '/restore', params: { uri: file.uri, name: file.name } })}
              style={({ pressed }) => ({ paddingVertical: S.md, borderTopWidth: i ? 1 : 0, borderTopColor: C.border, opacity: pressed ? 0.6 : 1 })}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T>{whenLabel(r.at)}</T>
                  <T k="muted">
                    {KIND[r.kind]}
                    {r.bytes ? ` · ${formatBytes(r.bytes)}` : ''}
                    {r.rows ? ` · ${r.rows} records` : ''}
                  </T>
                  {r.error ? <T k="small" color={C.red}>{r.error}</T> : null}
                  {file ? <T k="small" color={C.accent}>Tap to restore</T> : null}
                </View>
                <T k="small" color={r.ok ? C.accent : C.red}>{r.ok ? 'OK' : 'Failed'}</T>
              </Row>
            </Pressable>
          );
        })}
      </Card>
    </Screen>
  );
}
