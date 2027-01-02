import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Printer, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  CONTAINER_SIZES,
  CONTAINER_TYPES,
  contFormatOk,
  contValid,
  isoCheck,
  newId,
  normCont,
  normPlate,
  PLACE_TYPES,
  REGIONS,
  TRUCK_TYPES,
} from '../lib/fleet';
import { clearDraft, loadDraft, saveDraft } from '../lib/localStore';
import { Container, Driver, Place, PrintTarget, Truck } from '../types';

type EntityKind = 'trucks' | 'drivers' | 'containers' | 'places';

interface FieldDef {
  key: string;
  label: string;
  type?: 'text' | 'select' | 'place' | 'date' | 'number' | 'textarea';
  required?: boolean;
  mono?: boolean;
  placeholder?: string;
  wide?: boolean;
  hint?: string;
  defaultVal?: string;
  options?: Array<string | { value: string; label: string }>;
  normalize?: (v: string) => string;
}

const SCHEMAS: Record<EntityKind, { one: string; uniqueKey: string; uniqueLabel: string; fields: FieldDef[] }> = {
  trucks: {
    one: 'Truck',
    uniqueKey: 'plate',
    uniqueLabel: 'plate number',
    fields: [
      { key: 'plate', label: 'Plate number', mono: true, placeholder: 'ABC 1234', normalize: normPlate },
      { key: 'type', label: 'Truck type', type: 'select', defaultVal: 'Tractor head', options: TRUCK_TYPES },
      { key: 'make', label: 'Make and model', placeholder: 'Volvo FH 460' },
      { key: 'year', label: 'Year', type: 'number', placeholder: '2022' },
      { key: 'trailer', label: 'Trailer number', mono: true, placeholder: 'If trailer has its own plate' },
      { key: 'baseId', label: 'Standing / home base city', type: 'place', hint: 'Current city where this truck stands (editable anytime)' },
      { key: 'status', label: 'Status', type: 'select', defaultVal: 'Active', options: ['Active', 'In maintenance', 'Out of service'] },
      { key: 'istimara', label: 'Istimara expiry', type: 'date' },
      { key: 'fahas', label: 'Fahas expiry', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
  },
  drivers: {
    one: 'Driver',
    uniqueKey: 'iqama',
    uniqueLabel: 'Iqama or ID number',
    fields: [
      { key: 'name', label: 'Full name', placeholder: 'Driver full name' },
      { key: 'iqama', label: 'Iqama or national ID', mono: true, placeholder: '10 digits' },
      { key: 'nationality', label: 'Nationality', placeholder: 'e.g. Saudi, Pakistani, Egyptian' },
      { key: 'phone', label: 'Mobile number', mono: true, placeholder: '05X XXX XXXX' },
      { key: 'licenseNo', label: 'Driving licence number', mono: true },
      { key: 'licenseExpiry', label: 'Licence expiry', type: 'date' },
      { key: 'iqamaExpiry', label: 'Iqama expiry', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', defaultVal: 'Active', options: ['Active', 'On leave', 'Inactive'] },
      { key: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
  },
  containers: {
    one: 'Container',
    uniqueKey: 'number',
    uniqueLabel: 'container number',
    fields: [
      { key: 'number', label: 'Container number', mono: true, placeholder: 'MSKU 123456 7', normalize: normCont },
      { key: 'size', label: 'Size', type: 'select', defaultVal: '40 ft', options: CONTAINER_SIZES.map((s) => ({ value: s, label: s || 'Not recorded' })) },
      { key: 'type', label: 'Type', type: 'select', defaultVal: 'Dry', options: CONTAINER_TYPES.map((s) => ({ value: s, label: s || 'Not recorded' })) },
      { key: 'line', label: 'Shipping line or owner', placeholder: 'Maersk, MSC, CMA CGM' },
      { key: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
  },
  places: {
    one: 'Location',
    uniqueKey: 'name',
    uniqueLabel: 'name',
    fields: [
      { key: 'name', label: 'Location or city name', placeholder: 'e.g. ALC — RUH (Obeikan Printing Co.)' },
      { key: 'type', label: 'Location type', type: 'select', defaultVal: 'Customer site', options: PLACE_TYPES },
      { key: 'region', label: 'Region', type: 'select', defaultVal: '', options: REGIONS },
      { key: 'customerName', label: 'Customer / company', placeholder: 'e.g. ALC, Square Root Logistics' },
      { key: 'contactPerson', label: 'Contact person', placeholder: 'Site manager or receiver name' },
      { key: 'phone', label: 'Contact phone', mono: true, placeholder: '05X XXX XXXX' },
      { key: 'address', label: 'Full address / building / warehouse', wide: true, placeholder: 'Industrial city, building no., WH no., landmark' },
      { key: 'mapUrl', label: 'Google Maps link', wide: true, mono: true, placeholder: 'https://maps.google.com/... or https://maps.app.goo.gl/...', hint: 'Paste the Google Maps link so drivers and dispatchers can open directions in one click.' },
      { key: 'sharedBy', label: 'Shared / received from', placeholder: 'e.g. Sir Sulaiman, customer WhatsApp' },
      { key: 'notes', label: 'Notes', type: 'textarea', wide: true, placeholder: 'Gate timings, entry instructions, unloading notes…' },
    ],
  },
};

interface EntityModalProps {
  kind: EntityKind;
  recordId: string | null;
  onClose: () => void;
  onPrint: (target: PrintTarget) => void;
}

export const EntityModal: React.FC<EntityModalProps> = ({ kind, recordId, onClose, onPrint }) => {
  const { data, putRecord, deleteRecord, showToast } = useFleet();
  const { profile } = useAuth();
  const autoSaveEnabled = profile?.autoSave !== false;

  const schema = SCHEMAS[kind];
  const existing = useMemo(
    () =>
      recordId
        ? ((data[kind] as unknown) as Array<{ id: string } & Record<string, unknown>>).find(
            (r) => r.id === recordId
          ) || null
        : null,
    [data, kind, recordId]
  );

  const draftKey = `entity_${kind}_${recordId || 'new'}`;

  const [values, setValues] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    schema.fields.forEach((f) => {
      if (existing) base[f.key] = String(existing[f.key] ?? f.defaultVal ?? '');
      else base[f.key] = f.defaultVal ?? '';
    });
    if (!existing) {
      const savedDraft = loadDraft<Record<string, string>>(draftKey);
      if (savedDraft) return { ...base, ...savedDraft };
    }
    return base;
  });

  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [autoState, setAutoState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const firstRender = useRef(true);
  const timerRef = useRef<number | null>(null);

  const buildCleanedData = (raw: Record<string, string>) => {
    const cleaned: Record<string, string> = {};
    schema.fields.forEach((f) => {
      let v = String(raw[f.key] || '').trim();
      if (f.normalize) v = f.normalize(v);
      cleaned[f.key] = v;
    });
    return cleaned;
  };

  // Validate unique constraints when a value is entered
  const validate = (cleaned: Record<string, string>): string | null => {
    const uniqueVal = cleaned[schema.uniqueKey];
    if (uniqueVal) {
      const dup = ((data[kind] as unknown) as Array<{ id: string } & Record<string, unknown>>).find(
        (x) =>
          x.id !== recordId &&
          String(x[schema.uniqueKey] || '').toLowerCase() === uniqueVal.toLowerCase()
      );
      if (dup) return `Another ${schema.one.toLowerCase()} already has this ${schema.uniqueLabel}.`;
    }
    return null;
  };

  // Live Auto-save: drafts for new records, real persistent auto-save for existing records!
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }

    if (timerRef.current) window.clearTimeout(timerRef.current);

    if (!existing) {
      saveDraft(draftKey, values);
      setAutoState('saved');
      return;
    }

    if (!autoSaveEnabled) return;

    const cleaned = buildCleanedData(values);
    const err = validate(cleaned);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setAutoState('saving');

    timerRef.current = window.setTimeout(async () => {
      try {
        const extraTruckLoc =
          kind === 'trucks' && cleaned.baseId !== String(existing.baseId || '')
            ? { standingPlaceId: cleaned.baseId, standingPlaceAt: Date.now() }
            : kind === 'trucks' && existing.standingPlaceId
              ? {
                  standingPlaceId: String(existing.standingPlaceId),
                  standingPlaceAt: Number(existing.standingPlaceAt) || 0,
                }
              : {};
        await putRecord(
          kind,
          existing.id,
          {
            ...cleaned,
            ...extraTruckLoc,
            sample: Boolean(existing.sample),
            createdAt: Number(existing.createdAt) || Date.now(),
            updatedAt: Date.now(),
          } as Omit<Truck | Driver | Container | Place, 'id' | 'ownerId'> & { createdAt?: number }
        );
        setAutoState('saved');
      } catch {
        setError('Could not save changes automatically.');
        setAutoState('idle');
      }
    }, 550);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleaned = buildCleanedData(values);
    const err = validate(cleaned);
    if (err) {
      setError(err);
      return;
    }
    const id = existing ? existing.id : newId(kind[0]);
    try {
      const extraTruckLoc =
        kind === 'trucks' && (!existing || cleaned.baseId !== String(existing.baseId || ''))
          ? { standingPlaceId: cleaned.baseId, standingPlaceAt: Date.now() }
          : kind === 'trucks' && existing?.standingPlaceId
            ? {
                standingPlaceId: String(existing.standingPlaceId),
                standingPlaceAt: Number(existing.standingPlaceAt) || 0,
              }
            : {};
      await putRecord(
        kind,
        id,
        {
          ...cleaned,
          ...extraTruckLoc,
          sample: existing ? Boolean(existing.sample) : false,
          createdAt: existing ? Number(existing.createdAt) || Date.now() : Date.now(),
          updatedAt: Date.now(),
        } as Omit<Truck | Driver | Container | Place, 'id' | 'ownerId'> & { createdAt?: number }
      );
      clearDraft(draftKey);
      showToast(`${schema.one} saved.`);
      onClose();
    } catch {
      setError('Could not save record. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!existing) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteRecord(kind, existing.id);
    showToast(`${schema.one} deleted.`);
    onClose();
  };

  const handlePrintEntity = () => {
    if (!existing) return;
    if (kind === 'drivers') onPrint({ type: 'driver', driver: existing as unknown as Driver });
    else if (kind === 'trucks') onPrint({ type: 'truck', truck: existing as unknown as Truck });
    else if (kind === 'containers')
      onPrint({ type: 'container', container: existing as unknown as Container });
    else if (kind === 'places') {
      const p = existing as unknown as Place;
      onPrint({ type: 'report', kind: 'places', rows: [p as unknown as Record<string, unknown>] });
    }
  };

  // ISO 6346 container check hint
  const contHint = useMemo(() => {
    if (kind !== 'containers') return null;
    const n = normCont(values.number || '');
    if (!n) return { tone: 'muted', text: 'Owner code, 6 digits, check digit' };
    if (!contFormatOk(n))
      return { tone: 'bad', text: 'Expected 4 letters (4th is U, J, or Z) then 7 digits' };
    if (contValid(n)) return { tone: 'ok', text: 'ISO 6346 check digit is correct' };
    return {
      tone: 'bad',
      text: `Check digit should be ${isoCheck(n.slice(0, 10))}. Check the door number.`,
    };
  }, [kind, values.number]);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 text-[var(--ink)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="entity-modal-title"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3.5">
          <div>
            <h2
              id="entity-modal-title"
              className="font-display text-2xl font-semibold uppercase tracking-wide leading-tight"
            >
              {existing ? `Edit ${schema.one.toLowerCase()}` : `Add ${schema.one.toLowerCase()}`}
            </h2>
            {autoState !== 'idle' && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--ink-2)]">
                {autoState === 'saving' ? (
                  'Auto-saving…'
                ) : (
                  <>
                    <Check size={12} className="text-[var(--ok)]" />
                    {existing ? 'Changes saved automatically' : 'Draft saved automatically'}
                  </>
                )}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {existing && kind !== 'places' && (
              <button
                type="button"
                onClick={handlePrintEntity}
                className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <Printer size={13} />
                Print
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="mt-4 grid sm:grid-cols-2 gap-3.5">
          {schema.fields.map((f) => {
            const val = values[f.key] ?? '';
            return (
              <label key={f.key} className={`block ${f.wide ? 'sm:col-span-2' : ''}`}>
                <span className="text-xs font-semibold text-[var(--ink)]">{f.label}</span>
                {f.type === 'select' ? (
                  <select
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    {(f.options || []).map((opt) => {
                      const o = typeof opt === 'string' ? { value: opt, label: opt } : opt;
                      return (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      );
                    })}
                  </select>
                ) : f.type === 'place' ? (
                  <select
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">{data.places.length ? 'Not set' : 'No places yet'}</option>
                    {[...data.places]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.type && p.type !== 'City' ? ` · ${p.type}` : ''}
                        </option>
                      ))}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea
                    rows={2}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                ) : (
                  <input
                    type={f.type || 'text'}
                    value={val}
                    placeholder={f.placeholder}
                    min={f.type === 'number' ? 1980 : undefined}
                    max={f.type === 'number' ? 2100 : undefined}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    className={`mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none ${
                      f.mono ? 'font-mono-tab' : ''
                    }`}
                  />
                )}
                {f.key === 'number' && contHint ? (
                  <small
                    className={`mt-1 block text-xs ${
                      contHint.tone === 'bad'
                        ? 'text-[var(--bad)]'
                        : contHint.tone === 'ok'
                          ? 'text-[var(--ok)]'
                          : 'text-[var(--ink-2)]'
                    }`}
                  >
                    {contHint.text}
                  </small>
                ) : f.key === 'mapUrl' && /^https?:\/\//i.test(val.trim()) ? (
                  <span className="mt-1 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--ink-2)]">{f.hint}</span>
                    <a
                      href={val.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 font-semibold text-[var(--accent)] underline hover:opacity-80"
                    >
                      Open in Maps →
                    </a>
                  </span>
                ) : f.hint ? (
                  <small className="mt-1 block text-xs text-[var(--ink-2)]">{f.hint}</small>
                ) : null}
              </label>
            );
          })}
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-[var(--bad)]">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-4">
          {existing && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                confirmDelete
                  ? 'border-[var(--bad)] bg-[var(--bad)] text-white'
                  : 'border-[var(--bad)] text-[var(--bad)] hover:bg-[var(--bad-soft)]'
              }`}
            >
              <Trash2 size={13} />
              {confirmDelete ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          {confirmDelete && (
            <span className="text-xs text-[var(--ink-2)]">
              Past trips keep the saved name.
            </span>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--line)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            {existing && autoSaveEnabled ? 'Done' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            {existing ? 'Save changes' : `Add ${schema.one.toLowerCase()}`}
          </button>
        </div>
      </form>
    </div>
  );
};
