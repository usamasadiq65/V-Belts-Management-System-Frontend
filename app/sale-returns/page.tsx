'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSaleReturnStore, SaleReturn, SaleReturnInput } from '@/stores/saleReturnStore';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiMagnifyingGlass,
    HiOutlineArrowUturnLeft,
    HiOutlineDocumentArrowDown,
    HiOutlineArrowDownTray,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';

/* ─── Types ─── */
interface SaleItem {
    id: string;
    productId: string;
    product: { name: string };
    quantity: number;
    unitPrice: string;
    subtotal: string;
}

interface Sale {
    id: string;
    invoiceNumber: number;
    saleDate: string;
    customerName: string;
    totalAmount: string;
    items: SaleItem[];
}

/* ─── Portal dropdown ─── */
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
            color: 'var(--color-text-primary)',
        }}>
            {children}
        </div>,
        document.body,
    );
}

/* ─── Cart item type ─── */
interface CartItem {
    lineId: string;
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    originalQty?: number; // max returnable qty (from invoice)
}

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

function sortCartItemsAscending(items: CartItem[]): CartItem[] {
    return [...items].sort((a, b) => compareProductNamesAscending(a.productName, b.productName));
}

/* ─── Return Form ─── */
interface Customer {
    id: string;
    name: string;
}

function ReturnForm({
    onSave,
    onCancel,
    initial,
    editMode = false,
}: {
    onSave: (d: SaleReturnInput) => Promise<void>;
    onCancel: () => void;
    initial?: SaleReturn | null;
    editMode?: boolean;
}) {
    // Customer search
    const [custSearch, setCustSearch] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [custResults, setCustResults] = useState<Customer[]>([]);
    const [showCustDd, setShowCustDd] = useState(false);
    const [custDdRect, setCustDdRect] = useState<DOMRect | null>(null);
    const [custHighlight, setCustHighlight] = useState(-1);
    const custRef = useRef<HTMLInputElement>(null);
    const returnDateRef = useRef<HTMLInputElement>(null);
    const reasonRef = useRef<HTMLInputElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);

    const [returnDate, setReturnDate] = useState(new Date().toISOString().split('T')[0]);
    const [reason, setReason] = useState('');
    const [cart, setCart] = useState<CartItem[]>([]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!editMode || !initial) return;
        setSelectedCustomer({ id: '', name: initial.customerName });
        setCustSearch(initial.customerName);
        setReturnDate(initial.returnDate.split('T')[0]);
        setReason(initial.reason ?? '');
        setCart(sortCartItemsAscending(initial.items.map((item) => ({
            lineId: item.id,
            productId: item.productId,
            productName: item.product.name,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
            subtotal: Number(item.unitPrice) * item.quantity,
        }))));

        if (initial.saleId) {
            api.get(`/sales/${initial.saleId}`)
                .then(({ data }) => {
                    setSelectedInvoice(data);
                    setInvoiceSearch(`Invoice #${data.invoiceNumber} — ${data.saleDate.split('T')[0]}`);
                })
                .catch(() => {});
        }
    }, [editMode, initial]);

    // Load customers on search
    useEffect(() => {
        if (selectedCustomer || !showCustDd) {
            setCustResults([]);
            return;
        }

        const query = custSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: Record<string, string | number> = { limit: 30 };
                if (query) params.search = query;
                const { data } = await api.get('/customers', { params });
                setCustResults(data.customers ?? []);
            } catch {
                setCustResults([]);
            }
        }, delay);
        return () => clearTimeout(t);
    }, [custSearch, selectedCustomer, showCustDd]);

    const openCustDd = () => {
        if (custRef.current) { setCustDdRect(custRef.current.getBoundingClientRect()); setShowCustDd(true); }
    };

    const selectCustomer = (c: Customer) => {
        setSelectedCustomer(c); setCustSearch(c.name);
        setCustResults([]); setShowCustDd(false); setCustHighlight(-1);
        // Reset invoice state when customer changes
        setInvoiceSearch(''); setSelectedInvoice(null); setInvoiceResults([]);
        setShowInvDd(false); setInvHighlight(-1);
        setCart([]);
    };

    // Invoice search
    const [invoiceSearch, setInvoiceSearch] = useState('');
    const [invoiceResults, setInvoiceResults] = useState<Sale[]>([]);
    const [selectedInvoice, setSelectedInvoice] = useState<Sale | null>(null);
    const [showInvDd, setShowInvDd] = useState(false);
    const [invDdRect, setInvDdRect] = useState<DOMRect | null>(null);
    const [invHighlight, setInvHighlight] = useState(-1);
    const [invLoading, setInvLoading] = useState(false);
    const invRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const t = setTimeout(() => {
            if (editMode) {
                returnDateRef.current?.focus();
            } else {
                if (custRef.current) {
                    custRef.current.focus();
                    setCustDdRect(custRef.current.getBoundingClientRect());
                    setShowCustDd(true);
                }
            }
        }, 0);
        return () => clearTimeout(t);
    }, [editMode]);

    // Fetch invoices whenever customer or invoice search changes
    useEffect(() => {
        if (!selectedCustomer) { setInvoiceResults([]); return; }
        const t = setTimeout(() => {
            const params: Record<string, string | number> = {
                customerName: selectedCustomer.name,
                limit: 100,
            };

            const query = invoiceSearch.trim();
            if (/^\d+$/.test(query)) {
                params.invoiceNumber = Number(query);
            } else if (/^\d{4}-\d{2}-\d{2}$/.test(query)) {
                params.from = query;
                params.to = query;
            }

            setInvLoading(true);
            api.get('/sales', { params })
                .then(({ data }) => setInvoiceResults(data.sales ?? []))
                .catch(() => {})
                .finally(() => setInvLoading(false));
        }, 600);

        return () => clearTimeout(t);
    }, [selectedCustomer, invoiceSearch]);

    const openInvDd = () => {
        if (invRef.current) { setInvDdRect(invRef.current.getBoundingClientRect()); setShowInvDd(true); }
    };

    const selectInvoice = (s: Sale) => {
        setSelectedInvoice(s);
        setInvoiceSearch(`Invoice #${s.invoiceNumber} — ${s.saleDate.split('T')[0]}`);
        setShowInvDd(false); setInvHighlight(-1);
        // Pre-populate cart from invoice items
        setCart(sortCartItemsAscending(s.items.map(item => ({
            lineId: item.id,
            productId: item.productId,
            productName: item.product.name,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
            subtotal: Number(item.unitPrice) * item.quantity,
            originalQty: item.quantity,
        }))));
    };

    const removeItem = (lineId: string) => setCart(prev => prev.filter(c => c.lineId !== lineId));

    const sortedCart = useMemo(() => sortCartItemsAscending(cart), [cart]);

    const total = cart.reduce((s, c) => s + c.subtotal, 0);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCustomer) return toast.error('Select a customer');
        if (cart.length === 0) return toast.error('Add at least one item');
        setSaving(true);
        try {
            await onSave({
                customerName: selectedCustomer.name,
                returnDate,
                reason: reason.trim() || undefined,
                items: cart.map(c => ({ productId: c.productId, quantity: c.quantity, unitPrice: c.unitPrice })),
                saleId: selectedInvoice?.id || undefined,
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            {/* Customer + Date */}
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">Customer</label>
                    <div style={{ position: 'relative' }}>
                        <input
                            ref={custRef}
                            type="text"
                            className="form-input"
                            placeholder="Search customer…"
                            disabled={editMode}
                            value={custSearch}
                            onFocus={openCustDd}
                            onChange={e => { setCustSearch(e.target.value); setSelectedCustomer(null); setCustHighlight(-1); if (custRef.current) setCustDdRect(custRef.current.getBoundingClientRect()); setShowCustDd(true); }}
                            onBlur={() => setTimeout(() => { setShowCustDd(false); setCustHighlight(-1); }, 150)}
                            autoComplete="off"
                            onKeyDown={e => {
                                if (e.key === 'Escape') {
                                    setShowCustDd(false);
                                    setCustHighlight(-1);
                                    return;
                                }

                                if (showCustDd && custResults.length > 0) {
                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setCustHighlight(i => {
                                            const n = Math.min(i + 1, custResults.length - 1);
                                            document.getElementById(`rc-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setCustHighlight(i => {
                                            const n = Math.max(i - 1, 0);
                                            document.getElementById(`rc-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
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
                                        returnDateRef.current?.focus();
                                        return;
                                    }
                                }

                                if (selectedCustomer) {
                                    returnDateRef.current?.focus();
                                }
                            }}
                        />
                        {showCustDd && custResults.length > 0 && (
                            <PortalDropdown rect={custDdRect}>
                                {custResults.map((c, idx) => (
                                    <div
                                        key={c.id}
                                        id={`rc-dd-${idx}`}
                                        onMouseDown={() => selectCustomer(c)}
                                        style={{ padding: '8px 12px', cursor: 'pointer', fontSize: 13, borderBottom: '1px solid var(--color-border)', background: idx === custHighlight ? 'rgba(26,115,232,0.35)' : 'transparent' }}
                                        onMouseEnter={e => { if (idx !== custHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay)'; }}
                                        onMouseLeave={e => { e.currentTarget.style.background = idx === custHighlight ? 'rgba(26,115,232,0.35)' : 'transparent'; }}
                                    >
                                        <span style={{ fontWeight: 600 }}>{c.name}</span>
                                    </div>
                                ))}
                            </PortalDropdown>
                        )}
                    </div>
                </div>
                <div className="form-group">
                    <label className="form-label">Return Date</label>
                    <input
                        ref={returnDateRef}
                        type="date"
                        className="form-input"
                        value={returnDate}
                        onChange={e => setReturnDate(e.target.value)}
                        onKeyDown={e => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            reasonRef.current?.focus();
                        }}
                    />
                </div>
            </div>

            {/* Reason */}
            <div className="form-group">
                <label className="form-label">Reason (optional)</label>
                <input
                    ref={reasonRef}
                    type="text"
                    className="form-input"
                    placeholder="Reason for return…"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    onKeyDown={e => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        if (selectedCustomer && !editMode && invoiceResults.length > 0) {
                            invRef.current?.focus();
                        } else {
                            submitRef.current?.focus();
                        }
                    }}
                />
            </div>

            {/* Invoice selector — shown after customer is picked */}
            {selectedCustomer && (
                <div className="form-group">
                    <label className="form-label">
                        Select Invoice <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400, fontSize: 12 }}>(optional — auto-fills items)</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                        <input
                            ref={invRef}
                            type="text"
                            className="form-input"
                            placeholder={invLoading ? 'Loading invoices…' : invoiceResults.length === 0 ? 'No invoices found for this customer' : 'Search by invoice # or date…'}
                            disabled={invoiceResults.length === 0 && !invLoading}
                            value={invoiceSearch}
                            onFocus={openInvDd}
                            onChange={e => { setInvoiceSearch(e.target.value); setSelectedInvoice(null); if (invRef.current) setInvDdRect(invRef.current.getBoundingClientRect()); setShowInvDd(true); setInvHighlight(-1); }}
                            onBlur={() => setTimeout(() => { setShowInvDd(false); setInvHighlight(-1); }, 150)}
                            autoComplete="off"
                            onKeyDown={e => {
                                if (e.key === 'Escape') {
                                    setShowInvDd(false);
                                    setInvHighlight(-1);
                                    return;
                                }

                                if (showInvDd && invoiceResults.length > 0) {
                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setInvHighlight(i => {
                                            const n = Math.min(i + 1, invoiceResults.length - 1);
                                            document.getElementById(`inv-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setInvHighlight(i => {
                                            const n = Math.max(i - 1, 0);
                                            document.getElementById(`inv-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }
                                }

                                if (e.key !== 'Enter') return;
                                e.preventDefault();

                                if (showInvDd && invoiceResults.length > 0) {
                                    const pickIdx = invHighlight >= 0 ? invHighlight : 0;
                                    const picked = invoiceResults[pickIdx];
                                    if (picked) {
                                        selectInvoice(picked);
                                        submitRef.current?.focus();
                                        return;
                                    }
                                }

                                submitRef.current?.focus();
                            }}
                        />
                        {selectedInvoice && (
                            <button type="button" onClick={() => { setSelectedInvoice(null); setInvoiceSearch(''); setCart([]); }}
                                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', fontSize: 16 }}
                                title="Clear invoice">&#10005;</button>
                        )}
                        {showInvDd && invoiceResults.length > 0 && (
                            <PortalDropdown rect={invDdRect}>
                                {invoiceResults.map((s, idx) => (
                                    <div key={s.id} id={`inv-dd-${idx}`} onMouseDown={() => selectInvoice(s)}
                                        style={{ padding: '9px 12px', cursor: 'pointer', fontSize: 13, borderBottom: '1px solid var(--color-border)', background: idx === invHighlight ? 'rgba(26,115,232,0.35)' : 'transparent', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                                        onMouseEnter={e => { if (idx !== invHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay)'; }}
                                        onMouseLeave={e => { e.currentTarget.style.background = idx === invHighlight ? 'rgba(26,115,232,0.35)' : 'transparent'; }}>
                                        <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>Invoice #{s.invoiceNumber}</span>
                                        <span style={{ color: 'var(--color-text-secondary)', fontSize: 11 }}>
                                            {s.saleDate.split('T')[0]}
                                            &nbsp;&bull;&nbsp;
                                            {s.items.length} item{s.items.length !== 1 ? 's' : ''}
                                            &nbsp;&bull;&nbsp;Rs. {parseFloat(s.totalAmount).toLocaleString('en-PK', { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                ))}
                            </PortalDropdown>
                        )}
                    </div>
                    {selectedInvoice && (
                        <div style={{ fontSize: 11, marginTop: 4, color: 'var(--color-success)' }}>
                            ✓ Items pre-filled from invoice — adjust quantities as needed
                        </div>
                    )}
                </div>
            )}

            {/* Cart */}
            {cart.length > 0 && (
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', marginBottom: 16, overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                                <th style={{ padding: '6px 12px', textAlign: 'left', fontWeight: 600 }}>Product</th>
                                <th style={{ padding: '6px 12px', textAlign: 'right' }}>Qty</th>
                                <th style={{ padding: '6px 12px', textAlign: 'right' }}>Unit Price</th>
                                <th style={{ padding: '6px 12px', textAlign: 'right' }}>Subtotal</th>
                                <th style={{ padding: '6px 12px', width: 40 }}></th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedCart.map(c => (
                                <tr key={c.lineId} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                                    <td style={{ padding: '7px 12px' }}>{c.productName}</td>
                                    <td style={{ padding: '4px 8px', textAlign: 'right' }}>
                                        <input
                                            type="number"
                                            min={1}
                                            max={c.originalQty ?? c.quantity}
                                            value={c.quantity}
                                            onChange={e => {
                                                const max = c.originalQty ?? c.quantity;
                                                const qty = Math.min(max, Math.max(1, parseInt(e.target.value) || 1));
                                                setCart(prev => sortCartItemsAscending(prev.map(x => x.lineId === c.lineId
                                                    ? { ...x, quantity: qty, subtotal: qty * x.unitPrice }
                                                    : x)));
                                            }}
                                            style={{ width: 60, textAlign: 'right', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 4, padding: '3px 6px', color: 'inherit', fontSize: 13 }}
                                        />
                                        {c.originalQty != null && (
                                            <span style={{ fontSize: 10, color: 'var(--color-text-secondary)', marginLeft: 4 }}>/{c.originalQty}</span>
                                        )}
                                    </td>
                                    <td style={{ padding: '7px 12px', textAlign: 'right' }}>Rs. {c.unitPrice.toFixed(2)}</td>
                                    <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 600 }}>Rs. {c.subtotal.toFixed(2)}</td>
                                    <td style={{ padding: '7px 12px' }}>
                                        <button type="button" className="btn btn-danger btn-sm btn-icon" onClick={() => removeItem(c.lineId)}>&#10005;</button>
                                    </td>
                                </tr>
                            ))}
                            <tr style={{ borderTop: '2px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.15)' }}>
                                <td colSpan={3} style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 600, fontSize: 12, color: 'var(--color-text-secondary)' }}>Total Refund:</td>
                                <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--color-warning)' }}>Rs. {total.toFixed(2)}</td>
                                <td />
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}

            <div className="modal-actions">
                <button
                    ref={cancelRef}
                    type="button"
                    className="btn btn-secondary"
                    onClick={onCancel}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                            e.preventDefault();
                            submitRef.current?.focus();
                        }
                    }}
                >
                    Cancel
                </button>
                <button
                    ref={submitRef}
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                            e.preventDefault();
                            cancelRef.current?.focus();
                        }
                    }}
                >
                    {saving ? 'Saving…' : editMode ? 'Update Return' : 'Save Return'}
                </button>
            </div>
        </form>
    );
}

/* ─── Helpers ─── */
function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ─── Main Page ─── */
export default function SaleReturnsPage() {
    const { returns, loading, total, page, totalPages, error, fetchReturns, createReturn, updateReturn, deleteReturn } = useSaleReturnStore();

    const [showModal, setShowModal] = useState(false);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [searchCustomerResults, setSearchCustomerResults] = useState<Customer[]>([]);
    const [showSearchCustomerDd, setShowSearchCustomerDd] = useState(false);
    const [searchCustomerRect, setSearchCustomerRect] = useState<DOMRect | null>(null);
    const [searchCustomerHighlight, setSearchCustomerHighlight] = useState(-1);
    const searchCustomerRef = useRef<HTMLInputElement>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('saleReturns.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });
    const [formKey, setFormKey] = useState(0);
    const [editReturn, setEditReturn] = useState<SaleReturn | null>(null);
    const [rowPdfLoadingId, setRowPdfLoadingId] = useState<string | null>(null);
    const [customerPdfLoading, setCustomerPdfLoading] = useState(false);
    const [rowPrintLoadingId, setRowPrintLoadingId] = useState<string | null>(null);
    const [customerPrintLoading, setCustomerPrintLoading] = useState(false);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search);
        }, 600);

        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (!showSearchCustomerDd) {
            setSearchCustomerResults([]);
            return;
        }

        const query = search.trim();
        const delay = query ? 300 : 0;
        const t = setTimeout(async () => {
            try {
                const params: Record<string, string | number | undefined> = {
                    page: 1,
                    limit: 200,
                    search: query || undefined,
                };
                const { data } = await api.get('/sale-returns', { params });
                const customerMap = new Map<string, Customer>();
                for (const entry of (data.returns ?? []) as Array<{ customerName?: string }>) {
                    const name = entry.customerName?.trim();
                    if (!name) continue;
                    customerMap.set(name.toLowerCase(), { id: name, name });
                }
                const uniqueCustomers: Customer[] = Array.from(customerMap.values());
                setSearchCustomerResults(uniqueCustomers);
            } catch {
                setSearchCustomerResults([]);
            }
        }, delay);

        return () => clearTimeout(t);
    }, [search, showSearchCustomerDd]);

    useEffect(() => {
        window.localStorage.setItem('saleReturns.pageSize', String(pageSize));
    }, [pageSize]);

    useEffect(() => {
        fetchReturns({ page: currentPage, limit: pageSize, search: debouncedSearch.trim() || undefined });
    }, [fetchReturns, currentPage, pageSize, debouncedSearch]);

    const handleSave = async (data: SaleReturnInput) => {
        if (editReturn) {
            await updateReturn(editReturn.id, data);
            toast.success('Sale return updated');
        } else {
            await createReturn(data);
            toast.success('Sale return recorded & stock restored!');
        }
        setShowModal(false);
        setEditReturn(null);
        fetchReturns({ page: currentPage, limit: pageSize, search: search.trim() || undefined });
    };

    const openCreateModal = () => {
        setEditReturn(null);
        setFormKey(k => k + 1);
        setShowModal(true);
    };

    const openSearchCustomerDd = () => {
        if (searchCustomerRef.current) {
            setSearchCustomerRect(searchCustomerRef.current.getBoundingClientRect());
            setShowSearchCustomerDd(true);
        }
        setSearchCustomerHighlight(-1);
    };

    const selectSearchCustomer = (customer: Customer) => {
        setSearch(customer.name);
        setCurrentPage(1);
        setShowSearchCustomerDd(false);
        setSearchCustomerHighlight(-1);
    };

    const openEditModal = (saleReturn: SaleReturn) => {
        setEditReturn(saleReturn);
        setFormKey(k => k + 1);
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this return? Stock deduction will be reversed.')) return;
        try {
            await deleteReturn(id);
            toast.success('Return deleted & stock adjusted');
            fetchReturns({ page: currentPage, limit: pageSize, search: search.trim() || undefined });
        } catch (err: unknown) {
            const responseError =
                typeof err === 'object' && err !== null && 'response' in err
                    ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
                    : undefined;
            toast.error(responseError ?? (err instanceof Error ? err.message : 'Error deleting return'));
        }
    };

    const handleEntryPdf = async (saleReturn: SaleReturn) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setRowPdfLoadingId(saleReturn.id);
        try {
            const { data } = await api.get(`/sale-returns/pdf/entry/${saleReturn.id}`, {
                params: { theme, printMode },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            const safe = saleReturn.customerName.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            link.href = url;
            link.download = `sale-return-${safe}-#${saleReturn.returnNumber}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
            toast.success('Sale return PDF downloaded');
        } catch {
            toast.error('Failed to generate sale return PDF');
        } finally {
            setRowPdfLoadingId(null);
        }
    };

    const handleEntryPrint = async (saleReturn: SaleReturn) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setRowPrintLoadingId(saleReturn.id);
        try {
            const { data } = await api.get(`/sale-returns/pdf/entry/${saleReturn.id}`, {
                params: { theme, printMode },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open sale return PDF');
        } finally {
            setRowPrintLoadingId(null);
        }
    };

    const handleCustomerReturnsPdf = async () => {
        const customerName = search.trim();
        if (!customerName) {
            toast.error('Select or type a customer name first');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setCustomerPdfLoading(true);
        try {
            const { data } = await api.get('/sale-returns/pdf/customer', {
                params: { customerName, theme, printMode },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            const safe = customerName.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            link.href = url;
            link.download = `sale-returns-${safe}-summary.pdf`;
            link.click();
            URL.revokeObjectURL(url);
            toast.success('Customer sale returns PDF downloaded');
        } catch {
            toast.error('Failed to generate customer sale returns PDF');
        } finally {
            setCustomerPdfLoading(false);
        }
    };

    const handleCustomerReturnsPrint = async () => {
        const customerName = search.trim();
        if (!customerName) {
            toast.error('Select or type a customer name first');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setCustomerPrintLoading(true);
        try {
            const { data } = await api.get('/sale-returns/pdf/customer', {
                params: { customerName, theme, printMode },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open customer sale returns PDF');
        } finally {
            setCustomerPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Sale Returns" subtitle="Record and manage customer product returns" />

            <div className="page-content">
                {/* Toolbar */}
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input" style={{ position: 'relative' }}>
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                ref={searchCustomerRef}
                                className="form-input"
                                type="text"
                                placeholder="Search by customer…"
                                value={search}
                                onFocus={openSearchCustomerDd}
                                onChange={e => {
                                    setSearch(e.target.value);
                                    setCurrentPage(1);
                                    setSearchCustomerHighlight(-1);
                                    openSearchCustomerDd();
                                }}
                                onBlur={() => setTimeout(() => { setShowSearchCustomerDd(false); setSearchCustomerHighlight(-1); }, 150)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setShowSearchCustomerDd(false);
                                        setSearchCustomerHighlight(-1);
                                        return;
                                    }

                                    if (!showSearchCustomerDd || searchCustomerResults.length === 0) return;

                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setSearchCustomerHighlight((index) => {
                                            const next = Math.min(index + 1, searchCustomerResults.length - 1);
                                            document.getElementById(`sale-returns-search-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                            return next;
                                        });
                                        return;
                                    }

                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setSearchCustomerHighlight((index) => {
                                            const next = Math.max(index - 1, 0);
                                            document.getElementById(`sale-returns-search-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                            return next;
                                        });
                                        return;
                                    }

                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const pickIndex = searchCustomerHighlight >= 0 ? searchCustomerHighlight : 0;
                                        const picked = searchCustomerResults[pickIndex];
                                        if (picked) selectSearchCustomer(picked);
                                    }
                                }}
                            />
                            {showSearchCustomerDd && searchCustomerResults.length > 0 && (
                                <PortalDropdown rect={searchCustomerRect}>
                                    {searchCustomerResults.map((customer, idx) => (
                                        <div
                                            key={customer.id}
                                            id={`sale-returns-search-dd-${idx}`}
                                            onMouseDown={() => selectSearchCustomer(customer)}
                                            style={{
                                                padding: '8px 12px',
                                                cursor: 'pointer',
                                                borderBottom: '1px solid var(--color-border)',
                                                fontSize: 13,
                                                background: idx === searchCustomerHighlight ? 'rgba(26,115,232,0.35)' : 'transparent',
                                            }}
                                            onMouseEnter={() => setSearchCustomerHighlight(idx)}
                                            onMouseLeave={e => { e.currentTarget.style.background = idx === searchCustomerHighlight ? 'rgba(26,115,232,0.35)' : 'transparent'; }}
                                        >
                                            <span style={{ fontWeight: 600 }}>{customer.name}</span>
                                        </div>
                                    ))}
                                </PortalDropdown>
                            )}
                        </div>
                    </div>
                    <div className="toolbar-right">
                        <button
                            className="btn btn-secondary"
                            onClick={handleCustomerReturnsPrint}
                            disabled={!search.trim() || customerPrintLoading}
                            title="Open customer sale returns summary PDF in browser"
                        >
                            <HiOutlinePrinter /> {customerPrintLoading ? 'Opening...' : 'Customer Print'}
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={handleCustomerReturnsPdf}
                            disabled={!search.trim() || customerPdfLoading}
                            title="Customer sale returns summary PDF"
                        >
                            <HiOutlineArrowDownTray /> {customerPdfLoading ? 'Generating...' : 'Customer PDF'}
                        </button>
                        <button className="btn btn-primary" onClick={openCreateModal}>
                            <HiOutlinePlus /> New Return
                        </button>
                    </div>
                </div>

                {/* Table */}
                {returns.length === 0 && !loading ? (
                    <div className="empty-state">
                        <div className="empty-state-icon"><HiOutlineArrowUturnLeft /></div>
                        <div className="empty-state-title">No sale returns found</div>
                        <div className="empty-state-desc">Record a return when a customer brings back products.</div>
                        <button className="btn btn-primary" onClick={openCreateModal}>
                            <HiOutlinePlus /> New Return
                        </button>
                    </div>
                ) : (
                    <table>
                        <thead>
                            <tr>
                                <th>Return #</th>
                                <th>Date</th>
                                <th>Customer</th>
                                <th>Items</th>
                                <th>Reason</th>
                                <th style={{ textAlign: 'right' }}>Total Refund (Rs.)</th>
                                <th style={{ width: 320 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {returns.map(r => (
                                <tr key={r.id}>
                                    <td style={{ fontWeight: 600, color: 'var(--color-warning)' }}>#{r.returnNumber}</td>
                                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.returnDate)}</td>
                                    <td style={{ fontWeight: 600 }}>{r.customerName}</td>
                                    <td style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                        {[...r.items]
                                            .sort((a, b) => compareProductNamesAscending(a.product.name, b.product.name))
                                            .map(i => (
                                            <div key={i.id}>{i.product.name} × {i.quantity}</div>
                                        ))}
                                    </td>
                                    <td style={{ fontSize: 12, color: 'var(--color-text-secondary)', maxWidth: 160 }}>
                                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {r.reason ?? '—'}
                                        </div>
                                    </td>
                                    <td style={{ textAlign: 'right', fontWeight: 600, fontFamily: 'monospace' }}>
                                        {parseFloat(r.totalAmount).toLocaleString('en-PK', { minimumFractionDigits: 2 })}
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: 6 }}>
                                            <button
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => handleEntryPdf(r)}
                                                title="Download PDF"
                                                disabled={rowPdfLoadingId === r.id}
                                            >
                                                <HiOutlineDocumentArrowDown /> {rowPdfLoadingId === r.id ? '...' : 'PDF'}
                                            </button>
                                            <button
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => void handleEntryPrint(r)}
                                                title="Open PDF in browser"
                                                disabled={rowPrintLoadingId === r.id}
                                            >
                                                <HiOutlinePrinter /> {rowPrintLoadingId === r.id ? 'Opening...' : 'Print'}
                                            </button>
                                            <button className="btn btn-secondary btn-sm" onClick={() => openEditModal(r)} title="Edit">
                                                <HiOutlinePencil />
                                            </button>
                                            <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r.id)} title="Delete">
                                                <HiOutlineTrash />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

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
                    <button className="btn btn-secondary btn-sm" disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)}>← Prev</button>
                    <span className="pagination-info">Page {page} of {totalPages} · {total} returns</span>
                    <button className="btn btn-secondary btn-sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)}>Next →</button>
                </div>
            </div>

            {/* Modal */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal" style={{ maxWidth: 680, width: '90%' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">{editReturn ? 'Edit Sale Return' : 'New Sale Return'}</h2>
                            <button className="modal-close" onClick={() => { setShowModal(false); setEditReturn(null); }}>&#10005;</button>
                        </div>
                        <div className="modal-body">
                            <ReturnForm
                                key={formKey}
                                onSave={handleSave}
                                onCancel={() => { setShowModal(false); setEditReturn(null); }}
                                initial={editReturn}
                                editMode={!!editReturn}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
