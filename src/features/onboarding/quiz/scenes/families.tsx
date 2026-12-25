import { View } from 'react-native';
import { Avatar, Bar, Card, Column, Dot, Icon, Line, Move, Pill, Show, type Scene } from './kit';

/*
 * The role fields on "Which roles interest you?": each a small app screen of that work, drawn in once.
 * Once a role in the field is picked, it finishes one detail. Drawn for small tiles: few, bold parts.
 */

const Software: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    <View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        height: 14,
        backgroundColor: colors.surfaceAlt,
      }}
    />
    {[colors.danger, colors.warning, colors.success].map((c, i) => (
      <View
        key={i}
        style={{
          position: 'absolute',
          left: 8 + i * 9,
          top: 4,
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: c,
        }}
      />
    ))}
    <Dot icon="code-slash" size={24} color={colors.primaryText} bg={colors.primary} style={{ left: 10, top: 24 }} />
    {[
      { w: 50, c: colors.primary },
      { w: 36, c: colors.accent },
      { w: 44, c: colors.textMuted },
    ].map((l, i) => (
      <Bar key={i} p={build} at={[0.15 + i * 0.2, 0.4 + i * 0.2]} w={l.w} h={6} color={l.c} track={colors.surface} style={{ left: 42, top: 24 + i * 12 }} />
    ))}
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 13, top: 50 }}>
      <Dot icon="checkmark" size={18} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
    </Show>
  </Card>
);

const Data: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    {[16, 26, 20, 36, 44].map((h, i) => (
      <Column
        key={i}
        p={build}
        at={[0.05 + i * 0.12, 0.45 + i * 0.12]}
        w={12}
        h={h}
        left={12 + i * 17}
        base={62}
        color={i === 4 ? colors.accent : colors.primary}
        q={i === 4 ? pick : undefined}
        more={i === 4 ? 6 : 0}
        radius={3}
      />
    ))}
    <View
      style={{
        position: 'absolute',
        left: 8,
        top: 62,
        width: 88,
        height: 2,
        backgroundColor: colors.border,
      }}
    />
  </Card>
);

const Ai: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    <Dot icon="sparkles" size={26} color={colors.primaryText} bg={colors.primary} style={{ left: 10, top: 10 }} />
    <Show
      p={build}
      at={[0.15, 0.4]}
      style={{
        position: 'absolute',
        left: 42,
        top: 12,
        width: 54,
        height: 22,
        borderRadius: 11,
        backgroundColor: colors.primarySoft,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
      }}
    >
      {[0, 1, 2].map((i) => (
        <Show
          key={i}
          p={build}
          at={[0.3 + i * 0.1, 0.45 + i * 0.1]}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.primary,
          }}
        />
      ))}
    </Show>
    <Bar p={build} at={[0.55, 0.85]} w={84} h={6} color={colors.textMuted} track={colors.surface} style={{ left: 10, top: 46 }} />
    <Bar p={build} at={[0.65, 0.95]} w={60} h={6} color={colors.textMuted} track={colors.surface} style={{ left: 10, top: 58 }} />
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', right: 8, top: 54 }}>
      <Icon name="sparkles" size={14} color={colors.accent} style={{ position: 'relative' }} />
    </Show>
  </Card>
);

const Design: Scene = ({ build, pick, colors, dark }) => (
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
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: colors.accent,
      }}
    />
    <Move
      p={build}
      at={[0.25, 0.6]}
      turn={-30}
      fade
      style={{
        position: 'absolute',
        left: 34,
        top: 26,
        width: 26,
        height: 26,
        borderRadius: 6,
        backgroundColor: colors.primary,
      }}
    />
    {[colors.accent, colors.primary, colors.success].map((c, i) => (
      <Show
        key={i}
        p={build}
        at={[0.4 + i * 0.12, 0.6 + i * 0.12]}
        style={{
          position: 'absolute',
          left: 80,
          top: 10 + i * 18,
          width: 14,
          height: 14,
          borderRadius: 7,
          backgroundColor: c,
        }}
      />
    ))}
    <Bar p={pick} at={[0, 1]} w={58} h={6} color={colors.accent} track={colors.surface} style={{ left: 10, top: 60 }} />
  </Card>
);

const Business: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    <Dot icon="briefcase" size={26} color={colors.primaryText} bg={colors.primary} style={{ left: 10, top: 10 }} />
    <Line w={44} h={6} color={colors.text} style={{ left: 44, top: 14, opacity: 0.7 }} />
    <Line w={30} h={5} color={colors.border} style={{ left: 44, top: 26 }} />
    {/* The deal, signed. */}
    <Bar p={build} at={[0.35, 0.8]} w={60} h={4} color={colors.primary} track={colors.surfaceAlt} style={{ left: 10, top: 56 }} />
    <Move p={build} at={[0.35, 0.8]} x={-48} style={{ position: 'absolute', left: 66, top: 42 }}>
      <Icon name="pencil" size={14} color={colors.text} style={{ position: 'relative' }} />
    </Move>
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 78, top: 46 }}>
      <Dot icon="checkmark" size={18} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
    </Show>
  </Card>
);

const Marketing: Scene = ({ build, pick, colors, dark }) => (
  <>
    <Move p={build} at={[0, 0.35]} turn={-15} from={0.8} fade style={{ position: 'absolute', left: 8, top: 26 }}>
      <Dot icon="megaphone" size={32} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
    </Move>
    <Card colors={colors} dark={dark} style={{ left: 50, top: 8, width: 70, height: 68 }}>
      <Show
        p={build}
        at={[0.25, 0.5]}
        style={{
          position: 'absolute',
          left: 6,
          top: 6,
          right: 6,
          height: 30,
          borderRadius: 4,
          backgroundColor: colors.primarySoft,
        }}
      />
      <Line w={40} h={5} color={colors.textMuted} style={{ left: 6, top: 42 }} />
      <Show
        p={build}
        at={[0.55, 0.8]}
        style={{
          position: 'absolute',
          left: 6,
          top: 52,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <Icon name="heart" size={12} color={colors.danger} style={{ position: 'relative' }} />
        <Bar p={build} at={[0.6, 1]} w={30} h={4} color={colors.danger} track={colors.surfaceAlt} style={{ position: 'relative' }} />
      </Show>
    </Card>
    <Show p={pick} at={[0.2, 1]} style={{ position: 'absolute', left: 10, top: 8 }}>
      <Pill color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }}>
        {'+1k'}
      </Pill>
    </Show>
  </>
);

const Finance: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    <Dot icon="wallet" size={24} color={colors.primaryText} bg={colors.success} style={{ left: 10, top: 10 }} />
    <Line w={40} h={6} color={colors.text} style={{ left: 40, top: 14, opacity: 0.7 }} />
    {/* Coins stacking up. */}
    {[2, 3, 4].map((n, s) =>
      Array.from({ length: n }, (_, i) => (
        <Move
          key={`${s}-${i}`}
          p={build}
          at={[0.2 + s * 0.15 + i * 0.06, 0.38 + s * 0.15 + i * 0.06]}
          y={-8}
          fade
          style={{
            position: 'absolute',
            left: 14 + s * 26,
            top: 56 - i * 8,
            width: 20,
            height: 7,
            borderRadius: 4,
            backgroundColor: colors.warning,
          }}
        />
      )),
    )}
    <Show p={pick} at={[0.2, 1]} style={{ position: 'absolute', right: 8, top: 34 }}>
      <Pill color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }}>
        {'+12%'}
      </Pill>
    </Show>
  </Card>
);

const People: Scene = ({ build, pick, colors }) => (
  <>
    <Move p={build} at={[0, 0.35]} y={8} fade style={{ position: 'absolute', left: 50, top: 14 }}>
      <Avatar size={30} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Move>
    <Move p={build} at={[0.2, 0.55]} x={10} fade style={{ position: 'absolute', left: 20, top: 34 }}>
      <Avatar size={26} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
    </Move>
    <Move p={build} at={[0.3, 0.65]} x={-10} fade style={{ position: 'absolute', left: 82, top: 34 }}>
      <Avatar size={26} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
    </Move>
    <Show p={build} at={[0.6, 0.9]} style={{ position: 'absolute', left: 56, top: 52 }}>
      <Icon name="heart" size={18} color={colors.danger} style={{ position: 'relative' }} />
    </Show>
    {/* Someone new joins. */}
    <Move p={pick} at={[0, 1]} y={6} fade style={{ position: 'absolute', left: 96, top: 8 }}>
      <Dot icon="person-add" size={22} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Move>
  </>
);

const Operations: Scene = ({ build, pick, colors, dark }) => (
  <>
    {[0, 1, 2].map((i) => (
      <View key={i}>
        <Show p={build} at={[i * 0.25, 0.25 + i * 0.25]} style={{ position: 'absolute', left: 6 + i * 42, top: 26 }}>
          <Card
            colors={colors}
            dark={dark}
            style={{
              position: 'relative',
              left: 0,
              top: 0,
              width: 32,
              height: 32,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={(['cube', 'cog', 'checkmark-done'] as const)[i]} size={16} color={i === 2 ? colors.success : colors.primary} style={{ position: 'relative' }} />
          </Card>
        </Show>
        {i < 2 ? (
          <Bar p={build} at={[0.2 + i * 0.25, 0.32 + i * 0.25]} w={10} h={3} color={colors.borderStrong} track={colors.background} style={{ left: 38 + i * 42, top: 41 }} />
        ) : null}
      </View>
    ))}
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 108, top: 16 }}>
      <Dot icon="checkmark" size={16} color={colors.primaryText} bg={colors.success} style={{ position: 'relative' }} />
    </Show>
  </>
);

const Engineering: Scene = ({ build, pick, colors }) => (
  <>
    <View
      style={{
        position: 'absolute',
        left: 12,
        top: 6,
        width: 104,
        height: 72,
        borderRadius: 8,
        backgroundColor: colors.primarySoft,
        overflow: 'hidden',
      }}
    >
      {[0, 1, 2, 3].map((i) => (
        <View
          key={`v${i}`}
          style={{
            position: 'absolute',
            left: 20 + i * 22,
            top: 0,
            bottom: 0,
            width: 1,
            backgroundColor: colors.border,
          }}
        />
      ))}
      {[0, 1, 2].map((i) => (
        <View
          key={`h${i}`}
          style={{
            position: 'absolute',
            top: 18 + i * 18,
            left: 0,
            right: 0,
            height: 1,
            backgroundColor: colors.border,
          }}
        />
      ))}
      <Bar p={build} at={[0.1, 0.5]} w={72} h={5} color={colors.primary} track={colors.primarySoft} style={{ left: 12, top: 54 }} />
    </View>
    <Move p={build} at={[0.2, 0.9]} turn={-120} style={{ position: 'absolute', left: 48, top: 14 }}>
      <Icon name="cog" size={34} color={colors.primary} style={{ position: 'relative' }} />
    </Move>
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 92, top: 14 }}>
      <Dot icon="construct" size={20} color={colors.primaryText} bg={colors.accent} style={{ position: 'relative' }} />
    </Show>
  </>
);

const Healthcare: Scene = ({ build, pick, colors, dark }) => (
  <Card colors={colors} dark={dark} style={{ left: 12, top: 6, width: 104, height: 72 }}>
    <Dot icon="medkit" size={24} color={colors.primaryText} bg={colors.danger} style={{ left: 10, top: 10 }} />
    <Line w={40} h={6} color={colors.text} style={{ left: 40, top: 14, opacity: 0.7 }} />
    <Show p={build} at={[0.2, 0.5]} style={{ position: 'absolute', left: 8, top: 36 }}>
      <Icon name="pulse" size={30} color={colors.danger} style={{ position: 'relative' }} />
    </Show>
    <Bar p={build} at={[0.4, 0.9]} w={50} h={4} color={colors.dangerSoft} track={colors.surface} style={{ left: 40, top: 50 }} />
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', right: 8, top: 10 }}>
      <Icon name="heart" size={18} color={colors.danger} style={{ position: 'relative' }} />
    </Show>
  </Card>
);

const Education: Scene = ({ build, pick, colors }) => (
  <>
    <Move
      p={build}
      at={[0, 0.35]}
      y={8}
      fade
      style={{
        position: 'absolute',
        left: 30,
        top: 42,
        width: 68,
        height: 30,
        borderRadius: 4,
        backgroundColor: colors.primary,
        overflow: 'hidden',
      }}
    >
      {/* Two open pages. */}
      <View style={{ position: 'absolute', left: 4, top: 4, width: 28, height: 22, borderRadius: 2, backgroundColor: colors.surface }} />
      <View style={{ position: 'absolute', left: 36, top: 4, width: 28, height: 22, borderRadius: 2, backgroundColor: colors.surface }} />
    </Move>
    <Move p={build} at={[0.35, 0.8]} y={-16} turn={-15} fade style={{ position: 'absolute', left: 46, top: 8 }}>
      <Icon name="school" size={36} color={colors.text} style={{ position: 'relative' }} />
    </Move>
    <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 100, top: 12 }}>
      <Icon name="star" size={18} color={colors.accent} style={{ position: 'relative' }} />
    </Show>
  </>
);

const Product: Scene = ({ build, pick, colors, dark }) => (
  <>
    {[0, 1, 2].map((col) => (
      <View
        key={col}
        style={{
          position: 'absolute',
          left: 8 + col * 38,
          top: 8,
          width: 34,
          height: 68,
          borderRadius: 6,
          backgroundColor: colors.surfaceAlt,
        }}
      >
        {Array.from({ length: 3 - col }, (_, i) => (
          <Move key={i} p={build} at={[0.1 + col * 0.15 + i * 0.08, 0.4 + col * 0.15 + i * 0.08]} y={-6} fade style={{ position: 'absolute', left: 4, top: 6 + i * 20 }}>
            <Card
              colors={colors}
              dark={dark}
              style={{
                position: 'relative',
                left: 0,
                top: 0,
                width: 26,
                height: 16,
              }}
            >
              <View
                style={{
                  position: 'absolute',
                  left: 4,
                  top: 6,
                  width: 14,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: [colors.primary, colors.accent, colors.success][col],
                }}
              />
            </Card>
          </Move>
        ))}
      </View>
    ))}
    <Move p={pick} at={[0, 1]} y={10} fade style={{ position: 'absolute', left: 88, top: 50 }}>
      <Dot icon="rocket" size={22} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Move>
  </>
);

const Legal: Scene = ({ build, pick, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 24, top: 4, width: 64, height: 76 }}>
      <Line w={36} h={6} color={colors.text} style={{ left: 8, top: 10, opacity: 0.7 }} />
      {[0, 1, 2, 3].map((i) => (
        <Bar
          key={i}
          p={build}
          at={[0.1 + i * 0.12, 0.3 + i * 0.12]}
          w={i === 3 ? 30 : 48}
          h={4}
          color={colors.textMuted}
          track={colors.surface}
          style={{ left: 8, top: 24 + i * 10 }}
        />
      ))}
      <Show p={pick} at={[0, 1]} style={{ position: 'absolute', left: 38, top: 52 }}>
        <Icon name="ribbon" size={20} color={colors.accent} style={{ position: 'relative' }} />
      </Show>
    </Card>
    <Move p={build} at={[0.5, 0.9]} turn={-30} y={-6} fade style={{ position: 'absolute', left: 90, top: 30 }}>
      <Dot icon="hammer" size={26} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Move>
  </>
);

/** "Something else": their own role, typed into the search. */
export const OwnRole: Scene = ({ build, colors, dark }) => (
  <>
    <Card colors={colors} dark={dark} style={{ left: 10, top: 28, width: 108, height: 28, borderRadius: 14 }}>
      <Icon name="search" size={14} color={colors.textMuted} style={{ left: 8, top: 6 }} />
      <Bar p={build} at={[0.1, 0.7]} w={56} h={5} color={colors.text} track={colors.surface} style={{ left: 28, top: 11 }} />
    </Card>
    <Move p={build} at={[0.6, 0.95]} y={8} fade style={{ position: 'absolute', left: 92, top: 4 }}>
      <Dot icon="bulb" size={22} color={colors.warning} bg={colors.warningSoft} style={{ position: 'relative' }} />
    </Move>
    <Show p={build} at={[0.7, 1]} style={{ position: 'absolute', left: 10, top: 62 }}>
      <Dot icon="add" size={18} color={colors.primaryText} bg={colors.primary} style={{ position: 'relative' }} />
    </Show>
  </>
);

/** By the role family names in the catalog. A field without one shows its picture instead. */
export const FAMILY_SCENES: Partial<Record<string, Scene>> = {
  software: Software,
  data: Data,
  ai: Ai,
  design: Design,
  business: Business,
  marketing: Marketing,
  finance: Finance,
  people: People,
  operations: Operations,
  engineering: Engineering,
  healthcare: Healthcare,
  education: Education,
  product: Product,
  legal: Legal,
};

/** The family's drawing, if it has one; never an object's own methods (a family named "constructor"). */
export function familyScene(family: string): Scene | undefined {
  return Object.prototype.hasOwnProperty.call(FAMILY_SCENES, family) ? FAMILY_SCENES[family] : undefined;
}
