import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { showDate } from '@/lib/dates';
import { Card } from './components';
import { Text } from './Text';
import { colors, font, radius, space } from './theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
export type StepItem = { key: string; label: string; icon: IconName; date?: string | null; note?: string };

/** Application-status card: where things stand in one line, a progress bar, then every step on a line —
 *  done steps with their date, the current one highlighted with what happens now (and an action), the rest greyed. */
export function StatusSteps({
  eyebrow,
  title,
  steps,
  current,
  doneAll = false,
  progressLabel,
  action,
}: {
  eyebrow: string;
  title: string;
  steps: StepItem[];
  current: number; // index of the step in progress
  doneAll?: boolean;
  progressLabel: string; // e.g. "Step 2 of 6"
  action?: ReactNode;
}) {
  const share = doneAll ? 1 : current / Math.max(1, steps.length - 1);
  return (
    <Card>
      <Text style={{ color: colors.muted, fontSize: font.small }}>{eyebrow}</Text>
      <Text style={{ fontSize: font.hero, fontWeight: '800', lineHeight: font.hero + 6 }}>{title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(share * 100)}%`, height: '100%', backgroundColor: doneAll ? colors.good : colors.brand, borderRadius: 4 }} />
        </View>
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{progressLabel}</Text>
      </View>

      <View style={{ marginTop: space.s }}>
        {steps.map((s, i) => {
          const done = doneAll || i < current;
          const now = !doneAll && i === current;
          const last = i === steps.length - 1;
          return (
            <View key={s.key} style={{ flexDirection: 'row', gap: space.m }}>
              <View style={{ alignItems: 'center', width: 36 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: done ? colors.good : now ? colors.brand : colors.card,
                    borderWidth: done || now ? 0 : 2,
                    borderColor: colors.border,
                  }}
                >
                  <Ionicons name={done ? 'checkmark' : s.icon} size={18} color={done || now ? '#fff' : colors.muted} />
                </View>
                {!last && <View style={{ width: 2, flex: 1, minHeight: 14, backgroundColor: done ? colors.good : colors.border }} />}
              </View>
              <View
                style={[
                  { flex: 1, marginBottom: last ? 0 : space.s, gap: 2, paddingVertical: 6 },
                  now && { backgroundColor: colors.brandSoft, borderRadius: radius.card / 2, padding: space.m, marginTop: -4, gap: space.s },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
                  <Text style={{ fontSize: font.body + 1, fontWeight: now ? '800' : '600', color: done || now ? colors.text : colors.muted, flexShrink: 1 }}>{s.label}</Text>
                  {done && s.date && <Text style={{ fontSize: 13, color: colors.muted }}>{showDate(s.date.slice(0, 10))}</Text>}
                </View>
                {now && s.note && <Text style={{ color: colors.inkSoft, fontSize: font.small }}>{s.note}</Text>}
                {now && action}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
