import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { fmtFullDateTime, matchesSearch, newId } from '../lib/fleet';
import { loadDocBlobFromIDB, saveDocBlobToIDB } from '../lib/localStore';
import { CompanyDocKind, CompanyDocument } from '../types';

const DOC_CATEGORIES = [
  'Operations',
  'Locations',
  'Archive',
  'Invoice / Report',
  'Driver / Vehicle',
  'Contracts',
  'Other',
];

const KIND_META: Record<
  CompanyDocKind,
  { label: string; icon: React.FC<{ size?: number; className?: string }>; badgeClass: string }
> = {
  pdf: {
    label: 'PDF',
    icon: FileText,
    badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25',
  },
  image: {
    label: 'Image / Screenshot',
    icon: ImageIcon,
    badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  },
  text: {
    label: 'Text / Data',
    icon: FileSpreadsheet,
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  link: {
    label: 'Link',
    icon: Link2,
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
};

function fmtFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function safeHref(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

/** Render text with safe clickable URLs (no raw HTML injection). */
const AutoLinkedText: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <pre className="whitespace-pre-wrap break-words font-mono-tab text-xs leading-relaxed text-[var(--ink)]">
      {parts.map((part, i) =>
        /^https?:\/\//i.test(part) ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent)] underline hover:opacity-80 break-all"
          >
            {part}
          </a>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </pre>
  );
};

interface DocumentsViewProps {
  initialDocId?: string | null;
  onClearInitialDoc?: () => void;
  onOpenImport?: () => void;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  initialDocId,
  onClearInitialDoc,
  onOpenImport,
}) => {
  const { session } = useAuth();
  const { data, ready, putRecord, deleteRecord, showToast } = useFleet();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [kindFilter, setKindFilter] = useState<'all' | CompanyDocKind>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<CompanyDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<CompanyDocument | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Operations');
  const [kind, setKind] = useState<CompanyDocKind>('pdf');
  const [url, setUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [notes, setNotes] = useState('');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [pendingDataUrl, setPendingDataUrl] = useState<string>('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const documents = useMemo(
    () =>
      [...(data.documents || [])].sort(
        (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
      ),
    [data.documents]
  );

  // Open a document directly when launched from global search
  useEffect(() => {
    if (!initialDocId) return;
    const found = documents.find((d) => d.id === initialDocId);
    if (found) {
      setPreviewDoc(found);
      onClearInitialDoc?.();
    }
  }, [documents, initialDocId, onClearInitialDoc]);

  // Load large binary blobs from IndexedDB for preview
  useEffect(() => {
    let active = true;
    setPreviewBlobUrl('');
    if (!previewDoc) return;
    if (previewDoc.dataUrl) {
      setPreviewBlobUrl(previewDoc.dataUrl);
      return;
    }
    if (previewDoc.url) {
      setPreviewBlobUrl(previewDoc.url);
      return;
    }
    if (previewDoc.hasLocalFile && session?.uid) {
      void loadDocBlobFromIDB(`${session.uid}:${previewDoc.id}`).then((blob) => {
        if (active && blob) setPreviewBlobUrl(blob);
      });
    }
    return () => {
      active = false;
    };
  }, [previewDoc, session?.uid]);

  const categoriesInUse = useMemo(() => {
    const set = new Set<string>(DOC_CATEGORIES);
    documents.forEach((d) => {
      if (d.category) set.add(d.category);
    });
    return ['All', ...Array.from(set)];
  }, [documents]);

  const filtered = useMemo(() => {
    const q = query.trim();
    return documents.filter((d) => {
      if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
      if (kindFilter !== 'all' && d.kind !== kindFilter) return false;
      if (q) {
        return matchesSearch(q, [
          d.title,
          d.category,
          d.kind,
          d.fileName,
          d.url,
          d.textContent,
          d.notes,
        ]);
      }
      return true;
    });
  }, [categoryFilter, documents, kindFilter, query]);

  const openAdd = (presetKind: CompanyDocKind = 'pdf') => {
    setEditingDoc(null);
    setTitle('');
    setCategory('Operations');
    setKind(presetKind);
    setUrl('');
    setTextContent('');
    setNotes('');
    setFileName('');
    setMimeType('');
    setFileSize(0);
    setPendingDataUrl('');
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (doc: CompanyDocument) => {
    setEditingDoc(doc);
    setTitle(doc.title);
    setCategory(doc.category || 'Operations');
    setKind(doc.kind);
    setUrl(doc.url || '');
    setTextContent(doc.textContent || '');
    setNotes(doc.notes || '');
    setFileName(doc.fileName || '');
    setMimeType(doc.mimeType || '');
    setFileSize(doc.fileSize || 0);
    setPendingDataUrl(doc.dataUrl || '');
    setFormError('');
    setEditorOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');

    const maxBytes = 10 * 1024 * 1024; // 10 MB cap for offline IndexedDB storage
    if (file.size > maxBytes) {
      setFormError('File is too large. Please upload a file under 10 MB.');
      return;
    }

    const lower = file.name.toLowerCase();
    setFileName(file.name);
    setMimeType(file.type || '');
    setFileSize(file.size);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      setKind('pdf');
      const reader = new FileReader();
      reader.onload = () => setPendingDataUrl(String(reader.result || ''));
      reader.readAsDataURL(file);
    } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
      setKind('image');
      const reader = new FileReader();
      reader.onload = () => setPendingDataUrl(String(reader.result || ''));
      reader.readAsDataURL(file);
    } else {
      // Text, CSV, JSON, logs
      setKind('text');
      const reader = new FileReader();
      reader.onload = () => setTextContent(String(reader.result || '').slice(0, 20000));
      reader.readAsText(file);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanTitle = title.trim();
    if (!cleanTitle) return setFormError('Enter a document title.');
    if (kind === 'link' && !safeHref(url)) {
      return setFormError('Enter a valid URL starting with https://, http://, or /.');
    }
    if (kind === 'text' && !textContent.trim() && !notes.trim()) {
      return setFormError('Paste or enter the text data for this document.');
    }
    if ((kind === 'pdf' || kind === 'image') && !pendingDataUrl && !url.trim() && !editingDoc?.hasLocalFile) {
      return setFormError('Upload a file or enter a direct file URL.');
    }

    setSaving(true);
    try {
      const id = editingDoc ? editingDoc.id : newId('doc_');
      const now = Date.now();
      let storedDataUrl: string | undefined = undefined;
      let hasLocalFile = editingDoc?.hasLocalFile || false;

      if ((kind === 'pdf' || kind === 'image') && pendingDataUrl) {
        if (pendingDataUrl.length <= 700_000) {
          storedDataUrl = pendingDataUrl;
          hasLocalFile = false;
        } else {
          // Larger files stay in IndexedDB on this device so Firestore rules (<=750KB) succeed cleanly
          if (session?.uid) {
            await saveDocBlobToIDB(`${session.uid}:${id}`, pendingDataUrl);
          }
          storedDataUrl = undefined;
          hasLocalFile = true;
        }
      }

      await putRecord('documents', id, {
        title: cleanTitle,
        category: category.trim() || 'Operations',
        kind,
        mimeType: mimeType || undefined,
        fileName: fileName || undefined,
        fileSize: fileSize || undefined,
        url: url.trim() || undefined,
        textContent: kind === 'text' ? textContent.slice(0, 20000) : undefined,
        dataUrl: storedDataUrl,
        hasLocalFile,
        notes: notes.trim() || undefined,
        createdAt: editingDoc ? editingDoc.createdAt : now,
        updatedAt: now,
      });

      showToast(
        hasLocalFile && pendingDataUrl.length > 700_000
          ? `"${cleanTitle}" saved (large file stored offline on this device).`
          : `"${cleanTitle}" saved to Documents.`
      );
      setEditorOpen(false);
    } catch {
      setFormError('Could not save document. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (doc: CompanyDocument) => {
    if (confirmDeleteId !== doc.id) {
      setConfirmDeleteId(doc.id);
      return;
    }
    await deleteRecord('documents', doc.id);
    if (previewDoc?.id === doc.id) setPreviewDoc(null);
    setConfirmDeleteId('');
    showToast(`Deleted "${doc.title}".`);
  };

  const handleCopyText = async (doc: CompanyDocument) => {
    const content = doc.textContent || doc.url || doc.notes || '';
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(doc.id);
      showToast('Copied to clipboard.');
      window.setTimeout(() => setCopiedId(''), 1500);
    } catch {
      showToast('Copy failed. Select the text manually.', 'bad');
    }
  };

  const handleDownload = async (doc: CompanyDocument) => {
    if (doc.kind === 'text' && doc.textContent) {
      const blob = new Blob([doc.textContent], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = doc.fileName || `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      return;
    }
    let src = doc.dataUrl || doc.url || '';
    if (!src && doc.hasLocalFile && session?.uid) {
      src = (await loadDocBlobFromIDB(`${session.uid}:${doc.id}`)) || '';
    }
    if (!src) {
      showToast('File is not stored on this device.', 'bad');
      return;
    }
    const a = document.createElement('a');
    a.href = src;
    a.download = doc.fileName || `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <section className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-[0.06em] leading-none">
            Company Documents
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-2)]">
            Store PDFs, screenshots, text notes, spreadsheets, and important company links — available online and offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <FileUp size={14} />
              Extract data from file
            </button>
          )}
          <button
            type="button"
            onClick={() => openAdd('text')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet size={14} />
            Add text / note
          </button>
          <button
            type="button"
            onClick={() => openAdd('link')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
          >
            <Link2 size={14} />
            Add link
          </button>
          <button
            type="button"
            onClick={() => openAdd('pdf')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            Upload document
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-2)]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents, PDFs, links, text notes…"
            aria-label="Search documents"
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
        >
          {categoriesInUse.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All categories' : c}
            </option>
          ))}
        </select>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'all' | CompanyDocKind)}
          aria-label="Filter by file type"
          className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="all">All types</option>
          <option value="pdf">PDF</option>
          <option value="image">Image / Screenshot</option>
          <option value="text">Text / Data</option>
          <option value="link">Links</option>
        </select>
      </div>

      {/* List / Grid */}
      {!ready ? (
        <div className="h-56 rounded-lg border border-[var(--line)] bg-[var(--surface)] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center">
          <FolderOpen size={30} className="mx-auto text-[var(--ink-2)] opacity-60" />
          <p className="mt-2 text-sm font-medium text-[var(--ink)]">
            {documents.length === 0 ? 'No company documents yet' : 'No documents match your filter'}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-2)]">
            Upload PDFs, screenshots, text notes, or paste links to keep everything organized in one place.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((doc) => {
            const meta = KIND_META[doc.kind] || KIND_META.text;
            const Icon = meta.icon;
            const linkHref = safeHref(doc.url);
            return (
              <article
                key={doc.id}
                className="flex flex-col rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--accent)]/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-2)] text-[var(--accent)]">
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold leading-snug text-[var(--ink)] break-words">
                        {doc.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-2)]">
                        <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-medium ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        <span>{doc.category}</span>
                        {doc.fileSize ? <span className="font-mono-tab">{fmtFileSize(doc.fileSize)}</span> : null}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Short preview */}
                <div className="mt-3 flex-1">
                  {doc.kind === 'image' && doc.dataUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="block w-full overflow-hidden rounded border border-[var(--line)] bg-[var(--surface-2)] cursor-pointer"
                    >
                      <img
                        src={doc.dataUrl}
                        alt={doc.title}
                        className="h-32 w-full object-cover"
                      />
                    </button>
                  ) : doc.kind === 'text' && doc.textContent ? (
                    <p className="line-clamp-3 rounded border border-[var(--line)] bg-[var(--bg)] p-2 font-mono-tab text-[11px] text-[var(--ink-2)] whitespace-pre-wrap break-words">
                      {doc.textContent}
                    </p>
                  ) : doc.notes ? (
                    <p className="line-clamp-2 text-xs text-[var(--ink-2)]">{doc.notes}</p>
                  ) : doc.fileName ? (
                    <p className="truncate font-mono-tab text-[11px] text-[var(--ink-2)]">
                      {doc.fileName}
                    </p>
                  ) : linkHref ? (
                    <p className="truncate font-mono-tab text-[11px] text-[var(--accent)]">
                      {linkHref}
                    </p>
                  ) : null}

                  {doc.hasLocalFile && !doc.dataUrl && !doc.url && (
                    <p className="mt-1.5 text-[11px] text-[var(--warn)]">
                      Stored offline on the device that uploaded this file.
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5 text-[11px] text-[var(--ink-2)]">
                  <span className="truncate font-mono-tab">
                    {fmtFullDateTime(doc.updatedAt || doc.createdAt)}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      title="Preview document"
                      className="rounded border border-[var(--line)] p-1.5 text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Eye size={13} />
                    </button>
                    {doc.kind === 'text' && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText(doc)}
                        title="Copy text"
                        className="rounded border border-[var(--line)] p-1.5 text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        {copiedId === doc.id ? <Check size={13} className="text-[var(--ok)]" /> : <Copy size={13} />}
                      </button>
                    )}
                    {doc.kind !== 'link' && (
                      <button
                        type="button"
                        onClick={() => void handleDownload(doc)}
                        title="Download"
                        className="rounded border border-[var(--line)] p-1.5 text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <Download size={13} />
                      </button>
                    )}
                    {linkHref && (
                      <a
                        href={linkHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in new tab"
                        className="rounded border border-[var(--line)] p-1.5 text-[var(--accent)] hover:bg-[var(--surface-2)]"
                      >
                        <ExternalLink size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(doc)}
                      title="Edit details"
                      className="rounded border border-[var(--line)] p-1.5 text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(doc)}
                      title={confirmDeleteId === doc.id ? 'Click again to delete' : 'Delete document'}
                      className={`rounded border p-1.5 cursor-pointer ${
                        confirmDeleteId === doc.id
                          ? 'border-[var(--bad)] bg-[var(--bad)] text-white'
                          : 'border-[var(--line)] text-[var(--bad)] hover:bg-[var(--bad-soft)]'
                      }`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upload / Edit Modal */}
      {editorOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditorOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 text-[var(--ink)]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="font-display text-2xl font-semibold uppercase tracking-wide leading-tight">
                  {editingDoc ? 'Edit document' : 'Add company document'}
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ink-2)]">
                  Keep PDFs, screenshots, text notes, or external links neatly organized.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* Type selector */}
              <div>
                <span className="text-xs font-semibold block mb-1.5">Document type</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(['pdf', 'image', 'text', 'link'] as CompanyDocKind[]).map((k) => {
                    const m = KIND_META[k];
                    const KIcon = m.icon;
                    const active = kind === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKind(k)}
                        className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--line)] hover:bg-[var(--surface-2)]'
                        }`}
                      >
                        <KIcon size={13} />
                        {k === 'image' ? 'Image' : k === 'text' ? 'Text' : k === 'pdf' ? 'PDF' : 'Link'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold">Title</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Commercial Registration, POD Screenshot"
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
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* File upload for PDF / Image / Text import */}
              {kind !== 'link' && (
                <div>
                  <span className="text-xs font-semibold block mb-1">
                    {kind === 'text' ? 'Optional: import from .txt / .csv file' : 'Upload file (PDF or Screenshot/Image)'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={
                      kind === 'pdf'
                        ? 'application/pdf,.pdf'
                        : kind === 'image'
                          ? 'image/*'
                          : '.txt,.csv,.json,text/*'
                    }
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-[var(--accent)]/60 bg-[var(--bg)] px-4 py-3 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <Upload size={15} />
                    {fileName ? `${fileName} (${fmtFileSize(fileSize)}) — replace file` : 'Choose file from device (max 10 MB)'}
                  </button>
                  {(kind === 'pdf' || kind === 'image') && pendingDataUrl.length > 700_000 && (
                    <p className="mt-1 text-[11px] text-[var(--warn)]">
                      Large file detected: metadata syncs to your account and the file itself is stored offline on this device.
                    </p>
                  )}
                </div>
              )}

              {/* Direct URL for Link or PDF/Image */}
              {(kind === 'link' || kind === 'pdf' || kind === 'image') && (
                <label className="block">
                  <span className="text-xs font-semibold">
                    {kind === 'link' ? 'URL' : 'Or direct file URL (optional)'}
                  </span>
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://…"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              )}

              {/* Text content */}
              {kind === 'text' && (
                <label className="block">
                  <span className="text-xs font-semibold">Text data / notes</span>
                  <textarea
                    rows={8}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Paste company data, contacts, account numbers, lists, or links…"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              )}

              <label className="block">
                <span className="text-xs font-semibold">Description / notes (optional)</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Short note about this document…"
                  className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:outline-none"
                />
              </label>

              {formError && (
                <p role="alert" className="text-xs text-[var(--bad)]">
                  {formError}
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-md border border-[var(--line)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving…' : editingDoc ? 'Save changes' : 'Save document'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate font-display text-xl font-semibold uppercase tracking-wide">
                  {previewDoc.title}
                </h3>
                <p className="text-[11px] text-[var(--ink-2)]">
                  {previewDoc.category} · {KIND_META[previewDoc.kind]?.label}
                  {previewDoc.fileName ? ` · ${previewDoc.fileName}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {previewDoc.kind === 'text' && (
                  <button
                    type="button"
                    onClick={() => void handleCopyText(previewDoc)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    {copiedId === previewDoc.id ? <Check size={13} className="text-[var(--ok)]" /> : <Copy size={13} />}
                    Copy
                  </button>
                )}
                {safeHref(previewDoc.url) && (
                  <a
                    href={safeHref(previewDoc.url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface-2)]"
                  >
                    <ExternalLink size={13} />
                    Open
                  </a>
                )}
                {previewDoc.kind !== 'link' && (
                  <button
                    type="button"
                    onClick={() => void handleDownload(previewDoc)}
                    className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <Download size={13} />
                    Download
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer"
                  aria-label="Close preview"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[var(--bg)] p-4">
              {previewDoc.notes && (
                <p className="mb-3 rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink-2)]">
                  {previewDoc.notes}
                </p>
              )}

              {previewDoc.kind === 'pdf' && previewBlobUrl ? (
                <iframe
                  title={previewDoc.title}
                  src={previewBlobUrl}
                  className="h-full min-h-[500px] w-full rounded border border-[var(--line)] bg-white"
                />
              ) : previewDoc.kind === 'image' && previewBlobUrl ? (
                <div className="flex justify-center">
                  <img
                    src={previewBlobUrl}
                    alt={previewDoc.title}
                    className="max-h-[70vh] w-auto rounded border border-[var(--line)] object-contain"
                  />
                </div>
              ) : previewDoc.kind === 'text' ? (
                <div className="rounded border border-[var(--line)] bg-[var(--surface)] p-4">
                  <AutoLinkedText text={previewDoc.textContent || 'No text content.'} />
                </div>
              ) : previewDoc.kind === 'link' && safeHref(previewDoc.url) ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                  <Link2 size={32} className="text-[var(--accent)]" />
                  <p className="max-w-lg break-all font-mono-tab text-sm text-[var(--ink)]">
                    {previewDoc.url}
                  </p>
                  <a
                    href={safeHref(previewDoc.url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)]"
                  >
                    <ExternalLink size={14} />
                    Open link in new tab
                  </a>
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-[var(--ink-2)]">
                  File preview is not available on this device.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
