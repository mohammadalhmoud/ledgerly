import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatMoney, todayISO } from '../lib/format';
import { paymentMethodLabels } from '../lib/constants';
import type { Account, PaymentMethod } from '../lib/types';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';

export function PaymentDialog({
  open,
  onOpenChange,
  orgId,
  documentId,
  kind,
  documentLabel,
  balance,
  currency,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  documentId: string;
  kind: 'invoice' | 'bill';
  documentLabel: string;
  balance: string;
  currency: string;
  onSuccess: () => void;
}) {
  const [amount, setAmount] = useState(balance);
  const [date, setDate] = useState(todayISO());
  const [accountId, setAccountId] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [memo, setMemo] = useState('');

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts', orgId],
    queryFn: () => api<Account[]>(`/organizations/${orgId}/accounts`),
    enabled: open,
  });

  const paymentAccounts = useMemo(() => {
    const assets = accounts
      .filter((account) => account.type === 'ASSET' && account.isActive)
      .sort(
        (a, b) => Number(b.isCashAccount) - Number(a.isCashAccount) || a.code.localeCompare(b.code),
      );
    const cash = assets.filter((account) => account.isCashAccount);
    return cash.length > 0 ? cash : assets;
  }, [accounts]);

  useEffect(() => {
    if (!open) return;
    setAmount(balance);
    setDate(todayISO());
    setMethod('BANK_TRANSFER');
    setReference('');
    setMemo('');
    setAccountId(paymentAccounts[0]?.id ?? '');
  }, [open, balance, paymentAccounts]);

  const mutation = useMutation({
    mutationFn: () =>
      api(`/organizations/${orgId}/${kind}s/${documentId}/payments`, {
        method: 'POST',
        body: {
          date,
          amount: Number(amount),
          accountId,
          method,
          reference: reference || undefined,
          memo: memo || undefined,
        },
      }),
    onSuccess: () => {
      toast.success(kind === 'invoice' ? 'Payment recorded' : 'Bill payment recorded');
      onOpenChange(false);
      onSuccess();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Enter an amount greater than zero');
      return;
    }
    if (value > Number(balance) + 0.001) {
      toast.error(`Amount cannot exceed the balance of ${formatMoney(balance, currency)}`);
      return;
    }
    if (!accountId) {
      toast.error('Choose a cash or bank account');
      return;
    }
    mutation.mutate();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={kind === 'invoice' ? 'Record a receipt' : 'Record a bill payment'}
      description={`${documentLabel} · outstanding ${formatMoney(balance, currency)}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={mutation.isPending}>
            {kind === 'invoice' ? 'Record payment' : 'Pay bill'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-400">
                {currency}
              </span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={balance}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="pl-11 text-right tabular-nums"
                required
              />
            </div>
          </Field>
          <Field label="Date">
            <Input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </Field>
        </div>

        <Field
          label={kind === 'invoice' ? 'Deposit account' : 'Payment account'}
          hint="Must be an asset account such as checking or savings."
        >
          <Select value={accountId} onChange={(event) => setAccountId(event.target.value)} required>
            <option value="">Select an account</option>
            {paymentAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.code} · {account.name}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Method">
            <Select
              value={method}
              onChange={(event) => setMethod(event.target.value as PaymentMethod)}
            >
              {Object.entries(paymentMethodLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reference" hint="Optional">
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Check #, transfer ID"
            />
          </Field>
        </div>

        <Field label="Memo" hint="Optional">
          <Textarea
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            placeholder="Anything worth remembering about this payment"
            className="min-h-16"
          />
        </Field>
      </form>
    </Dialog>
  );
}
