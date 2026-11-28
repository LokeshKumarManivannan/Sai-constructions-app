import type { TFunction } from 'i18next';

import { canTextFromHere, shareText, textMessage } from '@/lib/share';
import type { Supervisor } from '@/lib/types';

/** Supervisors need no invite to accept: once added, their number can log in. This texts them the link.
 *  Phone: Messages opens with the number and text filled in (owner presses Send). Computer: text is copied. */
export async function textSupervisorInvite(s: Supervisor, t: TFunction): Promise<'sms' | 'copied'> {
  const body = t('sup.inviteSms', { name: s.full_name, link: s.login_link });
  if (canTextFromHere()) {
    textMessage(s.phone, body);
    return 'sms';
  }
  await shareText(body);
  return 'copied';
}
