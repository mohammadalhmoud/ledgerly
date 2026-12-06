import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import type { Invoice } from '../lib/types';
import { useOrg } from '../context/OrgContext';
import { DocumentForm } from '../components/DocumentForm';
import { Card } from '../components/ui/card';
import { FullPageLoader } from '../components/ui/misc';

export function InvoiceFormPage() {
  const { org } = useOrg();
  const { invoiceId } = useParams();
  const isEdit = Boolean(invoiceId);

  const {
    data: invoice,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['invoice', org.id, invoiceId],
    queryFn: () => api<Invoice>(`/organizations/${org.id}/invoices/${invoiceId}`),
    enabled: isEdit,
  });

  if (isEdit && isLoading) return <FullPageLoader label="Loading invoice" />;

  if (isEdit && (isError || !invoice)) {
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-display text-xl text-ink-900">Invoice not found</p>
          <p className="mt-1 text-sm text-ink-400">
            It may have been deleted or belongs to another organization.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <DocumentForm
      key={invoice?.id ?? 'new'}
      kind="invoice"
      mode={isEdit ? 'edit' : 'create'}
      document={invoice}
    />
  );
}
