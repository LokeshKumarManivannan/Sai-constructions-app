import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import type { IdType, Supervisor, WorkRole } from '@/lib/types';
import { BigButton, ChipPicker, ErrorText, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { colors, font } from '@/ui/theme';

export const WORK_ROLES: WorkRole[] = ['mason', 'electrician', 'plumber', 'carpenter', 'painter', 'architect', 'engineer', 'other'];
const ID_TYPES: IdType[] = ['aadhaar', 'pan', 'licence', 'other'];

/** Add a supervisor (no `existing`) or edit one. Only changed fields are sent on edit. */
export function SupervisorForm({ existing, onDone, onCancel }: { existing?: Supervisor; onDone: (saved: Supervisor) => void; onCancel?: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(existing?.full_name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [role, setRole] = useState<WorkRole | null>(existing?.work_role ?? null);
  const [idType, setIdType] = useState<IdType | null>(existing?.id_type ?? null);
  const [idNumber, setIdNumber] = useState(existing?.id_number ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    const body = { full_name: name.trim(), phone, work_role: role ?? 'other', id_type: idNumber.trim() ? idType : null, id_number: idNumber };
    try {
      const saved = existing
        ? await api<Supervisor>(`/supervisors/${existing.id}`, { method: 'PATCH', body })
        : await api<Supervisor>('/supervisors', { method: 'POST', body });
      onDone(saved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Field label={t('owner.name')} value={name} onChangeText={setName} />
      <Field label={t('owner.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Text style={{ fontSize: font.small, color: colors.muted }}>{t('sup.workRole')}</Text>
      <ChipPicker options={WORK_ROLES} value={role} onChange={setRole} labelOf={(r) => t(`sup.role.${r}`)} />
      <Text style={{ fontSize: font.small, color: colors.muted }}>{t('sup.idProof')}</Text>
      <ChipPicker options={ID_TYPES} value={idType} onChange={setIdType} labelOf={(r) => t(`sup.id.${r}`)} />
      {idType && (
        <Field
          label={t('sup.idNumber')}
          value={idNumber}
          onChangeText={setIdNumber}
          autoCapitalize="characters"
          keyboardType={idType === 'aadhaar' ? 'number-pad' : 'default'}
          placeholder={idType === 'aadhaar' ? '1234 5678 9012' : idType === 'pan' ? 'ABCDE1234F' : ''}
        />
      )}
      <ErrorText>{error}</ErrorText>
      <BigButton
        label={existing ? t('common.save') : t('sup.addAndInvite')}
        icon={existing ? 'checkmark' : 'chatbox-ellipses'}
        onPress={save}
        busy={busy}
        disabled={!name.trim() || !phone || (!!idType && !idNumber.trim() && !existing)}
      />
      {onCancel && <BigButton label={t('common.cancel')} variant="secondary" onPress={onCancel} />}
    </>
  );
}
