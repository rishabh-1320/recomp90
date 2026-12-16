import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import type { Pattern } from '@/engine';
import { C } from './theme';

export type IconName =
  | 'today'
  | 'train'
  | 'food'
  | 'progress'
  | 'coach'
  | 'back'
  | 'chevron'
  | 'down'
  | 'plus'
  | 'minus'
  | 'check'
  | 'close'
  | 'share'
  | 'edit'
  | 'more'
  | 'clock'
  | 'run'
  | 'scale'
  | 'watch'
  | 'phone'
  | 'folder'
  | 'cloud'
  | 'bell'
  | 'user'
  | 'list'
  | 'book'
  | 'drop'
  | 'swap'
  | 'pain'
  | 'note'
  | 'search'
  | 'calendar'
  | 'bolt'
  | 'shield'
  | 'refresh'
  | 'camera'
  | 'cart'
  | 'pot'
  | 'pill'
  | 'trophy'
  | 'info'
  | 'warn'
  | 'link'
  | 'moon'
  | 'plate';

/** Simple 24-px line icons (stroke 1.8), drawn in code so no icon font is needed. */
export function Icon({ name, size = 22, color = C.text, stroke = 1.8 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const p = { stroke: color, strokeWidth: stroke, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const body = (() => {
    switch (name) {
      case 'today':
        return (
          <>
            <Circle cx={12} cy={12} r={4} {...p} />
            <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" {...p} />
          </>
        );
      case 'train':
        return <Path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" {...p} />;
      case 'food':
        return (
          <>
            <Path d="M3 11h18a9 9 0 0 1-18 0z" {...p} />
            <Path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3" {...p} />
          </>
        );
      case 'progress':
        return (
          <>
            <Polyline points="3,17 9,11 13,14 21,6" {...p} />
            <Polyline points="15,6 21,6 21,12" {...p} />
          </>
        );
      case 'coach':
        return (
          <>
            <Circle cx={12} cy={8} r={4} {...p} />
            <Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...p} />
          </>
        );
      case 'back':
        return <Polyline points="15,5 8,12 15,19" {...p} />;
      case 'chevron':
        return <Polyline points="9,5 16,12 9,19" {...p} />;
      case 'down':
        return <Polyline points="6,9 12,15 18,9" {...p} />;
      case 'plus':
        return <Path d="M12 5v14M5 12h14" {...p} />;
      case 'minus':
        return <Path d="M5 12h14" {...p} />;
      case 'check':
        return <Polyline points="5,12.5 10,17 19,7" {...p} />;
      case 'close':
        return <Path d="M6 6l12 12M18 6L6 18" {...p} />;
      case 'share':
        return <Path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" {...p} />;
      case 'edit':
        return <Path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" {...p} />;
      case 'more':
        return (
          <>
            <Circle cx={5} cy={12} r={1.2} {...p} />
            <Circle cx={12} cy={12} r={1.2} {...p} />
            <Circle cx={19} cy={12} r={1.2} {...p} />
          </>
        );
      case 'clock':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...p} />
            <Path d="M12 7v5l3 2" {...p} />
          </>
        );
      case 'run':
        return (
          <>
            <Circle cx={14} cy={4.5} r={2} {...p} />
            <Path d="M7 21l3-6 3 2v5M6 11l3-3h4l2 4 3 1M10 15l-1-4" {...p} />
          </>
        );
      case 'scale':
        return (
          <>
            <Rect x={3} y={3} width={18} height={18} rx={4} {...p} />
            <Path d="M8 9a5 5 0 0 1 8 0M12 9l1.5-2" {...p} />
          </>
        );
      case 'watch':
        return (
          <>
            <Rect x={6} y={6} width={12} height={12} rx={3} {...p} />
            <Path d="M9 6l1-3h4l1 3M9 18l1 3h4l1-3M12 10v2.5l1.5 1" {...p} />
          </>
        );
      case 'phone':
        return (
          <>
            <Rect x={7} y={2.5} width={10} height={19} rx={2.5} {...p} />
            <Path d="M11 18.5h2" {...p} />
          </>
        );
      case 'folder':
        return <Path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" {...p} />;
      case 'cloud':
        return <Path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z" {...p} />;
      case 'bell':
        return <Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" {...p} />;
      case 'user':
        return (
          <>
            <Circle cx={12} cy={9} r={3.5} {...p} />
            <Circle cx={12} cy={12} r={9.5} {...p} />
            <Path d="M6 19c1.5-2.5 3.5-3.5 6-3.5s4.5 1 6 3.5" {...p} />
          </>
        );
      case 'list':
        return <Path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" {...p} />;
      case 'book':
        return <Path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7" {...p} />;
      case 'drop':
        return <Path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" {...p} />;
      case 'swap':
        return <Path d="M4 8h14l-3-3M20 16H6l3 3" {...p} />;
      case 'pain':
        return (
          <>
            <Path d="M12 3l9.5 17h-19z" {...p} />
            <Path d="M12 10v4M12 17h.01" {...p} />
          </>
        );
      case 'note':
        return <Path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6" {...p} />;
      case 'search':
        return (
          <>
            <Circle cx={11} cy={11} r={6.5} {...p} />
            <Path d="M16 16l4.5 4.5" {...p} />
          </>
        );
      case 'calendar':
        return (
          <>
            <Rect x={3.5} y={5} width={17} height={16} rx={2.5} {...p} />
            <Path d="M3.5 10h17M8 3v4M16 3v4" {...p} />
          </>
        );
      case 'bolt':
        return <Path d="M13 2L4 14h7l-1 8 9-12h-7z" {...p} />;
      case 'shield':
        return <Path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" {...p} />;
      case 'refresh':
        return <Path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" {...p} />;
      case 'camera':
        return (
          <>
            <Path d="M4 8h3l2-3h6l2 3h3v11H4z" {...p} />
            <Circle cx={12} cy={13} r={3.5} {...p} />
          </>
        );
      case 'cart':
        return (
          <>
            <Path d="M3 4h2.5l2.2 11h10.6L20.5 7H7" {...p} />
            <Circle cx={9} cy={19.5} r={1.3} {...p} />
            <Circle cx={17} cy={19.5} r={1.3} {...p} />
          </>
        );
      case 'pot':
        return <Path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h2M20 10h2M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2" {...p} />;
      case 'pill':
        return (
          <>
            <Rect x={3} y={8.5} width={18} height={7} rx={3.5} {...p} />
            <Path d="M12 8.5v7" {...p} />
          </>
        );
      case 'trophy':
        return <Path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5" {...p} />;
      case 'info':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...p} />
            <Path d="M12 11v5M12 8h.01" {...p} />
          </>
        );
      case 'warn':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...p} />
            <Path d="M12 7.5v5.5M12 16.5h.01" {...p} />
          </>
        );
      case 'link':
        return <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} />;
      case 'moon':
        return <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" {...p} />;
      case 'plate':
        return (
          <>
            <Circle cx={12} cy={12} r={9} {...p} />
            <Circle cx={12} cy={12} r={2} {...p} />
          </>
        );
    }
  })();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}

type Seg = [number, number, number, number];
/** Stick-figure poses per movement pattern: [head x, head y] + limb segments in a 48 box. */
const POSES: Record<Pattern, { head: [number, number]; segs: Seg[]; bar?: Seg }> = {
  squat: { head: [22, 10], segs: [[22, 14, 18, 26], [18, 26, 28, 30], [28, 30, 24, 40], [18, 26, 26, 32], [26, 32, 22, 40], [22, 16, 32, 15]], bar: [14, 15, 36, 15] },
  hinge: { head: [16, 14], segs: [[18, 16, 30, 22], [30, 22, 30, 40], [30, 22, 28, 40], [20, 17, 20, 30]], bar: [12, 31, 28, 31] },
  lunge: { head: [24, 8], segs: [[24, 12, 24, 26], [24, 26, 33, 32], [33, 32, 33, 40], [24, 26, 16, 34], [16, 34, 10, 40], [24, 15, 20, 24], [24, 15, 28, 24]] },
  horizontalPush: { head: [8, 30], segs: [[12, 31, 30, 32], [30, 32, 38, 40], [18, 31, 18, 20], [22, 31, 22, 20]], bar: [10, 19, 30, 19] },
  inclinePush: { head: [11, 24], segs: [[14, 26, 30, 34], [30, 34, 36, 41], [18, 27, 20, 14], [22, 29, 24, 16]], bar: [12, 14, 32, 16] },
  verticalPush: { head: [24, 14], segs: [[24, 18, 24, 32], [24, 32, 20, 42], [24, 32, 28, 42], [24, 20, 16, 12], [16, 12, 16, 4], [24, 20, 32, 12], [32, 12, 32, 4]], bar: [10, 4, 38, 4] },
  verticalPull: { head: [24, 16], segs: [[24, 20, 24, 33], [24, 33, 21, 43], [24, 33, 27, 43], [24, 21, 15, 14], [15, 14, 14, 6], [24, 21, 33, 14], [33, 14, 34, 6]], bar: [8, 6, 40, 6] },
  horizontalPull: { head: [12, 16], segs: [[14, 19, 26, 30], [26, 30, 36, 32], [36, 32, 36, 41], [17, 22, 26, 22], [26, 22, 32, 20]] },
  legCurl: { head: [8, 22], segs: [[12, 24, 26, 26], [26, 26, 36, 26], [36, 26, 32, 16], [14, 24, 12, 32]] },
  calfRaise: { head: [24, 7], segs: [[24, 11, 24, 27], [24, 27, 22, 38], [24, 27, 27, 38], [22, 38, 24, 42], [27, 38, 29, 42], [24, 14, 18, 24], [24, 14, 30, 24]] },
  lateralRaise: { head: [24, 8], segs: [[24, 12, 24, 28], [24, 28, 20, 42], [24, 28, 28, 42], [24, 15, 12, 17], [24, 15, 36, 17]] },
  fly: { head: [24, 8], segs: [[24, 12, 24, 28], [24, 28, 20, 42], [24, 28, 28, 42], [24, 15, 16, 20], [16, 20, 22, 22], [24, 15, 32, 20], [32, 20, 26, 22]] },
  curl: { head: [24, 8], segs: [[24, 12, 24, 28], [24, 28, 20, 42], [24, 28, 28, 42], [24, 15, 20, 24], [20, 24, 18, 16], [24, 15, 28, 24], [28, 24, 30, 16]] },
  tricepExt: { head: [24, 8], segs: [[24, 12, 24, 28], [24, 28, 20, 42], [24, 28, 28, 42], [24, 15, 20, 22], [20, 22, 20, 31], [24, 15, 28, 22], [28, 22, 28, 31]] },
  core: { head: [10, 30], segs: [[13, 31, 26, 32], [26, 32, 32, 22], [32, 22, 38, 16], [16, 31, 20, 24]] },
};

/** Exercise picture: a pose for the movement pattern on a glowing tile. */
export function ExPic({ pattern, size = 52 }: { pattern: Pattern; size?: number }) {
  const pose = POSES[pattern] ?? POSES.core;
  const p = { stroke: C.tealLight, strokeWidth: 3, strokeLinecap: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect x={0} y={0} width={48} height={48} rx={14} fill="rgba(94,234,212,0.10)" stroke="rgba(255,255,255,0.08)" />
      {pose.bar ? <Line x1={pose.bar[0]} y1={pose.bar[1]} x2={pose.bar[2]} y2={pose.bar[3]} stroke={C.violet} strokeWidth={3} strokeLinecap="round" /> : null}
      {pose.segs.map((s, i) => (
        <Line key={i} x1={s[0]} y1={s[1]} x2={s[2]} y2={s[3]} {...p} />
      ))}
      <Circle cx={pose.head[0]} cy={pose.head[1]} r={3.6} fill={C.tealLight} />
    </Svg>
  );
}
