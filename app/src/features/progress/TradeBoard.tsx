import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import { showDate } from '@/lib/dates';
import { useApi } from '@/lib/useApi';
import type { Trade } from '@/lib/types';
import { BigButton, Card, Muted, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font, radius, space } from '@/ui/theme';

type State = 'not_started' | 'ongoing' | 'done';
type Row = { trade: Trade; state: State; step: string | null; steps: string[]; changed_at: string | null };

const LOOK: Record<State, { icon: React.ComponentProps<typeof Ionicons>['name']; color: string }> = {
  not_started: { icon: 'ellipse-outline', color: colors.muted },
  ongoing: { icon: 'construct', color: colors.brand },
  done: { icon: 'checkmark-circle', color: colors.good },
};

/** Which work is going on, and at which step (civil: marking → foundation → basement → …).
 *  The owner opens a trade and taps the step the site is on now; earlier steps count as done. */
export function TradeBoard({ projectId, editable = false }: { projectId: string; editable?: boolean }) {
  const { t } = useTranslation();
  const board = useApi<Row[]>(`/projects/${projectId}/trades`);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<Trade | null>(null);
  const [failed, setFailed] = useState(false);
  const data = rows ?? board.data ?? [];

  // Show the tap at once; save in the background and undo it only if saving fails.
  async function save(trade: Trade, body: { state?: State; step?: string }) {
    const before = data;
    setFailed(false);
    setRows(data.map((r) => (r.trade === trade ? { ...r, state: body.state ?? 'ongoing', step: body.step ?? null, changed_at: new Date().toISOString() } : r)));
    try {
      setRows(await api<Row[]>(`/projects/${projectId}/trades/${trade}`, { method: 'PUT', body }));
    } catch {
      setRows(before);
      setFailed(true);
    }
  }

  return (
    <Card>
      <Title>{t('work.title')}</Title>
      {editable && <Muted>{t('work.tapHint')}</Muted>}
      {data.map((r) => {
        const look = LOOK[r.state];
        const at = r.step ? r.steps.indexOf(r.step) : -1;
        const isOpen = editable && open === r.trade;
        const sub =
          r.state === 'ongoing' && r.step
            ? t('work.stepOf', { step: t(`work.step_${r.step}`), n: at + 1, total: r.steps.length })
            : t(`work.${r.state}`);
        return (
          <View key={r.trade} style={{ gap: space.s, paddingVertical: space.s, borderTopWidth: 1, borderColor: colors.border }}>
            <Pressable
              disabled={!editable}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              onPress={() => setOpen(isOpen ? null : r.trade)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
            >
              <Ionicons name={look.icon} size={24} color={look.color} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: font.body + 1, fontWeight: '700' }}>{t(`trade.${r.trade}`)}</Text>
                <Text style={{ color: r.state === 'not_started' ? colors.muted : look.color, fontSize: font.small, fontWeight: '600' }}>{sub}</Text>
              </View>
              {editable && <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />}
            </Pressable>
            {r.state === 'ongoing' && at >= 0 && (
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {r.steps.map((s, i) => (
                  <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < at ? colors.good : i === at ? colors.brand : colors.track }} />
                ))}
              </View>
            )}
            {isOpen && (
              <View style={{ gap: 4 }}>
                {r.steps.map((s, i) => {
                  const done = r.state === 'done' || (at >= 0 && i < at);
                  const now = r.state === 'ongoing' && i === at;
                  return (
                    <Pressable
                      key={s}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: now }}
                      onPress={() => void save(r.trade, { step: s })}
                      style={({ pressed }) => [
                        { flexDirection: 'row', alignItems: 'center', gap: space.s, padding: 10, borderRadius: radius.card / 2, backgroundColor: now ? colors.brandSoft : 'transparent' },
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Ionicons name={done ? 'checkmark-circle' : now ? 'radio-button-on' : 'radio-button-off'} size={22} color={done ? colors.good : now ? colors.brand : colors.muted} />
                      <Text style={{ flex: 1, fontWeight: now ? '800' : '500', color: done || now ? colors.text : colors.muted }}>{t(`work.step_${s}`)}</Text>
                      {now && <Text style={{ color: colors.brand, fontSize: 13, fontWeight: '700' }}>{t('work.now')}</Text>}
                    </Pressable>
                  );
                })}
                <View style={{ flexDirection: 'row', gap: space.s }}>
                  <View style={{ flex: 1 }}>
                    <BigButton label={t('work.markDone', { trade: t(`trade.${r.trade}`) })} icon="checkmark-done" variant={r.state === 'done' ? 'primary' : 'secondary'} onPress={() => void save(r.trade, { state: 'done' })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <BigButton label={t('work.not_started')} icon="refresh" variant="secondary" onPress={() => void save(r.trade, { state: 'not_started' })} />
                  </View>
                </View>
              </View>
            )}
            {r.changed_at && r.state !== 'not_started' && <Muted>{t('work.since', { date: showDate(r.changed_at.slice(0, 10)) })}</Muted>}
          </View>
        );
      })}
      {failed && <Muted>{t('work.notSaved')}</Muted>}
    </Card>
  );
}
