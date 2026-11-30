import { useApi } from '@/lib/useApi';
import type { Project } from '@/lib/types';

import { useCurrentProjectId } from './currentProject';

/** The project the customer opened from the home page (their most recent one if none picked yet). */
export function useMyProject() {
  const { data, error, loading } = useApi<Project[]>('/projects');
  const id = useCurrentProjectId();
  const project = data?.find((p) => p.id === id) ?? data?.[0] ?? null;
  return { project, projects: data ?? [], error, loading: loading && !data };
}
