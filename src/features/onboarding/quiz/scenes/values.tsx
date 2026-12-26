import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import type { WorkValue } from '../../types';
import { Avatar, Bar, Card, Column, Dot, Icon, Line, Move, Pill, Show, Tick, type Scene } from './kit';

/*
 * "What matters most to you in a job?": each value as a small app screen. It draws itself in once;
 * choosing it finishes one detail (a raise, a shield, a stroke of the brush, a reply, going online,
 * a jump in the chart, an award).
 */

/** High salary: a salary account whose monthly credits rise; choosing it adds a raise. */
const Salary: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 14, top: 6, width: 100, height: 72 }}>
    <Dot icon="wallet" size={18} color={colors.primaryText} bg={colors.success} style={{ left: 8, top: 8 }} />
    <Show p={build} at={[0.1, 0.4]} style={{ position: 'absolute', left: 32, top: 8 }}>
      <Text variant="label" maxFontSizeMultiplier={1}>
        {'₹12.5L'}
      </Text>
    </Show>
    {[10, 12, 14, 17, 20, 24].map((h, i) => (
      <Column
        key={i}
        p={build}
        at={[0.2 + i * 0.08, 0.5 + i * 0.08]}
        w={9}
        h={h}
        left={10 + i * 14}
        base={64}
        color={i === 5 ? colors.success : colors.primary}
        q={i === 5 ? pick : undefined}
        more={i === 5 ? 8 : 0}
      />
    ))}
    <Show p={pick} at={[0.2, 1]} style={{ position: 'absolute', left: 32, top: 24 }}>
      <Pill color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }}>
        {'+20%'}
      </Pill>
    </Show>
  </Card>
);

/** Job stability: month after month ticked off on one steady line; choosing it seals the shield. */
const Stability: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 14, top: 6, width: 100, height: 72 }}>
    <Dot icon="shield-outline" size={20} color={colors.primary} bg={colors.primarySoft} style={{ left: 8, top: 8 }} />
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 8, top: 8 }}>
      <Dot icon="shield-checkmark" size={20} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
    </Show>
    <Line w={40} color={colors.text} style={{ left: 34, top: 11, opacity: 0.7 }} />
    <Line w={26} color={colors.border} style={{ left: 34, top: 20 }} />
    <Bar p={build} at={[0.05, 0.9]} w={84} h={3} color={colors.primary} track={colors.surfaceAlt} style={{ left: 8, top: 52 }} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <Tick key={i} p={build} at={[0.15 + i * 0.12, 0.3 + i * 0.12]} size={12} color={colors.success} mark={colors.primaryText} style={{ left: 8 + i * 15, top: 36 }} />
    ))}
  </Card>
);

/** Creativity: shapes and colours landing on an artboard; choosing it sweeps a brush stroke across. */
const Creativity: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    <Move
      p={build}
      at={[0.05, 0.4]}
      from={0.6}
      fade
      style={{
        position: 'absolute',
        left: 10,
        top: 10,
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: colors.accent,
      }}
    />
    <Move
      p={build}
      at={[0.25, 0.6]}
      turn={-40}
      fade
      style={{
        position: 'absolute',
        left: 40,
        top: 24,
        width: 22,
        height: 22,
        borderRadius: 6,
        backgroundColor: colors.primary,
      }}
    />
    <Move
      p={build}
      at={[0.45, 0.8]}
      y={6}
      fade
      style={{
        position: 'absolute',
        left: 18,
        top: 44,
        width: 30,
        height: 14,
        borderRadius: 7,
        backgroundColor: colors.success,
      }}
    />
    {[colors.accent, colors.primary, colors.success, colors.warning].map((c, i) => (
      <Show
        key={i}
        p={build}
        at={[0.1 + i * 0.1, 0.35 + i * 0.1]}
        style={{
          position: 'absolute',
          left: 84,
          top: 8 + i * 15,
          width: 12,
          height: 12,
          borderRadius: 6,
          backgroundColor: c,
        }}
      />
    ))}
    <Bar p={pick} at={[0.1, 1]} w={56} h={5} color={colors.accent} track={colors.surface} style={{ left: 20, top: 63 }} />
    <Move p={pick} at={[0, 1]} x={-40} fade style={{ position: 'absolute', left: 70, top: 48 }}>
      <Icon name="brush" size={16} color={colors.text} style={{ position: 'relative' }} />
    </Move>
  </Card>
);

/** Helping people: someone asks for help and gets an answer; choosing it brings their thanks. */
const Helping: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 14, top: 6, width: 100, height: 72 }}>
    <Show
      p={build}
      at={[0.05, 0.35]}
      style={{
        position: 'absolute',
        left: 6,
        top: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
      }}
    >
      <Avatar size={16} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
      <View
        style={{
          width: 48,
          height: 16,
          borderRadius: 8,
          backgroundColor: colors.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="help" size={12} color={colors.textMuted} style={{ position: 'relative' }} />
      </View>
    </Show>
    <Show
      p={build}
      at={[0.4, 0.75]}
      style={{
        position: 'absolute',
        right: 6,
        top: 30,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
      }}
    >
      <View
        style={{
          width: 54,
          height: 18,
          borderRadius: 9,
          backgroundColor: colors.primary,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
        }}
      >
        <Icon name="heart" size={10} color={colors.primaryText} style={{ position: 'relative' }} />
        <View
          style={{
            width: 24,
            height: 3,
            borderRadius: 2,
            backgroundColor: colors.primaryText,
            opacity: 0.8,
          }}
        />
      </View>
      <Avatar size={16} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Show>
    <Show
      p={pick}
      at={[0, 1]}
      style={{
        position: 'absolute',
        left: 26,
        top: 52,
        width: 40,
        height: 14,
        borderRadius: 7,
        backgroundColor: colors.successSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="happy" size={11} color={colors.success} style={{ position: 'relative' }} />
    </Show>
  </Card>
);

/** Remote work: a video call from home; choosing it puts you online. */
const Remote: Scene = ({ build, pick, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 22, top: 6, width: 84, height: 56, borderRadius: 6 }}>
      {[0, 1, 2, 3].map((i) => (
        <Show
          key={i}
          p={build}
          at={[0.1 + i * 0.14, 0.4 + i * 0.14]}
          style={{
            position: 'absolute',
            left: 5 + (i % 2) * 38,
            top: 5 + Math.floor(i / 2) * 24,
            width: 36,
            height: 21,
            borderRadius: 4,
            backgroundColor: i === 0 ? colors.primarySoft : colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={i === 0 ? 'home' : 'person'} size={12} color={i === 0 ? colors.primary : colors.textMuted} style={{ position: 'relative' }} />
        </Show>
      ))}
    </Card>
    <View
      style={{
        position: 'absolute',
        left: 14,
        top: 62,
        width: 100,
        height: 6,
        borderRadius: 3,
        backgroundColor: colors.borderStrong,
      }}
    />
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 92, top: 0 }}>
      <Dot icon="wifi" size={18} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** Fast growth: a chart climbing quarter by quarter; choosing it sends the last one higher. */
const Growth: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 14, top: 6, width: 100, height: 72 }}>
    <Line w={34} color={colors.text} style={{ left: 8, top: 9, opacity: 0.7 }} />
    <Line w={22} color={colors.border} style={{ left: 8, top: 18 }} />
    {[10, 16, 22, 30].map((h, i) => (
      <Column
        key={i}
        p={build}
        at={[0.15 + i * 0.12, 0.45 + i * 0.12]}
        w={12}
        h={h}
        left={10 + i * 18}
        base={64}
        color={i === 3 ? colors.accent : colors.primary}
        q={i === 3 ? pick : undefined}
        more={i === 3 ? 10 : 0}
      />
    ))}
    <Show p={build} at={[0.65, 0.95]} style={{ position: 'absolute', right: 8, top: 8 }}>
      <Icon name="trending-up" size={18} color={colors.success} style={{ position: 'relative' }} />
    </Show>
    <Show p={pick} at={[0.2, 1]} style={{ position: 'absolute', left: 8, top: 26 }}>
      <Pill color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }}>
        {'+40%'}
      </Pill>
    </Show>
  </Card>
);

/** Prestige: a verified profile with a top rating; choosing it adds an award. */
const Prestige: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 14, top: 6, width: 100, height: 72 }}>
    <Avatar size={28} color={colors.primaryText} bg={colors.primary} style={{ left: 8, top: 10 }} />
    <Line w={36} color={colors.text} style={{ left: 42, top: 14, opacity: 0.7 }} />
    <Line w={26} color={colors.border} style={{ left: 42, top: 24 }} />
    <Show p={build} at={[0.25, 0.55]} style={{ position: 'absolute', left: 80, top: 10 }}>
      <Icon name="checkmark-circle" size={14} color={colors.primary} style={{ position: 'relative' }} />
    </Show>
    {[0, 1, 2, 3, 4].map((i) => (
      <View key={i} style={{ position: 'absolute', left: 10 + i * 13, top: 48 }}>
        <Icon name="star" size={12} color={colors.border} style={{ position: 'relative' }} />
        <Show p={build} at={[0.35 + i * 0.1, 0.55 + i * 0.1]} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Icon name="star" size={12} color={colors.accent} style={{ position: 'relative' }} />
        </Show>
      </View>
    ))}
    <Move p={pick} at={[0, 1]} y={-6} fade style={{ position: 'absolute', left: 76, top: 42 }}>
      <Dot icon="trophy" size={20} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
    </Move>
  </Card>
);

export const VALUE_SCENES: Record<WorkValue, Scene> = {
  salary: Salary,
  stability: Stability,
  creativity: Creativity,
  helping: Helping,
  remote: Remote,
  growth: Growth,
  prestige: Prestige,
};
