import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { newId } from '../lib/fleet';
import { saveDocBlobToIDB } from '../lib/localStore';
import {
  buildRecordsFromExtraction,
  ExtractedImportResult,
  extractDataFromFile,
  fileToDataUrl,
  ImportCategoryKey,
} from '../lib/smartImport';
import { CompanyDocKind } from '../types';

interface ImportDataModalProps {
  onClose: () => void;
}

const CAT_LABELS: Array<{ key: ImportCategoryKey; label: string }> = [
  { key: 'trips', label: 'Trips' },
  { key: 'trucks', label: 'Trucks' },
  { key: 'drivers', label: 'Drivers' },
  { key: 'containers', label: 'Containers' },
  { key: 'places', label: 'Places & Locations' },
  { key: 'ledger', label: 'Expenses / Income' },
  { key: 'documents', label: 'Docs & Links' },
];

export const ImportDataModal: React.FC<ImportDataModalProps> = ({ onClose }) => {
  const { session } = useAuth();
  const { data, importFleetData, putRecord, showToast } = useFleet();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyText, setBusyText] = useState('');
  const [error, setError] = useState('');
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [extracted, setExtracted] = useState<ExtractedImportResult | null>(null);
  const [activeTab, setActiveTab] = useState<ImportCategoryKey>('trips');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [saveOriginalDoc, setSaveOriginalDoc] = useState(true);
  const [importing, setImporting] = useState(false);

  const [selected, setSelected] = useState<Record<ImportCategoryKey, Set<number>>>({
    trucks: new Set(),
    drivers: new Set(),
    containers: new Set(),
    places: new Set(),
    trips: new Set(),
    ledger: new Set(),
    documents: new Set(),
  });

  const handleFile = async (file: File) => {
    setError('');
    setExtracted(null);
    setSourceFile(file);
    setBusy(true);
    setBusyText(`Reading ${file.name} and extracting trips, trucks, drivers, expenses & locations…`);
    try {
      const res = await extractDataFromFile(file, data);
      setExtracted(res);
      const nextSel: Record<ImportCategoryKey, Set<number>> = {
        trucks: new Set(res.trucks.map((_, i) => i)),
        drivers: new Set(res.drivers.map((_, i) => i)),
        containers: new Set(res.containers.map((_, i) => i)),
        places: new Set(res.places.map((_, i) => i)),
        trips: new Set(res.trips.map((_, i) => i)),
        ledger: new Set(res.ledger.map((_, i) => i)),
        documents: new Set(res.documents.map((_, i) => i)),
      };
      setSelected(nextSel);
      const firstNonEmpty = CAT_LABELS.find((c) => res[c.key].length > 0)?.key || 'trips';
      setActiveTab(firstNonEmpty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract data from this file.');
    } finally {
      setBusy(false);
    }
  };

  const totalFound = useMemo(() => {
    if (!extracted) return 0;
    return CAT_LABELS.reduce((sum, c) => sum + extracted[c.key].length, 0);
  }, [extracted]);

  const totalSelected = useMemo(() => {
    return CAT_LABELS.reduce((sum, c) => sum + selected[c.key].size, 0);
  }, [selected]);

  const toggleRow = (cat: ImportCategoryKey, idx: number) => {
    setSelected((prev) => {
      const nextSet = new Set(prev[cat]);
      if (nextSet.has(idx)) nextSet.delete(idx);
      else nextSet.add(idx);
      return { ...prev, [cat]: nextSet };
    });
  };

  const toggleAllInTab = (cat: ImportCategoryKey) => {
    if (!extracted) return;
    const total = extracted[cat].length;
    setSelected((prev) => {
      const allOn = prev[cat].size === total;
      return {
        ...prev,
        [cat]: allOn ? new Set() : new Set(extracted[cat].map((_, i) => i)),
      };
    });
  };

  const handleConfirmImport = async () => {
    if (!extracted) return;
    setImporting(true);
    setError('');
    try {
      const { payload, count } = buildRecordsFromExtraction(extracted, selected, data, skipDuplicates);
      let inserted = 0;
      if (count > 0) {
        inserted = await importFleetData(payload);
      }

      // Optionally archive the original uploaded file in Company Documents
      if (saveOriginalDoc && sourceFile && session) {
        const ext = sourceFile.name.split('.').pop()?.toLowerCase() || '';
        const kind: CompanyDocKind =
          ext === 'pdf'
            ? 'pdf'
            : ['png', 'jpg', 'jpeg', 'webp'].includes(ext)
              ? 'image'
              : 'text';
        const dataUrl = await fileToDataUrl(sourceFile);
        const docId = newId('doc');
        const canInline = dataUrl.length <= 700_000;
        await saveDocBlobToIDB(`${session.uid}:${docId}`, dataUrl);
        const now = Date.now();
        await putRecord('documents', docId, {
          title: sourceFile.name.replace(/\.[^.]+$/, '').slice(0, 140),
          category: 'Operations',
          kind,
          mimeType: sourceFile.type || 'application/octet-stream',
          fileName: sourceFile.name,
          fileSize: sourceFile.size,
          dataUrl: canInline ? dataUrl : '',
          hasLocalFile: true,
          notes: `Original uploaded file (${inserted} record(s) imported into software).`,
          createdAt: now,
          updatedAt: now,
        });
      }

      showToast(
        inserted > 0
          ? `Inserted ${inserted} new record(s) from ${extracted.fileName}.`
          : saveOriginalDoc
            ? `Saved ${extracted.fileName} to Documents (all rows already existed).`
            : 'No new records were added (duplicates skipped).'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to insert extracted records.');
    } finally {
      setImporting(false);
    }
  };

  const renderPreviewRows = () => {
    if (!extracted) return null;
    const rows = extracted[activeTab];
    if (rows.length === 0) {
      return (
        <p className="py-8 text-center text-xs text-[var(--ink-2)]">
          No items extracted in this section.
        </p>
      );
    }

    return (
      <div className="max-h-72 overflow-auto rounded-md border border-[var(--line)]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-[var(--surface-2)] text-[11px] uppercase tracking-wide text-[var(--ink-2)]">
            <tr>
              <th className="w-9 px-2.5 py-2">
                <input
                  type="checkbox"
                  checked={selected[activeTab].size === rows.length && rows.length > 0}
                  onChange={() => toggleAllInTab(activeTab)}
                  aria-label="Select all rows"
                />
              </th>
              <th className="px-2.5 py-2">Summary</th>
              <th className="px-2.5 py-2">Details</th>
              <th className="px-2.5 py-2 text-right">Amount / Info</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {rows.map((row, idx) => {
              const checked = selected[activeTab].has(idx);
              let title = '';
              let detail = '';
              let right = '';
              if (activeTab === 'trips') {
                const r = row as ExtractedImportResult['trips'][number];
                title = `${r.truckPlate || 'Truck'} · ${r.driverName || 'Driver'}`;
                detail = `${r.fromName || '?'} → ${r.toName}${r.containerNo ? ` · ${r.containerNo}` : ''}${r.secondaryContainerNo ? ` (+${r.secondaryContainerNo})` : ''}`;
                right = `${r.date || ''}${r.saleAmount ? ` · ${r.saleAmount} SAR` : ''}`;
              } else if (activeTab === 'trucks') {
                const r = row as ExtractedImportResult['trucks'][number];
                title = r.plate;
                detail = [r.make, r.year, r.type].filter(Boolean).join(' · ');
                right = r.fahas ? `Fahas: ${r.fahas}` : r.status || 'Active';
              } else if (activeTab === 'drivers') {
                const r = row as ExtractedImportResult['drivers'][number];
                title = r.name;
                detail = [r.iqama ? `Iqama ${r.iqama}` : '', r.phone || ''].filter(Boolean).join(' · ');
                right = r.status || 'Active';
              } else if (activeTab === 'containers') {
                const r = row as ExtractedImportResult['containers'][number];
                title = r.number;
                detail = [r.size, r.type, r.line].filter(Boolean).join(' · ');
                right = '';
              } else if (activeTab === 'places') {
                const r = row as ExtractedImportResult['places'][number];
                title = r.name;
                detail = [r.customerName, r.contactPerson, r.phone, r.address].filter(Boolean).join(' · ');
                right = r.mapUrl ? 'Has map' : r.type || '';
              } else if (activeTab === 'ledger') {
                const r = row as ExtractedImportResult['ledger'][number];
                title = r.title;
                detail = [r.date, r.party, r.category].filter(Boolean).join(' · ');
                right = `${r.type === 'income' ? '+' : '-'}${r.amount} SAR`;
              } else {
                const r = row as ExtractedImportResult['documents'][number];
                title = r.title;
                detail = r.url || (r.textContent || '').slice(0, 80);
                right = r.kind.toUpperCase();
              }

              return (
                <tr
                  key={idx}
                  onClick={() => toggleRow(activeTab, idx)}
                  className={`cursor-pointer hover:bg-[var(--surface-2)]/50 ${checked ? '' : 'opacity-50'}`}
                >
                  <td className="px-2.5 py-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRow(activeTab, idx)}
                      aria-label={`Select row ${idx + 1}`}
                    />
                  </td>
                  <td className="px-2.5 py-2 font-medium text-[var(--ink)]">{title}</td>
                  <td className="px-2.5 py-2 text-[var(--ink-2)] truncate max-w-[280px]">{detail}</td>
                  <td className="px-2.5 py-2 text-right font-mono-tab text-[var(--ink)] whitespace-nowrap">
                    {right}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Import data from file"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-semibold uppercase tracking-wide text-[var(--ink)]">
              Import Data From File
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-2)]">
              Upload Excel (.xlsx, .xls, .csv), Word (.docx), PDF, or Image/Screenshot to extract and insert trips, trucks, drivers, expenses, and locations.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Close import modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Upload dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
            onClick={() => !busy && fileInputRef.current?.click()}
            className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--line)] bg-[var(--surface-2)]/40 hover:border-[var(--accent)]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.docx,.pdf,.png,.jpg,.jpeg,.webp,.txt,.tsv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
              className="hidden"
            />
            {busy ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 size={28} className="animate-spin text-[var(--accent)]" />
                <p className="text-sm font-medium text-[var(--ink)]">{busyText}</p>
                <p className="text-xs text-[var(--ink-2)]">This usually takes a few seconds…</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-3 text-[var(--accent)]">
                  <FileSpreadsheet size={22} />
                  <FileText size={22} />
                  <ImageIcon size={22} />
                  <Upload size={22} />
                </div>
                <p className="text-sm font-semibold text-[var(--ink)]">
                  {sourceFile ? `Loaded: ${sourceFile.name} (click to choose another file)` : 'Drop your file here or click to browse'}
                </p>
                <p className="text-xs text-[var(--ink-2)]">
                  Supports Excel (.xlsx, .xls, .csv), Word (.docx), PDF (.pdf), Screenshots/Images (.png, .jpg, .webp), and Text (.txt)
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-md border border-[var(--bad)]/40 bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {extracted && (
            <div className="space-y-3">
              <div className="rounded-md border border-[var(--ok)]/40 bg-[var(--ok-soft)] px-3.5 py-2.5 text-xs text-[var(--ok)] flex items-center justify-between gap-2">
                <span>
                  <strong>{totalFound} records found:</strong> {extracted.summary}
                </span>
                <span className="font-mono-tab text-[10px] uppercase opacity-80 shrink-0">
                  {extracted.source === 'ai-server'
                    ? 'Smart AI scan'
                    : extracted.source === 'offline-excel'
                      ? 'Offline Excel'
                      : 'Offline Word'}
                </span>
              </div>

              {/* Category tabs */}
              <div className="flex flex-wrap gap-1.5">
                {CAT_LABELS.map((cat) => {
                  const found = extracted[cat.key].length;
                  const sel = selected[cat.key].size;
                  const active = activeTab === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setActiveTab(cat.key)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                          : found > 0
                            ? 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)]'
                            : 'border-[var(--line)] bg-[var(--surface)]/50 text-[var(--ink-2)] opacity-60'
                      }`}
                    >
                      {cat.label} ({sel}/{found})
                    </button>
                  );
                })}
              </div>

              {renderPreviewRows()}

              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-[var(--ink-2)]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                  />
                  Skip exact duplicates already in the software
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveOriginalDoc}
                    onChange={(e) => setSaveOriginalDoc(e.target.checked)}
                  />
                  Also save original file inside Company Documents
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!extracted || importing || (totalSelected === 0 && !saveOriginalDoc)}
            onClick={() => void handleConfirmImport()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            {importing ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Check size={14} />
            )}
            {importing
              ? 'Inserting…'
              : `Insert ${totalSelected} record${totalSelected === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
};
