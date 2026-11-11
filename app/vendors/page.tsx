'use client';

import { useEffect, useRef, useState } from 'react';
import { useVendorStore, Vendor } from '@/stores/vendorStore';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineUsers,
    HiMagnifyingGlass,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

const emptyForm = {
    name: '',
    email: '',
    phone: '',
    cell: '',
    openingBalance: '',
    homeAddress: '',
    city: '',
    entryDate: new Date().toISOString().slice(0, 10),
    remarks: '',
};

type FormValues = {
    name: string;
    email: string;
    phone: string;
    cell: string;
    openingBalance: string;
    homeAddress: string;
    city: string;
    entryDate: string;
    remarks: string;
};

function VendorForm({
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
    const addressRef = useRef<HTMLInputElement>(null);
    const cityRef = useRef<HTMLInputElement>(null);
    const phoneRef = useRef<HTMLInputElement>(null);
    const cellRef = useRef<HTMLInputElement>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const openingBalanceRef = useRef<HTMLInputElement>(null);
    const entryDateRef = useRef<HTMLInputElement>(null);
    const remarksRef = useRef<HTMLTextAreaElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);

    const getOrderedFields = () => {
        const fields: Array<HTMLElement | null> = [
            nameRef.current,
            addressRef.current,
            cityRef.current,
            phoneRef.current,
            cellRef.current,
            emailRef.current,
            openingBalanceRef.current,
            entryDateRef.current,
            remarksRef.current,
            continueRef.current,
            submitRef.current,
        ];
        return fields.filter((el): el is HTMLElement => !!el);
    };

    const focusNextField = (target: EventTarget | null) => {
        if (!(target instanceof HTMLElement)) return false;
        const ordered = getOrderedFields();
        const idx = ordered.findIndex((el) => el === target);
        if (idx === -1) return false;
        const next = ordered[idx + 1];
        if (!next) return false;
        next.focus();
        return true;
    };



    const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
        if (e.key !== 'Enter') return;
        if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        const target = e.target as HTMLElement;
        if (target.tagName === 'BUTTON') return;



        e.preventDefault();
        if (!focusNextField(e.target)) {
            if (onSubmitAndContinue) {
                continueRef.current?.focus();
                return;
            }
            submitRef.current?.focus();
        }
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
        const t = setTimeout(() => {
            nameRef.current?.focus();
        }, 0);
        return () => clearTimeout(t);
    }, [focusNonce]);

    return (
        <form onSubmit={onSubmit} onKeyDown={handleFormKeyDown}>

            <div className="form-group">
                <label className="form-label">Vendor Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                    ref={nameRef}
                    className="form-input"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                />
            </div>

            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">Address</label>
                    <input
                        ref={addressRef}
                        className="form-input"
                        type="text"
                        value={form.homeAddress}
                        onChange={(e) => setForm({ ...form, homeAddress: e.target.value })}
                    />
                </div>
                <div className="form-group">
                    <label className="form-label">City</label>
                    <input
                        ref={cityRef}
                        className="form-input"
                        type="text"
                        value={form.city}
                        onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                </div>
            </div>

            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">PTCL</label>
                    <input
                        ref={phoneRef}
                        className="form-input"
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
                    />
                </div>
                <div className="form-group">
                    <label className="form-label">Cell</label>
                    <input
                        ref={cellRef}
                        className="form-input"
                        type="tel"
                        value={form.cell}
                        onChange={(e) => setForm({ ...form, cell: e.target.value.replace(/\D/g, '') })}
                    />
                </div>
            </div>

            <div className="form-group">
                <label className="form-label">Email</label>
                <input
                    ref={emailRef}
                    className="form-input"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
            </div>

            <div className="form-group">
                <label className="form-label">Opening Balance (Rs.)</label>
                <input
                    ref={openingBalanceRef}
                    className="form-input"
                    type="number"
                    step="0.01"
                    value={form.openingBalance}
                    onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                />
            </div>


            <div className="form-group">
                <label className="form-label">Entry Date</label>
                <input
                    ref={entryDateRef}
                    className="form-input"
                    type="date"
                    value={form.entryDate}
                    onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
                />
            </div>

            <div className="form-group">
                <label className="form-label">Remarks</label>
                <textarea
                    ref={remarksRef}
                    className="form-input"
                    rows={2}
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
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

export default function VendorsPage() {
    const { vendors, total, page, totalPages, loading, error, fetchVendors, createVendor, updateVendor, deleteVendor } = useVendorStore();

    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('vendors.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });

    const [showModal, setShowModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const [form, setForm] = useState<FormValues>({ ...emptyForm });
    const [addFocusNonce, setAddFocusNonce] = useState(0);
    const [editVendor, setEditVendor] = useState<Vendor | null>(null);
    const [editForm, setEditForm] = useState<FormValues>({ ...emptyForm });

    useEffect(() => {
        const delay = search.trim() ? 600 : 0;
        const timer = window.setTimeout(() => setDebouncedSearch(search), delay);
        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        void fetchVendors({ page: currentPage, limit: pageSize, search: debouncedSearch });
    }, [fetchVendors, currentPage, pageSize, debouncedSearch]);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('vendors.pageSize', String(pageSize));
    }, [pageSize]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await createVendor({
                ...form,
                openingBalance: form.openingBalance.trim() === '' ? undefined : Number(form.openingBalance),
            });
            toast.success('Vendor created');
            setShowModal(false);
            setForm({ ...emptyForm, entryDate: new Date().toISOString().slice(0, 10) });
            void fetchVendors({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handleCreateAndContinue = async () => {
        if (!form.name.trim()) {
            toast.error('Vendor name is required');
            return;
        }
        try {
            await createVendor({
                ...form,
                openingBalance: form.openingBalance.trim() === '' ? undefined : Number(form.openingBalance),
            });
            toast.success('Vendor created');
            setForm({ ...emptyForm, entryDate: new Date().toISOString().slice(0, 10) });
            setAddFocusNonce((v) => v + 1);
            void fetchVendors({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const openEdit = (vendor: Vendor) => {
        setEditVendor(vendor);
        setEditForm({
            name: vendor.name,
            email: vendor.email ?? '',
            phone: vendor.phone ?? '',
            cell: vendor.cell ?? '',
            openingBalance: String(Number(vendor.openingBalance ?? 0)),
            homeAddress: vendor.homeAddress ?? '',
            city: vendor.city ?? '',
            entryDate: vendor.entryDate ? new Date(vendor.entryDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
            remarks: vendor.remarks ?? '',
        });
        setShowEditModal(true);
    };

    const handleEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editVendor) return;
        try {
            await updateVendor(editVendor.id, {
                ...editForm,
                openingBalance: editForm.openingBalance.trim() === '' ? undefined : Number(editForm.openingBalance),
            });
            toast.success('Vendor updated');
            setShowEditModal(false);
            void fetchVendors({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!confirm(`Delete vendor "${name}"? This cannot be undone.`)) return;
        try {
            await deleteVendor(id);
            toast.success('Vendor deleted');
            void fetchVendors({ page: currentPage, limit: pageSize, search });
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
            const { data } = await api.get('/vendors/pdf/export', {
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
            link.download = search.trim() ? 'vendors-filtered.pdf' : 'vendors-report.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate vendors PDF');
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
            const { data } = await api.get('/vendors/pdf/export', {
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
            toast.error('Failed to open vendors PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Vendors" subtitle="Manage vendor directory with opening balances" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search by name, email, phone, city..."
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                            />
                        </div>
                        <div style={{
                            fontSize: '13px',
                            color: 'var(--color-text-secondary)',
                            fontWeight: 500,
                            background: 'var(--color-btn-secondary-bg)',
                            padding: '6px 14px',
                            borderRadius: '20px',
                            border: '1px solid var(--color-border)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                        }}>
                            Total Vendors: <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>{total}</span>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn btn-secondary" onClick={() => void handlePdfDownload()} disabled={pdfLoading}>
                            <HiOutlinePrinter /> {pdfLoading ? 'Generating...' : 'Download PDF'}
                        </button>
                        <button className="btn btn-secondary" onClick={() => void handlePdfPrint()} disabled={printLoading}>
                            <HiOutlinePrinter /> {printLoading ? 'Opening...' : 'Print'}
                        </button>
                        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                            <HiOutlinePlus /> Add Vendor
                        </button>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : vendors.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineUsers /></div>
                                <h3>No vendors found</h3>
                                <p>Add your first vendor to get started.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Address</th>
                                        <th>City</th>
                                        <th>PTCL</th>
                                        <th>Cell</th>
                                        <th>Email</th>
                                        <th>Opening Balance</th>
                                        <th style={{ width: 110 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {vendors.map((v) => (
                                        <tr key={v.id}>
                                            <td style={{ fontWeight: 600 }}>
                                                {v.name}
                                                <div style={{ fontSize: '11px', color: v.name.trim().toLowerCase() === 'cash purchase' ? 'var(--color-success)' : 'var(--color-text-secondary)', fontWeight: 'normal', marginTop: '2px' }}>
                                                    {v.name.trim().toLowerCase() === 'cash purchase' ? 'Cash Purchase' : 'Credit'}
                                                </div>
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{v.homeAddress ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{v.city ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{v.phone ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{v.cell ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{v.email ?? '—'}</td>
                                            <td>Rs. {Number(v.openingBalance).toFixed(2)}</td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button className="btn btn-secondary btn-sm" title="Edit" onClick={() => openEdit(v)}>
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" title="Delete" onClick={() => handleDelete(v.id, v.name)}>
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
                        <span className="pagination-info">Page {page} of {totalPages} ({total} vendors)</span>
                        <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
                            Next
                        </button>
                    </div>
                </div>

                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Add Vendor</h2>
                                <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
                            </div>
                            <VendorForm
                                form={form}
                                setForm={setForm}
                                onSubmit={handleCreate}
                                onSubmitAndContinue={handleCreateAndContinue}
                                onCancel={() => setShowModal(false)}
                                submitLabel="Create Vendor"
                                focusNonce={addFocusNonce}
                            />
                        </div>
                    </div>
                )}

                {showEditModal && editVendor && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit {editVendor.name}</h2>
                                <button className="modal-close" onClick={() => setShowEditModal(false)}>✕</button>
                            </div>
                            <VendorForm form={editForm} setForm={setEditForm} onSubmit={handleEdit} onCancel={() => setShowEditModal(false)} submitLabel="Save Changes" />
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
