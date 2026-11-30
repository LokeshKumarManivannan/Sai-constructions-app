import { router, useLocalSearchParams } from 'expo-router';

import { PaymentForm } from '@/features/payments/PaymentForm';
import { Screen } from '@/ui/components';

/** Customer reports a payment. Opened from a payment-plan row, it comes filled in with that stage and amount. */
export default function CustomerPay() {
  const { projectId, milestoneId, amount } = useLocalSearchParams<{ projectId: string; milestoneId?: string; amount?: string }>();
  return (
    <Screen>
      <PaymentForm
        projectId={projectId}
        role="customer"
        forMilestone={milestoneId}
        amountPaise={amount ? Number(amount) : undefined}
        onSaved={() => router.replace('/customer')}
      />
    </Screen>
  );
}
