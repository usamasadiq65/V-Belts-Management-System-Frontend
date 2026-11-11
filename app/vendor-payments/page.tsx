'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '@/lib/api';
import axios from 'axios';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineBanknotes,
    HiMagnifyingGlass,
    HiOutlineArrowDownTray,
    HiOutlineDocumentArrowDown,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';

type Vendor = {
    id: string;
    name: string;
    city?: string;
    phone?: string;
};

type PaymentMethod = 'CASH' | 'CHEQUE' | 'ONLINE_TRANSFER';

type VendorPaymentReceiptData = {
    id: string;
    receiptNumber: number;
    receiptDate: string;
    vendorId: string;
    vendorName: string;
    paymentMethod: PaymentMethod;
    amount: number;
    bankName?: string | null;
    transactionDate?: string | null;
    chequeNumber?: string | null;
    receiverName?: string | null;
    notes?: string | null;
    createdAt: string;
};

type VendorPaymentInput = {
    vendorId: string;
    vendorName: string;
    paymentMethod: PaymentMethod;
    amount: string;
    bankName?: string;
    transactionDate?: string;
    chequeNumber?: string;
    receiverName?: string;
    notes?: string;
    receiptDate?: string;
};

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
            background: 'var(--color-bg-input)',
            color: 'var(--color-text-primary)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md, 8px)',
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: 'var(--shadow-md, 0 12px 32px rgba(0,0,0,0.25))',
        }}>
            {children}
        </div>,
        document.body,
    );
}

/* ─── Receipt form ─── */
interface ReceiptFormProps {
    initial?: Partial<VendorPaymentInput & { id: string }>;
    onSave: (data: VendorPaymentInput) => Promise<void>;
    onSaveAndContinue?: (data: VendorPaymentInput) => Promise<void>;
    onCancel: () => void;
    editMode: boolean;
}

function ReceiptForm({ initial, onSave, onSaveAndContinue, onCancel, editMode }: ReceiptFormProps) {
    const [vendorSearch, setVendorSearch] = useState(initial?.vendorName ?? '');
    const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
    const [vendorResults, setVendorResults] = useState<Vendor[]>([]);
    const [showVendorDd, setShowVendorDd] = useState(false);
    const [vendorDdRect, setVendorDdRect] = useState<DOMRect | null>(null);
    const [vendorHighlight, setVendorHighlight] = useState(-1);
    const vendorRef = useRef<HTMLInputElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const receiptDateRef = useRef<HTMLInputElement>(null);
    const bankNameInputRef = useRef<HTMLInputElement>(null);
    const transactionDateRef = useRef<HTMLInputElement>(null);
    const chequeNumberRef = useRef<HTMLInputElement>(null);
    const receiverNameInputRef = useRef<HTMLInputElement>(null);
    const notesRef = useRef<HTMLTextAreaElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const cashMethodRef = useRef<HTMLInputElement>(null);
    const chequeMethodRef = useRef<HTMLInputElement>(null);
    const onlineMethodRef = useRef<HTMLInputElement>(null);

    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial?.paymentMethod ?? 'CASH');
    const [amount, setAmount] = useState(initial?.amount ?? '');
    const [bankName, setBankName] = useState(initial?.bankName ?? '');
    const [transactionDate, setTransactionDate] = useState(initial?.transactionDate ?? '');
    const [chequeNumber, setChequeNumber] = useState(initial?.chequeNumber ?? '');
    const [receiverName, setReceiverName] = useState(initial?.receiverName ?? '');
    const [notes, setNotes] = useState(initial?.notes ?? '');
    const [receiptDate, setReceiptDate] = useState(initial?.receiptDate ?? new Date().toISOString().split('T')[0]);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => vendorRef.current?.focus(), 100);
        return () => clearTimeout(t);
    }, []);

    useEffect(() => {
        if (!vendorSearch.trim() || selectedVendor) { setVendorResults([]); return; }
        const t = setTimeout(async () => {
            try {
                const { data } = await api.get('/vendors', { params: { search: vendorSearch.trim(), limit: 15 } });
                setVendorResults(data.vendors ?? []);
            } catch { setVendorResults([]); }
        }, 300);
        return () => clearTimeout(t);
    }, [vendorSearch, selectedVendor]);

    const openVendorDd = () => {
        if (vendorRef.current) setVendorDdRect(vendorRef.current.getBoundingClientRect());
        setShowVendorDd(true);
        setVendorHighlight(-1);
    };

    const selectVendor = (v: Vendor) => {
        setSelectedVendor(v);
        setVendorSearch(v.name);
        setVendorResults([]);
        setShowVendorDd(false);
        setVendorHighlight(-1);
        amountRef.current?.focus();
    };

    const buildPayload = (): VendorPaymentInput | null => {
        const vendorId = selectedVendor?.id || (editMode ? initial?.vendorId ?? '' : '');
        const vendorName = selectedVendor?.name || vendorSearch.trim();
        if (!vendorName) { toast.error('Select a vendor'); return null; }
        if (!amount || Number(amount) <= 0) { toast.error('Enter a valid amount'); return null; }
        return {
            vendorId,
            vendorName,
            paymentMethod,
            amount,
            bankName: bankName || undefined,
            transactionDate: transactionDate || undefined,
            chequeNumber: chequeNumber || undefined,
            receiverName: receiverName || undefined,
            notes: notes || undefined,
            receiptDate,
        };
    };

    const handleSave = async () => {
        const payload = buildPayload();
        if (!payload) return;
        setSubmitting(true);
        try { await onSave(payload); } finally { setSubmitting(false); }
    };

    const handleSaveAndContinue = async () => {
        if (!onSaveAndContinue) return;
        const payload = buildPayload();
        if (!payload) return;
        setSubmitting(true);
        try { await onSaveAndContinue(payload); } finally { setSubmitting(false); }
    };

    return (
        <div>
            {/* Vendor */}
            <div className="form-group">
                <label className="form-label">Vendor *</label>
                <div style={{ position: 'relative' }}>
                    <HiMagnifyingGlass style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                    <input
                        ref={vendorRef}
                        className="form-input"
                        type="text"
                        placeholder="Search vendor..."
                        value={vendorSearch}
                        onChange={(e) => { setVendorSearch(e.target.value); setSelectedVendor(null); openVendorDd(); }}
                        onFocus={openVendorDd}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') { e.preventDefault(); setVendorHighlight((i) => Math.min(i + 1, vendorResults.length - 1)); }
                            if (e.key === 'ArrowUp') { e.preventDefault(); setVendorHighlight((i) => Math.max(i - 1, 0)); }
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                if (vendorHighlight >= 0 && vendorResults[vendorHighlight]) { selectVendor(vendorResults[vendorHighlight]); return; }
                                if (vendorResults[0]) selectVendor(vendorResults[0]);
                            }
                            if (e.key === 'Escape') { setShowVendorDd(false); setVendorHighlight(-1); }
                        }}
                        style={{ paddingLeft: 34 }}
                    />
                    {showVendorDd && vendorResults.length > 0 && (
                        <PortalDropdown rect={vendorDdRect}>
                            {vendorResults.map((v, idx) => (
                                <div
                                    key={v.id}
                                    onMouseDown={() => selectVendor(v)}
                                    style={{ padding: '8px 12px', cursor: 'pointer', fontSize: '13px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', background: idx === vendorHighlight ? 'rgba(26,115,232,0.35)' : 'transparent' }}
                                    onMouseEnter={() => setVendorHighlight(idx)}
                                >
                                    <span style={{ fontWeight: 600 }}>{v.name}</span>
                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>{v.city ?? ''}</span>
                                </div>
                            ))}
                        </PortalDropdown>
                    )}
                </div>
                {selectedVendor && (
                    <div style={{ marginTop: 4, fontSize: 12, color: 'var(--color-success)', fontWeight: 600 }}>✓ {selectedVendor.name}</div>
                )}
            </div>

            {/* Payment Method */}
            <div className="form-group">
                <label className="form-label">Payment Method *</label>
                <div style={{ display: 'flex', gap: 16, marginTop: 4 }}>
                    {(['CASH', 'CHEQUE', 'ONLINE_TRANSFER'] as PaymentMethod[]).map((m) => (
                        <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 14 }}>
                            <input
                                ref={m === 'CASH' ? cashMethodRef : m === 'CHEQUE' ? chequeMethodRef : onlineMethodRef}
                                type="radio"
                                name="paymentMethod"
                                value={m}
                                checked={paymentMethod === m}
                                onChange={() => setPaymentMethod(m)}
                            />
                            {m === 'CASH' ? 'Cash' : m === 'CHEQUE' ? 'Cheque' : 'Online Transfer'}
                        </label>
                    ))}
                </div>
            </div>

            {/* Amount */}
            <div className="form-group">
                <label className="form-label">Amount (Rs.) *</label>
                <input
                    ref={amountRef}
                    className="form-input"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter amount"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        receiptDateRef.current?.focus();
                    }}
                />
            </div>

            {/* Receipt Date */}
            <div className="form-group">
                <label className="form-label">Receipt Date</label>
                <input
                    ref={receiptDateRef}
                    className="form-input"
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    onFocus={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        if (paymentMethod !== 'CASH') bankNameInputRef.current?.focus();
                        else notesRef.current?.focus();
                    }}
                />
            </div>

            {/* Cheque / Transfer fields */}
            {paymentMethod !== 'CASH' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="form-group">
                        <label className="form-label">{paymentMethod === 'CHEQUE' ? 'Bank Name' : 'Bank / Account'}</label>
                        <input ref={bankNameInputRef} className="form-input" type="text" placeholder="Bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); chequeNumberRef.current?.focus(); } }} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">{paymentMethod === 'CHEQUE' ? 'Cheque #' : 'Transaction Ref #'}</label>
                        <input ref={chequeNumberRef} className="form-input" type="text" placeholder={paymentMethod === 'CHEQUE' ? 'Cheque number' : 'Transaction reference'} value={chequeNumber} onChange={(e) => setChequeNumber(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); transactionDateRef.current?.focus(); } }} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">{paymentMethod === 'CHEQUE' ? 'Cheque Date' : 'Transaction Date'}</label>
                        <input ref={transactionDateRef} className="form-input" type="text" placeholder="DD/MM/YYYY" value={transactionDate} onChange={(e) => setTransactionDate(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); receiverNameInputRef.current?.focus(); } }} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Receiver Name</label>
                        <input ref={receiverNameInputRef} className="form-input" type="text" placeholder="Receiver name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); notesRef.current?.focus(); } }} />
                    </div>
                </div>
            )}

            {/* Notes */}
            <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea ref={notesRef} className="form-input" rows={2} placeholder="Optional notes..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ resize: 'vertical' }} onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); submitRef.current?.focus(); } }} />
            </div>

            <div className="modal-actions">
                <button ref={cancelRef} type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
                {!editMode && onSaveAndContinue && (
                    <button ref={continueRef} type="button" className="btn btn-secondary" onClick={handleSaveAndContinue} disabled={submitting}>
                        {submitting ? 'Saving...' : 'Save & Continue'}
                    </button>
                )}
                <button ref={submitRef} type="button" className="btn btn-primary" onClick={handleSave} disabled={submitting}>
                    {submitting ? 'Saving...' : editMode ? 'Update Receipt' : 'Save Receipt'}
                </button>
            </div>
        </div>
    );
}

/* ─── Helpers ─── */
function toLocalDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function fmtMoney(v: number | string) {
    const n = typeof v === 'string' ? parseFloat(v) : v;
    if (isNaN(n)) return '0.00';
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

/* ─── Main Page ─── */
export default function VendorPaymentsPage() {
    const [receipts, setReceipts] = useState<VendorPaymentReceiptData[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [pageSize, setPageSize] = useState(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('vendorPayments.pageSize');
        if (!stored) return 20;
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    const [showModal, setShowModal] = useState(false);
    const [editingReceipt, setEditingReceipt] = useState<VendorPaymentReceiptData | null>(null);
    const [summary, setSummary] = useState({ totalReceipts: 0, totalAmount: 0 });

    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const [rowPdfLoadingId, setRowPdfLoadingId] = useState<string | null>(null);
    const [rowPrintLoadingId, setRowPrintLoadingId] = useState<string | null>(null);

    // Vendor filter in toolbar
    const [vendorFilterSearch, setVendorFilterSearch] = useState('');
    const [selectedVendorFilter, setSelectedVendorFilter] = useState<Vendor | null>(null);
    const [vendorFilterResults, setVendorFilterResults] = useState<Vendor[]>([]);
    const [showVendorFilterDd, setShowVendorFilterDd] = useState(false);
    const [vendorFilterRect, setVendorFilterRect] = useState<DOMRect | null>(null);
    const [vendorFilterHighlight, setVendorFilterHighlight] = useState(-1);
    const vendorFilterRef = useRef<HTMLInputElement>(null);
    const fromDateRef = useRef<HTMLInputElement>(null);
    const toDateRef = useRef<HTMLInputElement>(null);

    const [vendorBalance, setVendorBalance] = useState<{ currentBalance: number } | null>(null);
    const [balanceLoading, setBalanceLoading] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 600);
        return () => window.clearTimeout(timer);
    }, [searchQuery]);

    useEffect(() => {
        window.localStorage.setItem('vendorPayments.pageSize', String(pageSize));
    }, [pageSize]);

    // Live search for vendor filter
    useEffect(() => {
        if (selectedVendorFilter || !showVendorFilterDd) { setVendorFilterResults([]); return; }
        const query = vendorFilterSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: Record<string, string | number> = { limit: 30 };
                if (query) params.search = query;
                const { data } = await api.get('/vendors', { params });
                setVendorFilterResults(data.vendors ?? []);
            } catch {
                setVendorFilterResults([]);
            }
        }, delay);
        return () => clearTimeout(t);
    }, [vendorFilterSearch, selectedVendorFilter, showVendorFilterDd]);

    const openVendorFilterDd = () => {
        if (vendorFilterRef.current) { setVendorFilterRect(vendorFilterRef.current.getBoundingClientRect()); setShowVendorFilterDd(true); }
    };

    const selectVendorFilter = (v: Vendor) => {
        setSelectedVendorFilter(v);
        setVendorFilterSearch(v.name);
        setVendorFilterResults([]);
        setShowVendorFilterDd(false);
        setVendorFilterHighlight(-1);
        setPage(1);
    };

    const clearVendorFilter = () => {
        setSelectedVendorFilter(null);
        setVendorFilterSearch('');
        setVendorFilterResults([]);
        setPage(1);
        setSummary({ totalReceipts: 0, totalAmount: 0 });
        setVendorBalance(null);
        setReceipts([]);
    };

    const fetchReceipts = useCallback(async (p = 1, from = fromDate, to = toDate, search = debouncedSearch, limit = pageSize) => {
        if (!selectedVendorFilter) {
            setReceipts([]);
            setTotal(0);
            return;
        }
        setLoading(true);
        try {
            const { data } = await api.get('/vendor-payments', {
                params: {
                    page: p,
                    limit,
                    vendorId: selectedVendorFilter.id,
                    ...(from ? { from } : {}),
                    ...(to ? { to } : {}),
                    ...(search ? { search } : {})
                }
            });
            setReceipts(data.receipts ?? []);
            setTotal(data.total ?? 0);
            setPage(data.page ?? 1);
            setTotalPages(data.totalPages ?? 1);
        } catch {
            toast.error('Failed to load vendor payments');
        } finally {
            setLoading(false);
        }
    }, [fromDate, toDate, debouncedSearch, pageSize, selectedVendorFilter]);

    const fetchSummary = useCallback(async () => {
        if (!selectedVendorFilter) {
            setSummary({ totalReceipts: 0, totalAmount: 0 });
            return;
        }
        try {
            const { data } = await api.get('/vendor-payments/summary', {
                params: {
                    vendorId: selectedVendorFilter.id,
                    ...(fromDate ? { from: fromDate } : {}),
                    ...(toDate ? { to: toDate } : {})
                }
            });
            setSummary({ totalReceipts: data.totalReceipts ?? 0, totalAmount: data.totalAmount ?? 0 });
        } catch {
            setSummary({ totalReceipts: 0, totalAmount: 0 });
        }
    }, [selectedVendorFilter, fromDate, toDate]);

    const fetchBalance = useCallback(async () => {
        if (!selectedVendorFilter) {
            setVendorBalance(null);
            return;
        }
        try {
            setBalanceLoading(true);
            const { data } = await api.get(`/purchase-ledger/summary/${selectedVendorFilter.id}`, {
                params: {
                    from: fromDate || undefined,
                    to: toDate || undefined,
                },
            });
            setVendorBalance(data);
        } catch {
            setVendorBalance(null);
        } finally {
            setBalanceLoading(false);
        }
    }, [selectedVendorFilter, fromDate, toDate]);

    useEffect(() => {
        void fetchReceipts(page);
    }, [fetchReceipts, page]);

    useEffect(() => {
        void fetchSummary();
    }, [fetchSummary, receipts.length]);

    useEffect(() => {
        void fetchBalance();
    }, [fetchBalance, receipts.length]);

    const handleSaveReceipt = async (data: VendorPaymentInput) => {
        try {
            if (editingReceipt) {
                await api.put(`/vendor-payments/${editingReceipt.id}`, data);
                toast.success('Vendor payment updated!');
            } else {
                await api.post('/vendor-payments', data);
                toast.success('Vendor payment recorded!');
            }
            setShowModal(false);
            setEditingReceipt(null);
            if (selectedVendorFilter) {
                void fetchReceipts(page);
            }
        } catch (err: any) {
            const msg = err?.response?.data?.error || err?.message || 'Failed to save vendor payment';
            toast.error(msg);
            throw err;
        }
    };

    const handleSaveAndContinue = async (data: VendorPaymentInput) => {
        try {
            await api.post('/vendor-payments', data);
            toast.success('Saved! Ready for next entry.');
            if (selectedVendorFilter) {
                void fetchReceipts(page);
            }
        } catch (err: any) {
            const msg = err?.response?.data?.error || err?.message || 'Failed to save vendor payment';
            toast.error(msg);
            throw err;
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this vendor payment? This will reverse the ledger entry.')) return;
        try {
            await api.delete(`/vendor-payments/${id}`);
            toast.success('Vendor payment deleted');
            void fetchReceipts(page);
        } catch {
            toast.error('Failed to delete vendor payment');
        }
    };

    const handleDownloadReceipt = async (receipt: VendorPaymentReceiptData) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;
        setRowPdfLoadingId(receipt.id);
        try {
            const { data } = await api.get(`/vendor-payments/${receipt.id}/receipt`, { params: { theme, printMode }, responseType: 'blob' });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `vendor-payment-${receipt.receiptNumber}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
        } catch { toast.error('Failed to download receipt'); }
        finally { setRowPdfLoadingId(null); }
    };

    const handlePrintReceipt = async (receipt: VendorPaymentReceiptData) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;
        setRowPrintLoadingId(receipt.id);
        try {
            const { data } = await api.get(`/vendor-payments/${receipt.id}/receipt`, { params: { theme, printMode }, responseType: 'blob' });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch { toast.error('Failed to open receipt'); }
        finally { setRowPrintLoadingId(null); }
    };

    const handleVendorPdfDownload = async () => {
        if (!selectedVendorFilter) {
            toast.error('Select a vendor first for vendor-wise PDF');
            return;
        }
        if (fromDate && toDate && fromDate > toDate) {
            toast.error('From date cannot be after To date');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPdfLoading(true);
        try {
            const { data } = await api.get(`/vendor-payments/pdf/vendor/${selectedVendorFilter.id}`, {
                params: {
                    ...(fromDate ? { from: fromDate } : {}),
                    ...(toDate ? { to: toDate } : {}),
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const a = document.createElement('a');
            a.href = url;
            const safe = selectedVendorFilter.name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            const rangePart =
                fromDate && toDate ? `${fromDate}-to-${toDate}` :
                    fromDate ? `from-${fromDate}` :
                        toDate ? `up-to-${toDate}` :
                            'all-dates';
            a.download = `vendor-payments-${safe}-${rangePart}.pdf`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to generate vendor payments PDF'));
        } finally {
            setPdfLoading(false);
        }
    };

    const handleVendorPrintOpen = async () => {
        if (!selectedVendorFilter) {
            toast.error('Select a vendor first for vendor-wise PDF');
            return;
        }
        if (fromDate && toDate && fromDate > toDate) {
            toast.error('From date cannot be after To date');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPrintLoading(true);
        try {
            const { data } = await api.get(`/vendor-payments/pdf/vendor/${selectedVendorFilter.id}`, {
                params: {
                    ...(fromDate ? { from: fromDate } : {}),
                    ...(toDate ? { to: toDate } : {}),
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to open vendor payments PDF'));
        } finally {
            setPrintLoading(false);
        }
    };

    const methodLabel = (m: PaymentMethod) => m === 'CASH' ? 'Cash' : m === 'CHEQUE' ? 'Cheque' : 'Online Transfer';

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Vendor's Payment Receipts" subtitle="Record and manage payments made to vendors" />
            <div className="page-content">
                {/* Stats Cards */}
                {summary && selectedVendorFilter && (
                    <div className="stats-grid" style={{ marginBottom: 14 }}>
                        <div className="stat-card">
                            <div className="stat-title">Total Payments ({selectedVendorFilter.name})</div>
                            <div className="stat-value">{summary.totalReceipts}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Paid ({selectedVendorFilter.name})</div>
                            <div className="stat-value">Rs. {fmtMoney(summary.totalAmount)}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Discount ({selectedVendorFilter.name})</div>
                            <div className="stat-value">Rs. 0.00</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Posted To Ledger ({selectedVendorFilter.name})</div>
                            <div className="stat-value">Rs. {fmtMoney(summary.totalAmount)}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Current Balance ({selectedVendorFilter.name})</div>
                            <div className="stat-value" style={{ color: vendorBalance && vendorBalance.currentBalance < 0 ? 'var(--color-danger)' : 'var(--color-text-primary)' }}>
                                {balanceLoading ? 'Loading...' : vendorBalance ? `Rs. ${fmtMoney(vendorBalance.currentBalance)}` : '-'}
                            </div>
                        </div>
                    </div>
                )}

                {/* Toolbar */}
                <div className="toolbar">
                    <div className="toolbar-left" style={{ gap: '8px', flexWrap: 'wrap' }}>
                        {/* Vendor filter dropdown */}
                        <div style={{ position: 'relative', minWidth: 220 }}>
                            <input
                                ref={vendorFilterRef}
                                className="form-input"
                                type="text"
                                placeholder="Filter by vendor…"
                                value={vendorFilterSearch}
                                onChange={e => { setVendorFilterSearch(e.target.value); setSelectedVendorFilter(null); setVendorFilterHighlight(-1); openVendorFilterDd(); }}
                                onFocus={openVendorFilterDd}
                                onBlur={() => setTimeout(() => { setShowVendorFilterDd(false); setVendorFilterHighlight(-1); }, 150)}
                                autoComplete="off"
                                style={{ paddingRight: selectedVendorFilter ? 28 : undefined }}
                                onKeyDown={e => {
                                    if (!showVendorFilterDd || vendorFilterResults.length === 0) return;
                                    if (e.key === 'ArrowDown') { e.preventDefault(); setVendorFilterHighlight(i => { const n = Math.min(i + 1, vendorFilterResults.length - 1); document.getElementById(`vfilter-dd-${n}`)?.scrollIntoView({ block: 'nearest' }); return n; }); }
                                    else if (e.key === 'ArrowUp') { e.preventDefault(); setVendorFilterHighlight(i => { const n = Math.max(i - 1, 0); document.getElementById(`vfilter-dd-${n}`)?.scrollIntoView({ block: 'nearest' }); return n; }); }
                                    else if (e.key === 'Enter' && vendorFilterHighlight >= 0) { e.preventDefault(); selectVendorFilter(vendorFilterResults[vendorFilterHighlight]); }
                                    else if (e.key === 'Escape') { setShowVendorFilterDd(false); setVendorFilterHighlight(-1); }
                                }}
                            />
                            {selectedVendorFilter && (
                                <button
                                    type="button"
                                    onClick={clearVendorFilter}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', fontSize: 16, lineHeight: 1 }}
                                    title="Clear vendor filter"
                                >&#10005;</button>
                            )}
                            {showVendorFilterDd && vendorFilterResults.length > 0 && (
                                <PortalDropdown rect={vendorFilterRect}>
                                    {vendorFilterResults.map((v, idx) => (
                                        <div
                                            key={v.id}
                                            id={`vfilter-dd-${idx}`}
                                            onMouseDown={() => selectVendorFilter(v)}
                                            style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--color-border)', fontSize: 13, background: idx === vendorFilterHighlight ? 'rgba(26,115,232,0.18)' : 'transparent' }}
                                            onMouseEnter={e => { if (idx !== vendorFilterHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay, rgba(255,255,255,0.04))'; }}
                                            onMouseLeave={e => { e.currentTarget.style.background = idx === vendorFilterHighlight ? 'rgba(26,115,232,0.18)' : 'transparent'; }}
                                        >
                                            <span style={{ fontWeight: 600 }}>{v.name}</span>
                                        </div>
                                    ))}
                                </PortalDropdown>
                            )}
                        </div>

                        {/* Search Query */}
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search by cheque #, bank, notes…"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>

                        <input
                            ref={fromDateRef}
                            type="date"
                            className="form-input"
                            style={{ width: 155 }}
                            value={fromDate}
                            onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                            onFocus={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                toDateRef.current?.focus();
                            }}
                            title="From date"
                        />
                        <input
                            ref={toDateRef}
                            type="date"
                            className="form-input"
                            style={{ width: 155 }}
                            value={toDate}
                            onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                            onFocus={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
                            title="To date"
                        />
                        {(fromDate || toDate) && (
                            <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => { setFromDate(''); setToDate(''); setPage(1); }}
                            >
                                ✕ Dates
                            </button>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            className="btn btn-secondary"
                            onClick={handleVendorPrintOpen}
                            disabled={!selectedVendorFilter || printLoading}
                            title="Vendor-wise PDF (open in browser)"
                        >
                            <HiOutlinePrinter /> {printLoading ? 'Opening…' : 'Vendor Print'}
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={handleVendorPdfDownload}
                            disabled={!selectedVendorFilter || pdfLoading}
                            title="Vendor-wise PDF (date range optional)"
                        >
                            <HiOutlineArrowDownTray /> {pdfLoading ? 'Generating…' : 'Vendor PDF'}
                        </button>
                        <button type="button" className="btn btn-primary" onClick={() => { setEditingReceipt(null); setShowModal(true); }}>
                            <HiOutlinePlus /> New Payment
                        </button>
                    </div>
                </div>

                {/* Table */}
                <div className="card animate-in">
                    <div className="table-container">
                        {!selectedVendorFilter ? (
                            <div className="empty-state">
                                <HiOutlineBanknotes style={{ fontSize: 40 }} />
                                <h3>Select a vendor</h3>
                                <p>Choose a vendor from the filter to view payment data.</p>
                            </div>
                        ) : receipts.length === 0 ? (
                            <div className="empty-state">
                                <HiOutlineBanknotes style={{ fontSize: 40 }} />
                                <h3>No vendor payments found</h3>
                                <p>Record a payment to this vendor to get started.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Receipt #</th>
                                        <th>Vendor</th>
                                        <th>Method</th>
                                        <th>Cheque/Ref</th>
                                        <th style={{ textAlign: 'right' }}>Amount (Rs.)</th>
                                        <th className="col-actions">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {receipts.map((r) => (
                                        <tr key={r.id}>
                                            <td>{new Date(r.receiptDate).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                                            <td style={{ fontWeight: 700 }}>#{r.receiptNumber}</td>
                                            <td style={{ fontWeight: 600 }}>{r.vendorName}</td>
                                            <td>
                                                <span className={`badge ${r.paymentMethod === 'CASH' ? 'badge-high' : r.paymentMethod === 'CHEQUE' ? 'badge-medium' : 'badge-low'}`}>
                                                    {methodLabel(r.paymentMethod)}
                                                </span>
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
                                                {r.chequeNumber || r.bankName || '—'}
                                            </td>
                                            <td style={{ textAlign: 'right', fontWeight: 700 }}>
                                                Rs. {fmtMoney(r.amount)}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 6 }}>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => void handleDownloadReceipt(r)} disabled={rowPdfLoadingId === r.id} title="Download PDF">
                                                        <HiOutlineDocumentArrowDown />
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => void handlePrintReceipt(r)} disabled={rowPrintLoadingId === r.id} title="Print">
                                                        <HiOutlinePrinter />
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => { setEditingReceipt(r); setShowModal(true); }} title="Edit">
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => void handleDelete(r.id)} title="Delete">
                                                        <HiOutlineTrash />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination */}
                    {selectedVendorFilter && receipts.length > 0 && (
                        <div className="pagination" style={{ marginTop: 16 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span className="pagination-info">Rows per page</span>
                                <select
                                    className="form-input"
                                    value={pageSize}
                                    onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                                    style={{ width: 90, padding: '6px 8px' }}
                                >
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>
                            </div>
                            <button className="pagination-btn" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
                            <span className="pagination-info">Page {page} of {totalPages} ({total} payments)</span>
                            <button className="pagination-btn" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>Next</button>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
                        <div className="modal-header">
                            <h2 className="modal-title">💸 {editingReceipt ? 'Edit Vendor Payment' : 'New Vendor Payment'}</h2>
                            <button className="modal-close" onClick={() => { setShowModal(false); setEditingReceipt(null); }}>✕</button>
                        </div>
                        <ReceiptForm
                            initial={editingReceipt ? {
                                id: editingReceipt.id,
                                vendorId: editingReceipt.vendorId,
                                vendorName: editingReceipt.vendorName,
                                paymentMethod: editingReceipt.paymentMethod,
                                amount: String(editingReceipt.amount),
                                bankName: editingReceipt.bankName ?? '',
                                transactionDate: editingReceipt.transactionDate ?? '',
                                chequeNumber: editingReceipt.chequeNumber ?? '',
                                receiverName: editingReceipt.receiverName ?? '',
                                notes: editingReceipt.notes ?? '',
                                receiptDate: editingReceipt.receiptDate ? editingReceipt.receiptDate.split('T')[0] : new Date().toISOString().split('T')[0],
                            } : undefined}
                            onSave={handleSaveReceipt}
                            onSaveAndContinue={editingReceipt ? undefined : handleSaveAndContinue}
                            onCancel={() => { setShowModal(false); setEditingReceipt(null); }}
                            editMode={!!editingReceipt}
                        />
                    </div>
                </div>
            )}
        </>
    );
}
