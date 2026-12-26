import { View } from 'react-native';
import type { InterestCardId } from '../../types';
import { Avatar, Bar, Card, Column, Dot, Icon, Line, Move, Pill, Show, Tick, type Scene } from './kit';

/*
 * The activity cards of "Which activities sound fun?": each one acts out its activity, once, as it
 * comes to the top of the pile (motion.story). A broken phone gets fixed and set up, a robot is put
 * together, a dip in a chart is found and explained, and so on.
 */

/** Fix a broken gadget or set up a new device: a cracked phone is mended, lights up and finishes setting up. */
const FixGadget: Scene = ({ build, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 44, top: 2, width: 40, height: 80, borderRadius: 9 }}>
      <View
        style={{
          position: 'absolute',
          left: 4,
          top: 8,
          width: 30,
          height: 60,
          borderRadius: 4,
          backgroundColor: colors.surfaceAlt,
        }}
      />
      {/* Broken: a warning on a dark screen, gone once it's fixed. */}
      <Show p={build} at={[0, 0.02]} out={[0.42, 0.52]} style={{ position: 'absolute', left: 11, top: 28 }}>
        <Icon name="warning" size={16} color={colors.danger} style={{ position: 'relative' }} />
      </Show>
      {/* Fixed: the screen lights and runs its setup. */}
      <Show
        p={build}
        at={[0.5, 0.62]}
        style={{
          position: 'absolute',
          left: 4,
          top: 8,
          width: 30,
          height: 60,
          borderRadius: 4,
          backgroundColor: colors.primarySoft,
        }}
      />
      <Show p={build} at={[0.56, 0.68]} style={{ position: 'absolute', left: 9, top: 16 }}>
        <Icon name="settings" size={20} color={colors.primary} style={{ position: 'relative' }} />
      </Show>
      <Bar p={build} at={[0.62, 0.86]} w={22} h={4} color={colors.primary} track={colors.surface} style={{ left: 8, top: 44 }} />
      <Tick p={build} at={[0.86, 0.96]} size={14} color={colors.success} mark={colors.primaryText} style={{ left: 12, top: 52 }} />
      <View
        style={{
          position: 'absolute',
          left: 15,
          top: 72,
          width: 10,
          height: 3,
          borderRadius: 2,
          backgroundColor: colors.border,
        }}
      />
    </Card>
    {/* The wrench comes in, turns the fix, and leaves. */}
    <Show p={build} at={[0.06, 0.16]} out={[0.5, 0.6]} style={{ position: 'absolute', left: 80, top: 30 }}>
      <Move p={build} at={[0.08, 0.44]} x={18} turn={-70} style={{ position: 'relative' }}>
        <Dot icon="build" size={26} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
      </Move>
    </Show>
    <Show p={build} at={[0.7, 0.82]} style={{ position: 'absolute', left: 92, top: 10 }}>
      <Dot icon="wifi" size={18} color={colors.success} bg={colors.successSoft} style={{ position: 'relative' }} />
    </Show>
    <Show p={build} at={[0.78, 0.9]} style={{ position: 'absolute', left: 18, top: 50 }}>
      <Dot icon="bluetooth" size={18} color={colors.primary} bg={colors.surface} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** Build something physical: a robot put together part by part, until its eyes light up. */
const BuildRobot: Scene = ({ build, colors }) => (
  <>
    {/* Feet, body, arms, head, antenna. */}
    <Move
      p={build}
      at={[0, 0.16]}
      y={8}
      fade
      style={{
        position: 'absolute',
        left: 50,
        top: 70,
        width: 10,
        height: 8,
        borderRadius: 2,
        backgroundColor: colors.textMuted,
      }}
    />
    <Move
      p={build}
      at={[0.04, 0.2]}
      y={8}
      fade
      style={{
        position: 'absolute',
        left: 68,
        top: 70,
        width: 10,
        height: 8,
        borderRadius: 2,
        backgroundColor: colors.textMuted,
      }}
    />
    <Move
      p={build}
      at={[0.14, 0.36]}
      y={-16}
      fade
      style={{
        position: 'absolute',
        left: 46,
        top: 42,
        width: 36,
        height: 28,
        borderRadius: 6,
        backgroundColor: colors.primary,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 10,
          top: 8,
          width: 16,
          height: 12,
          borderRadius: 3,
          backgroundColor: colors.primarySoft,
        }}
      />
    </Move>
    <Move
      p={build}
      at={[0.32, 0.5]}
      x={-14}
      fade
      style={{
        position: 'absolute',
        left: 38,
        top: 44,
        width: 8,
        height: 20,
        borderRadius: 4,
        backgroundColor: colors.primaryStrong,
      }}
    />
    <Move
      p={build}
      at={[0.36, 0.54]}
      x={14}
      fade
      style={{
        position: 'absolute',
        left: 82,
        top: 44,
        width: 8,
        height: 20,
        borderRadius: 4,
        backgroundColor: colors.primaryStrong,
      }}
    />
    <Move
      p={build}
      at={[0.48, 0.68]}
      y={-18}
      fade
      style={{
        position: 'absolute',
        left: 50,
        top: 18,
        width: 28,
        height: 22,
        borderRadius: 6,
        backgroundColor: colors.accent,
      }}
    >
      {/* Eyes, dark until it's finished. */}
      <View
        style={{
          position: 'absolute',
          left: 6,
          top: 7,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: colors.text,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 16,
          top: 7,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: colors.text,
        }}
      />
      <Show
        p={build}
        at={[0.84, 0.94]}
        style={{
          position: 'absolute',
          left: 6,
          top: 7,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: colors.successSoft,
        }}
      />
      <Show
        p={build}
        at={[0.84, 0.94]}
        style={{
          position: 'absolute',
          left: 16,
          top: 7,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: colors.successSoft,
        }}
      />
    </Move>
    <Show
      p={build}
      at={[0.66, 0.78]}
      style={{
        position: 'absolute',
        left: 63,
        top: 8,
        width: 2,
        height: 10,
        backgroundColor: colors.textMuted,
      }}
    />
    <Show
      p={build}
      at={[0.72, 0.84]}
      style={{
        position: 'absolute',
        left: 60,
        top: 4,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.success,
      }}
    />
    {/* The tools at work beside it. */}
    <Show p={build} at={[0.1, 0.22]} out={[0.8, 0.92]} style={{ position: 'absolute', left: 8, top: 34 }}>
      <Move p={build} at={[0.14, 0.7]} turn={-40} style={{ position: 'relative' }}>
        <Dot icon="hammer" size={24} color={colors.primaryText} bg={colors.warning} style={{ position: 'relative' }} />
      </Move>
    </Show>
    <Show p={build} at={[0.3, 0.42]} out={[0.8, 0.92]} style={{ position: 'absolute', left: 98, top: 30 }}>
      <Move p={build} at={[0.3, 0.76]} turn={50} style={{ position: 'relative' }}>
        <Dot icon="construct" size={22} color={colors.primary} bg={colors.primarySoft} style={{ position: 'relative' }} />
      </Move>
    </Show>
    <Show p={build} at={[0.88, 1]} style={{ position: 'absolute', left: 96, top: 8 }}>
      <Icon name="sparkles" size={18} color={colors.accent} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** Dig into data to find out why something happened: a dip in a chart, a magnifier on it, and the reason. */
const DigIntoData: Scene = ({ build, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 8, top: 4, width: 112, height: 76 }}>
    <Line w={40} color={colors.text} style={{ left: 8, top: 8, opacity: 0.7 }} />
    <Line w={24} color={colors.border} style={{ left: 8, top: 16 }} />
    {[22, 26, 30, 10, 28, 32].map((h, i) => (
      <Column key={i} p={build} at={[0.04 + i * 0.06, 0.24 + i * 0.06]} w={10} h={h} left={10 + i * 16} base={68} color={i === 3 ? colors.danger : colors.primary} />
    ))}
    {/* The magnifier glides in and stops over the dip, which shows through its lens. */}
    <Show p={build} at={[0.4, 0.48]} style={{ position: 'absolute', left: 50, top: 40 }}>
      <Move p={build} at={[0.4, 0.72]} x={46} y={-18} style={{ position: 'relative' }}>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: 3,
            borderColor: colors.text,
          }}
        />
        <View
          style={{
            position: 'absolute',
            left: 21,
            top: 22,
            width: 4,
            height: 11,
            borderRadius: 2,
            backgroundColor: colors.text,
            transform: [{ rotate: '-45deg' }],
          }}
        />
      </Move>
    </Show>
    {/* Above the magnifier, saying how big the dip was. */}
    <Show p={build} at={[0.72, 0.84]} style={{ position: 'absolute', left: 50, top: 24 }}>
      <Pill color={colors.primaryText} bg={colors.danger} style={{ position: 'relative' }}>
        {'−18%'}
      </Pill>
    </Show>
    {/* Found it: the cause. */}
    <Show
      p={build}
      at={[0.84, 0.96]}
      style={{
        position: 'absolute',
        right: 6,
        top: 4,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 4,
        height: 16,
        borderRadius: 8,
        backgroundColor: colors.warningSoft,
      }}
    >
      <Icon name="bulb" size={11} color={colors.warning} style={{ position: 'relative' }} />
      <View
        style={{
          width: 18,
          height: 3,
          borderRadius: 2,
          backgroundColor: colors.warning,
        }}
      />
    </Show>
  </Card>
);

/** Solve a tricky logic puzzle or coding problem: a bug in the code is found and fixed, and the last piece fits. */
const SolvePuzzle: Scene = ({ build, colors, dark }) => {
  const lines = [
    { indent: 0, w: 40, color: colors.primary },
    { indent: 8, w: 30, color: colors.textMuted },
    { indent: 8, w: 44, color: colors.accent },
    { indent: 16, w: 26, color: colors.textMuted },
    { indent: 0, w: 14, color: colors.primary },
  ];
  return (
    <>
      <Card colors={colors} dark={dark} style={{ left: 8, top: 6, width: 96, height: 72 }}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            height: 12,
            backgroundColor: colors.surfaceAlt,
          }}
        />
        {[colors.danger, colors.warning, colors.success].map((c, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: 6 + i * 8,
              top: 4,
              width: 5,
              height: 5,
              borderRadius: 3,
              backgroundColor: c,
            }}
          />
        ))}
        {lines.map((l, i) => (
          <Show
            key={i}
            p={build}
            at={[0.04 + i * 0.07, 0.14 + i * 0.07]}
            style={{
              position: 'absolute',
              left: 16 + l.indent,
              top: 18 + i * 10,
            }}
          >
            <View
              style={{
                width: l.w,
                height: 4,
                borderRadius: 2,
                backgroundColor: l.color,
              }}
            />
          </Show>
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: 6,
              top: 18 + i * 10,
              width: 4,
              height: 4,
              borderRadius: 1,
              backgroundColor: colors.border,
            }}
          />
        ))}
        {/* Line 3 is the bug: marked red, then fixed and ticked. */}
        <Show
          p={build}
          at={[0.4, 0.48]}
          out={[0.62, 0.7]}
          style={{
            position: 'absolute',
            left: 2,
            top: 36,
            width: 92,
            height: 12,
            borderRadius: 3,
            backgroundColor: colors.dangerSoft,
          }}
        >
          <Icon name="bug" size={10} color={colors.danger} style={{ right: 4, top: 1 }} />
        </Show>
        <Show
          p={build}
          at={[0.66, 0.76]}
          style={{
            position: 'absolute',
            left: 2,
            top: 36,
            width: 92,
            height: 12,
            borderRadius: 3,
            backgroundColor: colors.successSoft,
          }}
        >
          <Icon name="checkmark" size={10} color={colors.success} style={{ right: 4, top: 1 }} />
        </Show>
        <Show
          p={build}
          at={[0.66, 0.76]}
          style={{
            position: 'absolute',
            left: 24,
            top: 40,
            width: 44,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.success,
          }}
        />
      </Card>
      {/* The last puzzle piece slides into its place. */}
      <View
        style={{
          position: 'absolute',
          left: 98,
          top: 46,
          width: 26,
          height: 26,
          borderRadius: 6,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: colors.borderStrong,
        }}
      />
      <Move p={build} at={[0.72, 0.94]} x={0} y={-30} turn={30} fade style={{ position: 'absolute', left: 99, top: 47 }}>
        <Icon name="extension-puzzle" size={24} color={colors.accent} style={{ position: 'relative' }} />
      </Move>
    </>
  );
};

/** Design a poster, logo or app screen: an artboard laid out piece by piece, then the brush adds the colour. */
const Design: Scene = ({ build, colors, dark }) => (
  <>
    {/* Swatches on a toolbar. */}
    <View
      style={{
        position: 'absolute',
        left: 8,
        top: 10,
        width: 18,
        height: 64,
        borderRadius: 9,
        backgroundColor: colors.surfaceAlt,
      }}
    />
    {[colors.accent, colors.primary, colors.success, colors.warning].map((c, i) => (
      <Show
        key={i}
        p={build}
        at={[0.02 + i * 0.05, 0.12 + i * 0.05]}
        style={{
          position: 'absolute',
          left: 12,
          top: 15 + i * 14,
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: c,
        }}
      />
    ))}
    <Card colors={colors} dark={dark} style={{ left: 36, top: 4, width: 60, height: 76 }}>
      <Move
        p={build}
        at={[0.14, 0.34]}
        from={0.6}
        fade
        style={{
          position: 'absolute',
          left: 22,
          top: 8,
          width: 16,
          height: 16,
          borderRadius: 8,
          backgroundColor: colors.accent,
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: 4,
            top: 4,
            width: 8,
            height: 8,
            borderRadius: 2,
            backgroundColor: colors.surface,
            transform: [{ rotate: '45deg' }],
          }}
        />
      </Move>
      <Bar p={build} at={[0.3, 0.44]} w={40} h={5} color={colors.text} track={colors.surface} style={{ left: 10, top: 30 }} />
      <Bar p={build} at={[0.36, 0.5]} w={28} h={3} color={colors.border} track={colors.surface} style={{ left: 16, top: 39 }} />
      <Show
        p={build}
        at={[0.44, 0.58]}
        style={{
          position: 'absolute',
          left: 8,
          top: 46,
          width: 44,
          height: 12,
          borderRadius: 3,
          backgroundColor: colors.primarySoft,
        }}
      />
      <Show
        p={build}
        at={[0.52, 0.64]}
        style={{
          position: 'absolute',
          left: 16,
          top: 62,
          width: 28,
          height: 8,
          borderRadius: 4,
          backgroundColor: colors.border,
        }}
      />
      {/* The brush paints the button. */}
      <Bar p={build} at={[0.74, 0.9]} w={28} h={8} color={colors.primary} track={colors.border} style={{ left: 16, top: 62 }} />
    </Card>
    <Move p={build} at={[0.6, 0.9]} x={-62} y={-40} style={{ position: 'absolute', left: 92, top: 56 }}>
      <Show p={build} at={[0.58, 0.66]} style={{ position: 'relative' }}>
        <Icon name="brush" size={20} color={colors.text} style={{ position: 'relative' }} />
      </Show>
    </Move>
    <Show p={build} at={[0.88, 1]} style={{ position: 'absolute', left: 104, top: 8 }}>
      <Icon name="sparkles" size={16} color={colors.accent} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** Write a story, video script or blog post: lines written one after another, a video still, then it's published. */
const Write: Scene = ({ build, colors, dark }) => {
  const rows = [
    { top: 10, w: 44, h: 5, color: colors.text },
    { top: 24, w: 60, h: 3, color: colors.textMuted },
    { top: 32, w: 54, h: 3, color: colors.textMuted },
    { top: 40, w: 60, h: 3, color: colors.textMuted },
    { top: 48, w: 36, h: 3, color: colors.textMuted },
  ];
  const step = 0.13;
  return (
    <>
      <Card colors={colors} dark={dark} style={{ left: 14, top: 4, width: 76, height: 76 }}>
        {rows.map((r, i) => (
          <Bar key={i} p={build} at={[0.06 + i * step, 0.06 + (i + 1) * step]} w={r.w} h={r.h} color={r.color} track={colors.surface} style={{ left: 8, top: r.top }} />
        ))}
        <Show
          p={build}
          at={[0.78, 0.9]}
          style={{
            position: 'absolute',
            left: 8,
            top: 58,
            flexDirection: 'row',
            gap: 4,
          }}
        >
          {/* A post, a script: the kinds of writing. */}
          <Dot icon="newspaper" size={14} color={colors.primary} bg={colors.primarySoft} style={{ position: 'relative' }} />
          <Dot icon="film" size={14} color={colors.accent} bg={colors.accentSoft} style={{ position: 'relative' }} />
        </Show>
      </Card>
      {/* The pencil follows the end of the line being written. */}
      <Move p={build} at={[0.06, 0.72]} x={-40} y={-30} style={{ position: 'absolute', left: 50, top: 42 }}>
        <Show p={build} at={[0.02, 0.08]} out={[0.72, 0.8]} style={{ position: 'relative' }}>
          <Icon name="pencil" size={16} color={colors.accent} style={{ position: 'relative' }} />
        </Show>
      </Move>
      <Show
        p={build}
        at={[0.5, 0.64]}
        style={{
          position: 'absolute',
          left: 94,
          top: 10,
          width: 28,
          height: 22,
          borderRadius: 4,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="play" size={12} color={colors.primaryText} style={{ position: 'relative' }} />
      </Show>
      <Show p={build} at={[0.86, 0.98]} style={{ position: 'absolute', left: 94, top: 40 }}>
        <Dot icon="paper-plane" size={22} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
      </Show>
    </>
  );
};

/** Help a friend learn something new: steps on a board ticked off together, until the idea clicks. */
const HelpLearn: Scene = ({ build, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 28, top: 4, width: 72, height: 46 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ position: 'absolute', left: 6, top: 6 + i * 13 }}>
          <Show p={build} at={[0.06 + i * 0.12, 0.16 + i * 0.12]} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: colors.primarySoft,
              }}
            />
            <View
              style={{
                width: 30 + (i % 2) * 10,
                height: 3,
                borderRadius: 2,
                backgroundColor: colors.textMuted,
              }}
            />
          </Show>
          <Tick p={build} at={[0.44 + i * 0.12, 0.52 + i * 0.12]} size={10} color={colors.success} mark={colors.primaryText} style={{ left: 0, top: 0 }} />
        </View>
      ))}
    </Card>
    <Move p={build} at={[0, 0.2]} x={-10} fade style={{ position: 'absolute', left: 24, top: 56 }}>
      <Avatar size={24} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Move>
    <Move p={build} at={[0.04, 0.24]} x={10} fade style={{ position: 'absolute', left: 80, top: 56 }}>
      <Avatar size={24} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
    </Move>
    {/* Pointing at the board, then the friend gets it. */}
    <Show p={build} at={[0.2, 0.3]} out={[0.82, 0.9]} style={{ position: 'absolute', left: 50, top: 60 }}>
      <Move p={build} at={[0.22, 0.4]} x={-10} style={{ position: 'relative' }}>
        <Icon name="arrow-forward" size={16} color={colors.textMuted} style={{ position: 'relative' }} />
      </Move>
    </Show>
    <Move p={build} at={[0.82, 0.96]} y={8} fade style={{ position: 'absolute', left: 104, top: 36 }}>
      <Dot icon="bulb" size={20} color={colors.warning} bg={colors.warningSoft} style={{ position: 'relative' }} />
    </Move>
    <Show p={build} at={[0.88, 1]} style={{ position: 'absolute', left: 50, top: 60 }}>
      <Icon name="happy" size={16} color={colors.success} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** Listen to someone's problem and help them through it: a worried message, a caring reply, a happier one. */
const Listen: Scene = ({ build, colors }) => {
  const bubble = (bg: string) => ({
    height: 18,
    borderRadius: 9,
    backgroundColor: bg,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 8,
    gap: 4,
  });
  return (
    <>
      <Avatar size={18} color={colors.primaryText} bg={colors.accent} style={{ left: 6, top: 8 }} />
      <Avatar size={18} color={colors.primaryText} bg={colors.primary} style={{ right: 6, top: 34 }} />
      {/* Theirs: worried. */}
      <Show
        p={build}
        at={[0.02, 0.16]}
        style={{
          position: 'absolute',
          left: 28,
          top: 8,
          width: 64,
          ...bubble(colors.surfaceAlt),
        }}
      >
        <Icon name="sad-outline" size={12} color={colors.textMuted} style={{ position: 'relative' }} />
        <View
          style={{
            width: 36,
            height: 3,
            borderRadius: 2,
            backgroundColor: colors.textMuted,
          }}
        />
      </Show>
      {/* Yours: listening, then answering kindly. */}
      <Show
        p={build}
        at={[0.26, 0.34]}
        out={[0.5, 0.56]}
        style={{
          position: 'absolute',
          right: 28,
          top: 34,
          width: 34,
          ...bubble(colors.primarySoft),
        }}
      >
        {[0, 1, 2].map((i) => (
          <Show
            key={i}
            p={build}
            at={[0.3 + i * 0.05, 0.36 + i * 0.05]}
            style={{
              width: 4,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.primary,
            }}
          />
        ))}
      </Show>
      <Show
        p={build}
        at={[0.54, 0.66]}
        style={{
          position: 'absolute',
          right: 28,
          top: 34,
          width: 70,
          ...bubble(colors.primary),
        }}
      >
        <Icon name="heart" size={11} color={colors.primaryText} style={{ position: 'relative' }} />
        <View
          style={{
            width: 42,
            height: 3,
            borderRadius: 2,
            backgroundColor: colors.primaryText,
            opacity: 0.85,
          }}
        />
      </Show>
      {/* Theirs again: better. */}
      <Show
        p={build}
        at={[0.78, 0.9]}
        style={{
          position: 'absolute',
          left: 28,
          top: 60,
          width: 52,
          ...bubble(colors.successSoft),
        }}
      >
        <Icon name="happy" size={12} color={colors.success} style={{ position: 'relative' }} />
        <View
          style={{
            width: 24,
            height: 3,
            borderRadius: 2,
            backgroundColor: colors.success,
          }}
        />
      </Show>
      <Show p={build} at={[0.86, 0.98]} style={{ position: 'absolute', left: 6, top: 60 }}>
        <Avatar size={18} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
      </Show>
    </>
  );
};

/** Lead a team project and make the big decisions: option A is chosen, and the team's tasks get done. */
const Lead: Scene = ({ build, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 8, top: 4, width: 66, height: 38 }}>
      {(['A', 'B'] as const).map((label, i) => (
        <View
          key={label}
          style={{
            position: 'absolute',
            left: 6,
            top: 6 + i * 15,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Pill color={colors.textMuted} bg={colors.surfaceAlt} style={{ position: 'relative' }}>
            {label}
          </Pill>
          <View
            style={{
              width: 26,
              height: 3,
              borderRadius: 2,
              backgroundColor: colors.border,
            }}
          />
        </View>
      ))}
      <Show
        p={build}
        at={[0.24, 0.34]}
        style={{
          position: 'absolute',
          left: 3,
          top: 3,
          width: 60,
          height: 15,
          borderRadius: 4,
          borderWidth: 1.5,
          borderColor: colors.primary,
        }}
      />
      <Tick p={build} at={[0.3, 0.4]} size={12} color={colors.primary} mark={colors.primaryText} style={{ left: 48, top: 4 }} />
    </Card>
    {/* The leader, flag in hand. */}
    <Avatar size={26} color={colors.primaryText} bg={colors.primary} style={{ left: 86, top: 10 }} />
    <Move p={build} at={[0.02, 0.2]} y={6} turn={-20} fade style={{ position: 'absolute', left: 104, top: 2 }}>
      <Icon name="flag" size={16} color={colors.accent} style={{ position: 'relative' }} />
    </Move>
    {/* The team gets going on the plan. */}
    {[0, 1, 2].map((i) => (
      <View key={i} style={{ position: 'absolute', left: 8 + i * 40, top: 50 }}>
        <Show p={build} at={[0.36 + i * 0.06, 0.46 + i * 0.06]} style={{ position: 'relative' }}>
          <Avatar size={16} color={colors.primaryText} bg={i === 1 ? colors.success : colors.accent} style={{ position: 'relative' }} />
        </Show>
        <Bar p={build} at={[0.5 + i * 0.08, 0.8 + i * 0.06]} w={30} h={4} color={colors.success} track={colors.surfaceAlt} style={{ left: 0, top: 22 }} />
        <Tick p={build} at={[0.8 + i * 0.06, 0.88 + i * 0.06]} size={12} color={colors.success} mark={colors.primaryText} style={{ left: 18, top: 2 }} />
      </View>
    ))}
  </>
);

/** Pitch an idea and convince people to back it: a slide with the idea, nods from the room, a backing that fills. */
const Pitch: Scene = ({ build, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 22, top: 2, width: 84, height: 46 }}>
      <Dot icon="bulb" size={18} color={colors.warning} bg={colors.warningSoft} style={{ left: 6, top: 6 }} />
      <Line w={28} color={colors.text} style={{ left: 28, top: 10, opacity: 0.7 }} />
      <Line w={20} color={colors.border} style={{ left: 28, top: 18 }} />
      {[8, 12, 18].map((h, i) => (
        <Column key={i} p={build} at={[0.06 + i * 0.08, 0.26 + i * 0.08]} w={8} h={h} left={50 + i * 11} base={40} color={i === 2 ? colors.success : colors.primary} />
      ))}
    </Card>
    {/* The presenter, and three people who come round to it. */}
    <Avatar size={20} color={colors.primaryText} bg={colors.primary} style={{ left: 4, top: 56 }} />
    {[0, 1, 2].map((i) => (
      <View key={i} style={{ position: 'absolute', left: 52 + i * 24, top: 62 }}>
        <Avatar size={16} color={colors.primaryText} bg={colors.textMuted} style={{ position: 'relative' }} />
        <Move p={build} at={[0.46 + i * 0.1, 0.6 + i * 0.1]} y={6} fade style={{ position: 'absolute', left: 2, top: -14 }}>
          <Icon name="thumbs-up" size={12} color={colors.success} style={{ position: 'relative' }} />
        </Move>
      </View>
    ))}
    <Bar p={build} at={[0.5, 0.92]} w={76} h={4} color={colors.success} track={colors.surfaceAlt} style={{ left: 28, top: 80 }} />
    <Show p={build} at={[0.88, 1]} style={{ position: 'absolute', left: 4, top: 40 }}>
      <Icon name="checkmark-circle" size={14} color={colors.success} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** Organize a messy spreadsheet into a clean system: scattered cells slide into a tidy table with a header. */
const Organize: Scene = ({ build, colors, dark }) => {
  const cell = (row: number, col: number) => ({
    left: 8 + col * 30,
    top: 22 + row * 14,
  });
  const mess = [
    { x: 14, y: 20, turn: 24 },
    { x: -8, y: 30, turn: -18 },
    { x: 20, y: -6, turn: 12 },
    { x: -16, y: 10, turn: -30 },
    { x: 10, y: -14, turn: 20 },
    { x: -20, y: -4, turn: -12 },
    { x: 6, y: 18, turn: 30 },
    { x: -12, y: -18, turn: -22 },
    { x: 18, y: 6, turn: 16 },
  ];
  const tint = [colors.primarySoft, colors.accentSoft, colors.successSoft];
  return (
    <Card colors={colors} dark={dark} style={{ left: 8, top: 4, width: 112, height: 76 }}>
      <Bar p={build} at={[0.56, 0.72]} w={96} h={10} color={colors.primary} track={colors.surface} style={{ left: 8, top: 7 }} />
      {mess.map((m, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        return (
          <Move
            key={i}
            p={build}
            at={[0.08 + i * 0.04, 0.4 + i * 0.03]}
            x={m.x}
            y={m.y}
            turn={m.turn}
            style={{
              position: 'absolute',
              ...cell(row, col),
              width: 26,
              height: 10,
              borderRadius: 2,
              backgroundColor: tint[col],
            }}
          />
        );
      })}
      {[0, 1, 2].map((row) => (
        <Tick key={row} p={build} at={[0.72 + row * 0.08, 0.8 + row * 0.08]} size={10} color={colors.success} mark={colors.primaryText} style={{ left: 98, top: 22 + row * 14 }} />
      ))}
      <Show
        p={build}
        at={[0.6, 0.72]}
        style={{
          position: 'absolute',
          left: 8,
          top: 66,
          width: 96,
          height: 1,
          backgroundColor: colors.border,
        }}
      />
    </Card>
  );
};

/** Plan an event down to every detail and deadline: the date is set, the checklist is done, the reminder is on. */
const Plan: Scene = ({ build, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 6, top: 6, width: 56, height: 66 }}>
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          height: 14,
          backgroundColor: colors.accent,
        }}
      />
      {Array.from({ length: 12 }, (_, i) => (
        <Show
          key={i}
          p={build}
          at={[0.02 + i * 0.015, 0.1 + i * 0.015]}
          style={{
            position: 'absolute',
            left: 7 + (i % 4) * 12,
            top: 22 + Math.floor(i / 4) * 13,
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.border,
          }}
        />
      ))}
      {/* The day is circled and flagged. */}
      <Move
        p={build}
        at={[0.26, 0.42]}
        from={0.5}
        fade
        style={{
          position: 'absolute',
          left: 27,
          top: 30,
          width: 16,
          height: 16,
          borderRadius: 8,
          borderWidth: 2,
          borderColor: colors.primary,
        }}
      />
      <Move p={build} at={[0.36, 0.5]} y={6} fade style={{ position: 'absolute', left: 38, top: 20 }}>
        <Icon name="flag" size={12} color={colors.primary} style={{ position: 'relative' }} />
      </Move>
    </Card>
    <Card colors={colors} dark={dark} style={{ left: 68, top: 6, width: 54, height: 50 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ position: 'absolute', left: 6, top: 8 + i * 13 }}>
          <Tick p={build} at={[0.48 + i * 0.1, 0.56 + i * 0.1]} size={10} color={colors.success} mark={colors.primaryText} style={{ left: 0, top: 0 }} />
          <View
            style={{
              position: 'absolute',
              left: 14,
              top: 3,
              width: 26 - (i % 2) * 8,
              height: 3,
              borderRadius: 2,
              backgroundColor: colors.textMuted,
            }}
          />
        </View>
      ))}
    </Card>
    {/* And the deadline reminder. */}
    <Move p={build} at={[0.82, 0.96]} y={6} fade style={{ position: 'absolute', left: 84, top: 60 }}>
      <Dot icon="alarm" size={20} color={colors.primaryText} bg={colors.danger} style={{ position: 'relative' }} />
    </Move>
    <Show p={build} at={[0.86, 0.98]} style={{ position: 'absolute', left: 108, top: 63 }}>
      <Dot icon="hourglass" size={14} color={colors.danger} bg={colors.dangerSoft} style={{ position: 'relative' }} />
    </Show>
  </>
);

export const ACTIVITY_SCENES: Record<InterestCardId, Scene> = {
  r1: FixGadget,
  r2: BuildRobot,
  i1: DigIntoData,
  i2: SolvePuzzle,
  a1: Design,
  a2: Write,
  s1: HelpLearn,
  s2: Listen,
  e1: Lead,
  e2: Pitch,
  c1: Organize,
  c2: Plan,
};
