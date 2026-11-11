'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useWarehouseStore, Warehouse } from '@/stores/warehouseStore';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineArchiveBox,
    HiMagnifyingGlass,
    HiOutlinePrinter,
    HiOutlineEye,
    HiOutlineArrowsRightLeft,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import StockTransferModal from '@/components/warehouses/StockTransferModal';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

const emptyForm = {
    name: '',
};

type FormValues = typeof emptyForm;

function WarehouseForm({
    form,
    setForm,
    onSubmit,
    onSubmitAndContinue,
    onCancel,
    submitLabel,
    focusNonce,
}: {
    form: FormValues;
    setForm: (f: FormValues) => void;
    onSubmit: (e: React.FormEvent) => void;
    onSubmitAndContinue?: () => void;
    onCancel: () => void;
    submitLabel: string;
    focusNonce?: number;
}) {
    const nameRef = useRef<HTMLInputElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);

    const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
        if (e.key !== 'Enter') return;
        if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        if ((e.target as HTMLElement).tagName === 'BUTTON') return;
        e.preventDefault();

        if (e.target === nameRef.current) {
            if (onSubmitAndContinue) {
                continueRef.current?.focus();
                return;
            }
            submitRef.current?.focus();
            return;
        }

        if (onSubmitAndContinue) {
            continueRef.current?.focus();
            return;
        }
        submitRef.current?.focus();
    };

    const handleActionArrowNav = (e: React.KeyboardEvent<HTMLButtonElement>, target: 'continue' | 'submit' | 'cancel') => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();

        const ordered = [
            ...(onSubmitAndContinue ? [continueRef.current] : []),
            submitRef.current,
            cancelRef.current,
        ].filter((el): el is HTMLButtonElement => !!el);

        const current =
            target === 'continue' ? continueRef.current :
            target === 'submit' ? submitRef.current :
            cancelRef.current;

        const idx = ordered.findIndex((el) => el === current);
        if (idx === -1) return;

        if (e.key === 'ArrowLeft') {
            ordered[Math.max(0, idx - 1)]?.focus();
            return;
        }

        ordered[Math.min(ordered.length - 1, idx + 1)]?.focus();
    };

    useEffect(() => {
        const t = setTimeout(() => nameRef.current?.focus(), 0);
        return () => clearTimeout(t);
    }, [focusNonce]);

    return (
        <form onSubmit={onSubmit} onKeyDown={handleFormKeyDown}>
            <div className="form-group">
                <label className="form-label">Warehouse Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                    ref={nameRef}
                    className="form-input"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                />
            </div>

            <div className="modal-actions">
                {onSubmitAndContinue && (
                    <button
                        ref={continueRef}
                        type="button"
                        className="btn btn-secondary"
                        onClick={onSubmitAndContinue}
                        onKeyDown={(e) => handleActionArrowNav(e, 'continue')}
                    >
                        Add & Continue
                    </button>
                )}
                <button
                    ref={submitRef}
                    type="submit"
                    className="btn btn-primary"
                    onKeyDown={(e) => handleActionArrowNav(e, 'submit')}
                >
                    {submitLabel}
                </button>
                <button
                    ref={cancelRef}
                    type="button"
                    className="btn btn-secondary"
                    onClick={onCancel}
                    onKeyDown={(e) => handleActionArrowNav(e, 'cancel')}
                >
                    Cancel
                </button>
            </div>
        </form>
    );
}

export default function WarehousesPage() {
    const { warehouses, total, page, totalPages, loading, error, fetchWarehouses, createWarehouse, updateWarehouse, deleteWarehouse } = useWarehouseStore();

    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('warehouses.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });

    const [showModal, setShowModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferFromWh, setTransferFromWh] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const [form, setForm] = useState<FormValues>({ ...emptyForm });
    const [addFocusNonce, setAddFocusNonce] = useState(0);
    const [editWarehouse, setEditWarehouse] = useState<Warehouse | null>(null);
    const [editForm, setEditForm] = useState<FormValues>({ ...emptyForm });

    useEffect(() => {
        const delay = search.trim() ? 600 : 0;
        const timer = window.setTimeout(() => setDebouncedSearch(search), delay);
        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        void fetchWarehouses({ page: currentPage, limit: pageSize, search: debouncedSearch });
    }, [fetchWarehouses, currentPage, pageSize, debouncedSearch]);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('warehouses.pageSize', String(pageSize));
    }, [pageSize]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await createWarehouse(form);
            toast.success('Warehouse created');
            setShowModal(false);
            setForm({ ...emptyForm });
            void fetchWarehouses({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handleCreateAndContinue = async () => {
        if (!form.name.trim()) {
            toast.error('Warehouse name is required');
            return;
        }
        try {
            await createWarehouse(form);
            toast.success('Warehouse created');
            setForm({ ...emptyForm });
            setAddFocusNonce((v) => v + 1);
            void fetchWarehouses({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const openEdit = (warehouse: Warehouse) => {
        setEditWarehouse(warehouse);
        setEditForm({
            name: warehouse.name,
        });
        setShowEditModal(true);
    };

    const handleEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editWarehouse) return;
        try {
            await updateWarehouse(editWarehouse.id, editForm);
            toast.success('Warehouse updated');
            setShowEditModal(false);
            void fetchWarehouses({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!confirm(`Delete warehouse "${name}"? This cannot be undone.`)) return;
        try {
            await deleteWarehouse(id);
            toast.success('Warehouse deleted');
            void fetchWarehouses({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handlePdfDownload = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPdfLoading(true);
            const { data } = await api.get('/warehouses/pdf/export', {
                params: {
                    search: search.trim() || undefined,
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = search.trim() ? 'warehouses-filtered.pdf' : 'warehouses-report.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate warehouses PDF');
        } finally {
            setPdfLoading(false);
        }
    };

    const handlePdfPrint = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPrintLoading(true);
            const { data } = await api.get('/warehouses/pdf/export', {
                params: {
                    search: search.trim() || undefined,
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open warehouses PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    const handleSingleWarehousePrint = async (warehouseId: string) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            const { data } = await api.get(`/warehouses/${encodeURIComponent(warehouseId)}/pdf`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open warehouse PDF');
        }
    };

    const openTransfer = (fromWhName?: string) => {
        setTransferFromWh(fromWhName || '');
        setShowTransferModal(true);
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Warehouses" subtitle="Manage warehouse locations and view warehouse inventory stock" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search by name..."
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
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
                        <button className="btn btn-secondary" onClick={() => openTransfer()}>
                            <HiOutlineArrowsRightLeft /> Transfer Stock
                        </button>
                        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                            <HiOutlinePlus /> Add Warehouse
                        </button>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : warehouses.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineArchiveBox /></div>
                                <h3>No warehouses found</h3>
                                <p>Add your first warehouse to get started.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th style={{ width: 160, textAlign: 'center' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {warehouses.map((w) => (
                                        <tr key={w.id}>
                                            <td style={{ fontWeight: 600 }}>
                                                <Link
                                                    href={`/warehouses/${w.id}`}
                                                    style={{
                                                        color: 'var(--primary)',
                                                        textDecoration: 'none',
                                                        fontSize: '1.05rem',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 8,
                                                    }}
                                                >
                                                    {w.name}
                                                </Link>
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                                                    <Link
                                                        href={`/warehouses/${w.id}`}
                                                        className="btn btn-secondary btn-sm"
                                                        title="View Warehouse Stock"
                                                    >
                                                        <HiOutlineEye />
                                                    </Link>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        title="Print / PDF Warehouse Stock"
                                                        onClick={() => void handleSingleWarehousePrint(w.id)}
                                                    >
                                                        <HiOutlinePrinter />
                                                    </button>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        title="Transfer Stock from this Warehouse"
                                                        onClick={() => openTransfer(w.name)}
                                                    >
                                                        <HiOutlineArrowsRightLeft />
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" title="Edit" onClick={() => openEdit(w)}>
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" title="Delete" onClick={() => handleDelete(w.id, w.name)}>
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
                        <button className="pagination-btn" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}>
                            Previous
                        </button>
                        <span className="pagination-info">Page {page} of {totalPages} ({total} warehouses)</span>
                        <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
                            Next
                        </button>
                    </div>
                </div>

                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Add Warehouse</h2>
                                <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
                            </div>
                            <WarehouseForm
                                form={form}
                                setForm={setForm}
                                onSubmit={handleCreate}
                                onSubmitAndContinue={handleCreateAndContinue}
                                onCancel={() => setShowModal(false)}
                                submitLabel="Create Warehouse"
                                focusNonce={addFocusNonce}
                            />
                        </div>
                    </div>
                )}

                {showEditModal && editWarehouse && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit {editWarehouse.name}</h2>
                                <button className="modal-close" onClick={() => setShowEditModal(false)}>✕</button>
                            </div>
                            <WarehouseForm form={editForm} setForm={setEditForm} onSubmit={handleEdit} onCancel={() => setShowEditModal(false)} submitLabel="Save Changes" />
                        </div>
                    </div>
                )}

                {/* Stock Transfer Modal */}
                <StockTransferModal
                    isOpen={showTransferModal}
                    onClose={() => setShowTransferModal(false)}
                    onSuccess={() => void fetchWarehouses({ page: currentPage, limit: pageSize, search: debouncedSearch })}
                    initialFromWarehouse={transferFromWh}
                />
            </div>
        </>
    );
}
