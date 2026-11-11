'use client';

import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useCustomerStore, Customer } from '@/stores/customerStore';
import api from '@/lib/api';
import {
    HiOutlinePlus,
    HiOutlineTrash,
    HiOutlineTag,
    HiOutlineMagnifyingGlass,
    HiOutlineDocumentArrowDown,
    HiOutlinePrinter,
    HiOutlinePencil,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

interface MiscSaleRow {
    id: string;
    miscSaleNumber: number;
    customerId: string;
    customerName: string;
    saleDate: string;
    amount: string | number;
    remarks: string | null;
    createdAt: string;
}

function PortalDropdown({ rect, children }: { rect: DOMRect | null; children: React.ReactNode }) {
    if (!rect || typeof document === 'undefined') return null;
    return createPortal(
        <div style={{
            position: 'fixed',
            top: rect.bottom + 4,
            left: rect.left,
            width: rect.width,
            zIndex: 99999,
            background: 'var(--color-bg-card)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: 'var(--shadow-lg)',
            color: 'var(--color-text-primary)',
        }}>
            {children}
        </div>,
        document.body
    );
}

function toLocalDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export default function MiscSalesPage() {
    const today = toLocalDateString(new Date());

    const { customers, fetchCustomers } = useCustomerStore();

    // Page state
    const [miscSales, setMiscSales] = useState<MiscSaleRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [total, setTotal] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(50);
    const [totalPages, setTotalPages] = useState(1);

    // Filters state
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [datePreset, setDatePreset] = useState('custom');
    const [filterCustomer, setFilterCustomer] = useState<Customer | null>(null);
    const [filterCustomerSearch, setFilterCustomerSearch] = useState('');
    const [showFilterCustDropdown, setShowFilterCustDropdown] = useState(false);
    const [filterCustDdRect, setFilterCustDdRect] = useState<DOMRect | null>(null);
    const [filterCustHighlight, setFilterCustHighlight] = useState(-1);
    const filterCustInputRef = useRef<HTMLInputElement>(null);
    const [customerPrintLoading, setCustomerPrintLoading] = useState(false);

    // Create modal state
    const [showModal, setShowModal] = useState(false);
    const [customerSearch, setCustomerSearch] = useState('');
    const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [showCustDropdown, setShowCustDropdown] = useState(false);
    const [custDdRect, setCustDdRect] = useState<DOMRect | null>(null);
    const [custHighlight, setCustHighlight] = useState(-1);
    const custInputRef = useRef<HTMLInputElement>(null);
    const presetSelectRef = useRef<HTMLSelectElement>(null);
    const fromDateRef = useRef<HTMLInputElement>(null);
    const toDateRef = useRef<HTMLInputElement>(null);
    const applyButtonRef = useRef<HTMLButtonElement>(null);
    const clearButtonRef = useRef<HTMLButtonElement>(null);
    const modalDateInputRef = useRef<HTMLInputElement>(null);
    const modalAmountInputRef = useRef<HTMLInputElement>(null);
    const modalRemarksInputRef = useRef<HTMLTextAreaElement>(null);
    const saveBtnRef = useRef<HTMLButtonElement>(null);
    const saveAndContinueBtnRef = useRef<HTMLButtonElement>(null);
    const cancelBtnRef = useRef<HTMLButtonElement>(null);
    const [fromPickerOpen, setFromPickerOpen] = useState(false);
    const [toPickerOpen, setToPickerOpen] = useState(false);
    const [modalDatePickerOpen, setModalDatePickerOpen] = useState(false);

    const [saleDateInput, setSaleDateInput] = useState(today);
    const [miscAmountInput, setMiscAmountInput] = useState('');
    const [remarksInput, setRemarksInput] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
    const [pdfLoadingId, setPdfLoadingId] = useState<string | null>(null);
    const [printLoadingId, setPrintLoadingId] = useState<string | null>(null);

    const handleCloseModal = () => {
        setShowModal(false);
        setEditingSaleId(null);
        setSelectedCustomer(null);
        setCustomerSearch('');
        setSaleDateInput(today);
        setMiscAmountInput('');
        setRemarksInput('');
    };

    const handleOpenEditModal = (sale: MiscSaleRow) => {
        setEditingSaleId(sale.id);
        setSelectedCustomer({
            id: sale.customerId,
            name: sale.customerName,
        } as any);
        setCustomerSearch(sale.customerName);
        setSaleDateInput(new Date(sale.saleDate).toISOString().split('T')[0]);
        setMiscAmountInput(String(sale.amount));
        setRemarksInput(sale.remarks || '');
        setShowModal(true);
    };

    const handleDownloadPdf = async (sale: MiscSaleRow) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPdfLoadingId(sale.id);
        try {
            const { data } = await api.get(`/misc-sales/${sale.id}/invoice`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const blob = new Blob([data], { type: 'application/pdf' });
            const fileSuffix = `misc-invoice-${sale.id.slice(0, 8).toUpperCase()}`;
            const fileName = `${fileSuffix}-${new Date(sale.saleDate).toISOString().split('T')[0]}.pdf`;

            const showSaveFilePicker = (window as any).showSaveFilePicker;
            if (showSaveFilePicker) {
                try {
                    const handle = await showSaveFilePicker({
                        suggestedName: fileName,
                        types: [{
                            description: 'PDF files',
                            accept: { 'application/pdf': ['.pdf'] },
                        }],
                    });
                    const writable = await handle.createWritable();
                    await writable.write(blob);
                    await writable.close();
                    toast.success('Invoice saved!');
                } catch (pickerErr: any) {
                    if (pickerErr instanceof DOMException && pickerErr.name === 'AbortError') {
                        return;
                    }
                    throw pickerErr;
                }
            } else {
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = fileName;
                link.click();
                URL.revokeObjectURL(url);
                toast.success('Invoice saved!');
            }
        } catch (err) {
            toast.error('Failed to download invoice');
        } finally {
            setPdfLoadingId(null);
        }
    };

    const handlePrint = async (sale: MiscSaleRow) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPrintLoadingId(sale.id);
        try {
            const { data } = await api.get(`/misc-sales/${sale.id}/invoice`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open print preview');
        } finally {
            setPrintLoadingId(null);
        }
    };

    const handlePrintCustomerReport = async () => {
        if (!filterCustomer) return;
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setCustomerPrintLoading(true);
        try {
            const { data } = await api.get(`/misc-sales/pdf/customer/${filterCustomer.id}`, {
                params: {
                    from: fromDate || undefined,
                    to: toDate || undefined,
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to generate customer miscellaneous sales report');
        } finally {
            setCustomerPrintLoading(false);
        }
    };

    // Fetch lists
    const loadMiscSales = async (page: number, limit: number, from: string, to: string, search: string) => {
        if (!search || !search.trim()) {
            setMiscSales([]);
            setTotal(0);
            setTotalPages(1);
            setCurrentPage(1);
            return;
        }
        setLoading(true);
        try {
            const { data } = await api.get('/misc-sales', {
                params: {
                    page,
                    limit,
                    from: from || undefined,
                    to: to || undefined,
                    search: search || undefined,
                },
            });
            setMiscSales(data.miscSales ?? []);
            setTotal(data.total ?? 0);
            setTotalPages(data.totalPages ?? 1);
            setCurrentPage(data.page ?? 1);
        } catch {
            toast.error('Failed to load miscellaneous sales');
        } finally {
            setLoading(false);
        }
    };

    // Debounce customer search inside the toolbar
    const [debouncedFilterCustomerSearch, setDebouncedFilterCustomerSearch] = useState('');
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedFilterCustomerSearch(filterCustomerSearch);
        }, 300);
        return () => clearTimeout(t);
    }, [filterCustomerSearch]);

    useEffect(() => {
        if (showFilterCustDropdown) {
            void fetchCustomers({ 
                search: debouncedFilterCustomerSearch || undefined,
                hasMiscSales: true
            });
        }
    }, [debouncedFilterCustomerSearch, fetchCustomers, showFilterCustDropdown]);

    // Debounce customer search inside the modal
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedCustomerSearch(customerSearch);
        }, 300);
        return () => clearTimeout(t);
    }, [customerSearch]);

    useEffect(() => {
        if (showModal) {
            void fetchCustomers({ search: debouncedCustomerSearch || undefined });
        }
    }, [debouncedCustomerSearch, fetchCustomers, showModal]);

    // Initial load & filter change
    useEffect(() => {
        void loadMiscSales(currentPage, pageSize, fromDate, toDate, filterCustomer?.name || '');
    }, [currentPage, pageSize, fromDate, toDate, filterCustomer]);

    useEffect(() => {
        setTimeout(() => {
            presetSelectRef.current?.focus();
            try {
                presetSelectRef.current?.showPicker();
            } catch { }
        }, 300);
    }, []);

    useEffect(() => {
        if (showModal) {
            setTimeout(() => {
                custInputRef.current?.focus();
                if (custInputRef.current) {
                    setCustDdRect(custInputRef.current.getBoundingClientRect());
                }
                setShowCustDropdown(true);
                setCustHighlight(-1);
            }, 150);
        }
    }, [showModal]);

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
        void loadMiscSales(1, pageSize, fromStr, toStr, filterCustomer?.name || '');
    };

    const handleApplyFilters = () => {
        setCurrentPage(1);
        void loadMiscSales(1, pageSize, fromDate, toDate, filterCustomer?.name || '');
    };

    const handleClearFilters = () => {
        setFromDate('');
        setToDate('');
        setFilterCustomer(null);
        setFilterCustomerSearch('');
        setDatePreset('custom');
        setCurrentPage(1);
        void loadMiscSales(1, pageSize, '', '', '');
    };

    // Autocomplete helpers
    const openCustDropdown = () => {
        if (custInputRef.current) setCustDdRect(custInputRef.current.getBoundingClientRect());
        setShowCustDropdown(true);
        setCustHighlight(-1);
    };

    const selectCustomer = (c: Customer) => {
        setSelectedCustomer(c);
        setCustomerSearch(c.name);
        setShowCustDropdown(false);
    };

    // Form submission
    const handleSubmit = async (e: React.FormEvent, isContinue = false) => {
        if (e) e.preventDefault();
        if (!selectedCustomer) {
            return toast.error('Please select an existing customer');
        }
        if (!saleDateInput) {
            return toast.error('Date is required');
        }
        const amt = parseFloat(miscAmountInput);
        if (isNaN(amt) || amt <= 0) {
            return toast.error('Please enter a valid positive miscellaneous amount');
        }

        setSubmitting(true);
        try {
            if (editingSaleId) {
                await api.put(`/misc-sales/${editingSaleId}`, {
                    customerId: selectedCustomer.id,
                    customerName: selectedCustomer.name,
                    saleDate: saleDateInput,
                    amount: amt,
                    remarks: remarksInput,
                });
                toast.success('Miscellaneous Sale updated successfully');
            } else {
                await api.post('/misc-sales', {
                    customerId: selectedCustomer.id,
                    customerName: selectedCustomer.name,
                    saleDate: saleDateInput,
                    amount: amt,
                    remarks: remarksInput,
                });
                toast.success('Miscellaneous Sale created successfully');
            }

            if (isContinue) {
                setSelectedCustomer(null);
                setCustomerSearch('');
                setMiscAmountInput('');
                setRemarksInput('');
                setTimeout(() => {
                    custInputRef.current?.focus();
                    if (custInputRef.current) {
                        setCustDdRect(custInputRef.current.getBoundingClientRect());
                    }
                    setShowCustDropdown(true);
                    setCustHighlight(-1);
                }, 150);
            } else {
                handleCloseModal();
            }

            // Reload table
            void loadMiscSales(currentPage, pageSize, fromDate, toDate, filterCustomer?.name || '');
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Failed to save sale');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm('Are you sure you want to delete this Miscellaneous Sale? This will also remove the entry from customer ledger.')) {
            return;
        }

        setLoading(true);
        try {
            await api.delete(`/misc-sales/${id}`);
            toast.success('Miscellaneous Sale deleted');
            void loadMiscSales(currentPage, pageSize, fromDate, toDate, filterCustomer?.name || '');
        } catch {
            toast.error('Failed to delete sale');
        } finally {
            setLoading(false);
        }
    };

    const filteredCustomers = customers.filter(c =>
        c.name.toLowerCase().includes(customerSearch.toLowerCase())
    );

    const filteredToolbarCustomers = customers.filter(c =>
        c.name.toLowerCase().includes(filterCustomerSearch.toLowerCase())
    );

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Miscellaneous Sales" subtitle="Manage non-inventory miscellaneous sales and update customer ledgers" />

            <div className="page-content">
                <div className="toolbar" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 16 }}>
                    <div className="toolbar-left" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>

                        {/* Customer Autocomplete Dropdown Search Bar */}
                        <div style={{ position: 'relative', width: 220 }}>
                            <HiOutlineMagnifyingGlass style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                            <input
                                ref={filterCustInputRef}
                                type="text"
                                className="form-input"
                                style={{ paddingLeft: 32, paddingRight: 24, height: 34, fontSize: 13 }}
                                placeholder="Search customer..."
                                value={filterCustomerSearch}
                                onChange={(e) => {
                                    setFilterCustomerSearch(e.target.value);
                                    setFilterCustomer(null);
                                    setFilterCustHighlight(-1);
                                    setShowFilterCustDropdown(true);
                                    if (filterCustInputRef.current) {
                                        setFilterCustDdRect(filterCustInputRef.current.getBoundingClientRect());
                                    }
                                }}
                                onFocus={() => {
                                    setShowFilterCustDropdown(true);
                                    if (filterCustInputRef.current) {
                                        setFilterCustDdRect(filterCustInputRef.current.getBoundingClientRect());
                                    }
                                }}
                                onBlur={() => setTimeout(() => setShowFilterCustDropdown(false), 200)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setShowFilterCustDropdown(false);
                                        setFilterCustHighlight(-1);
                                        return;
                                    }
                                    if (showFilterCustDropdown && filteredToolbarCustomers.length > 0) {
                                        if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            setFilterCustHighlight((i) => Math.min(i + 1, filteredToolbarCustomers.length - 1));
                                        } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            setFilterCustHighlight((i) => Math.max(i - 1, 0));
                                        } else if (e.key === 'Enter') {
                                            e.preventDefault();
                                            const pick = filteredToolbarCustomers[filterCustHighlight >= 0 ? filterCustHighlight : 0];
                                            if (pick) {
                                                setFilterCustomer(pick);
                                                setFilterCustomerSearch(pick.name);
                                                setShowFilterCustDropdown(false);
                                                setCurrentPage(1);
                                            }
                                        }
                                    }
                                }}
                            />
                            {filterCustomerSearch && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterCustomer(null);
                                        setFilterCustomerSearch('');
                                        setCurrentPage(1);
                                    }}
                                    style={{
                                        position: 'absolute',
                                        right: 8,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        color: 'var(--color-text-secondary)',
                                        fontSize: 12
                                    }}
                                >
                                    ✕
                                </button>
                            )}
                            {showFilterCustDropdown && filteredToolbarCustomers.length > 0 && (
                                <PortalDropdown rect={filterCustDdRect}>
                                    {filteredToolbarCustomers.map((c, idx) => (
                                        <div
                                            key={c.id}
                                            onMouseDown={() => {
                                                setFilterCustomer(c);
                                                setFilterCustomerSearch(c.name);
                                                setShowFilterCustDropdown(false);
                                                setCurrentPage(1);
                                            }}
                                            style={{
                                                padding: '8px 12px',
                                                cursor: 'pointer',
                                                fontSize: '13px',
                                                borderBottom: '1px solid var(--color-border)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                background: idx === filterCustHighlight ? 'var(--color-hover-overlay)' : 'transparent',
                                            }}
                                            onMouseEnter={() => setFilterCustHighlight(idx)}
                                        >
                                            <span style={{ fontWeight: 600 }}>{c.name}</span>
                                            <span style={{ color: 'var(--color-text-secondary)', fontSize: 11 }}>{c.city ?? ''}</span>
                                        </div>
                                    ))}
                                </PortalDropdown>
                            )}
                        </div>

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
                                    } catch { }
                                }, 150);
                            }}
                            onFocus={() => {
                                try {
                                    presetSelectRef.current?.showPicker();
                                } catch { }
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowRight' || e.key === 'Enter') {
                                    e.preventDefault();
                                    fromDateRef.current?.focus();
                                    try {
                                        fromDateRef.current?.showPicker();
                                    } catch { }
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

                        <div className="date-range">
                            <input
                                ref={fromDateRef}
                                type="date"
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
                                title="From Date"
                            />
                            <span className="date-range-separator">to</span>
                            <input
                                ref={toDateRef}
                                type="date"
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
                                title="To Date"
                            />
                        </div>

                        <button
                            ref={applyButtonRef}
                            className="btn btn-secondary btn-sm"
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    toDateRef.current?.focus();
                                } else if (e.key === 'ArrowRight') {
                                    e.preventDefault();
                                    clearButtonRef.current?.focus();
                                }
                            }}
                            onClick={handleApplyFilters}
                        >
                            Apply
                        </button>
                        <button
                            ref={clearButtonRef}
                            className="btn btn-secondary btn-sm"
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    applyButtonRef.current?.focus();
                                }
                            }}
                            onClick={handleClearFilters}
                        >
                            Clear
                        </button>
                    </div>

                    <div className="toolbar-right" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        {filterCustomer && (
                            <button
                                className="btn btn-secondary"
                                onClick={handlePrintCustomerReport}
                                disabled={customerPrintLoading}
                            >
                                <HiOutlinePrinter /> {customerPrintLoading ? 'Printing...' : 'Print Report'}
                            </button>
                        )}
                        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                            <HiOutlinePlus /> New Misc Sale
                        </button>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {!filterCustomer ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineMagnifyingGlass /></div>
                                <h3>No Customer Selected</h3>
                                <p>Search and select a customer from the dropdown above to view miscellaneous sales.</p>
                            </div>
                        ) : miscSales.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineTag /></div>
                                <h3>No sales found</h3>
                                <p>No miscellaneous sales recorded for this customer in the selected date range.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th style={{ width: 110 }}>Date</th>
                                        <th style={{ width: 150 }}># Miscellaneous No</th>
                                        <th>Customer</th>
                                        <th style={{ textAlign: 'right', width: 150 }}>Amount</th>
                                        <th>Remarks</th>
                                        <th style={{ width: 80, textAlign: 'center' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {miscSales.map((sale) => (
                                        <tr key={sale.id}>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                {new Date(sale.saleDate).toLocaleDateString()}
                                            </td>
                                            <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                                                #{sale.miscSaleNumber}
                                            </td>
                                            <td style={{ fontWeight: 600 }}>{sale.customerName}</td>
                                            <td style={{ fontWeight: 700, color: 'var(--color-success)', textAlign: 'right' }}>
                                                Rs. {Number(sale.amount).toFixed(2)}
                                            </td>
                                            <td style={{ fontSize: 13, color: 'var(--color-text-secondary)', whiteSpace: 'pre-wrap' }}>
                                                {sale.remarks || '—'}
                                            </td>
                                            <td style={{ textAlign: 'center' }}>
                                                <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm btn-icon"
                                                        onClick={() => void handleDownloadPdf(sale)}
                                                        disabled={pdfLoadingId === sale.id}
                                                        title="Download PDF"
                                                    >
                                                        {pdfLoadingId === sale.id ? '...' : <HiOutlineDocumentArrowDown />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm btn-icon"
                                                        onClick={() => void handlePrint(sale)}
                                                        disabled={printLoadingId === sale.id}
                                                        title="Print Invoice"
                                                    >
                                                        {printLoadingId === sale.id ? '...' : <HiOutlinePrinter />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm btn-icon"
                                                        onClick={() => handleOpenEditModal(sale)}
                                                        title="Edit Miscellaneous Sale"
                                                    >
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-danger btn-sm btn-icon"
                                                        onClick={() => void handleDelete(sale.id)}
                                                        title="Delete Miscellaneous Sale"
                                                    >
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
                    {miscSales.length > 0 && (
                        <div className="pagination" style={{ marginTop: 16 }}>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Rows per page:</span>
                                <select
                                    className="form-input"
                                    style={{ width: 70, padding: '4px 6px', fontSize: 13 }}
                                    value={pageSize}
                                    onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                                >
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>
                            </div>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                                    Page {currentPage} of {totalPages} ({total} entries)
                                </span>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    disabled={currentPage === 1 || loading}
                                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                >
                                    Previous
                                </button>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    disabled={currentPage === totalPages || loading}
                                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal Dialog */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal animate-in" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 className="modal-title">{editingSaleId ? 'Edit Miscellaneous Sale' : 'New Miscellaneous Sale'}</h2>
                            <button className="modal-close" onClick={handleCloseModal}>✕</button>
                        </div>
                        <form onSubmit={(e) => void handleSubmit(e, false)}>
                            <div className="modal-body">

                                {/* Customer Name * */}
                                <div className="form-group" style={{ marginBottom: 12 }}>
                                    <label className="form-label">Customer Name *</label>
                                    <div style={{ position: 'relative' }}>
                                        <HiOutlineMagnifyingGlass style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                                        <input
                                            ref={custInputRef}
                                            className="form-input"
                                            type="text"
                                            placeholder="Search customer..."
                                            value={customerSearch}
                                            onChange={(e) => {
                                                setCustomerSearch(e.target.value);
                                                setSelectedCustomer(null);
                                                setCustHighlight(-1);
                                                openCustDropdown();
                                            }}
                                            onFocus={openCustDropdown}
                                            onBlur={() => setTimeout(() => setShowCustDropdown(false), 200)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Escape') {
                                                    setShowCustDropdown(false);
                                                    setCustHighlight(-1);
                                                    return;
                                                }
                                                if (showCustDropdown && filteredCustomers.length > 0) {
                                                    if (e.key === 'ArrowDown') {
                                                        e.preventDefault();
                                                        setCustHighlight((i) => Math.min(i + 1, filteredCustomers.length - 1));
                                                    } else if (e.key === 'ArrowUp') {
                                                        e.preventDefault();
                                                        setCustHighlight((i) => Math.max(i - 1, 0));
                                                    } else if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        const pick = filteredCustomers[custHighlight >= 0 ? custHighlight : 0];
                                                        if (pick) {
                                                            selectCustomer(pick);
                                                        }
                                                        setTimeout(() => {
                                                            modalDateInputRef.current?.focus();
                                                        }, 50);
                                                    }
                                                } else if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    modalDateInputRef.current?.focus();
                                                }
                                            }}
                                        />
                                        {showCustDropdown && filteredCustomers.length > 0 && (
                                            <PortalDropdown rect={custDdRect}>
                                                {filteredCustomers.map((c, idx) => (
                                                    <div
                                                        key={c.id}
                                                        onMouseDown={() => selectCustomer(c)}
                                                        style={{
                                                            padding: '8px 12px',
                                                            cursor: 'pointer',
                                                            fontSize: '13px',
                                                            borderBottom: '1px solid var(--color-border)',
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            background: idx === custHighlight ? 'var(--color-hover-overlay)' : 'transparent',
                                                        }}
                                                        onMouseEnter={() => setCustHighlight(idx)}
                                                    >
                                                        <span style={{ fontWeight: 600 }}>{c.name}</span>
                                                        <span style={{ color: 'var(--color-text-secondary)', fontSize: 11 }}>{c.city ?? ''}</span>
                                                    </div>
                                                ))}
                                            </PortalDropdown>
                                        )}
                                    </div>
                                </div>

                                {/* Date picker * */}
                                <div className="form-group" style={{ marginBottom: 12 }}>
                                    <label className="form-label">Date *</label>
                                    <input
                                        ref={modalDateInputRef}
                                        type="date"
                                        className="form-input"
                                        value={saleDateInput}
                                        onChange={(e) => setSaleDateInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                if (!modalDatePickerOpen) {
                                                    try {
                                                        modalDateInputRef.current?.showPicker();
                                                        setModalDatePickerOpen(true);
                                                    } catch {
                                                        modalAmountInputRef.current?.focus();
                                                    }
                                                } else {
                                                    setModalDatePickerOpen(false);
                                                    modalAmountInputRef.current?.focus();
                                                }
                                            }
                                        }}
                                        onBlur={() => setModalDatePickerOpen(false)}
                                        required
                                    />
                                </div>

                                {/* Miscellaneous Amount * */}
                                <div className="form-group" style={{ marginBottom: 12 }}>
                                    <label className="form-label">Miscellaneous Amount (Rs.) *</label>
                                    <input
                                        ref={modalAmountInputRef}
                                        type="number"
                                        className="form-input"
                                        placeholder="Enter amount"
                                        min="0.01"
                                        step="0.01"
                                        value={miscAmountInput}
                                        onChange={(e) => setMiscAmountInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                modalRemarksInputRef.current?.focus();
                                            }
                                        }}
                                        required
                                    />
                                </div>

                                {/* Remarks */}
                                <div className="form-group" style={{ marginBottom: 12 }}>
                                    <label className="form-label">Remarks</label>
                                    <textarea
                                        ref={modalRemarksInputRef}
                                        className="form-input"
                                        placeholder="Enter remarks..."
                                        style={{ height: 80, resize: 'vertical' }}
                                        value={remarksInput}
                                        onChange={(e) => setRemarksInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                if (editingSaleId) {
                                                    saveBtnRef.current?.focus();
                                                } else {
                                                    saveAndContinueBtnRef.current?.focus();
                                                }
                                            }
                                        }}
                                    />
                                </div>

                            </div>
                            <div className="modal-actions" style={{ display: 'flex', gap: 10 }}>
                                <button
                                    ref={saveBtnRef}
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={submitting}
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                                            e.preventDefault();
                                            if (editingSaleId) {
                                                cancelBtnRef.current?.focus();
                                            } else {
                                                if (e.key === 'ArrowRight') {
                                                    saveAndContinueBtnRef.current?.focus();
                                                } else {
                                                    cancelBtnRef.current?.focus();
                                                }
                                            }
                                        }
                                    }}
                                >
                                    {submitting ? 'Saving...' : (editingSaleId ? 'Update Sale' : 'Save')}
                                </button>
                                {!editingSaleId && (
                                    <button
                                        ref={saveAndContinueBtnRef}
                                        type="button"
                                        className="btn btn-secondary"
                                        disabled={submitting}
                                        onClick={(e) => void handleSubmit(e, true)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'ArrowRight') {
                                                e.preventDefault();
                                                cancelBtnRef.current?.focus();
                                            } else if (e.key === 'ArrowLeft') {
                                                e.preventDefault();
                                                saveBtnRef.current?.focus();
                                            }
                                        }}
                                    >
                                        Save & Continue
                                    </button>
                                )}
                                <button
                                    ref={cancelBtnRef}
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleCloseModal}
                                    disabled={submitting}
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                                            e.preventDefault();
                                            if (editingSaleId) {
                                                saveBtnRef.current?.focus();
                                            } else {
                                                if (e.key === 'ArrowRight') {
                                                    saveBtnRef.current?.focus();
                                                } else {
                                                    saveAndContinueBtnRef.current?.focus();
                                                }
                                            }
                                        }
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
