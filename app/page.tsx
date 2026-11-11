'use client';

import { useEffect, useRef, useState } from 'react';
import {
    HiOutlineCube,
    HiOutlineArchiveBox,
    HiOutlineShoppingCart,
    HiOutlineCurrencyDollar,
    HiOutlineArrowTrendingUp,
    HiOutlineArrowTrendingDown,
    HiOutlineExclamationTriangle,
    HiOutlinePrinter,
    HiMagnifyingGlass,
} from 'react-icons/hi2';
import api from '@/lib/api';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

type CategoryRow = { id: string; name: string };
type SubCategoryRow = { id: string; prefix: string; _count?: { products: number } };
type ProductRow = {
    id: string;
    name: string;
    currentStock: number;
    lowThreshold: number;
    mediumThreshold: number;
    highThreshold: number;
    stockStatus: 'HIGH' | 'MEDIUM' | 'LOW';
    category?: { name: string };
    subCategory?: { prefix: string } | null;
    price?: string | number;
};

export default function DashboardPage() {
    const [stats, setStats] = useState({
        totalProducts: 0,
        totalCategories: 0,
        lowStockCount: 0,
        mediumStockCount: 0,
        highStockCount: 0,
        recentSales: [] as any[],
        todayRevenue: 0,
        totalReceivableAmount: 0,
    });
    const [loading, setLoading] = useState(true);
    const [categories, setCategories] = useState<CategoryRow[]>([]);
    const [thresholdLevel, setThresholdLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');
    const [thresholdProducts, setThresholdProducts] = useState<ProductRow[]>([]);
    const [thresholdLoading, setThresholdLoading] = useState(false);
    const [selectedCategoryId, setSelectedCategoryId] = useState('');
    const [thresholdPrintLoading, setThresholdPrintLoading] = useState(false);
    const [selectedSubCategory, setSelectedSubCategory] = useState('');
    const [subCategoryOptions, setSubCategoryOptions] = useState<string[]>([]);
    const [thresholdSearch, setThresholdSearch] = useState('');
    const [debouncedThresholdSearch, setDebouncedThresholdSearch] = useState('');
    const [thresholdFromDate, setThresholdFromDate] = useState('');
    const [thresholdToDate, setThresholdToDate] = useState('');
    const [thresholdPdfLoading, setThresholdPdfLoading] = useState(false);
    const [thresholdPage, setThresholdPage] = useState(1);
    const [thresholdPageSize, setThresholdPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('dashboard.thresholdPageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });
    const thresholdFromRef = useRef<HTMLInputElement>(null);
    const thresholdToRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const today = new Date().toISOString().split('T')[0];
            const [productsRes, categoriesRes, salesRes, closingBalanceRes] = await Promise.all([
                api.get('/products', { params: { limit: 1 } }),
                api.get('/categories'),
                api.get('/sales', { params: { from: today, to: today, limit: 5 } }),
                api.get('/ledger/closing-balance'),
            ]);

            // Count stock status
            const allProductsRes = await api.get('/reports/products/all');
            const allProducts = allProductsRes.data.products ?? [];
            const lowStock = allProducts.filter((p: any) => p.stockStatus === 'LOW');
            const mediumStock = allProducts.filter((p: any) => p.stockStatus === 'MEDIUM');
            const highStock = allProducts.filter((p: any) => p.stockStatus === 'HIGH');

            const todayRev = salesRes.data.sales.reduce(
                (acc: number, s: any) => acc + Number(s.totalAmount),
                0
            );

            const closingBalance = Number(closingBalanceRes.data?.closingBalance ?? 0);
            const totalReceivableAmount = closingBalance > 0 ? closingBalance : 0;

            setStats({
                totalProducts: productsRes.data.total,
                totalCategories: categoriesRes.data.length,
                lowStockCount: lowStock.length,
                mediumStockCount: mediumStock.length,
                highStockCount: highStock.length,
                recentSales: salesRes.data.sales,
                todayRevenue: todayRev,
                totalReceivableAmount,
            });

            setCategories(categoriesRes.data ?? []);
        } catch {
            // Backend may not be connected yet
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!selectedCategoryId) {
            setSubCategoryOptions([]);
            setSelectedSubCategory('');
            return;
        }

        const loadSubCategories = async () => {
            try {
                const { data } = await api.get('/sub-categories', { params: { categoryId: selectedCategoryId } });
                const prefixes = ((data as SubCategoryRow[]) ?? [])
                    .filter((sub) => (sub._count?.products ?? 0) > 0)
                    .map((sub) => sub.prefix)
                    .filter(Boolean)
                    .sort((a, b) => a.localeCompare(b));
                setSubCategoryOptions(prefixes);
                setSelectedSubCategory((prev) => (prev && prefixes.includes(prev) ? prev : (prefixes[0] ?? '')));
            } catch {
                setSubCategoryOptions([]);
                setSelectedSubCategory('');
            }
        };

        loadSubCategories();
    }, [selectedCategoryId]);

    useEffect(() => {
        window.localStorage.setItem('dashboard.thresholdPageSize', String(thresholdPageSize));
    }, [thresholdPageSize]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedThresholdSearch(thresholdSearch);
        }, 600);

        return () => window.clearTimeout(timer);
    }, [thresholdSearch]);

    useEffect(() => {
        setThresholdPage(1);
    }, [thresholdLevel, debouncedThresholdSearch, selectedCategoryId, selectedSubCategory, thresholdFromDate, thresholdToDate, thresholdPageSize]);

    useEffect(() => {
        const loadThresholdProducts = async () => {
            setThresholdLoading(true);
            try {
                const params: Record<string, string> = { level: thresholdLevel };
                if (debouncedThresholdSearch.trim()) params.search = debouncedThresholdSearch.trim();
                if (selectedCategoryId) params.categoryId = selectedCategoryId;
                if (selectedSubCategory) params.subCategoryPrefix = selectedSubCategory;
                if (thresholdFromDate) params.from = thresholdFromDate;
                if (thresholdToDate) params.to = thresholdToDate;

                const { data } = await api.get('/reports/products/by-threshold', { params });
                setThresholdProducts(data.products ?? []);
            } catch {
                setThresholdProducts([]);
            } finally {
                setThresholdLoading(false);
            }
        };

        void loadThresholdProducts();
    }, [thresholdLevel, debouncedThresholdSearch, selectedCategoryId, selectedSubCategory, thresholdFromDate, thresholdToDate]);

    const categoryOptions = [
        { value: '', label: 'Select category' },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
    ];

    const selectedCategoryName = categories.find((c) => c.id === selectedCategoryId)?.name ?? '';
    const thresholdTotalPages = Math.max(1, Math.ceil(thresholdProducts.length / thresholdPageSize));
    const thresholdVisibleProducts = thresholdProducts.slice(
        (thresholdPage - 1) * thresholdPageSize,
        thresholdPage * thresholdPageSize,
    );

    const handleDashboardPdf = async () => {
        if (!selectedCategoryName || !selectedSubCategory) return;
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setThresholdPdfLoading(true);
            const { data } = await api.get('/products/pdf/export', {
                params: {
                    theme,
                    printMode,
                    title: `${thresholdLevel} Threshold Products`,
                    subtitle: `${selectedCategoryName} • ${selectedSubCategory}`,
                    thresholdLevel,
                    search: thresholdSearch || undefined,
                    categoryId: selectedCategoryId || undefined,
                    subCategoryPrefix: selectedSubCategory || undefined,
                    from: thresholdFromDate || undefined,
                    to: thresholdToDate || undefined,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `threshold-${thresholdLevel.toLowerCase()}-${selectedCategoryName.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-${selectedSubCategory.toLowerCase()}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            // ignore
        } finally {
            setThresholdPdfLoading(false);
        }
    };

    const handleDashboardPrint = async () => {
        if (!selectedCategoryName || !selectedSubCategory) return;
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setThresholdPrintLoading(true);
            const { data } = await api.get('/products/pdf/export', {
                params: {
                    theme,
                    printMode,
                    title: `${thresholdLevel} Threshold Products`,
                    subtitle: `${selectedCategoryName} • ${selectedSubCategory}`,
                    thresholdLevel,
                    search: thresholdSearch || undefined,
                    categoryId: selectedCategoryId || undefined,
                    subCategoryPrefix: selectedSubCategory || undefined,
                    from: thresholdFromDate || undefined,
                    to: thresholdToDate || undefined,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            // ignore
        } finally {
            setThresholdPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Dashboard" subtitle="Overview of your inventory and sales performance" />
            <div className="page-content">
                {/* Stat Cards */}
                <div className="stat-grid dashboard-stat-grid">
                    <div className="stat-card animate-in">
                        <div className="stat-icon primary">
                            <HiOutlineCube />
                        </div>
                        <div className="stat-info">
                            <h3>Total Products</h3>
                            <div className="stat-value">{loading ? '—' : stats.totalProducts}</div>
                        </div>
                    </div>

                    <div className="stat-card animate-in" style={{ animationDelay: '50ms' }}>
                        <div className="stat-icon success">
                            <HiOutlineCurrencyDollar />
                        </div>
                        <div className="stat-info">
                            <h3>Today&apos;s Revenue</h3>
                            <div className="stat-value">
                                Rs. {loading ? '—' : stats.todayRevenue.toFixed(2)}
                            </div>
                        </div>
                    </div>

                    <div className="stat-card animate-in" style={{ animationDelay: '100ms' }}>
                        <div className="stat-icon warning">
                            <HiOutlineArchiveBox />
                        </div>
                        <div className="stat-info">
                            <h3>Categories</h3>
                            <div className="stat-value">{loading ? '—' : stats.totalCategories}</div>
                        </div>
                    </div>

                    <div className="stat-card animate-in" style={{ animationDelay: '150ms' }}>
                        <div className="stat-icon danger">
                            <HiOutlineExclamationTriangle />
                        </div>
                        <div className="stat-info">
                            <h3>Low Stock Items</h3>
                            <div className="stat-value">{loading ? '—' : stats.lowStockCount}</div>
                        </div>
                    </div>

                    <div className="stat-card animate-in" style={{ animationDelay: '200ms' }}>
                        <div className="stat-icon warning">
                            <HiOutlineArrowTrendingDown />
                        </div>
                        <div className="stat-info">
                            <h3>Medium Stock Items</h3>
                            <div className="stat-value">{loading ? '—' : stats.mediumStockCount}</div>
                        </div>
                    </div>

                    <div className="stat-card animate-in" style={{ animationDelay: '250ms' }}>
                        <div className="stat-icon success">
                            <HiOutlineArrowTrendingUp />
                        </div>
                        <div className="stat-info">
                            <h3>High Stock Items</h3>
                            <div className="stat-value">{loading ? '—' : stats.highStockCount}</div>
                        </div>
                    </div>

                    <div className="stat-card animate-in" style={{ animationDelay: '300ms' }}>
                        <div className="stat-icon warning">
                            <HiOutlineCurrencyDollar />
                        </div>
                        <div className="stat-info">
                            <h3>Total Receivable</h3>
                            <div className="stat-value">
                                Rs. {loading ? '—' : stats.totalReceivableAmount.toFixed(2)}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="card animate-in" style={{ marginTop: 16 }}>
                    <div className="card-header">
                        <div>
                            <h2 className="card-title">Stock Threshold Explorer</h2>
                            <p className="card-subtitle">Filter by category → sub-category and download PDF</p>
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
                        <div className="search-input" style={{ width: 280 }}>
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search products in selected threshold..."
                                value={thresholdSearch}
                                onChange={(e) => setThresholdSearch(e.target.value)}
                            />
                        </div>

                        <CustomDropdown
                            className="form-select"
                            value={thresholdLevel}
                            options={[
                                { value: 'LOW', label: 'Low threshold' },
                                { value: 'MEDIUM', label: 'Medium threshold' },
                                { value: 'HIGH', label: 'High threshold' },
                            ]}
                            onChange={(value) => {
                                setThresholdLevel(value as 'LOW' | 'MEDIUM' | 'HIGH');
                                setSelectedCategoryId('');
                                setSelectedSubCategory('');
                                setThresholdSearch('');
                            }}
                            style={{ width: 200 }}
                        />

                        <CustomDropdown
                            className="form-select"
                            value={selectedCategoryId}
                            options={categoryOptions}
                            searchable
                            searchPlaceholder="Search category..."
                            onChange={(value) => {
                                setSelectedCategoryId(value);
                                setSelectedSubCategory('');
                            }}
                            style={{ width: 220 }}
                        />

                        <CustomDropdown
                            className="form-select"
                            value={selectedSubCategory}
                            options={[
                                { value: '', label: 'Select sub-category' },
                                ...subCategoryOptions.map((prefix) => ({ value: prefix, label: prefix })),
                            ]}
                            searchable
                            searchPlaceholder="Search sub-category..."
                            onChange={setSelectedSubCategory}
                            disabled={!selectedCategoryId || subCategoryOptions.length === 0}
                            style={{ width: 220 }}
                        />

                        <input
                            ref={thresholdFromRef}
                            type="date"
                            className="form-input"
                            style={{ width: 155 }}
                            value={thresholdFromDate}
                            onChange={(e) => setThresholdFromDate(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                thresholdToRef.current?.focus();
                            }}
                            title="From date"
                        />

                        <input
                            ref={thresholdToRef}
                            type="date"
                            className="form-input"
                            style={{ width: 155 }}
                            value={thresholdToDate}
                            onChange={(e) => setThresholdToDate(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    thresholdToRef.current?.blur();
                                }
                            }}
                            title="To date"
                        />

                        {(thresholdFromDate || thresholdToDate) && (
                            <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                    setThresholdFromDate('');
                                    setThresholdToDate('');
                                }}
                            >
                                ✕ Dates
                            </button>
                        )}
                    </div>

                    {selectedCategoryName && subCategoryOptions.length === 0 && (
                        <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                            No sub-categories for this selection.
                        </div>
                    )}

                    {selectedSubCategory && (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                                    Showing {thresholdVisibleProducts.length} of {thresholdProducts.length} items for {selectedCategoryName} • {selectedSubCategory}
                                </div>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button className="btn btn-secondary btn-sm" onClick={() => void handleDashboardPdf()} disabled={thresholdPdfLoading}>
                                        <HiOutlinePrinter /> {thresholdPdfLoading ? 'Generating...' : 'Download PDF'}
                                    </button>
                                    <button className="btn btn-secondary btn-sm" onClick={() => void handleDashboardPrint()} disabled={thresholdPrintLoading}>
                                        <HiOutlinePrinter /> {thresholdPrintLoading ? 'Opening...' : 'Print'}
                                    </button>
                                </div>
                            </div>

                            <div className="table-container">
                                {thresholdLoading ? (
                                    <div className="loading-spinner" />
                                ) : thresholdProducts.length === 0 ? (
                                    <div className="empty-state">
                                        <h3>No matching products</h3>
                                        <p>Try a different search, threshold, or sub-category.</p>
                                    </div>
                                ) : (
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Product</th>
                                                <th style={{ textAlign: 'right' }}>Stock</th>
                                                <th style={{ textAlign: 'right' }}>Low</th>
                                                <th style={{ textAlign: 'right' }}>Medium</th>
                                                <th style={{ textAlign: 'right' }}>High</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {thresholdVisibleProducts.map((p) => (
                                                <tr key={p.id}>
                                                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                                                    <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{p.currentStock}</td>
                                                    <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{p.lowThreshold}</td>
                                                    <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{p.mediumThreshold}</td>
                                                    <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{p.highThreshold}</td>
                                                    <td>{p.stockStatus}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                            <div className="pagination" style={{ marginTop: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span className="pagination-info">Rows per page</span>
                                    <select
                                        className="form-input"
                                        value={thresholdPageSize}
                                        onChange={(e) => {
                                            setThresholdPageSize(Number(e.target.value));
                                            setThresholdPage(1);
                                        }}
                                        style={{ width: 90, padding: '6px 8px' }}
                                    >
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </select>
                                </div>
                                <button className="pagination-btn" disabled={thresholdPage <= 1} onClick={() => setThresholdPage((p) => p - 1)}>
                                    Previous
                                </button>
                                <span className="pagination-info">Page {thresholdPage} of {thresholdTotalPages} ({thresholdProducts.length} records)</span>
                                <button className="pagination-btn" disabled={thresholdPage >= thresholdTotalPages} onClick={() => setThresholdPage((p) => p + 1)}>
                                    Next
                                </button>
                            </div>
                        </>
                    )}
                </div>

                {/* Recent Sales */}
                {/* <div className="card animate-in" style={{ animationDelay: '200ms', marginTop: 16 }}>
                    <div className="card-header">
                        <div>
                            <h2 className="card-title">Recent Sales</h2>
                            <p className="card-subtitle">Latest transactions today</p>
                        </div>
                    </div>
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : stats.recentSales.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <HiOutlineShoppingCart />
                                </div>
                                <h3>No sales today</h3>
                                <p>Sales will appear here once transactions are made.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Customer</th>
                                        <th>Items</th>
                                        <th>Total Amount</th>
                                        <th>Time</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {stats.recentSales.map((sale: any) => (
                                        <tr key={sale.id}>
                                            <td>{sale.customerName}</td>
                                            <td>{sale.items?.length || 0} items</td>
                                            <td style={{ fontWeight: 600, color: 'var(--color-success)' }}>
                                                Rs. {Number(sale.totalAmount).toFixed(2)}
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                {new Date(sale.createdAt).toLocaleTimeString()}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div> */}
            </div>
        </>
    );
}
