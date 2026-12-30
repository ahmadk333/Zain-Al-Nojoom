import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  DEFAULT_CURRENCY,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  isoDate,
  newId,
  PAYMENT_METHODS,
  round2,
  routeText,
} from '../lib/fleet';
import { LedgerEntry, LedgerType } from '../types';

interface LedgerModalProps {
  entry?: LedgerEntry | null;
  defaultType?: LedgerType;
  defaultDate?: string;
  onClose: () => void;
}

export const LedgerModal: React.FC<LedgerModalProps> = ({
  entry,
  defaultType = 'income',
  defaultDate,
  onClose,
}) => {
  const { data, derived, putRecord, deleteRecord, showToast } = useFleet();
  const { branding } = useAuth();
  const currency = branding.currency || DEFAULT_CURRENCY;

  const [type, setType] = useState<LedgerType>(entry?.type || defaultType);
  const [date, setDate] = useState(entry?.date || defaultDate || isoDate(Date.now()));
  const [category, setCategory] = useState(
    entry?.category || (defaultType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0])
  );
  const [title, setTitle] = useState(entry?.title || '');
  const [amount, setAmount] = useState(entry?.amount ? String(entry.amount) : '');
  const [party, setParty] = useState(entry?.party || '');
  const [reference, setReference] = useState(entry?.reference || '');
  const [paymentMethod, setPaymentMethod] = useState(entry?.paymentMethod || PAYMENT_METHODS[0]);
  const [truckId, setTruckId] = useState(entry?.truckId || '');
  const [tripId, setTripId] = useState(entry?.tripId || '');
  const [notes, setNotes] = useState(entry?.notes || '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const sortedTrucks = useMemo(
    () => [...data.trucks].sort((a, b) => a.plate.localeCompare(b.plate)),
    [data.trucks]
  );
  const sortedTrips = useMemo(
    () => [...data.trips].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 80),
    [data.trips]
  );

  const switchType = (next: LedgerType) => {
    setType(next);
    const list = next === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!list.includes(category)) {
      setCategory(list[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanTitle = title.trim();
    const numAmount = round2(Number(amount));
    if (!cleanTitle) return setError('Enter a short description for this entry.');
    if (!Number.isFinite(numAmount) || numAmount < 0 || amount.trim() === '') {
      return setError('Enter a valid amount.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return setError('Choose a valid date.');
    }

    const parsedTs = new Date(`${date}T12:00:00`).getTime();
    const safeTs = Number.isFinite(parsedTs) && parsedTs >= 0 ? parsedTs : Date.now();
    const id = entry ? entry.id : newId('l');
    const now = Date.now();

    try {
      await putRecord('ledger', id, {
        type,
        date,
        ts: safeTs,
        category: (category || (type === 'income' ? 'Other Income' : 'Other Expense')).trim().slice(0, 60),
        title: cleanTitle.slice(0, 160),
        party: party.trim().slice(0, 120),
        reference: reference.trim().slice(0, 80),
        paymentMethod: paymentMethod.trim().slice(0, 40),
        amount: Math.max(0, numAmount),
        truckId: truckId || '',
        tripId: tripId || '',
        notes: notes.trim().slice(0, 1000),
        sample: entry?.sample,
        createdAt: entry ? entry.createdAt : now,
        updatedAt: now,
      });
      showToast(
        `${type === 'income' ? 'Income' : 'Expense'} saved (${currency} ${numAmount.toFixed(2)}).`
      );
      onClose();
    } catch {
      setError('Could not save this entry. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!entry) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteRecord('ledger', entry.id);
    showToast('Entry deleted.');
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={entry ? 'Edit cashbook entry' : 'Add cashbook entry'}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl overflow-hidden my-auto"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
          <h2 className="font-display text-2xl font-semibold uppercase tracking-[0.06em] leading-none">
            {entry
              ? type === 'income'
                ? 'Edit Incoming / Sale'
                : 'Edit Outgoing / Expense'
              : type === 'income'
                ? 'Record Incoming / Sale'
                : 'Record Outgoing / Expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X size={19} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[76vh] overflow-y-auto">
          {/* Type Switcher */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => switchType('income')}
              className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                type === 'income'
                  ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <ArrowDownLeft size={16} />
              Incoming / Sale
            </button>
            <button
              type="button"
              onClick={() => switchType('expense')}
              className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                type === 'expense'
                  ? 'border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <ArrowUpRight size={16} />
              Outgoing / Expense
            </button>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold">Date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold">Amount ({currency})</span>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm font-semibold focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold">Description / Title</span>
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'income'
                    ? 'e.g. Monthly contract payment, freight invoice'
                    : 'e.g. Office rent, driver salaries, tyre purchase'
                }
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                {!categories.includes(category) && <option value={category}>{category}</option>}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold">Payment method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold">
                {type === 'income' ? 'Customer / Payer' : 'Vendor / Payee'}{' '}
                <span className="font-normal text-[var(--ink-2)]">optional</span>
              </span>
              <input
                maxLength={120}
                value={party}
                onChange={(e) => setParty(e.target.value)}
                placeholder={type === 'income' ? 'Company or customer name' : 'Supplier, landlord, staff'}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold">
                Invoice / Receipt / Ref #{' '}
                <span className="font-normal text-[var(--ink-2)]">optional</span>
              </span>
              <input
                maxLength={80}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. INV-2026-104"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold">
                Linked truck <span className="font-normal text-[var(--ink-2)]">optional</span>
              </span>
              <select
                value={truckId}
                onChange={(e) => setTruckId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None / General</option>
                {sortedTrucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.plate}
                    {t.make ? ` · ${t.make}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold">
                Linked trip <span className="font-normal text-[var(--ink-2)]">optional</span>
              </span>
              <select
                value={tripId}
                onChange={(e) => setTripId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None / General</option>
                {sortedTrips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tripNo} · {t.truckPlate} ({routeText(derived, t)})
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold">
                Notes <span className="font-normal text-[var(--ink-2)]">optional</span>
              </span>
              <textarea
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          {error && (
            <p className="rounded-md bg-[var(--bad-soft)] px-3 py-2 text-xs font-medium text-[var(--bad)]">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface-2)]/40 px-5 py-3">
          <div>
            {entry && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  confirmDelete
                    ? 'border-[var(--bad)] bg-[var(--bad)] text-white'
                    : 'border-[var(--line)] text-[var(--bad)] hover:bg-[var(--bad-soft)]'
                }`}
              >
                <Trash2 size={13} />
                {confirmDelete ? 'Confirm delete' : 'Delete'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              {entry ? 'Save changes' : type === 'income' ? 'Save incoming' : 'Save expense'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
