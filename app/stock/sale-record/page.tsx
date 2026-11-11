'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';
import { HiMagnifyingGlass, HiOutlinePrinter } from 'react-icons/hi2';
import toast from 'react-hot-toast';


interface CustomerOption {
    id: string;
    name: string;
    customerNumber: number | null;
}

interface SubCategoryOption {
    id: string;
    prefix: string | null;
}

interface SaleRecordSummary {
    customerName: string;
    stockOutQty: number;
    salesReturnQty: number;
    totalSaleQty: number;
    totalSaleAmount: number;
    returnAmount: number;
    netSaleAmount: number;
    subCategoryPrefix: string | null;
    sizeValue: number;
}

interface SaleRecordDetailRow {
    id: string;
    product: string;
    type: 'IN' | 'OUT';
    quantity: number;
    reference: string;
    date: string;
    customerName: string;
}

export default function SaleRecordPage() {
    const [subCategories, setSubCategories] = useState<SubCategoryOption[]>([]);
    const [subCategoriesLoading, setSubCategoriesLoading] = useState(false);

    const [selectedSubCategoryId, setSelectedSubCategoryId] = useState('');
    const [selectedSizeValue, setSelectedSizeValue] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const fromDateRef = useRef<HTMLInputElement>(null);
    const toDateRef = useRef<HTMLInputElement>(null);

    const [soldSizes, setSoldSizes] = useState<number[]>([]);
    const [soldSizesLoading, setSoldSizesLoading] = useState(false);

    const [customers, setCustomers] = useState<CustomerOption[]>([]);
    const [selectedCustomerName, setSelectedCustomerName] = useState('');
    const [customersLoading, setCustomersLoading] = useState(false);

    const [cashCustomers, setCashCustomers] = useState<Array<{ id: string; label: string }>>([]);
    const [selectedCashCustomer, setSelectedCashCustomer] = useState('');
    const [cashCustomersLoading, setCashCustomersLoading] = useState(false);

    const [summary, setSummary] = useState<SaleRecordSummary | null>(null);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [detailRows, setDetailRows] = useState<SaleRecordDetailRow[]>([]);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailPage, setDetailPage] = useState(1);
    const [detailTotal, setDetailTotal] = useState(0);
    const [detailTotalPages, setDetailTotalPages] = useState(1);
    const [detailPageSize, setDetailPageSize] = useState('20');
    const detailLimit = Number(detailPageSize);
    const [detailSearch, setDetailSearch] = useState('');
    const [debouncedDetailSearch, setDebouncedDetailSearch] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);

    const isCashSale = selectedCustomerName.trim().toUpperCase() === 'CASH SALE';

    useEffect(() => {
        const loadCustomers = async () => {
            try {
                setCustomersLoading(true);
                const { data } = await api.get('/stock/sale-record/customers', {
                    params: {
                        from: fromDate || undefined,
                        to: toDate || undefined,
                    },
                });
                const nextCustomers = (data.customers ?? []) as CustomerOption[];
                setCustomers(nextCustomers);
            } catch {
                toast.error('Failed to load customers');
                setCustomers([]);
            } finally {
                setCustomersLoading(false);
            }
        };

        if (fromDate && toDate && fromDate > toDate) return;
        void loadCustomers();
    }, [fromDate, toDate]);

    useEffect(() => {
        if (!isCashSale) {
            setCashCustomers([]);
            setSelectedCashCustomer('');
            return;
        }

        const fetchCashCustomers = async () => {
            try {
                setCashCustomersLoading(true);
                const { data } = await api.get('/stock/sale-record/cash-customers', {
                    params: {
                        from: fromDate || undefined,
                        to: toDate || undefined,
                    },
                });
                setCashCustomers((data.cashCustomers ?? []) as Array<{ id: string; label: string }>);
            } catch {
                setCashCustomers([]);
            } finally {
                setCashCustomersLoading(false);
            }
        };

        if (fromDate && toDate && fromDate > toDate) return;
        void fetchCashCustomers();
    }, [isCashSale, fromDate, toDate]);

    const handleCustomerChange = (customerName: string) => {
        setSelectedCustomerName(customerName);
        setSelectedCashCustomer('');
        setSelectedSubCategoryId('');
        setSelectedSizeValue('');
        setCashCustomers([]);
        setSubCategories([]);
        setSoldSizes([]);
        setSummary(null);
        setDetailRows([]);
        setDetailPage(1);
    };

    const handleCashCustomerChange = (cashCustomer: string) => {
        setSelectedCashCustomer(cashCustomer);
        setSelectedSubCategoryId('');
        setSelectedSizeValue('');
        setSubCategories([]);
        setSoldSizes([]);
        setSummary(null);
        setDetailRows([]);
        setDetailPage(1);
    };

    const handleSubCategoryChange = (subCategoryId: string) => {
        setSelectedSubCategoryId(subCategoryId);
        setSelectedSizeValue('');
        setSoldSizes([]);
        setSummary(null);
        setDetailRows([]);
        setDetailPage(1);
    };

    const handleSizeChange = (sizeValue: string) => {
        setSelectedSizeValue(sizeValue);
        setSummary(null);
        setDetailRows([]);
        setDetailPage(1);
    };

    const cashCustomerOptions = useMemo(() => [
        { value: '', label: cashCustomersLoading ? 'Loading cash customers...' : 'Select Cash Customer' },
        ...cashCustomers.map((c) => ({
            value: c.id,
            label: c.label,
        })),
    ], [cashCustomers, cashCustomersLoading]);

    const subCategoryOptions = useMemo(() => {
        const options = new Map<string, { value: string; label: string }>();

        subCategories.forEach((subCategory) => {
            const key = subCategory.id;
            const label = subCategory.prefix ?? 'N/A';
            if (!options.has(key)) {
                options.set(key, { value: key, label });
            }
        });

        const sorted = Array.from(options.values()).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));

        return [{ value: '', label: 'Select Sub Category' }, ...sorted];
    }, [subCategories]);

    const subCategoryWithSize = useMemo(
        () => (selectedSubCategoryId && selectedSizeValue ? `${selectedSubCategoryId}|${selectedSizeValue}` : ''),
        [selectedSubCategoryId, selectedSizeValue],
    );

    const sizeOptions = useMemo(
        () => [
            { value: '', label: soldSizesLoading ? 'Loading sizes...' : 'Select Sold Size' },
            ...soldSizes.map((size) => ({ value: String(size), label: String(size) })),
        ],
        [soldSizes, soldSizesLoading],
    );

    useEffect(() => {
        if (!selectedCustomerName) {
            setSubCategories([]);
            return;
        }
        if (fromDate && toDate && fromDate > toDate) return;

        const fetchSubCategories = async () => {
            try {
                setSubCategoriesLoading(true);
                const { data } = await api.get('/stock/sale-record/sub-categories', {
                    params: {
                        customerName: selectedCustomerName,
                        cashCustomer: isCashSale && selectedCashCustomer ? selectedCashCustomer : undefined,
                        from: fromDate || undefined,
                        to: toDate || undefined,
                    },
                });
                setSubCategories((data.subCategories ?? []) as SubCategoryOption[]);
            } catch {
                toast.error('Failed to load sub-categories for selected customer');
                setSubCategories([]);
            } finally {
                setSubCategoriesLoading(false);
            }
        };

        void fetchSubCategories();
    }, [selectedCustomerName, isCashSale, selectedCashCustomer, fromDate, toDate]);

    useEffect(() => {
        if (!selectedCustomerName || !selectedSubCategoryId) {
            setSoldSizes([]);
            return;
        }
        if (fromDate && toDate && fromDate > toDate) return;

        const fetchSoldSizes = async () => {
            try {
                setSoldSizesLoading(true);
                const { data } = await api.get('/stock/sale-record/sold-sizes', {
                    params: {
                        customerName: selectedCustomerName,
                        cashCustomer: isCashSale && selectedCashCustomer ? selectedCashCustomer : undefined,
                        subCategoryId: selectedSubCategoryId,
                        from: fromDate || undefined,
                        to: toDate || undefined,
                    },
                });
                setSoldSizes((data.sizes ?? []) as number[]);
            } catch {
                toast.error('Failed to load sold sizes for selected sub-category');
                setSoldSizes([]);
            } finally {
                setSoldSizesLoading(false);
            }
        };

        void fetchSoldSizes();
    }, [selectedCustomerName, isCashSale, selectedCashCustomer, selectedSubCategoryId, fromDate, toDate]);

    useEffect(() => {
        setSummary(null);
        setDetailRows([]);
        setDetailPage(1);
        setDetailTotal(0);
        setDetailTotalPages(1);

        if (fromDate && toDate && fromDate > toDate) return;

        const fetchSummary = async () => {
            try {
                setSummaryLoading(true);
                const { data } = await api.get('/stock/sale-record/summary', {
                    params: {
                        customerName: selectedCustomerName || undefined,
                        cashCustomer: isCashSale && selectedCashCustomer ? selectedCashCustomer : undefined,
                        subCategoryId: selectedSubCategoryId || undefined,
                        sizeValue: selectedSizeValue || undefined,
                        from: fromDate || undefined,
                        to: toDate || undefined,
                    },
                });
                setSummary(data as SaleRecordSummary);
            } catch {
                toast.error('Failed to load sale record summary');
                setSummary(null);
            } finally {
                setSummaryLoading(false);
            }
        };

        void fetchSummary();
    }, [selectedCustomerName, isCashSale, selectedCashCustomer, selectedSubCategoryId, selectedSizeValue, fromDate, toDate]);

    useEffect(() => {
        setDetailRows([]);

        if (fromDate && toDate && fromDate > toDate) return;

        const fetchDetails = async () => {
            try {
                setDetailsLoading(true);
                const { data } = await api.get('/stock/sale-record/details', {
                    params: {
                        customerName: selectedCustomerName || undefined,
                        cashCustomer: isCashSale && selectedCashCustomer ? selectedCashCustomer : undefined,
                        subCategoryId: selectedSubCategoryId || undefined,
                        sizeValue: selectedSizeValue || undefined,
                        from: fromDate || undefined,
                        to: toDate || undefined,
                        search: debouncedDetailSearch.trim() || undefined,
                        page: detailPage,
                        limit: detailLimit,
                    },
                });
                setDetailRows((data.rows ?? []) as SaleRecordDetailRow[]);
                setDetailTotal(Number(data.total ?? 0));
                setDetailTotalPages(Number(data.totalPages ?? 1));
            } catch (err: any) {
                toast.error(err?.response?.data?.error || 'Failed to load sale record details');
                setDetailRows([]);
                setDetailTotal(0);
                setDetailTotalPages(1);
            } finally {
                setDetailsLoading(false);
            }
        };

        void fetchDetails();
    }, [selectedCustomerName, isCashSale, selectedCashCustomer, selectedSubCategoryId, selectedSizeValue, fromDate, toDate, debouncedDetailSearch, detailPage, detailLimit]);

    const customerOptions = useMemo(
        () => [
            { value: '', label: customersLoading ? 'Loading customers...' : 'Select Customer' },
            ...customers.map((customer) => ({
                value: customer.name,
                label: customer.customerNumber != null ? `${customer.name} (#${customer.customerNumber})` : customer.name,
            })),
        ],
        [customers, customersLoading],
    );

    const detailPageSizeOptions = [
        { value: '20', label: '20 / page' },
        { value: '50', label: '50 / page' },
        { value: '100', label: '100 / page' },
    ];

    useEffect(() => {
        const saved = window.localStorage.getItem('saleRecord.detailPageSize');
        if (saved === '20' || saved === '50' || saved === '100') {
            setDetailPageSize(saved);
        }
    }, []);

    useEffect(() => {
        setDetailPage(1);
    }, [detailPageSize]);

    useEffect(() => {
        window.localStorage.setItem('saleRecord.detailPageSize', detailPageSize);
    }, [detailPageSize]);

    useEffect(() => {
        const delay = detailSearch.trim() ? 600 : 0;
        const timer = window.setTimeout(() => setDebouncedDetailSearch(detailSearch), delay);
        return () => window.clearTimeout(timer);
    }, [detailSearch]);

    useEffect(() => {
        setDetailPage(1);
    }, [debouncedDetailSearch]);

    const handlePdfDownload = async () => {
        if (!selectedCustomerName || !subCategoryWithSize) {
            toast.error('Select customer, sub category, and size first');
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

        try {
            setPdfLoading(true);
            const { data } = await api.get('/stock/sale-record/pdf', {
                params: {
                    subCategoryWithSize,
                    customerName: selectedCustomerName,
                    cashCustomer: isCashSale && selectedCashCustomer ? selectedCashCustomer : undefined,
                    from: fromDate || undefined,
                    to: toDate || undefined,
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            const safeCustomer = selectedCustomerName.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            link.href = url;
            link.download = `sale-record-${safeCustomer}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate sale record PDF');
        } finally {
            setPdfLoading(false);
        }
    };

    const showPageLoader = subCategoriesLoading || customersLoading || cashCustomersLoading || summaryLoading || (detailsLoading && detailRows.length === 0);

    return (
        <>
            <PageLoader loading={showPageLoader} />
            <PageHeader
                title="Sale Record"
                subtitle="Customer-wise stock out, returns, and totals by sub-category size and date range"
            />

            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left" style={{ width: '100%' }}>
                        <CustomDropdown
                            className="form-select"
                            value={selectedCustomerName}
                            options={customerOptions}
                            searchable
                            searchPlaceholder="Search customers..."
                            onChange={(value) => handleCustomerChange(value)}
                            style={{ width: 280 }}
                            disabled={Boolean(fromDate && toDate && fromDate > toDate)}
                        />

                        {isCashSale && (
                            <CustomDropdown
                                className="form-select"
                                value={selectedCashCustomer}
                                options={cashCustomerOptions}
                                searchable
                                searchPlaceholder="Search cash customer..."
                                onChange={(value) => handleCashCustomerChange(value)}
                                style={{ width: 260 }}
                                disabled={cashCustomersLoading}
                            />
                        )}

                        <CustomDropdown
                            className="form-select"
                            value={selectedSubCategoryId}
                            options={subCategoryOptions}
                            searchable
                            searchPlaceholder="Search sub-categories..."
                            onChange={(value) => handleSubCategoryChange(value)}
                            style={{ width: 220 }}
                            disabled={!selectedCustomerName || subCategoriesLoading}
                        />

                        <CustomDropdown
                            className="form-select"
                            value={selectedSizeValue}
                            options={sizeOptions}
                            searchable
                            searchPlaceholder="Search sizes..."
                            onChange={(value) => handleSizeChange(value)}
                            style={{ width: 180 }}
                            disabled={!selectedSubCategoryId || soldSizesLoading}
                        />

                        <div className="date-range">
                            <input
                                ref={fromDateRef}
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    toDateRef.current?.focus();
                                }}
                            />
                            <span className="date-range-separator">to</span>
                            <input
                                ref={toDateRef}
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        toDateRef.current?.blur();
                                    }
                                }}
                            />
                        </div>

                    </div>
                </div>

                {fromDate && toDate && fromDate > toDate && (
                    <div className="card" style={{ marginBottom: 12, padding: 12, color: 'var(--color-danger)' }}>
                        From date cannot be after To date.
                    </div>
                )}

                {summary && (
                    <>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => void handlePdfDownload()} disabled={pdfLoading}>
                                <HiOutlinePrinter /> {pdfLoading ? 'Generating...' : 'Download PDF'}
                            </button>
                        </div>

                        <div className="card" style={{ marginBottom: 12 }}>
                            <div className="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Stock Out Qty (Sale)</th>
                                            <th>Sales Return Qty (Stock In)</th>
                                            <th>Total Sale Qty</th>
                                            <th>Total Sale Amount</th>
                                            <th>Sales Return Amount</th>
                                            <th>Net Sale Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td style={{ color: 'var(--color-danger)', fontWeight: 700 }}>{summary.stockOutQty.toLocaleString('en-PK')}</td>
                                            <td style={{ color: 'var(--color-success)', fontWeight: 700 }}>{summary.salesReturnQty.toLocaleString('en-PK')}</td>
                                            <td style={{ fontWeight: 700 }}>{summary.totalSaleQty.toLocaleString('en-PK')}</td>
                                            <td style={{ fontWeight: 700 }}>Rs. {summary.totalSaleAmount.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td style={{ fontWeight: 700 }}>Rs. {summary.returnAmount.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                            <td style={{ fontWeight: 700 }}>Rs. {summary.netSaleAmount.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="card" style={{ padding: 12 }}>
                            <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                                Customer: <strong style={{ color: 'var(--color-text-primary)' }}>{summary.customerName}</strong>
                                {' · '}
                                Sub Category + Size: <strong style={{ color: 'var(--color-text-primary)' }}>
                                    {summary.subCategoryPrefix ? summary.subCategoryPrefix : 'All'}
                                    {summary.sizeValue != null ? ` ${summary.sizeValue}` : ''}
                                </strong>
                                {' · '}
                                Period: <strong style={{ color: 'var(--color-text-primary)' }}>{fromDate || 'Start'} to {toDate || 'Today'}</strong>
                            </div>
                        </div>

                        <div className="card" style={{ marginTop: 12 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 12px', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                <div className="search-input" style={{ width: 260, maxWidth: '100%' }}>
                                    <span className="search-input-icon"><HiMagnifyingGlass /></span>
                                    <input
                                        className="form-input"
                                        type="text"
                                        placeholder="Search product, reference, customer..."
                                        value={detailSearch}
                                        onChange={(e) => {
                                            setDetailSearch(e.target.value);
                                            setDetailPage(1);
                                        }}
                                    />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Rows:</span>
                                    <CustomDropdown
                                        className="form-select"
                                        value={detailPageSize}
                                        options={detailPageSizeOptions}
                                        searchable
                                        searchPlaceholder="Search page sizes..."
                                        onChange={(value) => setDetailPageSize(value)}
                                        style={{ width: 120 }}
                                        disabled={detailsLoading}
                                    />
                                </div>
                            </div>
                            <div className="table-container">
                                {detailRows.length === 0 ? (
                                    <div className="empty-state" style={{ padding: 20 }}>
                                        <div className="empty-state-title">No detail records found</div>
                                        <div className="empty-state-desc">No sale/return rows match the selected filters.</div>
                                    </div>
                                ) : (
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Product</th>
                                                <th>Type</th>
                                                <th>Quantity</th>
                                                <th>Reference</th>
                                                <th>Date</th>
                                                <th>Customer</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {detailRows.map((row) => (
                                                <tr key={row.id}>
                                                    <td style={{ fontWeight: 600 }}>{row.product}</td>
                                                    <td>
                                                        {row.type === 'IN' ? (
                                                            <span className="badge badge-high"><span className="badge-dot" /> IN</span>
                                                        ) : (
                                                            <span className="badge badge-low"><span className="badge-dot" /> OUT</span>
                                                        )}
                                                    </td>
                                                    <td style={{ color: row.type === 'IN' ? 'var(--color-success)' : 'var(--color-danger)', fontWeight: 700 }}>
                                                        {row.type === 'IN' ? '+' : '-'}{row.quantity.toLocaleString('en-PK')}
                                                    </td>
                                                    <td style={{ color: 'var(--color-text-secondary)' }}>{row.reference}</td>
                                                    <td>{new Date(row.date).toLocaleDateString('en-PK')}</td>
                                                    <td style={{ fontWeight: 600 }}>{row.customerName}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                            {detailTotalPages > 1 && (
                                <div className="pagination">
                                    <button
                                        className="pagination-btn"
                                        disabled={detailPage <= 1 || detailsLoading}
                                        onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
                                    >
                                        Previous
                                    </button>
                                    <span className="pagination-info">
                                        Page {detailPage} of {detailTotalPages} ({detailTotal} records)
                                    </span>
                                    <button
                                        className="pagination-btn"
                                        disabled={detailPage >= detailTotalPages || detailsLoading}
                                        onClick={() => setDetailPage((p) => Math.min(detailTotalPages, p + 1))}
                                    >
                                        Next
                                    </button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
