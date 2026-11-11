'use client';

import { useEffect, useState, useRef } from 'react';
import api from '@/lib/api';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import { HiOutlineDocumentArrowDown, HiOutlineEye, HiOutlinePrinter, HiOutlinePencil } from 'react-icons/hi2';
import toast from 'react-hot-toast';
import { askPdfTheme, askPrintMode, askPdfOptions } from '@/lib/pdfTheme';

type SaleItemRow = {
    id: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    product?: { name?: string };
};

type SaleRow = {
    id: string;
    invoiceNumber: number;
    saleDate: string;
    customerName: string;
    totalAmount: number;
    items: SaleItemRow[];
    remarks?: string | null;
};

function compareProductNamesAscending(a?: string, b?: string): number {
    return (a ?? '').localeCompare(b ?? '');
}

function toLocalDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export default function TodaySalesPage() {
    const today = new Date().toISOString().split('T')[0];
    const [fromDate, setFromDate] = useState(today);
    const [toDate, setToDate] = useState(today);
    const [datePreset, setDatePreset] = useState('daily');
    const presetSelectRef = useRef<HTMLSelectElement>(null);
    const fromDateRef = useRef<HTMLInputElement>(null);
    const toDateRef = useRef<HTMLInputElement>(null);
    const applyButtonRef = useRef<HTMLButtonElement>(null);
    const todayButtonRef = useRef<HTMLButtonElement>(null);
    const [fromPickerOpen, setFromPickerOpen] = useState(false);
    const [toPickerOpen, setToPickerOpen] = useState(false);
    const [sales, setSales] = useState<SaleRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);

    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [invoiceDetail, setInvoiceDetail] = useState<SaleRow | null>(null);
    const [invoiceLoading, setInvoiceLoading] = useState(false);

    const [totals, setTotals] = useState({ totalInvoices: 0, totalSalesAmount: 0 });

    const handlePresetChange = (preset: string) => {
        setDatePreset(preset);
        if (preset === 'custom') return;

        const todayDate = new Date();
        const toStr = toLocalDateString(todayDate);
        let fromStr = toStr;

        if (preset === 'daily') {
            fromStr = toStr;
        } else if (preset === 'weekly') {
            const d = new Date();
            d.setDate(d.getDate() - 6);
            fromStr = toLocalDateString(d);
        } else if (preset === 'monthly') {
            const d = new Date();
            d.setDate(d.getDate() - 29);
            fromStr = toLocalDateString(d);
        } else if (preset === 'quarterly') {
            const d = new Date();
            d.setDate(d.getDate() - 89);
            fromStr = toLocalDateString(d);
        } else if (preset === '6months') {
            const d = new Date();
            d.setDate(d.getDate() - 179);
            fromStr = toLocalDateString(d);
        } else if (preset === 'yearly') {
            const d = new Date();
            d.setDate(d.getDate() - 364);
            fromStr = toLocalDateString(d);
        }

        setFromDate(fromStr);
        setToDate(toStr);
        setCurrentPage(1);
        void loadSales(fromStr, toStr, 1, pageSize);
    };

    const canApplyRange = Boolean(fromDate && toDate);

    const loadSales = async (from: string, to: string, page: number, limit: number) => {
        try {
            setLoading(true);
            setError('');
            const [salesRes, summaryRes] = await Promise.all([
                api.get('/sales', {
                    params: {
                        from,
                        to,
                        page,
                        limit,
                        excludeReturned: 'true',
                    },
                }),
                api.get('/sales/summary', {
                    params: {
                        from,
                        to,
                    },
                })
            ]);

            setSales(salesRes.data.sales ?? []);
            setTotal(salesRes.data.total ?? 0);
            setTotalPages(salesRes.data.totalPages ?? 1);
            setCurrentPage(salesRes.data.page ?? 1);

            setTotals({
                totalInvoices: summaryRes.data.totalSales ?? 0,
                totalSalesAmount: summaryRes.data.totalAmount ?? 0,
            });
        } catch {
            setError('Failed to load sales.');
            setSales([]);
            setTotals({ totalInvoices: 0, totalSalesAmount: 0 });
        } finally {
            setLoading(false);
        }
    };

    const handleOpenInvoice = async (saleId: string) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;
        const pdfOptions = await askPdfOptions(false);
        if (!pdfOptions) return;

        try {
            const { data } = await api.get(`/sales/${saleId}/invoice`, {
                params: {
                    theme,
                    includePreviousBalance: pdfOptions.includePreviousBalance ? '1' : '0',
                    includeAddress: pdfOptions.includeAddress ? '1' : '0',
                    includeCell: pdfOptions.includeCell ? '1' : '0',
                    includePtcl: pdfOptions.includePtcl ? '1' : '0',
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open invoice print view');
        }
    };

    const handleDownloadInvoice = async (sale: SaleRow) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;
        const pdfOptions = await askPdfOptions(false);
        if (!pdfOptions) return;

        try {
            const { data } = await api.get(`/sales/${sale.id}/invoice`, {
                params: {
                    theme,
                    includePreviousBalance: pdfOptions.includePreviousBalance ? '1' : '0',
                    includeAddress: pdfOptions.includeAddress ? '1' : '0',
                    includeCell: pdfOptions.includeCell ? '1' : '0',
                    includePtcl: pdfOptions.includePtcl ? '1' : '0',
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `invoice-${sale.invoiceNumber}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to download invoice');
        }
    };

    const openInvoiceDetail = async (saleId: string) => {
        setInvoiceLoading(true);
        setShowInvoiceModal(true);
        try {
            const { data } = await api.get(`/sales/${saleId}`);
            setInvoiceDetail(data);
        } catch {
            setInvoiceDetail(null);
            toast.error('Failed to load invoice details');
            setShowInvoiceModal(false);
        } finally {
            setInvoiceLoading(false);
        }
    };

    useEffect(() => {
        void loadSales(today, today, 1, pageSize);
    }, [today, pageSize]);

    useEffect(() => {
        setTimeout(() => {
            presetSelectRef.current?.focus();
            try {
                presetSelectRef.current?.showPicker();
            } catch {}
        }, 300);
    }, []);

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Today's Sales" subtitle="View sales invoices for today or a custom date range" />
            <div className="page-content">
                <div className="card animate-in" style={{ marginBottom: 16 }}>
                    <div className="card-header">
                        <div>
                            <h2 className="card-title">Sales Filters</h2>
                            <p className="card-subtitle">Select a date range to load invoices</p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                        <select
                            ref={presetSelectRef}
                            className="form-input"
                            style={{ width: 140, padding: '6px 8px' }}
                            value={datePreset}
                            onChange={(e) => {
                                handlePresetChange(e.target.value);
                                setTimeout(() => {
                                    fromDateRef.current?.focus();
                                    try {
                                        fromDateRef.current?.showPicker();
                                    } catch {}
                                }, 150);
                            }}
                            onFocus={() => {
                                try {
                                    presetSelectRef.current?.showPicker();
                                } catch {}
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowRight' || e.key === 'Enter') {
                                    e.preventDefault();
                                    fromDateRef.current?.focus();
                                    try {
                                        fromDateRef.current?.showPicker();
                                    } catch {}
                                }
                            }}
                        >
                            <option value="custom">Custom Range</option>
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                            <option value="quarterly">Quarterly</option>
                            <option value="6months">6 Months</option>
                            <option value="yearly">Yearly</option>
                        </select>
                        <input
                            ref={fromDateRef}
                            type="date"
                            className="form-input"
                            style={{ width: 160 }}
                            value={fromDate}
                            onChange={(e) => { setFromDate(e.target.value); setDatePreset('custom'); }}
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    presetSelectRef.current?.focus();
                                } else if (e.key === 'ArrowRight') {
                                    e.preventDefault();
                                    toDateRef.current?.focus();
                                } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (!fromPickerOpen) {
                                        try {
                                            fromDateRef.current?.showPicker();
                                            setFromPickerOpen(true);
                                        } catch {
                                            toDateRef.current?.focus();
                                        }
                                    } else {
                                        setFromPickerOpen(false);
                                        toDateRef.current?.focus();
                                    }
                                }
                            }}
                            onBlur={() => setFromPickerOpen(false)}
                            title="From date"
                        />
                        <input
                            ref={toDateRef}
                            type="date"
                            className="form-input"
                            style={{ width: 160 }}
                            value={toDate}
                            onChange={(e) => { setToDate(e.target.value); setDatePreset('custom'); }}
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    fromDateRef.current?.focus();
                                } else if (e.key === 'ArrowRight') {
                                    e.preventDefault();
                                    applyButtonRef.current?.focus();
                                } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (!toPickerOpen) {
                                        try {
                                            toDateRef.current?.showPicker();
                                            setToPickerOpen(true);
                                        } catch {
                                            applyButtonRef.current?.focus();
                                        }
                                    } else {
                                        setToPickerOpen(false);
                                        applyButtonRef.current?.focus();
                                    }
                                }
                            }}
                            onBlur={() => setToPickerOpen(false)}
                            title="To date"
                        />
                        <button
                            ref={applyButtonRef}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    toDateRef.current?.focus();
                                } else if (e.key === 'ArrowRight') {
                                    e.preventDefault();
                                    todayButtonRef.current?.focus();
                                }
                            }}
                            onClick={() => {
                                setCurrentPage(1);
                                void loadSales(fromDate, toDate, 1, pageSize);
                            }}
                            disabled={!canApplyRange || loading}
                        >
                            Apply
                        </button>
                        <button
                            ref={todayButtonRef}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    applyButtonRef.current?.focus();
                                }
                            }}
                            onClick={() => {
                                setFromDate(today);
                                setToDate(today);
                                setCurrentPage(1);
                                void loadSales(today, today, 1, pageSize);
                            }}
                            disabled={loading}
                        >
                            Today
                        </button>
                        {!canApplyRange && (
                            <span style={{ fontSize: 12, color: 'var(--color-warning-light)' }}>
                                Select both dates to apply.
                            </span>
                        )}
                    </div>
                </div>

                <div className="stat-grid" style={{ marginBottom: 16 }}>
                    <div className="stat-card animate-in">
                        <div className="stat-info">
                            <h3>Total Invoices</h3>
                            <div className="stat-value">{loading ? '—' : totals.totalInvoices}</div>
                        </div>
                    </div>
                    <div className="stat-card animate-in" style={{ animationDelay: '60ms' }}>
                        <div className="stat-info">
                            <h3>Total Sales Amount</h3>
                            <div className="stat-value">Rs. {loading ? '—' : totals.totalSalesAmount.toFixed(2)}</div>
                        </div>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="card-header">
                        <div>
                            <h2 className="card-title">Invoices</h2>
                            <p className="card-subtitle">Showing {sales.length} of {total} invoice(s)</p>
                        </div>
                    </div>

                    {error && (
                        <div style={{ marginBottom: 12, color: 'var(--color-danger-light)', fontSize: 13 }}>
                            {error}
                        </div>
                    )}

                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : sales.length === 0 ? (
                            <div className="empty-state">
                                <h3>No invoices found</h3>
                                <p>Try a different date range.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Invoice</th>
                                        <th>Date</th>
                                        <th>Customer</th>
                                        <th>Items</th>
                                        <th>Remarks</th>
                                        <th style={{ textAlign: 'right' }}>Total</th>
                                        <th className="col-actions">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sales.map((sale) => {
                                        const itemsLabel = sale.items
                                            ?.map((item) => `${item.product?.name ?? '—'} x ${item.quantity}`)
                                            .join(', ');
                                        return (
                                            <tr key={sale.id}>
                                                <td>
                                                    <button
                                                        type="button"
                                                        onClick={() => void openInvoiceDetail(sale.id)}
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
                                                        #{sale.invoiceNumber}
                                                    </button>
                                                </td>
                                                <td>{new Date(sale.saleDate).toLocaleDateString('en-PK')}</td>
                                                <td>{sale.customerName}</td>
                                                <td style={{ maxWidth: 320, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                                    {itemsLabel || '—'}
                                                </td>
                                                <td style={{ fontSize: 13, color: 'var(--color-text-secondary)', whiteSpace: 'pre-wrap', maxWidth: 200 }}>
                                                    {sale.remarks || '—'}
                                                </td>
                                                <td style={{ textAlign: 'right', fontWeight: 600 }}>
                                                    Rs. {Number(sale.totalAmount).toFixed(2)}
                                                </td>
                                                <td>
                                                    <div style={{ display: 'flex', gap: 8 }}>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => void openInvoiceDetail(sale.id)}
                                                            title="View Invoice Details"
                                                        >
                                                            <HiOutlineEye /> <span className="btn-text-responsive">View</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => void handleDownloadInvoice(sale)}
                                                            title="Download PDF"
                                                        >
                                                            <HiOutlineDocumentArrowDown /> <span className="btn-text-responsive">PDF</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => void handleOpenInvoice(sale.id)}
                                                            title="Print Invoice"
                                                        >
                                                            <HiOutlinePrinter /> <span className="btn-text-responsive">Print</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => {
                                                                window.location.href = `/sales?edit=${sale.id}`;
                                                            }}
                                                            title="Edit Invoice"
                                                        >
                                                            <HiOutlinePencil /> <span className="btn-text-responsive">Edit</span>
                                                        </button>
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
                    <div className="pagination" style={{ marginTop: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="pagination-info">Rows per page</span>
                            <select
                                className="form-input"
                                value={pageSize}
                                onChange={(e) => {
                                    const newSize = Number(e.target.value);
                                    setPageSize(newSize);
                                    setCurrentPage(1);
                                    void loadSales(fromDate, toDate, 1, newSize);
                                }}
                                style={{ width: 90, padding: '6px 8px' }}
                            >
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                        </div>
                        <button
                            className="pagination-btn"
                            disabled={currentPage <= 1 || loading}
                            onClick={() => {
                                const prev = currentPage - 1;
                                setCurrentPage(prev);
                                void loadSales(fromDate, toDate, prev, pageSize);
                            }}
                        >
                            Previous
                        </button>
                        <span className="pagination-info">
                            Page {currentPage} of {totalPages} ({total} invoices)
                        </span>
                        <button
                            className="pagination-btn"
                            disabled={currentPage >= totalPages || loading}
                            onClick={() => {
                                const next = currentPage + 1;
                                setCurrentPage(next);
                                void loadSales(fromDate, toDate, next, pageSize);
                            }}
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>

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

                                {invoiceDetail.remarks && (
                                    <div style={{ marginBottom: 12, padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 4 }}>Remarks</div>
                                        <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', color: 'var(--color-text-primary)' }}>{invoiceDetail.remarks}</div>
                                    </div>
                                )}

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
                                                .sort((a, b) => compareProductNamesAscending(a.product?.name, b.product?.name))
                                                .map((item, idx) => (
                                                <tr key={item.id}>
                                                    <td style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>{idx + 1}</td>
                                                    <td style={{ fontWeight: 600 }}>{item.product?.name ?? '—'}</td>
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
