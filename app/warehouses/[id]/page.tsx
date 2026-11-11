'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    HiArrowLeft,
    HiMagnifyingGlass,
    HiOutlineArrowsRightLeft,
    HiOutlinePrinter,
    HiOutlineArchiveBox,
    HiOutlineBuildingOffice2,
    HiOutlineCube,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import StockTransferModal from '@/components/warehouses/StockTransferModal';
import { useWarehouseStore, WarehouseStockDetail, WarehouseProduct } from '@/stores/warehouseStore';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

export default function WarehouseDetailPage() {
    const params = useParams();
    const router = useRouter();
    const rawId = params?.id as string;
    const warehouseId = rawId ? decodeURIComponent(rawId) : '';

    const { fetchWarehouseStock } = useWarehouseStore();

    const [detail, setDetail] = useState<WarehouseStockDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('warehouseDetail.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });

    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);

    // Transfer Modal state
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferProductId, setTransferProductId] = useState<string>('');

    const loadStock = useCallback(async () => {
        if (!warehouseId) return;
        try {
            setLoading(true);
            const data = await fetchWarehouseStock(warehouseId, {
                page: currentPage,
                limit: pageSize,
                search: debouncedSearch,
            });
            setDetail(data);
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || 'Failed to load warehouse stock');
        } finally {
            setLoading(false);
        }
    }, [warehouseId, currentPage, pageSize, debouncedSearch, fetchWarehouseStock]);

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search), search.trim() ? 500 : 0);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        window.localStorage.setItem('warehouseDetail.pageSize', String(pageSize));
    }, [pageSize]);

    useEffect(() => {
        void loadStock();
    }, [loadStock]);

    const handlePdfDownload = async () => {
        if (!warehouseId) return;
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPdfLoading(true);
            const { data } = await api.get(`/warehouses/${encodeURIComponent(warehouseId)}/pdf`, {
                params: { theme, printMode },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `warehouse-${detail?.warehouse.name || 'stock'}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate warehouse PDF');
        } finally {
            setPdfLoading(false);
        }
    };

    const handlePdfPrint = async () => {
        if (!warehouseId) return;
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPrintLoading(true);
            const { data } = await api.get(`/warehouses/${encodeURIComponent(warehouseId)}/pdf`, {
                params: { theme, printMode },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open warehouse PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    const openTransferForProduct = (prodId?: string) => {
        setTransferProductId(prodId || '');
        setShowTransferModal(true);
    };

    const warehouseName = detail?.warehouse.name || warehouseId || 'Warehouse Details';

    return (
        <>
            <PageLoader loading={loading && !detail} />
            <PageHeader
                title={`${warehouseName} Warehouse`}
                subtitle="View product quantities stored in this warehouse and move stock between locations"
            />

            <div className="page-content">
                {/* Back button link */}
                <div style={{ marginBottom: 16 }}>
                    <Link href="/warehouses" className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <HiArrowLeft /> Back to Warehouses
                    </Link>
                </div>

                {/* Stats row */}
                <div className="stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 20 }}>
                    <div className="stat-card card">
                        <div className="stat-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6' }}>
                            <HiOutlineBuildingOffice2 size={24} />
                        </div>
                        <div>
                            <div className="stat-label">Warehouse Name</div>
                            <div className="stat-value" style={{ fontSize: 20, fontWeight: 700 }}>{warehouseName}</div>
                        </div>
                    </div>

                    <div className="stat-card card">
                        <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                            <HiOutlineCube size={24} />
                        </div>
                        <div>
                            <div className="stat-label">Stock Quantity in Warehouse</div>
                            <div className="stat-value" style={{ color: '#10b981' }}>
                                {detail?.totalWarehouseStock?.toLocaleString('en-PK') ?? 0} <span style={{ fontSize: 13, fontWeight: 400 }}>units</span>
                            </div>
                        </div>
                    </div>

                    <div className="stat-card card">
                        <div className="stat-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b' }}>
                            <HiOutlineArchiveBox size={24} />
                        </div>
                        <div>
                            <div className="stat-label">Unique Products Stored</div>
                            <div className="stat-value">{detail?.totalWarehouseProducts ?? 0}</div>
                        </div>
                    </div>
                </div>

                {/* Toolbar */}
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder={`Search products in ${warehouseName}...`}
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button className="btn btn-secondary" onClick={() => void handlePdfDownload()} disabled={pdfLoading}>
                            <HiOutlinePrinter /> {pdfLoading ? 'Generating...' : 'Download PDF'}
                        </button>
                        <button className="btn btn-secondary" onClick={() => void handlePdfPrint()} disabled={printLoading}>
                            <HiOutlinePrinter /> {printLoading ? 'Opening...' : 'Print'}
                        </button>
                        <button className="btn btn-primary" onClick={() => openTransferForProduct()}>
                            <HiOutlineArrowsRightLeft /> Transfer Stock
                        </button>
                    </div>
                </div>

                {/* Products Table */}
                <div className="card animate-in">
                    <div className="table-container">
                        {loading && !detail ? (
                            <div className="loading-spinner" />
                        ) : !detail?.products || detail.products.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineArchiveBox /></div>
                                <h3>No stock found in {warehouseName}</h3>
                                <p>{search ? 'No products match your search query.' : 'This warehouse currently has 0 stock items.'}</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Product Name</th>
                                        <th>Category</th>
                                        <th>Sub-Category</th>
                                        <th style={{ textAlign: 'right' }}>Price (Rs.)</th>
                                        <th style={{ textAlign: 'right' }}>Warehouse Stock</th>
                                        <th style={{ width: 130, textAlign: 'center' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {detail.products.map((p: WarehouseProduct) => (
                                        <tr key={p.id}>
                                            <td style={{ fontWeight: 600 }}>
                                                <Link
                                                    href={`/products/${p.id}`}
                                                    style={{ color: 'var(--primary)', textDecoration: 'none' }}
                                                >
                                                    {p.name}
                                                </Link>
                                            </td>
                                            <td>{p.categoryName}</td>
                                            <td>{p.subCategoryPrefix}</td>
                                            <td style={{ textAlign: 'right', fontWeight: 500 }}>
                                                {p.price.toLocaleString('en-PK', { minimumFractionDigits: 2 })}
                                            </td>
                                            <td style={{ textAlign: 'right' }}>
                                                <span
                                                    className="badge"
                                                    style={{
                                                        backgroundColor: 'rgba(16, 185, 129, 0.15)',
                                                        color: '#10b981',
                                                        fontWeight: 700,
                                                        fontSize: 13,
                                                        padding: '4px 10px',
                                                        borderRadius: 6,
                                                    }}
                                                >
                                                    {p.warehouseStock} units
                                                </span>
                                            </td>
                                            <td style={{ textAlign: 'center' }}>
                                                <button
                                                    className="btn btn-secondary btn-sm"
                                                    title="Transfer stock to another warehouse"
                                                    onClick={() => openTransferForProduct(p.id)}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                                >
                                                    <HiOutlineArrowsRightLeft /> Move
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination */}
                    {detail && detail.total > 0 && (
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
                            <button
                                className="pagination-btn"
                                disabled={currentPage <= 1}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                            >
                                Previous
                            </button>
                            <span className="pagination-info">
                                Page {detail.page} of {detail.totalPages} ({detail.total} products)
                            </span>
                            <button
                                className="pagination-btn"
                                disabled={currentPage >= detail.totalPages}
                                onClick={() => setCurrentPage((p) => Math.min(detail.totalPages, p + 1))}
                            >
                                Next
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Transfer Stock Modal */}
            <StockTransferModal
                isOpen={showTransferModal}
                onClose={() => setShowTransferModal(false)}
                onSuccess={() => void loadStock()}
                initialProductId={transferProductId}
                initialFromWarehouse={warehouseName}
                lockFromWarehouse={true}
            />
        </>
    );
}
