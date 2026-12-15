import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { C, S } from './theme';

export function Screen({ children, scroll = true, edges }: { children: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom')[] }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={edges ?? ['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.md, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, padding: S.lg, gap: S.md }}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: string }) {
  return <View style={[styles.card, accent ? { borderLeftWidth: 4, borderLeftColor: accent } : null, style]}>{children}</View>;
}

type TextKind = 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'muted' | 'label';
export function T({ children, k = 'body', style, color, numberOfLines }: { children: ReactNode; k?: TextKind; style?: StyleProp<TextStyle>; color?: string; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles[k], color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

export function Row({ children, style, gap = S.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Btn({
  title,
  onPress,
  kind = 'primary',
  disabled,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const bg = kind === 'primary' ? C.accent : kind === 'danger' ? C.red : kind === 'secondary' ? C.cardAlt : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? C.accentText : C.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.btn,
        small && { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 },
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        kind === 'ghost' && { borderWidth: 1, borderColor: C.border },
        style,
      ]}>
      <Text style={[styles.btnText, { color: fg }, small && { fontSize: 14 }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress: () => void; color?: string }) {
  const c = color ?? C.accent;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.chip, selected && { backgroundColor: c, borderColor: c }]}>
      <Text style={[styles.chipText, selected && { color: C.accentText }]}>{label}</Text>
    </Pressable>
  );
}

/** Large +/- stepper for sweaty hands (PRD 10.4). */
export function Stepper({ value, onChange, step, min = 0, unit, format }: { value: number; onChange: (v: number) => void; step: number; min?: number; unit?: string; format?: (v: number) => string }) {
  const fmt = format ?? ((v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '')));
  return (
    <Row gap={S.xs}>
      <Pressable style={styles.stepBtn} onPress={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}>
        <Text style={styles.stepTxt}>−</Text>
      </Pressable>
      <NumInput value={value} onChange={onChange} format={fmt} unit={unit} />
      <Pressable style={styles.stepBtn} onPress={() => onChange(Math.round((value + step) * 100) / 100)}>
        <Text style={styles.stepTxt}>+</Text>
      </Pressable>
    </Row>
  );
}

export function NumInput({ value, onChange, format, unit, width = 64 }: { value: number | null; onChange: (v: number) => void; format?: (v: number) => string; unit?: string; width?: number }) {
  const shown = value == null ? '' : format ? format(value) : String(value);
  const text = useRef(shown);
  const commit = () => {
    if (text.current === shown) return;
    const v = parseFloat(text.current.replace(',', '.'));
    if (!Number.isNaN(v)) onChange(v);
  };
  return (
    <View style={{ alignItems: 'center' }}>
      <TextInput
        key={shown}
        defaultValue={shown}
        keyboardType="decimal-pad"
        selectTextOnFocus
        onFocus={() => {
          text.current = shown;
        }}
        onChangeText={(t) => {
          text.current = t;
        }}
        onEndEditing={commit}
        onBlur={Platform.OS === 'web' ? commit : undefined}
        onSubmitEditing={Platform.OS === 'web' ? commit : undefined}
        style={[styles.input, { width }]}
      />
      {unit ? <Text style={styles.unit}>{unit}</Text> : null}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: C.border, marginVertical: S.xs }} />;
}

export function Pill({ text, color = C.muted }: { text: string; color?: string }) {
  return (
    <View style={[styles.pill, { borderColor: color }]}>
      <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 14, padding: S.lg, gap: S.sm, borderWidth: 1, borderColor: C.border },
  h1: { color: C.text, fontSize: 28, fontWeight: '800' },
  h2: { color: C.text, fontSize: 21, fontWeight: '700' },
  h3: { color: C.text, fontSize: 17, fontWeight: '700' },
  body: { color: C.text, fontSize: 16, lineHeight: 22 },
  small: { color: C.text, fontSize: 14, lineHeight: 19 },
  muted: { color: C.muted, fontSize: 14, lineHeight: 19 },
  label: { color: C.dim, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  btn: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  btnText: { fontSize: 16, fontWeight: '700' },
  chip: { borderRadius: 20, borderWidth: 1, borderColor: C.border, paddingVertical: 8, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  chipText: { color: C.text, fontSize: 15, fontWeight: '600' },
  stepBtn: { width: 48, height: 48, borderRadius: 10, backgroundColor: C.cardAlt, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { color: C.text, fontSize: 24, fontWeight: '700' },
  input: { color: C.text, fontSize: 20, fontWeight: '700', textAlign: 'center', backgroundColor: C.bg, borderRadius: 8, borderWidth: 1, borderColor: C.border, paddingVertical: 8 },
  unit: { color: C.dim, fontSize: 11 },
  pill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
});

export function ProgressBar({ progress, color = C.accent }: { progress: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.cardAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, height: 8, backgroundColor: color }} />
    </View>
  );
}
