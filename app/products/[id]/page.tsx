'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useProductStore, ProductDetail } from '@/stores/productStore';
import {
    HiArrowLeft,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineCube,
    HiOutlineArchiveBox,
    HiOutlineCurrencyDollar,
    HiOutlineChartBar,
    HiArrowUp,
    HiArrowDown,
    HiOutlineCalendar,
    HiXMark,
    HiPlus,
    HiMinus,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageLoader from '@/components/ui/PageLoader';
import PageHeader from '@/components/layout/PageHeader';
import api from '@/lib/api';
import CustomDropdown from '@/components/ui/CustomDropdown';

interface StockMovement {
    id: string;
    movementType: 'IN' | 'OUT' | 'ADJUSTMENT';
    quantity: number;
    referenceType: string | null;
    movementDate: string;
    createdAt: string;
}

const movementEditOptions = [
    { value: 'IN', label: 'IN (Stock In)' },
    { value: 'OUT', label: 'OUT (Stock Out)' },
    { value: 'ADJUSTMENT', label: 'ADJUSTMENT' },
];

export default function ProductDetailPage() {
    const router = useRouter();
    const params = useParams();
    const id = params.id as string;

    const { fetchProductById, updateProduct, deleteProduct } = useProductStore();

    const [product, setProduct] = useState<ProductDetail | null>(null);
    const [movements, setMovements] = useState<StockMovement[]>([]);
    const [loading, setLoading] = useState(true);
    const [movPage, setMovPage] = useState(1);
    const [movTotal, setMovTotal] = useState(0);
    const [movTotalPages, setMovTotalPages] = useState(1);
    const [movTotalIn, setMovTotalIn] = useState(0);
    const [movTotalOut, setMovTotalOut] = useState(0);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const dateFromRef = useRef<HTMLInputElement>(null);
    const dateToRef = useRef<HTMLInputElement>(null);

    // Stock in/out
    const today = new Date().toISOString().slice(0, 10);
    const [stockDirection, setStockDirection] = useState<'in' | 'out'>('in');
    const [stockQty, setStockQty] = useState(1);
    const [stockDate, setStockDate] = useState(today);
    const [stockSubmitting, setStockSubmitting] = useState(false);

    const handleStockSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!product || stockQty < 1) return;
        setStockSubmitting(true);
        try {
            await api.post(`/stock/${stockDirection}`, {
                productId: product.id,
                quantity: stockQty,
                movementDate: stockDate,
            });
            toast.success(`Stock ${stockDirection === 'in' ? 'added' : 'removed'} successfully!`);
            setStockQty(1);
            setStockDate(today);
            loadProduct();
            loadMovements(1, dateFrom, dateTo);
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        } finally {
            setStockSubmitting(false);
        }
    };

    // Edit movement modal
    const [showEditMovement, setShowEditMovement] = useState(false);
    const [editingMovement, setEditingMovement] = useState<StockMovement | null>(null);
    const [editMovForm, setEditMovForm] = useState({ quantity: 1, movementType: 'IN' as 'IN' | 'OUT' | 'ADJUSTMENT', movementDate: '' });
    const [editMovSubmitting, setEditMovSubmitting] = useState(false);

    const openEditMovement = (m: StockMovement) => {
        setEditingMovement(m);
        setEditMovForm({
            quantity: m.quantity,
            movementType: m.movementType,
            movementDate: m.movementDate.slice(0, 10),
        });
        setShowEditMovement(true);
    };

    const handleEditMovementSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingMovement) return;
        setEditMovSubmitting(true);
        try {
            await api.put(`/stock/movements/${editingMovement.id}`, editMovForm);
            toast.success('Movement updated!');
            setShowEditMovement(false);
            loadProduct();
            loadMovements(movPage, dateFrom, dateTo);
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        } finally {
            setEditMovSubmitting(false);
        }
    };

    // Edit modal
    const [showEditModal, setShowEditModal] = useState(false);
    const [editForm, setEditForm] = useState({
        name: '',
        price: 0,
        lowThreshold: 0,
        mediumThreshold: 0,
        highThreshold: 0,
    });

    const loadProduct = async () => {
        try {
            setLoading(true);
            const data = await fetchProductById(id);
            setProduct(data);
            setEditForm({
                name: data.name,
                price: Number(data.price),
                lowThreshold: data.lowThreshold,
                mediumThreshold: data.mediumThreshold,
                highThreshold: data.highThreshold,
            });
        } catch {
            toast.error('Failed to load product');
            router.push('/products');
        } finally {
            setLoading(false);
        }
    };

    const loadMovements = async (page = 1, from = dateFrom, to = dateTo) => {
        try {
            const params: Record<string, any> = { productId: id, page, limit: 10 };
            if (from) params.dateFrom = from;
            if (to) params.dateTo = to;
            const { data } = await api.get('/stock/movements', { params });
            setMovements(data.movements);
            setMovTotal(data.total);
            setMovTotalPages(data.totalPages);
            setMovTotalIn(data.totalIn ?? 0);
            setMovTotalOut(data.totalOut ?? 0);
            setMovPage(page);
        } catch {
            // non-critical
        }
    };

    useEffect(() => {
        if (id) {
            loadProduct();
            loadMovements(1);
        }
    }, [id]);

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!product) return;
        try {
            await updateProduct(product.id, editForm);
            toast.success('Product updated!');
            setShowEditModal(false);
            loadProduct();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleDeactivate = async () => {
        if (!product) return;
        if (!confirm('Deactivate this product? It will be hidden but not deleted.')) return;
        try {
            await deleteProduct(product.id);
            toast.success('Product deactivated');
            router.push('/products');
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const getStatusBadge = (status?: string) => {
        if (status === 'HIGH') return <span className="badge badge-high"><span className="badge-dot" /> HIGH</span>;
        if (status === 'MEDIUM') return <span className="badge badge-medium"><span className="badge-dot" /> MEDIUM</span>;
        return <span className="badge badge-low"><span className="badge-dot" /> LOW</span>;
    };

    const getMovementIcon = (type: string) => {
        if (type === 'IN') return <HiArrowUp style={{ color: '#22c55e' }} />;
        return <HiArrowDown style={{ color: '#ef4444' }} />;
    };

    const getMovementBadge = (type: string) => {
        if (type === 'IN') return <span className="badge badge-high" style={{ fontSize: 11 }}>IN</span>;
        if (type === 'ADJUSTMENT') return <span className="badge badge-medium" style={{ fontSize: 11 }}>ADJUST</span>;
        return <span className="badge badge-low" style={{ fontSize: 11 }}>OUT</span>;
    };

    const formatDate = (dt: string) =>
        new Date(dt).toLocaleString('en-PK', {
            dateStyle: 'medium',
            timeStyle: 'short',
        });

    if (!loading && !product) return null;

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader
                title={product?.name ?? 'Product Details'}
                subtitle={product ? `Category: ${product.category?.name ?? '—'}` : 'Loading...'}
            />
            <div className="page-content">
                {/* Back + actions bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
                    <button
                        className="btn btn-secondary"
                        onClick={() => router.push('/products')}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                        <HiArrowLeft /> Back to Products
                    </button>
                    {product && (
                        <div style={{ display: 'flex', gap: 10 }}>
                            <button
                                className="btn btn-secondary"
                                onClick={() => setShowEditModal(true)}
                                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                                <HiOutlinePencil /> Edit
                            </button>
                            <button
                                className="btn btn-danger"
                                onClick={handleDeactivate}
                                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                                <HiOutlineTrash /> Deactivate
                            </button>
                        </div>
                    )}
                </div>

                {product && (
                    <>
                        {/* Quick Stock Entry */}
                        <div className="card animate-in" style={{ marginBottom: 24, padding: 24 }}>
                            <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: 16 }}>Add Stock</h3>
                            <form onSubmit={handleStockSubmit}>
                                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                                    {/* Direction toggle */}
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label">Type</label>
                                        <div style={{ display: 'flex', gap: 0, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-border)' }}>
                                            <button
                                                type="button"
                                                onClick={() => setStockDirection('in')}
                                                style={{
                                                    flex: 1, padding: '8px 20px', fontSize: 13, fontWeight: 600,
                                                    display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center',
                                                    border: 'none', cursor: 'pointer',
                                                    background: stockDirection === 'in' ? '#22c55e' : 'var(--color-surface)',
                                                    color: stockDirection === 'in' ? '#fff' : 'var(--color-text-secondary)',
                                                    transition: 'background 0.15s',
                                                }}
                                            >
                                                <HiPlus /> Stock In
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setStockDirection('out')}
                                                style={{
                                                    flex: 1, padding: '8px 20px', fontSize: 13, fontWeight: 600,
                                                    display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center',
                                                    border: 'none', borderLeft: '1px solid var(--color-border)', cursor: 'pointer',
                                                    background: stockDirection === 'out' ? '#ef4444' : 'var(--color-surface)',
                                                    color: stockDirection === 'out' ? '#fff' : 'var(--color-text-secondary)',
                                                    transition: 'background 0.15s',
                                                }}
                                            >
                                                <HiMinus /> Stock Out
                                            </button>
                                        </div>
                                    </div>
                                    {/* Quantity */}
                                    <div className="form-group" style={{ margin: 0, minWidth: 120 }}>
                                        <label className="form-label">Quantity</label>
                                        <input
                                            className="form-input"
                                            type="number"
                                            min={1}
                                            value={stockQty}
                                            onChange={(e) => setStockQty(Math.max(1, +e.target.value))}
                                            required
                                        />
                                    </div>
                                    {/* Date */}
                                    <div className="form-group" style={{ margin: 0, minWidth: 160 }}>
                                        <label className="form-label">Date</label>
                                        <input
                                            className="form-input"
                                            type="date"
                                            max={today}
                                            value={stockDate}
                                            onChange={(e) => setStockDate(e.target.value)}
                                            required
                                        />
                                    </div>
                                    {/* Submit */}
                                    <button
                                        type="submit"
                                        className="btn btn-primary"
                                        disabled={stockSubmitting}
                                        style={{ alignSelf: 'flex-end' }}
                                    >
                                        {stockSubmitting ? 'Saving...' : `Confirm ${stockDirection === 'in' ? 'Stock In' : 'Stock Out'}`}
                                    </button>
                                </div>
                                {stockDate < today && (
                                    <p style={{ marginTop: 10, fontSize: 12, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 4 }}>
                                        ⚠ Backdated entry — recording for {new Date(stockDate + 'T00:00:00').toLocaleDateString('en-PK', { dateStyle: 'medium' })}
                                    </p>
                                )}
                            </form>
                        </div>

                        {/* Stock Movement History — at top */}
                        <div className="card animate-in" style={{ marginBottom: 24 }}>
                            <div style={{ padding: '20px 24px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                                <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                                    Stock Movement History
                                    <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: 'var(--color-text-secondary)' }}>
                                        ({movTotal} records)
                                    </span>
                                </h3>
                                {/* Date range filter */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <HiOutlineCalendar style={{ color: 'var(--color-text-secondary)', flexShrink: 0 }} />
                                        <input
                                            ref={dateFromRef}
                                            type="date"
                                            className="form-input"
                                            style={{ width: 150, fontSize: 13, padding: '6px 10px' }}
                                            value={dateFrom}
                                            onChange={(e) => setDateFrom(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key !== 'Enter') return;
                                                e.preventDefault();
                                                dateToRef.current?.focus();
                                            }}
                                        />
                                    </div>
                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>to</span>
                                    <input
                                        ref={dateToRef}
                                        type="date"
                                        className="form-input"
                                        style={{ width: 150, fontSize: 13, padding: '6px 10px' }}
                                        value={dateTo}
                                        onChange={(e) => setDateTo(e.target.value)}
                                    />
                                    <button
                                        className="btn btn-primary btn-sm"
                                        style={{ fontSize: 13, padding: '6px 14px' }}
                                        onClick={() => loadMovements(1, dateFrom, dateTo)}
                                    >
                                        Apply
                                    </button>
                                    {(dateFrom || dateTo) && (
                                        <button
                                            className="btn btn-secondary btn-sm"
                                            style={{ fontSize: 13, padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 4 }}
                                            onClick={() => {
                                                setDateFrom('');
                                                setDateTo('');
                                                loadMovements(1, '', '');
                                            }}
                                        >
                                            <HiXMark /> Clear
                                        </button>
                                    )}
                                </div>
                            </div>
                            {/* Totals summary chips */}
                            {(dateFrom || dateTo || movTotal > 0) && (
                                <div style={{ padding: '12px 24px 0', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 8,
                                        padding: '8px 16px', borderRadius: 8,
                                        background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.25)',
                                    }}>
                                        <HiArrowUp style={{ color: '#22c55e' }} />
                                        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Total In:</span>
                                        <span style={{ fontSize: 15, fontWeight: 700, color: '#22c55e' }}>+{movTotalIn}</span>
                                    </div>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 8,
                                        padding: '8px 16px', borderRadius: 8,
                                        background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)',
                                    }}>
                                        <HiArrowDown style={{ color: '#ef4444' }} />
                                        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Total Out:</span>
                                        <span style={{ fontSize: 15, fontWeight: 700, color: '#ef4444' }}>-{movTotalOut}</span>
                                    </div>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 8,
                                        padding: '8px 16px', borderRadius: 8,
                                        background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.25)',
                                    }}>
                                        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Net:</span>
                                        <span style={{ fontSize: 15, fontWeight: 700, color: movTotalIn - movTotalOut >= 0 ? '#22c55e' : '#ef4444' }}>
                                            {movTotalIn - movTotalOut >= 0 ? '+' : ''}{movTotalIn - movTotalOut}
                                        </span>
                                    </div>
                                </div>
                            )}
                            <div className="table-container">
                                {movements.length === 0 ? (
                                    <div className="empty-state">
                                        <div className="empty-state-icon"><HiOutlineArchiveBox /></div>
                                        <h3>No movements yet</h3>
                                        <p>Stock movements will appear here after stock-in, stock-out, or sales.</p>
                                    </div>
                                ) : (
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Type</th>
                                                <th>Quantity</th>
                                                <th>Reference</th>
                                                <th>Date</th>
                                                <th style={{ width: 60 }}></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {movements.map((m) => (
                                                <tr key={m.id}>
                                                    <td>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                            {getMovementIcon(m.movementType)}
                                                            {getMovementBadge(m.movementType)}
                                                        </div>
                                                    </td>
                                                    <td style={{ fontWeight: 600 }}>
                                                        <span style={{ color: m.movementType === 'IN' ? '#22c55e' : '#ef4444' }}>
                                                            {m.movementType === 'IN' ? '+' : '-'}{m.quantity}
                                                        </span>
                                                    </td>
                                                    <td style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
                                                        {m.referenceType ?? '—'}
                                                    </td>
                                                    <td style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
                                                        {formatDate(m.movementDate)}
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="btn btn-secondary btn-sm"
                                                            title="Edit movement"
                                                            onClick={() => openEditMovement(m)}
                                                        >
                                                            <HiOutlinePencil />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                            {movTotalPages > 1 && (
                                <div className="pagination">
                                    <button
                                        className="pagination-btn"
                                        disabled={movPage <= 1}
                                        onClick={() => loadMovements(movPage - 1, dateFrom, dateTo)}
                                    >
                                        Previous
                                    </button>
                                    <span className="pagination-info">
                                        Page {movPage} of {movTotalPages}
                                    </span>
                                    <button
                                        className="pagination-btn"
                                        disabled={movPage >= movTotalPages}
                                        onClick={() => loadMovements(movPage + 1, dateFrom, dateTo)}
                                    >
                                        Next
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Product details + threshold card */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
                            {/* Details */}
                            <div className="card animate-in" style={{ padding: 24 }}>
                                <h3 style={{ marginBottom: 18, fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                                    Product Information
                                </h3>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <tbody>
                                        {[
                                            ['Name', product.name],
                                            ['Base Name', product.baseName ?? '—'],
                                            ['Category', product.category?.name ?? '—'],
                                            ['Size', product.sizeValue ?? '—'],
                                            ['Price', `Rs. ${Number(product.price).toFixed(2)}`],
                                            ['Status', product.isActive ? 'Active' : 'Inactive'],
                                            ['Created', formatDate(product.createdAt)],
                                            ['Last Updated', formatDate(product.updatedAt)],
                                        ].map(([label, value]) => (
                                            <tr key={String(label)} style={{ borderBottom: '1px solid var(--color-border)' }}>
                                                <td style={{ padding: '10px 0', fontWeight: 600, color: 'var(--color-text-secondary)', width: '40%', fontSize: 13 }}>
                                                    {label}
                                                </td>
                                                <td style={{ padding: '10px 0', color: 'var(--color-text-primary)', fontSize: 13 }}>
                                                    {value}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Thresholds */}
                            <div className="card animate-in" style={{ padding: 24 }}>
                                <h3 style={{ marginBottom: 18, fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                                    Stock Thresholds
                                </h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                    {[
                                        { label: 'Low Threshold', value: product.lowThreshold, color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
                                        { label: 'Medium Threshold', value: product.mediumThreshold, color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
                                        { label: 'High Threshold', value: product.highThreshold, color: '#22c55e', bg: 'rgba(34,197,94,0.12)' },
                                    ].map(({ label, value, color, bg }) => (
                                        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 16px', borderRadius: 10, background: bg }}>
                                            <div style={{ width: 12, height: 12, borderRadius: '50%', background: color, flexShrink: 0 }} />
                                            <div style={{ flex: 1 }}>
                                                <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 2 }}>{label}</p>
                                                <p style={{ fontSize: 20, fontWeight: 700, color }}>{value}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <p style={{ marginTop: 16, fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                                    Stock status is calculated based on these thresholds. LOW = below {product.lowThreshold}, MEDIUM = {product.lowThreshold}–{product.mediumThreshold}, HIGH = above {product.mediumThreshold}.
                                </p>
                            </div>
                        </div>

                        {/* Summary cards — at bottom */}
                        <div className="stats-grid" style={{ marginBottom: 24 }}>
                            <div className="stat-card animate-in">
                                <div className="stat-icon" style={{ background: 'rgba(99,102,241,0.15)' }}>
                                    <HiOutlineCurrencyDollar style={{ color: '#6366f1' }} />
                                </div>
                                <div className="stat-content">
                                    <p className="stat-label">Unit Price</p>
                                    <p className="stat-value">Rs. {Number(product.price).toFixed(2)}</p>
                                </div>
                            </div>
                            <div className="stat-card animate-in">
                                <div className="stat-icon" style={{ background: 'rgba(34,197,94,0.15)' }}>
                                    <HiOutlineArchiveBox style={{ color: '#22c55e' }} />
                                </div>
                                <div className="stat-content">
                                    <p className="stat-label">Current Stock</p>
                                    <p className="stat-value">{product.currentStock}</p>
                                </div>
                            </div>
                            <div className="stat-card animate-in">
                                <div className="stat-icon" style={{ background: 'rgba(251,191,36,0.15)' }}>
                                    <HiOutlineChartBar style={{ color: '#fbbf24' }} />
                                </div>
                                <div className="stat-content">
                                    <p className="stat-label">Stock Status</p>
                                    <div style={{ marginTop: 4 }}>{getStatusBadge(product.stockStatus)}</div>
                                </div>
                            </div>
                            <div className="stat-card animate-in">
                                <div className="stat-icon" style={{ background: 'rgba(99,102,241,0.12)' }}>
                                    <HiOutlineCube style={{ color: '#818cf8' }} />
                                </div>
                                <div className="stat-content">
                                    <p className="stat-label">Size</p>
                                    <p className="stat-value">{product.sizeValue ?? '—'}</p>
                                </div>
                            </div>
                        </div>
                    </>
                )}

                {/* Edit Movement Modal */}
                {showEditMovement && editingMovement && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit Stock Movement</h2>
                                <button className="modal-close" onClick={() => setShowEditMovement(false)}>✕</button>
                            </div>
                            <form onSubmit={handleEditMovementSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Type</label>
                                    <CustomDropdown
                                        className="form-select"
                                        value={editMovForm.movementType}
                                        options={movementEditOptions}
                                        onChange={(nextValue) => setEditMovForm({ ...editMovForm, movementType: nextValue as 'IN' | 'OUT' | 'ADJUSTMENT' })}
                                        required
                                        name="movementType"
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Quantity</label>
                                    <input
                                        className="form-input"
                                        type="number"
                                        min={1}
                                        value={editMovForm.quantity}
                                        onChange={(e) => setEditMovForm({ ...editMovForm, quantity: Math.max(1, +e.target.value) })}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Date</label>
                                    <input
                                        className="form-input"
                                        type="date"
                                        value={editMovForm.movementDate}
                                        onChange={(e) => setEditMovForm({ ...editMovForm, movementDate: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="modal-actions">
                                    <button type="button" className="btn btn-secondary" onClick={() => setShowEditMovement(false)}>Cancel</button>
                                    <button type="submit" className="btn btn-primary" disabled={editMovSubmitting}>
                                        {editMovSubmitting ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Edit Modal */}
                {showEditModal && product && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit {product.name}</h2>
                                <button className="modal-close" onClick={() => setShowEditModal(false)}>✕</button>
                            </div>
                            <form onSubmit={handleEditSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Product Name</label>
                                    <input
                                        className="form-input"
                                        type="text"
                                        value={editForm.name}
                                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Price</label>
                                    <input
                                        className="form-input"
                                        type="number"
                                        step="0.01"
                                        value={editForm.price}
                                        onChange={(e) => setEditForm({ ...editForm, price: +e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label">Low Threshold</label>
                                        <input
                                            className="form-input"
                                            type="number"
                                            value={editForm.lowThreshold}
                                            onChange={(e) => setEditForm({ ...editForm, lowThreshold: +e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Medium Threshold</label>
                                        <input
                                            className="form-input"
                                            type="number"
                                            value={editForm.mediumThreshold}
                                            onChange={(e) => setEditForm({ ...editForm, mediumThreshold: +e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">High Threshold</label>
                                        <input
                                            className="form-input"
                                            type="number"
                                            value={editForm.highThreshold}
                                            onChange={(e) => setEditForm({ ...editForm, highThreshold: +e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="modal-actions">
                                    <button type="button" className="btn btn-secondary" onClick={() => setShowEditModal(false)}>Cancel</button>
                                    <button type="submit" className="btn btn-primary">Update</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
