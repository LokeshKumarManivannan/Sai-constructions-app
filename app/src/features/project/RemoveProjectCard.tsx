import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import type { Project } from '@/lib/types';
import { BigButton, Card, ErrorText, Muted, Title } from '@/ui/components';

/** Delete a project that has no money recorded; otherwise archive it (money is kept for the books). */
export function RemoveProjectCard({ project: p, onChanged }: { project: Project; onChanged: () => void }) {
  const { t } = useTranslation();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archived = !!p.archived_at;
  const canDelete = !p.has_money;

  async function run(method: 'POST' | 'DELETE', path: string, after: () => void) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method });
      after();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setSure(false);
    }
  }

  if (archived) {
    return (
      <Card>
        <Title>{t('remove.archivedTitle')}</Title>
        <Muted>{t('remove.archivedNote')}</Muted>
        <BigButton label={t('remove.restore')} icon="refresh" variant="secondary" busy={busy} onPress={() => run('POST', `/projects/${p.id}/unarchive`, onChanged)} />
        <ErrorText>{error}</ErrorText>
      </Card>
    );
  }

  return (
    <Card>
      <Title>{canDelete ? t('remove.deleteTitle') : t('remove.archiveTitle')}</Title>
      <Muted>{canDelete ? t('remove.deleteNote') : t('remove.archiveNote')}</Muted>
      {!sure ? (
        <BigButton
          label={canDelete ? t('remove.delete') : t('remove.archive')}
          icon={canDelete ? 'trash' : 'archive'}
          variant={canDelete ? 'danger' : 'secondary'}
          onPress={() => setSure(true)}
        />
      ) : (
        <>
          <Muted>{canDelete ? t('remove.deleteSure', { name: p.name }) : t('remove.archiveSure', { name: p.name })}</Muted>
          <BigButton
            label={canDelete ? t('remove.deleteYes') : t('remove.archiveYes')}
            icon="checkmark"
            variant="danger"
            busy={busy}
            onPress={() =>
              canDelete
                ? run('DELETE', `/projects/${p.id}`, () => router.dismissTo('/owner'))
                : run('POST', `/projects/${p.id}/archive`, () => router.dismissTo('/owner'))
            }
          />
          <BigButton label={t('common.cancel')} variant="secondary" onPress={() => setSure(false)} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
