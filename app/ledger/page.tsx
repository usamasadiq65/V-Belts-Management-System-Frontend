'use client';

import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLedgerStore, LedgerEntry, LedgerEntryInput, LedgerEntryType, CustomerLedgerSummary } from '@/stores/ledgerStore';
import { Customer } from '@/stores/customerStore';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';
import axios from 'axios';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineBookOpen,
    HiMagnifyingGlass,
    HiOutlineArrowUp,
    HiOutlineArrowDown,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';

type SaleDetailItem = {
    id: string;
    quantity: number;
    unitPrice: string | number;
    subtotal: string | number;
    product: { name: string };
};

type SaleDetail = {
    id: string;
    invoiceNumber: number;
    customerName: string;
    saleDate: string;
    totalAmount: string | number;
    items: SaleDetailItem[];
};

function parseProductSortParts(name: string) {
    const normalized = name.trim();
    const match = normalized.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?))?$/);
    const base = (match?.[1] ?? normalized).trim();
    const sizeRaw = match?.[2];
    const sizeParsed = sizeRaw != null ? Number(sizeRaw) : Number.POSITIVE_INFINITY;

    return {
        base,
        size: Number.isFinite(sizeParsed) ? sizeParsed : Number.POSITIVE_INFINITY,
        normalized,
    };
}

function compareProductNamesAscending(a: string, b: string): number {
    const aParts = parseProductSortParts(a);
    const bParts = parseProductSortParts(b);

    const baseCompare = aParts.base.localeCompare(bParts.base, undefined, {
        numeric: true,
        sensitivity: 'base',
    });
    if (baseCompare !== 0) return baseCompare;

    if (aParts.size !== bParts.size) return aParts.size - bParts.size;

    return aParts.normalized.localeCompare(bParts.normalized, undefined, {
        numeric: true,
        sensitivity: 'base',
    });
}

/* ─── Portal dropdown: escapes modal stacking context ─── */
function PortalDropdown({ rect, children }: { rect: DOMRect | null; children: React.ReactNode }) {
    if (!rect || typeof document === 'undefined') return null;
    return createPortal(
        <div style={{
            position: 'absolute',
            top: rect.bottom + window.scrollY + 4,
            left: rect.left + window.scrollX,
            width: rect.width,
            zIndex: 99999,
            background: 'var(--color-bg-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md, 8px)',
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: 'var(--shadow-lg)',
        }}>
            {children}
        </div>,
        document.body,
    );
}

/* ─── Ledger Entry Form ─── */
interface EntryFormProps {
    initial?: Partial<LedgerEntryInput & { id: string }>;
    onSave: (data: LedgerEntryInput) => Promise<void>;
    onCancel: () => void;
    editMode: boolean;
}

function EntryForm({ initial, onSave, onCancel, editMode }: EntryFormProps) {
    const [custSearch, setCustSearch] = useState(initial?.customerName ?? '');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [custResults, setCustResults] = useState<Customer[]>([]);
    const [showCustDd, setShowCustDd] = useState(false);
    const [custDdRect, setCustDdRect] = useState<DOMRect | null>(null);
    const [custHighlight, setCustHighlight] = useState(-1);
    const custRef = useRef<HTMLInputElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const dateRef = useRef<HTMLInputElement>(null);
    const descRef = useRef<HTMLInputElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);

    const [entryType, setEntryType] = useState<LedgerEntryType>(initial?.entryType ?? 'DEBIT');
    const [amount, setAmount] = useState(initial?.amount !== undefined ? String(initial.amount) : '');
    const [description, setDescription] = useState(initial?.description ?? '');
    const [entryDate, setEntryDate] = useState(initial?.entryDate ?? '');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (editMode && initial?.customerId && initial?.customerName) {
            setSelectedCustomer({ id: initial.customerId, name: initial.customerName } as Customer);
            setCustSearch(initial.customerName);
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const t = setTimeout(() => {
            if (editMode) {
                amountRef.current?.focus();
            } else {
                custRef.current?.focus();
                openDd();
            }
        }, 0);
        return () => clearTimeout(t);
    }, [editMode]);

    useEffect(() => {
        if (!showCustDd || editMode) return;
        const query = custSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: { limit: number; search?: string } = { limit: 30 };
                if (query) params.search = query;
                const { data } = await api.get('/customers', { params });
                setCustResults(data.customers ?? []);
            } catch {
                setCustResults([]);
            }
        }, delay);
        return () => clearTimeout(t);
    }, [custSearch, showCustDd, editMode]);

    const openDd = () => {
        if (custRef.current) { setCustDdRect(custRef.current.getBoundingClientRect()); setShowCustDd(true); }
        setCustHighlight(-1);
    };

    const handleCustInput = (v: string) => {
        setCustSearch(v); setSelectedCustomer(null);
        if (custRef.current) setCustDdRect(custRef.current.getBoundingClientRect());
        setShowCustDd(true);
        setCustHighlight(-1);
    };

    const selectCustomer = (c: Customer) => {
        setSelectedCustomer(c); setCustSearch(c.name);
        setCustResults([]); setShowCustDd(false); setCustHighlight(-1);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCustomer) return toast.error('Please select a customer');
        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0) return toast.error('Enter a valid amount');
        if (!description.trim()) return toast.error('Description is required');

        setSaving(true);
        try {
            await onSave({
                customerId: selectedCustomer.id,
                customerName: selectedCustomer.name,
                entryType,
                amount: amt,
                description: description.trim(),
                entryDate: entryDate || undefined,
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            {/* Customer */}
            <div className="form-group">
                <label className="form-label">Customer</label>
                <div style={{ position: 'relative' }}>
                    <input
                        ref={custRef}
                        type="text"
                        className="form-input"
                        placeholder="Search by name…"
                        value={custSearch}
                        onFocus={openDd}
                        onChange={e => handleCustInput(e.target.value)}
                        onBlur={() => setTimeout(() => { setShowCustDd(false); setCustHighlight(-1); }, 150)}
                        autoComplete="off"
                        disabled={editMode}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                setShowCustDd(false);
                                setCustHighlight(-1);
                                return;
                            }

                            if (showCustDd && custResults.length > 0) {
                                if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    setCustHighlight((i) => {
                                        const next = Math.min(i + 1, custResults.length - 1);
                                        document.getElementById(`ledger-cust-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                        return next;
                                    });
                                    return;
                                }
                                if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    setCustHighlight((i) => {
                                        const next = Math.max(i - 1, 0);
                                        document.getElementById(`ledger-cust-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                        return next;
                                    });
                                    return;
                                }
                            }

                            if (e.key !== 'Enter') return;
                            e.preventDefault();

                            if (showCustDd && custResults.length > 0) {
                                const pickIdx = custHighlight >= 0 ? custHighlight : 0;
                                const picked = custResults[pickIdx];
                                if (picked) {
                                    selectCustomer(picked);
                                    amountRef.current?.focus();
                                    return;
                                }
                            }

                            if (selectedCustomer) {
                                amountRef.current?.focus();
                            }
                        }}
                    />
                    {showCustDd && custResults.length > 0 && (
                        <PortalDropdown rect={custDdRect}>
                            {custResults.map((c, idx) => (
                                <div
                                    key={c.id}
                                    id={`ledger-cust-dd-${idx}`}
                                    onMouseDown={() => selectCustomer(c)}
                                    style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--color-border)', fontSize: 13, background: idx === custHighlight ? 'rgba(26,115,232,0.2)' : 'transparent' }}
                                    onMouseEnter={e => { setCustHighlight(idx); e.currentTarget.style.background = 'rgba(26,115,232,0.2)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = idx === custHighlight ? 'rgba(26,115,232,0.2)' : 'transparent'; }}
                                >
                                    <span style={{ fontWeight: 600 }}>{c.name}</span>
                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: 11, marginLeft: 8 }}>({c.id.slice(0, 8)}…)</span>
                                </div>
                            ))}
                        </PortalDropdown>
                    )}
                </div>
            </div>

            {/* Entry type */}
            <div className="form-group">
                <label className="form-label">Entry Type</label>
                <div style={{ display: 'flex', gap: '20px', marginTop: 4 }}>
                    {(['DEBIT', 'CREDIT'] as LedgerEntryType[]).map(t => (
                        <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 14 }}>
                            <input
                                type="radio"
                                name="entryType"
                                value={t}
                                checked={entryType === t}
                                onChange={() => setEntryType(t)}
                            />
                            {t === 'DEBIT' ? 'Debit (owed to you)' : 'Credit (payment received)'}
                        </label>
                    ))}
                </div>
            </div>

            {/* Amount + Date */}
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">Amount (Rs.)</label>
                    <input
                        ref={amountRef}
                        type="number"
                        min={0}
                        step={0.01}
                        className="form-input"
                        placeholder="0.00"
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            dateRef.current?.focus();
                        }}
                        required
                    />
                </div>
                <div className="form-group">
                    <label className="form-label">Date</label>
                    <input
                        ref={dateRef}
                        type="date"
                        className="form-input"
                        value={entryDate}
                        onChange={e => setEntryDate(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            descRef.current?.focus();
                        }}
                    />
                </div>
            </div>

            {/* Description */}
            <div className="form-group">
                <label className="form-label">Description</label>
                <input
                    ref={descRef}
                    type="text"
                    className="form-input"
                    placeholder="e.g. Invoice #1234, Sale, Adjustment…"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        submitRef.current?.focus();
                    }}
                    required
                />
            </div>

            <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
                <button ref={submitRef} type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving…' : editMode ? 'Update Entry' : 'Add Entry'}
                </button>
            </div>
        </form>
    );
}

/* ─── Helpers ─── */
function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtAmount(val: string | number) {
    const n = typeof val === 'string' ? parseFloat(val) : val;
    return n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function extractErrorMessage(error: unknown, fallback: string) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        return data?.error ?? error.message ?? fallback;
    }
    if (error instanceof Error) return error.message;
    return fallback;
}

/* ─── Summary card ─── */
function SummaryCard({ summary, customerName }: { summary: CustomerLedgerSummary; customerName: string }) {
    return (
        <div className="card animate-in" style={{ marginBottom: 20, padding: '20px 24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                <div>
                    <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 2 }}>Customer</div>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>
                        {summary.customerNumber > 0 && (
                            <span style={{ color: 'var(--color-primary)', marginRight: 8 }}>#{summary.customerNumber}</span>
                        )}
                        {customerName}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginBottom: 2 }}>Opening Balance</div>
                        <div style={{ fontSize: 16, fontWeight: 600, fontFamily: 'monospace' }}>Rs. {fmtAmount(summary.openingBalance)}</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: '#f87171', marginBottom: 2 }}>Total Debits</div>
                        <div style={{ fontSize: 16, fontWeight: 600, fontFamily: 'monospace', color: '#f87171' }}>Rs. {fmtAmount(summary.totalDebits)}</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: '#4ade80', marginBottom: 2 }}>Total Credits</div>
                        <div style={{ fontSize: 16, fontWeight: 600, fontFamily: 'monospace', color: '#4ade80' }}>Rs. {fmtAmount(summary.totalCredits)}</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginBottom: 2 }}>Current Balance</div>
                        <div style={{
                            fontSize: 18, fontWeight: 700, fontFamily: 'monospace',
                            color: summary.currentBalance > 0 ? '#4ade80' : summary.currentBalance < 0 ? '#f87171' : 'var(--color-text)',
                        }}>
                            {summary.currentBalance < 0 ? '-' : ''}Rs. {fmtAmount(Math.abs(summary.currentBalance))}
                            {summary.currentBalance > 0 ? ' CR' : summary.currentBalance < 0 ? ' DR' : ''}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ─── Main Page ─── */
export default function LedgerPage() {
    const {
        entries,
        loading,
        error,
        total,
        page,
        totalPages,
        summary,
        fetchEntries,
        fetchSummary,
        clearView,
        createEntry,
        updateEntry,
        deleteEntry,
    } = useLedgerStore();

    const [showModal, setShowModal] = useState(false);
    const [editEntry, setEditEntry] = useState<LedgerEntry | null>(null);
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [invoiceLoading, setInvoiceLoading] = useState(false);
    const [invoiceDetail, setInvoiceDetail] = useState<SaleDetail | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 50;
        const stored = window.localStorage.getItem('ledger.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 50;
    });
    const [formKey, setFormKey] = useState(0);

    /* Customer filter */
    const [filterCustSearch, setFilterCustSearch] = useState('');
    const [filterCustomer, setFilterCustomer] = useState<Customer | null>(null);
    const [filterCustResults, setFilterCustResults] = useState<Customer[]>([]);
    const [showFilterDd, setShowFilterDd] = useState(false);
    const [filterDdRect, setFilterDdRect] = useState<DOMRect | null>(null);
    const [filterHighlight, setFilterHighlight] = useState(-1);
    const filterRef = useRef<HTMLInputElement>(null);

    /* Date range filter */
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const dateFromRef = useRef<HTMLInputElement>(null);
    const dateToRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('ledger.pageSize', String(pageSize));
    }, [pageSize]);

    // Customer dropdown data: show all on focus, filter when typing
    useEffect(() => {
        if (!showFilterDd) return;

        const query = filterCustSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: { limit: number; search?: string } = { limit: 50 };
                if (query) params.search = query;
                const { data } = await api.get('/customers', { params });
                setFilterCustResults(data.customers ?? []);
            } catch {
                setFilterCustResults([]);
            }
        }, delay);

        return () => clearTimeout(t);
    }, [filterCustSearch, showFilterDd]);

    // Fetch only selected customer's ledger data
    useEffect(() => {
        if (!filterCustomer) {
            clearView();
            return;
        }
        fetchEntries({ page: currentPage, limit: pageSize, customerId: filterCustomer.id, from: dateFrom || undefined, to: dateTo || undefined });
        fetchSummary(filterCustomer.id, { from: dateFrom || undefined, to: dateTo || undefined });
    }, [fetchEntries, fetchSummary, clearView, currentPage, pageSize, filterCustomer, dateFrom, dateTo]);

    const openFilterDd = () => {
        if (filterRef.current) { setFilterDdRect(filterRef.current.getBoundingClientRect()); setShowFilterDd(true); }
        setFilterHighlight(-1);
    };
    const handleFilterInput = (v: string) => {
        setFilterCustSearch(v);
        setFilterCustomer(null);
        if (filterRef.current) setFilterDdRect(filterRef.current.getBoundingClientRect());
        setShowFilterDd(true);
        setFilterHighlight(-1);
    };
    const selectFilterCustomer = (c: Customer) => {
        setFilterCustomer(c); setFilterCustSearch(c.name);
        setFilterCustResults([]); setShowFilterDd(false); setFilterHighlight(-1);
        setCurrentPage(1);
    };
    const clearFilter = () => {
        setFilterCustomer(null); setFilterCustSearch(''); setCurrentPage(1);
        clearView();
    };

    const openAdd = () => { setEditEntry(null); setFormKey(k => k + 1); setShowModal(true); };
    const openEdit = (e: LedgerEntry) => { setEditEntry(e); setFormKey(k => k + 1); setShowModal(true); };
    const closeModal = () => { setShowModal(false); setEditEntry(null); };

    const handleSave = async (data: LedgerEntryInput) => {
        if (editEntry) {
            await updateEntry(editEntry.id, data);
            toast.success('Ledger entry updated!');
        } else {
            await createEntry(data);
            toast.success('Ledger entry added!');
        }
        closeModal();
        if (filterCustomer) {
            fetchEntries({ page: currentPage, limit: pageSize, customerId: filterCustomer.id, from: dateFrom || undefined, to: dateTo || undefined });
            fetchSummary(filterCustomer.id, { from: dateFrom || undefined, to: dateTo || undefined });
        } else {
            clearView();
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this ledger entry? This cannot be undone.')) return;
        try {
            await deleteEntry(id);
            toast.success('Entry deleted');
            if (filterCustomer) {
                fetchEntries({ page: currentPage, limit: pageSize, customerId: filterCustomer.id, from: dateFrom || undefined, to: dateTo || undefined });
                fetchSummary(filterCustomer.id, { from: dateFrom || undefined, to: dateTo || undefined });
            } else {
                clearView();
            }
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Error deleting entry'));
        }
    };

    const openInvoiceDetail = async (entry: LedgerEntry) => {
        if (!entry.saleId) return;
        setInvoiceLoading(true);
        setShowInvoiceModal(true);
        try {
            const { data } = await api.get(`/sales/${entry.saleId}`);
            setInvoiceDetail(data);
        } catch {
            setInvoiceDetail(null);
            toast.error('Failed to load invoice details');
            setShowInvoiceModal(false);
        } finally {
            setInvoiceLoading(false);
        }
    };

    const handlePdfDownload = async () => {
        if (!filterCustomer) return toast.error('Select a customer first to generate a statement');
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;
        setPdfLoading(true);
        try {
            const params: Record<string, string> = {};
            if (dateFrom) params.from = dateFrom;
            if (dateTo) params.to = dateTo;
            params.theme = theme;
            params.printMode = printMode;
            const { data } = await api.get(`/ledger/pdf/${filterCustomer.id}`, {
                params,
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            const safeName = filterCustomer.name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            link.href = url;
            link.download = `ledger-${safeName}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate PDF');
        } finally {
            setPdfLoading(false);
        }
    };

    const handlePdfPrint = async () => {
        if (!filterCustomer) return toast.error('Select a customer first to generate a statement');
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;
        setPrintLoading(true);
        try {
            const params: Record<string, string> = {};
            if (dateFrom) params.from = dateFrom;
            if (dateTo) params.to = dateTo;
            params.theme = theme;
            params.printMode = printMode;
            const { data } = await api.get(`/ledger/pdf/${filterCustomer.id}`, {
                params,
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Ledger" subtitle="Customer account ledger — track debits, credits, and balances" />

            <div className="page-content">
                {/* Toolbar */}
                <div className="toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <div className="toolbar-left" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div className="search-input" style={{ position: 'relative' }}>
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                ref={filterRef}
                                className="form-input"
                                type="text"
                                placeholder="Filter by customer…"
                                value={filterCustSearch}
                                onFocus={openFilterDd}
                                onChange={e => handleFilterInput(e.target.value)}
                                onBlur={() => setTimeout(() => { setShowFilterDd(false); setFilterHighlight(-1); }, 150)}
                                autoComplete="off"
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setShowFilterDd(false);
                                        setFilterHighlight(-1);
                                        return;
                                    }

                                    if (!showFilterDd || filterCustResults.length === 0) return;

                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setFilterHighlight((i) => {
                                            const n = Math.min(i + 1, filterCustResults.length - 1);
                                            document.getElementById(`ledger-filter-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }

                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setFilterHighlight((i) => {
                                            const n = Math.max(i - 1, 0);
                                            document.getElementById(`ledger-filter-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }

                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const pickIndex = filterHighlight >= 0 ? filterHighlight : 0;
                                        const picked = filterCustResults[pickIndex];
                                        if (picked) selectFilterCustomer(picked);
                                    }
                                }}
                            />
                            {showFilterDd && filterCustResults.length > 0 && (
                                <PortalDropdown rect={filterDdRect}>
                                    {filterCustResults.map((c, idx) => (
                                        <div
                                            key={c.id}
                                            id={`ledger-filter-dd-${idx}`}
                                            onMouseDown={() => selectFilterCustomer(c)}
                                            style={{
                                                padding: '8px 12px',
                                                cursor: 'pointer',
                                                borderBottom: '1px solid var(--color-border)',
                                                fontSize: 13,
                                                background: idx === filterHighlight ? 'rgba(26,115,232,0.2)' : 'transparent',
                                            }}
                                            onMouseEnter={() => setFilterHighlight(idx)}
                                        >
                                            <span style={{ fontWeight: 600 }}>{c.name}</span>
                                        </div>
                                    ))}
                                </PortalDropdown>
                            )}
                        </div>

                        {/* Date range inputs */}
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <input
                                ref={dateFromRef}
                                type="date"
                                className="form-input"
                                style={{ width: 150, fontSize: 13 }}
                                value={dateFrom}
                                onChange={e => { setDateFrom(e.target.value); setCurrentPage(1); }}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    dateToRef.current?.focus();
                                }}
                                title="From date"
                            />
                            <span style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>→</span>
                            <input
                                ref={dateToRef}
                                type="date"
                                className="form-input"
                                style={{ width: 150, fontSize: 13 }}
                                value={dateTo}
                                onChange={e => { setDateTo(e.target.value); setCurrentPage(1); }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        dateToRef.current?.blur();
                                    }
                                }}
                                title="To date"
                            />
                            {(dateFrom || dateTo) && (
                                <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => { setDateFrom(''); setDateTo(''); setCurrentPage(1); }}
                                    title="Clear date range"
                                    style={{ whiteSpace: 'nowrap' }}
                                >
                                    ✕ Dates
                                </button>
                            )}
                        </div>

                        {filterCustomer && (
                            <button className="btn btn-secondary btn-sm" onClick={clearFilter} style={{ whiteSpace: 'nowrap' }}>
                                ✕ Customer
                            </button>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            className="btn btn-secondary"
                            onClick={handlePdfDownload}
                            disabled={!filterCustomer || pdfLoading}
                            title={filterCustomer ? 'Download PDF statement' : 'Select a customer first'}
                        >
                            <HiOutlinePrinter /> {pdfLoading ? 'Generating…' : 'Download PDF'}
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={handlePdfPrint}
                            disabled={!filterCustomer || printLoading}
                            title={filterCustomer ? 'Open PDF statement in browser' : 'Select a customer first'}
                        >
                            <HiOutlinePrinter /> {printLoading ? 'Opening…' : 'Print'}
                        </button>
                        {/* <button className="btn btn-primary" onClick={openAdd}>
                            <HiOutlinePlus /> Add Entry
                        </button> */}
                    </div>
                </div>

                {/* Summary card — only when filtered by customer */}
                {filterCustomer && summary && (
                    <SummaryCard summary={summary} customerName={filterCustomer.name} />
                )}

                {/* Table card */}
                <div className="card animate-in">
                    <div className="table-container">
                        {entries.length === 0 && !loading ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineBookOpen /></div>
                                <h3>No ledger entries found</h3>
                                <p>{filterCustomer ? 'No entries for this customer yet.' : 'Select a customer or add an entry to get started.'}</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        {!filterCustomer && <th>Customer</th>}
                                        <th>Description</th>
                                        <th style={{ textAlign: 'right' }}>Debit (Rs.)</th>
                                        <th style={{ textAlign: 'right' }}>Credit (Rs.)</th>
                                        {filterCustomer && <th style={{ textAlign: 'right' }}>Balance (Rs.)</th>}
                                        <th style={{ width: 100 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {/* Opening balance row when filtered by customer */}
                                    {filterCustomer && summary && page === 1 && (
                                        <tr style={{ background: 'rgba(255,255,255,0.03)', fontStyle: 'italic' }}>
                                            <td>—</td>
                                            <td>Opening Balance</td>
                                            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                                                {summary.openingBalance < 0 ? fmtAmount(Math.abs(summary.openingBalance)) : '—'}
                                            </td>
                                            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                                                {summary.openingBalance > 0 ? fmtAmount(summary.openingBalance) : '—'}
                                            </td>
                                            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                                                {summary.openingBalance < 0 ? '-' : ''}{fmtAmount(Math.abs(summary.openingBalance))}
                                                {summary.openingBalance > 0 ? ' CR' : summary.openingBalance < 0 ? ' DR' : ''}
                                            </td>
                                            <td></td>
                                        </tr>
                                    )}
                                    {entries.map(e => {
                                        const debitVal = parseFloat(e.debit);
                                        const creditVal = parseFloat(e.credit);
                                        const isLinked = !!e.paymentReceiptId || !!e.saleId;
                                        return (
                                            <tr key={e.id}>
                                                <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(e.entryDate)}</td>
                                                {!filterCustomer && (
                                                    <td>
                                                        <div style={{ fontWeight: 600 }}>{e.customerName}</div>
                                                    </td>
                                                )}
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                        {e.entryType === 'CREDIT' ? (
                                                            <HiOutlineArrowUp style={{ color: '#f87171', flexShrink: 0 }} />
                                                        ) : (
                                                            <HiOutlineArrowDown style={{ color: '#4ade80', flexShrink: 0 }} />
                                                        )}
                                                        <span>
                                                            {e.saleId && /Invoice\s*#\d+/i.test(e.description) ? (
                                                                (() => {
                                                                    const match = e.description.match(/Invoice\s*#\d+/i);
                                                                    const invoiceText = match?.[0] ?? 'Invoice';
                                                                    const startIndex = match?.index ?? 0;
                                                                    const before = e.description.slice(0, startIndex);
                                                                    const after = e.description.slice(startIndex + invoiceText.length);
                                                                    return (
                                                                        <>
                                                                            {before}
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => void openInvoiceDetail(e)}
                                                                                style={{
                                                                                    background: 'none',
                                                                                    border: 'none',
                                                                                    color: '#60a5fa',
                                                                                    cursor: 'pointer',
                                                                                    padding: 0,
                                                                                    fontWeight: 700,
                                                                                    textDecoration: 'underline',
                                                                                }}
                                                                                title="View invoice details"
                                                                            >
                                                                                {invoiceText}
                                                                            </button>
                                                                            {after}
                                                                        </>
                                                                    );
                                                                })()
                                                            ) : (
                                                                e.description
                                                            )}
                                                        </span>
                                                        {e.saleId && (
                                                            <span style={{
                                                                fontSize: 9, padding: '1px 6px', borderRadius: 8,
                                                                background: 'rgba(251,146,60,0.15)', color: '#fb923c',
                                                                border: '1px solid rgba(251,146,60,0.3)', whiteSpace: 'nowrap',
                                                            }}>
                                                                INVOICE
                                                            </span>
                                                        )}
                                                        {e.paymentReceiptId && (
                                                            <span style={{
                                                                fontSize: 9, padding: '1px 6px', borderRadius: 8,
                                                                background: 'rgba(96,165,250,0.15)', color: '#60a5fa',
                                                                border: '1px solid rgba(96,165,250,0.3)', whiteSpace: 'nowrap',
                                                            }}>
                                                                RECEIPT
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: debitVal > 0 ? '#f87171' : 'var(--color-text-secondary)' }}>
                                                    {debitVal > 0 ? fmtAmount(debitVal) : '—'}
                                                </td>
                                                <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: creditVal > 0 ? '#4ade80' : 'var(--color-text-secondary)' }}>
                                                    {creditVal > 0 ? fmtAmount(creditVal) : '—'}
                                                </td>
                                                {filterCustomer && (
                                                    <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                                                        {e.balance !== undefined ? (
                                                            <>
                                                                {e.balance < 0 ? '-' : ''}{fmtAmount(Math.abs(e.balance))}
                                                                <span style={{ fontSize: 11, marginLeft: 4, color: e.balance > 0 ? '#4ade80' : e.balance < 0 ? '#f87171' : 'var(--color-text-secondary)' }}>
                                                                    {e.balance > 0 ? 'CR' : e.balance < 0 ? 'DR' : ''}
                                                                </span>
                                                            </>
                                                        ) : '—'}
                                                    </td>
                                                )}
                                                <td>
                                                    <div style={{ display: 'flex', gap: 8 }}>
                                                        {!isLinked && (
                                                            <>
                                                                <button className="btn btn-secondary btn-sm" onClick={() => openEdit(e)} title="Edit">
                                                                    <HiOutlinePencil />
                                                                </button>
                                                                <button className="btn btn-danger btn-sm" onClick={() => handleDelete(e.id)} title="Delete">
                                                                    <HiOutlineTrash />
                                                                </button>
                                                            </>
                                                        )}
                                                        {e.saleId && (
                                                            <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', lineHeight: '28px' }}>
                                                                via sale
                                                            </span>
                                                        )}
                                                        {e.paymentReceiptId && (
                                                            <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', lineHeight: '28px' }}>
                                                                via receipt
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination */}
                    <div className="pagination">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="pagination-info">Rows per page</span>
                            <select
                                className="form-input"
                                value={pageSize}
                                onChange={(e) => {
                                    setPageSize(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                style={{ width: 90, padding: '6px 8px' }}
                            >
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                        </div>
                        <button className="pagination-btn" disabled={currentPage <= 1} onClick={() => setCurrentPage(p => p - 1)}>
                            Previous
                        </button>
                        <span className="pagination-info">
                            Page {page} of {totalPages} ({total} entries)
                        </span>
                        <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)}>
                            Next
                        </button>
                    </div>
                </div>
            </div>

            {/* Modal */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal animate-in" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 className="modal-title">{editEntry ? 'Edit Ledger Entry' : 'New Ledger Entry'}</h2>
                            <button className="modal-close" onClick={closeModal}>✕</button>
                        </div>
                        <EntryForm
                            key={formKey}
                            initial={editEntry ? {
                                id: editEntry.id,
                                customerId: editEntry.customerId,
                                customerName: editEntry.customerName,
                                entryType: editEntry.entryType,
                                amount: parseFloat(editEntry.entryType === 'DEBIT' ? editEntry.debit : editEntry.credit),
                                description: editEntry.description,
                                entryDate: editEntry.entryDate.split('T')[0],
                            } : undefined}
                            onSave={handleSave}
                            onCancel={closeModal}
                            editMode={!!editEntry}
                        />
                    </div>
                </div>
            )}

            {showInvoiceModal && (
                <div className="modal-overlay">
                    <div className="modal animate-in" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 className="modal-title">Invoice Details</h2>
                            <button className="modal-close" onClick={() => { setShowInvoiceModal(false); setInvoiceDetail(null); }}>✕</button>
                        </div>

                        {invoiceLoading ? (
                            <div className="loading-spinner" />
                        ) : !invoiceDetail ? (
                            <div className="empty-state">
                                <h3>Invoice not found</h3>
                            </div>
                        ) : (
                            <>
                                <div style={{ marginBottom: 12, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
                                    <div>
                                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Invoice #</div>
                                        <div style={{ fontWeight: 700 }}>{invoiceDetail.invoiceNumber}</div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Customer</div>
                                        <div style={{ fontWeight: 700 }}>{invoiceDetail.customerName}</div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Date</div>
                                        <div style={{ fontWeight: 700 }}>{new Date(invoiceDetail.saleDate).toLocaleDateString()}</div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Total</div>
                                        <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>Rs. {Number(invoiceDetail.totalAmount).toFixed(2)}</div>
                                    </div>
                                </div>

                                <div className="table-container" style={{ marginBottom: 12 }}>
                                    <table>
                                        <thead>
                                            <tr>
                                                <th style={{ width: 50 }}>S.No</th>
                                                <th>Product</th>
                                                <th>Qty</th>
                                                <th>Unit Price</th>
                                                <th>Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {[...invoiceDetail.items]
                                                .sort((a, b) => compareProductNamesAscending(a.product.name, b.product.name))
                                                .map((item, idx) => (
                                                    <tr key={item.id}>
                                                        <td style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>{idx + 1}</td>
                                                        <td style={{ fontWeight: 600 }}>{item.product.name}</td>
                                                        <td>{item.quantity}</td>
                                                        <td>Rs. {Number(item.unitPrice).toFixed(2)}</td>
                                                        <td style={{ fontWeight: 700 }}>Rs. {Number(item.subtotal).toFixed(2)}</td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-secondary" onClick={() => { setShowInvoiceModal(false); setInvoiceDetail(null); }}>Close</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
