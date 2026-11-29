import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { NumField } from '@/features/quotes/fields';
import type { AgreementDetails, Party } from '@/lib/types';
import { BigButton, Card, Field, Muted, SectionTitle, Title } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { Text } from '@/ui/Text';
import { colors, font, space } from '@/ui/theme';

function PartyFields({ title, p, onChange }: { title: string; p: Party; onChange: (p: Party) => void }) {
  const { t } = useTranslation();
  return (
    <Card>
      <Title>{title}</Title>
      <Field label={t('agr.name')} value={p.name} onChangeText={(v) => onChange({ ...p, name: v })} />
      <Field label={t('agr.relation')} value={p.relation} onChangeText={(v) => onChange({ ...p, relation: v })} placeholder={t('agr.relationHint')} />
      <NumField label={t('agr.age')} value={p.age ?? 0} onChange={(n) => onChange({ ...p, age: n ? Math.round(n) : null })} />
      <Field label={t('agr.address')} value={p.address} onChangeText={(v) => onChange({ ...p, address: v })} multiline />
    </Card>
  );
}

/** Parties, site, witnesses and terms for the agreement. Everything else comes from the accepted quote. */
export function AgreementForm({ initial, busy, onSubmit, onCancel }: { initial: AgreementDetails; busy: boolean; onSubmit: (d: AgreementDetails) => void; onCancel?: () => void }) {
  const { t } = useTranslation();
  const [d, setD] = useState(initial);
  const set = (patch: Partial<AgreementDetails>) => setD((x) => ({ ...x, ...patch }));
  const witnesses = d.witnesses.length ? d.witnesses : [{ name: '', address: '' }, { name: '', address: '' }];

  return (
    <>
      <Card>
        <Muted>{t('agr.formHint')}</Muted>
        <DateField label={t('agr.date')} initial={d.agreement_date} onChange={(v) => v && set({ agreement_date: v })} />
        <Field label={t('agr.place')} value={d.place} onChangeText={(v) => set({ place: v })} />
      </Card>
      <PartyFields title={t('agr.contractor')} p={d.contractor} onChange={(contractor) => set({ contractor })} />
      <Card>
        <Field label={t('agr.business')} value={d.business_name} onChangeText={(v) => set({ business_name: v })} />
      </Card>
      <PartyFields title={t('agr.owner')} p={d.owner} onChange={(owner) => set({ owner })} />
      <Card>
        <Title>{t('agr.site')}</Title>
        <Field label={t('agr.siteAddress')} value={d.site_address} onChangeText={(v) => set({ site_address: v })} multiline />
        <Field label={t('agr.surveyNo')} value={d.survey_no} onChangeText={(v) => set({ survey_no: v })} placeholder={t('agr.surveyHint')} />
      </Card>
      <Card>
        <Title>{t('agr.witnesses')}</Title>
        {witnesses.map((w, i) => (
          <View key={i} style={{ gap: space.xs }}>
            <Field label={`${t('agr.witness')} ${i + 1}`} value={w.name} onChangeText={(v) => set({ witnesses: witnesses.map((x, j) => (j === i ? { ...x, name: v } : x)) })} />
            <Field label={t('agr.address')} value={w.address} onChangeText={(v) => set({ witnesses: witnesses.map((x, j) => (j === i ? { ...x, address: v } : x)) })} />
          </View>
        ))}
      </Card>
      <SectionTitle icon="document-text-outline">{t('agr.terms')}</SectionTitle>
      <Card>
        <Muted>{t('agr.termsHint')}</Muted>
        {d.terms.map((term, i) => (
          <View key={`${i}-${d.terms.length}`} style={{ gap: 4 }}>
            <Field label={`${i + 1}`} value={term} onChangeText={(v) => set({ terms: d.terms.map((x, j) => (j === i ? v : x)) })} multiline />
            <Pressable onPress={() => set({ terms: d.terms.filter((_, j) => j !== i) })} hitSlop={8}>
              <Text style={{ color: colors.bad, fontSize: font.small }}>{t('common.remove')}</Text>
            </Pressable>
          </View>
        ))}
        <BigButton label={t('agr.addTerm')} icon="add" variant="secondary" onPress={() => set({ terms: [...d.terms, ''] })} />
      </Card>
      <BigButton label={t('agr.make')} icon="document" busy={busy} disabled={!d.contractor.name.trim() || !d.owner.name.trim()} onPress={() => onSubmit({ ...d, witnesses, terms: d.terms.filter((x) => x.trim()) })} />
      {onCancel && <BigButton label={t('common.cancel')} variant="secondary" onPress={onCancel} />}
    </>
  );
}
