import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import type { Bill } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { DocumentForm } from '../components/DocumentForm';
import { Card } from '../components/ui/card';
import { FullPageLoader } from '../components/ui/misc';

export function BillFormPage() {
  const { org } = useOrg();
  const { billId } = useParams();
  const isEdit = Boolean(billId);

  const {
    data: bill,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['bill', org.id, billId],
    queryFn: () => api<Bill>(`/organizations/${org.id}/bills/${billId}`),
    enabled: isEdit,
  });

  if (isEdit && isLoading) return <FullPageLoader label="Loading bill" />;

  if (isEdit && (isError || !bill)) {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">Bill not found</p>
          <p className="mt-1 text-sm text-ink-400">
            It may have been deleted or belongs to another organization.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <DocumentForm
      key={bill?.id ?? 'new'}
      kind="bill"
      mode={isEdit ? 'edit' : 'create'}
      document={bill}
    />
  );
}
