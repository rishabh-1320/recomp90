import { useRef, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { C, F, S } from './theme';

export function Screen({ children, scroll = true, edges, footer }: { children: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom')[]; footer?: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={edges ?? ['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.md, paddingBottom: footer ? 24 : 120 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, padding: S.lg, gap: S.md }}>{children}</View>
      )}
      {footer ? <View style={{ padding: S.md, gap: S.sm, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg }}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Card({ children, style, accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: string }) {
  return <View style={[styles.card, accent ? { borderLeftWidth: 4, borderLeftColor: accent } : null, style]}>{children}</View>;
}

type TextKind = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'muted' | 'label';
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
  const bg = kind === 'primary' ? C.primary : kind === 'danger' ? C.red : kind === 'secondary' ? C.cardAlt : 'transparent';
  const fg = kind === 'primary' ? C.primaryText : kind === 'danger' ? C.accentText : C.text;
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
        kind === 'ghost' && { borderWidth: 1, borderColor: C.controlBorder },
        style,
      ]}>
      <Text style={[styles.btnText, { color: fg }, small && { fontSize: 14 }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress: () => void; color?: string }) {
  const c = color ?? C.selected;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.chip, selected && { backgroundColor: c, borderColor: c }]}>
      <Text style={[styles.chipText, selected && { color: color ? C.accentText : C.selectedText }]}>{label}</Text>
    </Pressable>
  );
}

/** Large +/- stepper for sweaty hands (PRD 10.4). */
export function Stepper({ value, onChange, step, min = 0, unit, format, big }: { value: number; onChange: (v: number) => void; step: number; min?: number; unit?: string; format?: (v: number) => string; big?: boolean }) {
  const fmt = format ?? ((v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '')));
  return (
    <Row gap={S.xs}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${unit ?? ''}`} style={styles.stepBtn} onPress={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}>
        <Text style={styles.stepTxt}>−</Text>
      </Pressable>
      <NumInput value={value} onChange={onChange} format={fmt} unit={unit} width={big ? 84 : 64} big={big} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${unit ?? ''}`} style={styles.stepBtn} onPress={() => onChange(Math.round((value + step) * 100) / 100)}>
        <Text style={styles.stepTxt}>+</Text>
      </Pressable>
    </Row>
  );
}

export function NumInput({ value, onChange, format, unit, width = 64, big, placeholder }: { value: number | null; onChange: (v: number) => void; format?: (v: number) => string; unit?: string; width?: number; big?: boolean; placeholder?: string }) {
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
        placeholder={placeholder}
        placeholderTextColor={C.dim}
        style={[styles.input, { width }, big && { fontSize: 28, paddingVertical: 6 }]}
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
      <Text style={{ color, fontSize: 12, fontFamily: F.semi }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 18, padding: S.lg, gap: S.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  display: { color: C.text, fontSize: 56, fontFamily: F.head, fontVariant: ['tabular-nums'], lineHeight: 62 },
  h1: { color: C.text, fontSize: 28, fontFamily: F.head, letterSpacing: -0.3 },
  h2: { color: C.text, fontSize: 21, fontFamily: F.head },
  h3: { color: C.text, fontSize: 17, fontFamily: F.head },
  body: { color: C.text, fontSize: 16, lineHeight: 22, fontFamily: F.body },
  small: { color: C.text, fontSize: 14, lineHeight: 19, fontFamily: F.body },
  muted: { color: C.muted, fontSize: 14, lineHeight: 19, fontFamily: F.body },
  label: { color: C.muted, fontSize: 13, fontFamily: F.semi, letterSpacing: 0.2 },
  btn: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  btnText: { fontSize: 16, fontFamily: F.semi },
  chip: { borderRadius: 20, borderWidth: 1, borderColor: C.controlBorder, paddingVertical: 8, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  chipText: { color: C.text, fontSize: 15, fontFamily: F.medium },
  stepBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.control, borderWidth: 1, borderColor: C.controlBorder, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { color: C.text, fontSize: 24, fontFamily: F.head },
  input: { color: C.text, fontSize: 20, fontFamily: F.head, fontVariant: ['tabular-nums'], textAlign: 'center', backgroundColor: C.bg, borderRadius: 8, borderWidth: 1, borderColor: C.controlBorder, paddingVertical: 8 },
  unit: { color: C.muted, fontSize: 13, fontFamily: F.body },
  pill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
});

export function ProgressBar({ progress, color = C.accent }: { progress: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.cardAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, height: 8, backgroundColor: color }} />
    </View>
  );
}

export function Loading() {
  return (
    <Screen>
      <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />
    </Screen>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Screen>
      <Card accent={C.red}>
        <T k="h3">Something went wrong</T>
        <T k="muted">Your data is safe on this phone. Try again, and if it keeps happening, export a backup from Coach.</T>
        <T k="small" color={C.dim}>{message}</T>
        {onRetry ? <Btn title="Try again" onPress={onRetry} /> : null}
      </Card>
    </Screen>
  );
}
