import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ExtrasEditor } from '@/features/quotes/ExtrasEditor';
import { MoneyField } from '@/features/quotes/fields';
import { api, ApiError, postFile } from '@/lib/api';
import { openUrl } from '@/lib/share';
import { useApi } from '@/lib/useApi';
import type { Catalog, ExtraLine, TierInfo } from '@/lib/types';
import { BigButton, Card, ErrorText, Field, Loading, Muted, Screen, SectionTitle, Title } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, space } from '@/ui/theme';

function TierCard({ tier, onSaved }: { tier: TierInfo; onSaved: () => void }) {
  const { t } = useTranslation();
  const [x, setX] = useState(tier);
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  return (
    <Card>
      <Field label={t('quote.tierName')} value={x.name} onChangeText={(v) => { setX({ ...x, name: v }); setState('idle'); }} />
      <MoneyField label={t('quote.premiumPerSqft')} paise={x.premium_per_sqft_paise || null} onChange={(p) => { setX({ ...x, premium_per_sqft_paise: p ?? 0 }); setState('idle'); }} />
      <Field label={t('owner.notes')} value={x.note} onChangeText={(v) => { setX({ ...x, note: v }); setState('idle'); }} />
      <BigButton
        label={state === 'saved' ? t('quote.saved') : t('common.save')}
        icon="checkmark"
        variant="secondary"
        busy={state === 'busy'}
        onPress={async () => {
          setState('busy');
          await api(`/quote-tiers/${x.id}`, { method: 'PUT', body: x });
          setState('saved');
          onSaved();
        }}
      />
    </Card>
  );
}

/** Owner's catalog: tiers and rates, the "not included" list, every item with its options, and the spreadsheet. */
export default function CatalogScreen() {
  const { t } = useTranslation();
  const { data, reload } = useApi<Catalog>('/catalog');
  const [extras, setExtras] = useState<ExtraLine[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);

  useEffect(() => {
    if (data && extras === null) setExtras(data.tiers[0]?.extras ?? []);
  }, [data, extras]);

  if (!data || extras === null) return <Loading />;

  async function download() {
    setBusy('down');
    try {
      const { url } = await api<{ url: string }>('/exports/link', { method: 'POST', body: { kind: 'catalog' } });
      openUrl(url);
    } finally {
      setBusy(null);
    }
  }

  async function upload() {
    const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    setBusy('up');
    setMsg(null);
    setProblems([]);
    try {
      const c = await postFile<Catalog>('/catalog/spreadsheet', { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream', webFile: a.file });
      setMsg(t('quote.imported', { n: c.items.length }));
      await reload();
    } catch (e) {
      const d = e instanceof ApiError ? (e.detail as { problems?: string[] }) : null;
      setProblems(d?.problems ?? [(e as Error).message]);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Muted>{t('quote.catalogHint')}</Muted>

      <SectionTitle icon="layers-outline">{t('quote.tiers')}</SectionTitle>
      {data.tiers.map((x) => <TierCard key={x.id} tier={x} onSaved={reload} />)}

      <SectionTitle icon="grid-outline">{t('quote.spreadsheet')}</SectionTitle>
      <Card>
        <Muted>{t('quote.spreadsheetHint')}</Muted>
        <BigButton label={t('quote.download')} icon="download" variant="secondary" busy={busy === 'down'} onPress={download} />
        <BigButton label={t('quote.import')} icon="cloud-upload" busy={busy === 'up'} onPress={upload} />
        {msg && <Text style={{ color: colors.good, fontWeight: '600' }}>{msg}</Text>}
        {problems.length > 0 && (
          <>
            <ErrorText>{t('quote.importFailed')}</ErrorText>
            {problems.map((p, i) => <Muted key={i}>{`• ${p}`}</Muted>)}
          </>
        )}
      </Card>

      {data.groups.map((g) => (
        <View key={g} style={{ gap: space.s }}>
          <SectionTitle icon="list">{g}</SectionTitle>
          <Card>
            {data.items.filter((i) => i.group === g).map((it) => {
              const photo = it.options.flatMap((o) => o.variants).find((v) => v.photo_url)?.photo_url;
              return (
                <Pressable
                  key={it.id}
                  onPress={() => router.push({ pathname: '/owner/catalog/[id]', params: { id: it.id } })}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }, pressed && { opacity: 0.7 }]}
                >
                  {photo ? (
                    <Image source={{ uri: photo }} style={{ width: 40, height: 40, borderRadius: 10 }} />
                  ) : (
                    <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="image-outline" size={18} color={colors.muted} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '600' }}>{it.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
                      {`${it.options.map((o) => o.name).join(' / ')} · ${t(`quote.per_${it.per}`)}${it.addon ? ` · ${t('quote.addon')}` : !it.tiered ? ` · ${t('quote.standardAll')}` : ''}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              );
            })}
            <BigButton label={t('quote.addItem')} icon="add" variant="secondary" onPress={() => router.push({ pathname: '/owner/catalog/[id]', params: { id: 'new', group: g } })} />
          </Card>
        </View>
      ))}

      <SectionTitle icon="remove-circle-outline">{t('quote.notIncluded')}</SectionTitle>
      <Card>
        <ExtrasEditor extras={extras} onChange={setExtras} />
        <BigButton
          label={t('quote.saveForAllTiers')}
          icon="checkmark"
          busy={busy === 'extras'}
          onPress={async () => {
            setBusy('extras');
            for (const x of data.tiers) await api(`/quote-tiers/${x.id}`, { method: 'PUT', body: { ...x, extras } });
            setBusy(null);
            await reload();
          }}
        />
      </Card>
      <Title>{' '}</Title>
    </Screen>
  );
}
