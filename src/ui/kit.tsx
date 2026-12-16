import { useRef, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { C, F, G, S } from './theme';
import { Icon, type IconName } from './icons';

const tap = () => Haptics.selectionAsync().catch(() => {});

/** Page shell: ink background with soft teal/violet light. `tabs` leaves room for the floating tab bar. */
export function Screen({ children, scroll = true, footer, tabs, header }: { children: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom')[]; footer?: ReactNode; tabs?: boolean; header?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const bottomPad = footer ? 24 : tabs ? 120 : 40 + insets.bottom;
  return (
    <View style={[styles.screen]}>
      <View style={{ height: insets.top }} />
      {header}
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: S.lg, paddingTop: S.sm, gap: 14, paddingBottom: bottomPad }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: S.lg, gap: 14 }}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: S.md + insets.bottom, gap: S.sm }}>{footer}</View> : null}
    </View>
  );
}

/** Tab-screen header: small date line, big title, status pill on the right. */
export function TopBar({ over, title, pill, pillColor = C.tealLight, onPill, right }: { over?: string; title: string; pill?: string; pillColor?: string; onPill?: () => void; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingTop: S.sm }}>
      <View style={{ gap: 2, flex: 1 }}>
        {over ? <Text style={styles.over}>{over}</Text> : null}
        <Text style={styles.topTitle}>{title}</Text>
      </View>
      {right}
      {pill ? <StatusPill text={pill} color={pillColor} onPress={onPill} /> : null}
    </View>
  );
}

export function StatusPill({ text, color = C.tealLight, onPress }: { text: string; color?: string; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={styles.statusPill}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: C.text, fontSize: 13, fontFamily: F.semi }}>{text}</Text>
    </Pressable>
  );
}

/** Stack-screen header: round back button, optional small line, right action. */
export function PageHeader({ title, over, action, onAction, onBack, close }: { title?: string; over?: string; action?: string; onAction?: () => void; onBack?: () => void; close?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, paddingVertical: S.sm, gap: S.sm }}>
      <Pressable accessibilityRole="button" accessibilityLabel={close ? 'Close' : 'Back'} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} style={styles.roundBtn}>
        <Icon name={close ? 'close' : 'back'} size={20} />
      </Pressable>
      <View style={{ flex: 1, alignItems: 'center' }}>
        {over ? <Text style={[styles.over, { fontSize: 12 }]}>{over}</Text> : null}
        {title ? (
          <Text numberOfLines={1} style={{ color: C.text, fontFamily: F.semi, fontSize: 15 }}>
            {title}
          </Text>
        ) : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={[styles.statusPill, { minWidth: 44, justifyContent: 'center' }]}>
          <Text style={{ color: C.text, fontSize: 14, fontFamily: F.semi }}>{action}</Text>
        </Pressable>
      ) : (
        <View style={{ width: 44 }} />
      )}
    </View>
  );
}

/** Big page title under a PageHeader: small teal eyebrow, Sora title, grey sub line. */
export function Title({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <View style={{ gap: 6, paddingHorizontal: 4 }}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.disp}>{title}</Text>
      {sub ? <Text style={{ color: C.muted, fontSize: 14, fontFamily: F.body, lineHeight: 20 }}>{sub}</Text> : null}
    </View>
  );
}

/** The one hero card per screen: teal + violet light. */
export function Hero({ eyebrow, title, sub, value, unit, children, tone = 'glow', style }: { eyebrow?: string; title?: string; sub?: string; value?: string | number; unit?: string; children?: ReactNode; tone?: 'glow' | 'warn'; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.hero, { experimental_backgroundImage: tone === 'warn' ? G.warn : G.hero } as ViewStyle, style]}>
      {eyebrow || title || sub || value != null ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, gap: 6 }}>
            {eyebrow ? <Text style={[styles.eyebrow, tone === 'warn' && { color: C.red }]}>{eyebrow}</Text> : null}
            {title ? <Text style={[styles.disp, { fontSize: 30 }]}>{title}</Text> : null}
            {sub ? <Text style={{ color: C.soft, fontSize: 14, fontFamily: F.body, lineHeight: 20 }}>{sub}</Text> : null}
          </View>
          {value != null ? <Num value={value} unit={unit} size={20} /> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Number in Sora (tabular) with a grey Inter unit. */
export function Num({ value, unit, size = 28, color = C.text, unitSize }: { value: string | number; unit?: string; size?: number; color?: string; unitSize?: number }) {
  return (
    <Text style={{ fontFamily: F.head, fontSize: size, color, fontVariant: ['tabular-nums'], letterSpacing: -0.5, lineHeight: size * 1.1 }}>
      {value}
      {unit ? <Text style={{ fontFamily: F.body, fontSize: unitSize ?? Math.max(13, Math.round(size * 0.5)), color: C.muted, letterSpacing: 0 }}> {unit}</Text> : null}
    </Text>
  );
}

export function Card({ children, style, accent, title, link, onLink, pad = true }: { children?: ReactNode; style?: StyleProp<ViewStyle>; accent?: string; title?: string; link?: string; onLink?: () => void; pad?: boolean }) {
  return (
    <View style={[styles.card, { experimental_backgroundImage: G.card } as ViewStyle, !pad && { paddingHorizontal: 0, paddingVertical: 6 }, accent ? { borderColor: accent + '66' } : null, style]}>
      {title ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: pad ? 0 : 20, paddingTop: pad ? 0 : 10 }}>
          <Text style={{ color: C.text, fontSize: 15, fontFamily: F.semi }}>{title}</Text>
          {link ? (
            <Pressable hitSlop={12} onPress={onLink}>
              <Text style={{ color: C.accent, fontSize: 13, fontFamily: F.medium }}>{link}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Small uppercase section label above a group. */
export function Section({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, marginTop: 4 }}>
      <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.semi }}>{children}</Text>
      {right}
    </View>
  );
}

/** Labelled meter: label left, "value / target unit" right, note under. Every bar has a label. */
export function Meter({ label, value, target, unit, color = C.accent, note, noteColor, fmt }: { label: string; value: number; target: number; unit: string; color?: string; note?: string; noteColor?: string; fmt?: (v: number) => string }) {
  const f = fmt ?? ((v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-IN') : Number.isInteger(v) ? String(v) : v.toFixed(1)));
  const pct = target > 0 ? Math.max(0, Math.min(1, value / target)) : 0;
  return (
    <View style={{ gap: 7 }} accessible accessibilityLabel={`${label} ${f(value)} of ${f(target)} ${unit}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ color: C.soft, fontSize: 13, fontFamily: F.medium }}>{label}</Text>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body, fontVariant: ['tabular-nums'] }}>
          <Text style={{ color: C.text, fontFamily: F.head, fontSize: 17 }}>{f(value)}</Text> / {f(target)} {unit}
        </Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.track }}>
        <View style={{ width: `${Math.round(pct * 100)}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
      {note ? <Text style={{ color: noteColor ?? C.muted, fontSize: 13, fontFamily: F.body }}>{note}</Text> : null}
    </View>
  );
}

/** Day-clock row: time, status ring, title, sub, right text. */
export function TimeRow({ time, title, sub, state = 'open', right, rightColor, onPress, last }: { time: string; title: string; sub?: string; state?: 'open' | 'done' | 'now' | 'skipped'; right?: string; rightColor?: string; onPress?: () => void; last?: boolean }) {
  const now = state === 'now';
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 20, opacity: pressed ? 0.7 : 1 },
        now && { backgroundColor: 'rgba(94,234,212,0.08)', borderRadius: 16, marginHorizontal: 10, paddingHorizontal: 10 },
        last && { marginBottom: 4 },
      ]}>
      <Text style={{ width: 44, fontSize: 12, color: C.muted, fontFamily: F.body, fontVariant: ['tabular-nums'] }}>{time}</Text>
      <View
        style={[
          { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
          state === 'done' ? { backgroundColor: C.accent } : now ? { borderWidth: 2, borderColor: C.tealLight, boxShadow: '0 0 12px rgba(142,230,228,0.6)' } : { borderWidth: 1.5, borderColor: state === 'skipped' ? C.red + '99' : 'rgba(255,255,255,0.25)' },
        ]}>
        {state === 'done' ? <Icon name="check" size={14} color={C.bg} stroke={2.6} /> : null}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ color: state === 'skipped' ? C.muted : C.text, fontSize: 14, fontFamily: F.medium }}>{title}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 12, fontFamily: F.body }}>{sub}</Text> : null}
      </View>
      {right ? <Text style={{ color: rightColor ?? C.muted, fontSize: 13, fontFamily: F.medium }}>{right}</Text> : null}
    </Pressable>
  );
}

/** Tappable list row with icon or picture, title, sub, right value and chevron. */
export function ListRow({ icon, iconColor, pic, title, sub, right, rightColor, onPress, chevron = true, children, danger, trail }: { icon?: IconName; iconColor?: string; pic?: ReactNode; title: string; sub?: string; right?: string; rightColor?: string; onPress?: () => void; chevron?: boolean; children?: ReactNode; danger?: boolean; trail?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={() => {
        if (onPress) {
          tap();
          onPress();
        }
      }}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 20, paddingVertical: 10, opacity: pressed ? 0.7 : 1 }]}>
      {pic ??
        (icon ? (
          <View style={styles.iconTile}>
            <Icon name={icon} size={20} color={iconColor ?? (danger ? C.red : C.tealLight)} />
          </View>
        ) : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: danger ? C.red : C.text, fontSize: 15, fontFamily: F.medium }}>{title}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body, lineHeight: 18 }}>{sub}</Text> : null}
        {children}
      </View>
      {right ? <Text style={{ color: rightColor ?? C.muted, fontSize: 13, fontFamily: F.semi }}>{right}</Text> : null}
      {trail}
      {onPress && chevron ? <Icon name="chevron" size={16} color={C.muted} /> : null}
    </Pressable>
  );
}

/** On/off switch in the v4 colours. */
export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      hitSlop={8}
      onPress={() => {
        tap();
        onChange(!on);
      }}
      style={{ width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: on ? C.accent : C.control, borderWidth: 1, borderColor: on ? C.accent : C.controlBorder, justifyContent: 'center' }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? C.bg : C.soft, alignSelf: on ? 'flex-end' : 'flex-start' }} />
    </Pressable>
  );
}

/** Round tick for checklists. */
export function Tick({ on, color = C.accent }: { on: boolean; color?: string }) {
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: on ? color : C.controlBorder, backgroundColor: on ? color : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Icon name="check" size={15} color={C.bg} /> : null}
    </View>
  );
}

/** Thin divider inside a list card. */
export function Sep() {
  return <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.06)', marginHorizontal: 20 }} />;
}

/** Status tag: small rounded label (Logged, Synced, OK, Failed…). */
export function Tag({ text, color = C.accent }: { text: string; color?: string }) {
  return (
    <View style={{ borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: color + '1F' }}>
      <Text style={{ color, fontSize: 12, fontFamily: F.semi }}>{text}</Text>
    </View>
  );
}

/** Pill buttons: primary = Bone (one per screen), secondary = glass, danger = rose. */
export function Btn({
  title,
  onPress,
  kind = 'primary',
  disabled,
  style,
  small,
  icon,
  grow,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  icon?: IconName;
  grow?: boolean;
}) {
  const fg = kind === 'primary' ? C.primaryText : kind === 'danger' ? C.red : C.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.btn,
        kind === 'primary' && { backgroundColor: C.primary },
        kind === 'secondary' && { backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder },
        kind === 'danger' && { backgroundColor: 'rgba(253,164,175,0.12)', borderWidth: 1, borderColor: 'rgba(253,164,175,0.35)' },
        kind === 'ghost' && { backgroundColor: 'transparent' },
        small && { height: 40, paddingHorizontal: 16 },
        grow && { flex: 1 },
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text numberOfLines={1} style={[styles.btnText, { color: fg }, small && { fontSize: 14 }, kind === 'ghost' && { color: C.accent }]}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Choice chip (filters, options). Selected = Bone. */
export function Chip({ label, selected, onPress, color, sub }: { label: string; selected?: boolean; onPress: () => void; color?: string; sub?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={[styles.chip, selected && { backgroundColor: color ?? C.primary, borderColor: color ?? C.primary }]}>
      <Text style={[styles.chipText, selected && { color: C.primaryText }]}>{label}</Text>
      {sub ? <Text style={{ fontSize: 11, color: selected ? C.primaryText : C.muted, fontFamily: F.body }}>{sub}</Text> : null}
    </Pressable>
  );
}

/** Segmented control (Full · 55 min | Short · 35 min). */
export function Seg<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            style={[styles.segItem, on && { backgroundColor: C.primary }]}>
            <Text numberOfLines={1} style={{ color: on ? C.primaryText : C.soft, fontSize: 14, fontFamily: F.semi }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 1–5 scale with end labels. */
export function Scale5({ value, onChange, low, high, labels }: { value: number | null; onChange: (v: number) => void; low: string; high: string; labels?: string[] }) {
  const items = labels ?? ['1', '2', '3', '4', '5'];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {items.map((l, i) => {
          const v = labels ? i : i + 1;
          const on = value === v;
          return (
            <Pressable
              key={l}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => {
                tap();
                onChange(v);
              }}
              style={[styles.scaleItem, on && { backgroundColor: C.primary, borderColor: C.primary }]}>
              <Text style={{ color: on ? C.primaryText : C.text, fontFamily: F.head, fontSize: 17 }}>{l}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{low}</Text>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{high}</Text>
      </View>
    </View>
  );
}

/** Question label used in forms. */
export function Q({ children, sub }: { children: string; sub?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: C.text, fontSize: 15, fontFamily: F.semi }}>{children}</Text>
      {sub ? <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{sub}</Text> : null}
    </View>
  );
}

/** Dropdown field: label above, value in a glass box with a chevron. */
export function Field({ label, value, placeholder, onPress, flex }: { label: string; value?: string; placeholder?: string; onPress: () => void; flex?: number }) {
  return (
    <View style={{ gap: 6, flex }}>
      <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.medium }}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder ?? ''}`}
        onPress={() => {
          tap();
          onPress();
        }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderRadius: 18, paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: C.pillBorder, opacity: pressed ? 0.75 : 1 })}>
        <Text numberOfLines={1} style={{ flex: 1, color: value ? C.text : C.muted, fontSize: 15, fontFamily: value ? F.semi : F.body }}>
          {value ?? placeholder}
        </Text>
        <Icon name="down" size={16} color={C.muted} />
      </Pressable>
    </View>
  );
}

/** Small stat tile: big number, unit, label under. */
export function Stat({ label, value, unit, color, note }: { label: string; value: string | number; unit?: string; color?: string; note?: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.medium }}>{label}</Text>
      <Num value={value} unit={unit} size={26} color={color ?? C.text} />
      {note ? <Text style={{ color: C.muted, fontSize: 12, fontFamily: F.body }}>{note}</Text> : null}
    </View>
  );
}

/** Bottom sheet that slides over its parent. */
export function Sheet({ visible, onClose, title, sub, children, footer }: { visible: boolean; onClose: () => void; title?: string; sub?: string; children?: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginBottom: 6 }} />
        {title ? (
          <View style={{ gap: 4 }}>
            <Text style={[styles.disp, { fontSize: 24 }]}>{title}</Text>
            {sub ? <Text style={{ color: C.muted, fontSize: 14, fontFamily: F.body, lineHeight: 20 }}>{sub}</Text> : null}
          </View>
        ) : null}
        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? <View style={{ gap: 8 }}>{footer}</View> : null}
      </View>
    </Modal>
  );
}

/** Option row inside a sheet or card: title + sub, selectable. */
export function Option({ title, sub, selected, onPress, right, icon }: { title: string; sub?: string; selected?: boolean; onPress: () => void; right?: string; icon?: IconName }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.option, selected && { borderColor: C.accent, backgroundColor: 'rgba(94,234,212,0.08)' }, { opacity: pressed ? 0.75 : 1 }]}>
      {icon ? <Icon name={icon} size={20} color={selected ? C.accent : C.soft} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: C.text, fontSize: 15, fontFamily: F.semi }}>{title}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body, lineHeight: 18 }}>{sub}</Text> : null}
      </View>
      {right ? <Text style={{ color: C.soft, fontSize: 13, fontFamily: F.semi }}>{right}</Text> : null}
      {selected ? <Icon name="check" size={18} color={C.accent} /> : null}
    </Pressable>
  );
}

/** Week strip: 7 day columns (Mon Rest · Tue A Gym …), today highlighted. */
export function WeekStrip({ days }: { days: { key: string; top: string; mid?: string; bottom: string; today?: boolean; done?: boolean; missed?: boolean; onPress?: () => void }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {days.map((d) => (
        <Pressable
          key={d.key}
          disabled={!d.onPress}
          onPress={d.onPress}
          style={[
            { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 10, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
            d.today && { backgroundColor: C.primary, borderColor: C.primary },
          ]}>
          <Text style={{ fontSize: 11, color: d.today ? C.primaryText : C.muted, fontFamily: F.medium }}>{d.top}</Text>
          {d.mid ? <Text style={{ fontSize: 15, color: d.today ? C.primaryText : C.text, fontFamily: F.head }}>{d.mid}</Text> : null}
          <Text numberOfLines={1} style={{ fontSize: 11, color: d.today ? C.primaryText : d.missed ? C.red : C.soft, fontFamily: F.semi }}>
            {d.bottom}
          </Text>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: d.done ? (d.today ? C.bg : C.accent) : 'transparent' }} />
        </Pressable>
      ))}
    </View>
  );
}

// ---------- legacy-compatible primitives ----------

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

/** Large +/- stepper for sweaty hands. */
export function Stepper({ value, onChange, step, min = 0, unit, format, big }: { value: number; onChange: (v: number) => void; step: number; min?: number; unit?: string; format?: (v: number) => string; big?: boolean }) {
  const fmt = format ?? ((v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '')));
  return (
    <Row gap={S.sm}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${unit ?? ''}`} style={styles.stepBtn} onPress={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}>
        <Icon name="minus" size={20} />
      </Pressable>
      <NumInput value={value} onChange={onChange} format={fmt} unit={unit} width={big ? 96 : 72} big={big} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${unit ?? ''}`} style={styles.stepBtn} onPress={() => onChange(Math.round((value + step) * 100) / 100)}>
        <Icon name="plus" size={20} />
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
        style={[styles.input, { width }, big && { fontSize: 30, paddingVertical: 4 }]}
      />
      {unit ? <Text style={styles.unit}>{unit}</Text> : null}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.07)', marginVertical: S.xs }} />;
}

export function Pill({ text, color = C.muted }: { text: string; color?: string }) {
  return <Tag text={text} color={color} />;
}

export function ProgressBar({ progress, color = C.accent }: { progress: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.screen}>
      <ActivityIndicator color={C.accent} style={{ marginTop: 120 }} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Screen>
      <Card accent={C.red}>
        <T k="h3">Something went wrong</T>
        <T k="muted">Your data is safe on this phone. Try again. If it keeps happening, make a backup from Coach.</T>
        <T k="small" color={C.dim}>{message}</T>
        {onRetry ? <Btn title="Try again" onPress={onRetry} /> : null}
      </Card>
    </Screen>
  );
}

export { SafeAreaView };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, experimental_backgroundImage: G.screen } as ViewStyle,
  over: { color: C.muted, fontSize: 13, fontFamily: F.body },
  topTitle: { color: C.text, fontFamily: F.head, fontSize: 22, letterSpacing: -0.7 },
  eyebrow: { color: C.tealLight, fontSize: 12, fontFamily: F.semi, letterSpacing: 0.7, textTransform: 'uppercase' },
  disp: { color: C.text, fontFamily: F.head, fontSize: 32, letterSpacing: -1.1, lineHeight: 36 },
  statusPill: { height: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder },
  roundBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder },
  hero: { borderRadius: 30, padding: 20, gap: 14, backgroundColor: '#0E1A20', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' },
  card: { backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 28, paddingHorizontal: 20, paddingVertical: 18, gap: 14, borderWidth: 1, borderColor: C.glassBorder },
  iconTile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(94,234,212,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  display: { color: C.text, fontSize: 56, fontFamily: F.head, fontVariant: ['tabular-nums'], lineHeight: 62 },
  h1: { color: C.text, fontSize: 30, fontFamily: F.head, letterSpacing: -1 },
  h2: { color: C.text, fontSize: 22, fontFamily: F.head, letterSpacing: -0.5 },
  h3: { color: C.text, fontSize: 17, fontFamily: F.head, letterSpacing: -0.2 },
  body: { color: C.text, fontSize: 15, lineHeight: 22, fontFamily: F.body },
  small: { color: C.text, fontSize: 14, lineHeight: 19, fontFamily: F.body },
  muted: { color: C.muted, fontSize: 14, lineHeight: 19, fontFamily: F.body },
  label: { color: C.muted, fontSize: 13, fontFamily: F.semi },
  btn: { borderRadius: 999, height: 48, paddingHorizontal: 22, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15, fontFamily: F.semi },
  chip: { borderRadius: 22, borderWidth: 1, borderColor: C.pillBorder, backgroundColor: C.pill, paddingVertical: 8, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  chipText: { color: C.text, fontSize: 14, fontFamily: F.semi },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 24, padding: 4, borderWidth: 1, borderColor: C.glassBorder },
  segItem: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  scaleItem: { flex: 1, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder },
  sheet: { backgroundColor: '#0D1317', borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', padding: 20, gap: 14 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.glassBorder, backgroundColor: 'rgba(255,255,255,0.04)', minHeight: 56 },
  stepBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder, alignItems: 'center', justifyContent: 'center' },
  input: { color: C.text, fontSize: 22, fontFamily: F.head, fontVariant: ['tabular-nums'], textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 14, borderWidth: 1, borderColor: C.pillBorder, paddingVertical: 8 },
  unit: { color: C.muted, fontSize: 13, fontFamily: F.body, marginTop: 2 },
});
