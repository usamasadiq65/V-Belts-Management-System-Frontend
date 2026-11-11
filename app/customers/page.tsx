'use client';

import { useEffect, useRef, useState } from 'react';
import { useCustomerStore, Customer } from '@/stores/customerStore';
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

// Defined OUTSIDE the page component — prevents remount-on-rerender (the focus-loss bug)
function CustomerForm({ form, setForm, onSubmit, onSubmitAndContinue, onCancel, submitLabel, submitting, continueSubmitting }: {
    form: FormValues;
    setForm: (f: FormValues) => void;
    onSubmit: (e: React.FormEvent) => void;
    onSubmitAndContinue?: () => void;
    onCancel: () => void;
    submitLabel: string;
    submitting?: boolean;
    continueSubmitting?: boolean;
    autoFocus?: boolean;
}) {
    const nameRef = useRef<HTMLInputElement>(null);
    const addressRef = useRef<HTMLInputElement>(null);
    const cityRef = useRef<HTMLInputElement>(null);
    const ptclRef = useRef<HTMLInputElement>(null);
    const cellRef = useRef<HTMLInputElement>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const openingRef = useRef<HTMLInputElement>(null);
    const dateRef = useRef<HTMLInputElement>(null);
    const remarksRef = useRef<HTMLTextAreaElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const t = setTimeout(() => {
            nameRef.current?.focus();
        }, 0);
        return () => clearTimeout(t);
    }, []);

    return (
        <form onSubmit={onSubmit}>

            {/* 1. Customer Name */}
            <div className="form-group">
                <label className="form-label">Customer Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                    ref={nameRef}
                    className="form-input"
                    type="text"
                    placeholder="e.g., Ahmed Ali"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        addressRef.current?.focus();
                    }}
                    required
                />
            </div>

            {/* 2. Address (Shop Address + City) */}
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">Shop / Postal Address</label>
                    <input
                        ref={addressRef}
                        className="form-input"
                        type="text"
                        placeholder="e.g., House 12, Street 4, Block B"
                        value={form.homeAddress}
                        onChange={(e) => setForm({ ...form, homeAddress: e.target.value })}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            cityRef.current?.focus();
                        }}
                    />
                </div>
                <div className="form-group">
                    <label className="form-label">City</label>
                    <input
                        ref={cityRef}
                        className="form-input"
                        type="text"
                        placeholder="e.g., Lahore"
                        value={form.city}
                        onChange={(e) => setForm({ ...form, city: e.target.value })}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            ptclRef.current?.focus();
                        }}
                    />
                </div>
            </div>

            {/* 3. PTCL + Cell No */}
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">PTCL No</label>
                    <input
                        ref={ptclRef}
                        className="form-input"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder="e.g., 0422350012"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            cellRef.current?.focus();
                        }}
                    />
                </div>
                <div className="form-group">
                    <label className="form-label">Cell No</label>
                    <input
                        ref={cellRef}
                        className="form-input"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder="e.g., 03001234567"
                        value={form.cell ?? ''}
                        onChange={(e) => setForm({ ...form, cell: e.target.value.replace(/\D/g, '') })}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            emailRef.current?.focus();
                        }}
                    />
                </div>
            </div>

            {/* 4. Email */}
            <div className="form-group">
                <label className="form-label">Email</label>
                <input
                    ref={emailRef}
                    className="form-input"
                    type="email"
                    placeholder="e.g., ahmed@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        openingRef.current?.focus();
                    }}
                />
            </div>

            {/* 5. Opening Balance */}
            <div className="form-group">
                <label className="form-label">Opening Balance (Rs.)</label>
                <input
                    ref={openingRef}
                    className="form-input"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={form.openingBalance}
                    onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        dateRef.current?.focus();
                    }}
                />
            </div>


            <div className="form-group">
                <label className="form-label">Date</label>
                <input
                    ref={dateRef}
                    className="form-input"
                    type="date"
                    value={form.entryDate}
                    onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        remarksRef.current?.focus();
                    }}
                />
            </div>

            <div className="form-group">
                <label className="form-label">Remarks</label>
                <textarea
                    ref={remarksRef}
                    className="form-input"
                    placeholder="Optional remarks"
                    rows={2}
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            (continueRef.current ?? submitRef.current)?.focus();
                        }
                    }}
                />
            </div>

            <div className="modal-actions">
                {onSubmitAndContinue && (
                    <button
                        ref={continueRef}
                        type="button"
                        className="btn btn-success"
                        onClick={onSubmitAndContinue}
                        disabled={continueSubmitting || submitting}
                        onKeyDown={(e) => {
                            if (e.key !== 'ArrowRight') return;
                            e.preventDefault();
                            submitRef.current?.focus();
                        }}
                    >
                        {continueSubmitting ? 'Saving...' : 'Add & Continue'}
                    </button>
                )}
                <button
                    ref={submitRef}
                    type="submit"
                    className="btn btn-primary"
                    disabled={submitting}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft') {
                            e.preventDefault();
                            (continueRef.current ?? submitRef.current)?.focus();
                            return;
                        }
                        if (e.key === 'ArrowRight') {
                            e.preventDefault();
                            cancelRef.current?.focus();
                        }
                    }}
                >
                    {submitting ? 'Saving...' : submitLabel}
                </button>
                <button
                    ref={cancelRef}
                    type="button"
                    className="btn btn-secondary"
                    onClick={onCancel}
                    disabled={submitting || continueSubmitting}
                    onKeyDown={(e) => {
                        if (e.key !== 'ArrowLeft') return;
                        e.preventDefault();
                        submitRef.current?.focus();
                    }}
                >
                    Cancel
                </button>
            </div>
        </form>
    );
}

export default function CustomersPage() {
    const { customers, total, page, totalPages, loading, error, fetchCustomers, createCustomer, updateCustomer, deleteCustomer } = useCustomerStore();

    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('customers.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });

    // Create modal
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState<FormValues>({ ...emptyForm });

    const [showEditModal, setShowEditModal] = useState(false);
    const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
    const [editForm, setEditForm] = useState<FormValues>({ ...emptyForm });
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const [createLoading, setCreateLoading] = useState(false);
    const [createContinueLoading, setCreateContinueLoading] = useState(false);

    useEffect(() => {
        const delay = search.trim() ? 600 : 0;
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search);
        }, delay);

        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        fetchCustomers({ page: currentPage, limit: pageSize, search: debouncedSearch });
    }, [fetchCustomers, currentPage, pageSize, debouncedSearch]);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('customers.pageSize', String(pageSize));
    }, [pageSize]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (createLoading) return;
        try {
            setCreateLoading(true);
            const payload = {
                ...form,
                openingBalance: form.openingBalance.trim() === '' ? undefined : Number(form.openingBalance),
            };
            await createCustomer(payload);
            toast.success('Customer created!');
            setShowModal(false);
            setForm({ ...emptyForm });
            fetchCustomers({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        } finally {
            setCreateLoading(false);
        }
    };

    const handleCreateAndContinue = async () => {
        if (createContinueLoading || createLoading) return;
        try {
            if (!form.name.trim()) {
                toast.error('Customer name is required');
                return;
            }
            setCreateContinueLoading(true);
            const payload = {
                ...form,
                openingBalance: form.openingBalance.trim() === '' ? undefined : Number(form.openingBalance),
            };
            await createCustomer(payload);
            toast.success('Customer created!');
            setForm({ ...emptyForm, entryDate: form.entryDate });
            fetchCustomers({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        } finally {
            setCreateContinueLoading(false);
        }
    };

    const openEdit = (c: Customer) => {
        setEditCustomer(c);
        setEditForm({
            name: c.name,
            email: c.email ?? '',
            phone: c.phone ?? '',
            cell: c.cell ?? '',
            openingBalance: String(Number(c.openingBalance)),
            homeAddress: c.homeAddress ?? '',
            city: c.city ?? '',
            entryDate: c.entryDate ? new Date(c.entryDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
            remarks: c.remarks ?? '',
        });
        setShowEditModal(true);
    };

    const handleEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editCustomer) return;
        try {
            const payload = {
                ...editForm,
                openingBalance: editForm.openingBalance.trim() === '' ? undefined : Number(editForm.openingBalance),
            };
            await updateCustomer(editCustomer.id, payload);
            toast.success('Customer updated!');
            setShowEditModal(false);
            fetchCustomers({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!confirm(`Delete customer "${name}"? This cannot be undone.`)) return;
        try {
            await deleteCustomer(id);
            toast.success('Customer deleted');
            fetchCustomers({ page: currentPage, limit: pageSize, search });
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
            const { data } = await api.get('/customers/pdf/export', {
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
            link.download = search.trim() ? 'customers-filtered.pdf' : 'customers-report.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate customers PDF');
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
            const { data } = await api.get('/customers/pdf/export', {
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
            toast.error('Failed to open customers PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Customers" subtitle="Manage your customer directory and opening balances" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                name="customer-search"
                                autoComplete="off"
                                autoCorrect="off"
                                autoCapitalize="none"
                                spellCheck={false}
                                placeholder="Search by name, email, phone, city..."
                                value={search}
                                onFocus={() => {
                                    if (!search.trim()) {
                                        setCurrentPage(1);
                                        void fetchCustomers({ page: 1, limit: pageSize });
                                    }
                                }}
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
                            Total Customers: <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>{total}</span>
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
                            <HiOutlinePlus /> Add Customer
                        </button>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : customers.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineUsers /></div>
                                <h3>No customers found</h3>
                                <p>Add your first customer to get started.</p>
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
                                        <th>Outstanding Balance</th>
                                        <th style={{ width: 110 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {customers.map((c) => (
                                        <tr key={c.id}>
                                            <td style={{ fontWeight: 600 }}>
                                                {c.name}
                                                <div style={{ fontSize: '11px', color: c.name.trim().toLowerCase() === 'cash sale' ? 'var(--color-success)' : 'var(--color-text-secondary)', fontWeight: 'normal', marginTop: '2px' }}>
                                                    {c.name.trim().toLowerCase() === 'cash sale' ? 'Cash Sale' : 'Credit'}
                                                </div>
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{c.homeAddress ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{c.city ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{c.phone ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{c.cell ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{c.email ?? '—'}</td>
                                            <td>Rs. {Number(c.openingBalance).toFixed(2)}</td>
                                            <td style={{ fontWeight: 600, color: (c.outstandingBalance ?? 0) > 0 ? 'var(--color-success)' : (c.outstandingBalance ?? 0) < 0 ? 'var(--color-danger)' : 'inherit' }}>
                                                Rs. {Math.abs(c.outstandingBalance ?? 0).toFixed(2)} {(c.outstandingBalance ?? 0) > 0 ? 'CR' : (c.outstandingBalance ?? 0) < 0 ? 'DR' : ''}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button className="btn btn-secondary btn-sm" title="Edit" onClick={() => openEdit(c)}>
                                                        <HiOutlinePencil />
                                                     </button>
                                                     <button className="btn btn-danger btn-sm" title="Delete" onClick={() => handleDelete(c.id, c.name)}>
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
                        <span className="pagination-info">Page {page} of {totalPages} ({total} customers)</span>
                        <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
                            Next
                        </button>
                    </div>
                </div>

                {/* Create Modal */}
                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Add Customer</h2>
                                <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
                            </div>
                            <CustomerForm
                                form={form}
                                setForm={setForm}
                                onSubmit={handleCreate}
                                onSubmitAndContinue={handleCreateAndContinue}
                                onCancel={() => setShowModal(false)}
                                submitLabel="Create Customer"
                                submitting={createLoading}
                                continueSubmitting={createContinueLoading}
                            />
                        </div>
                    </div>
                )}

                {/* Edit Modal */}
                {showEditModal && editCustomer && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit {editCustomer.name}</h2>
                                <button className="modal-close" onClick={() => setShowEditModal(false)}>✕</button>
                            </div>
                            <CustomerForm
                                form={editForm}
                                setForm={setEditForm}
                                onSubmit={handleEdit}
                                onCancel={() => setShowEditModal(false)}
                                submitLabel="Save Changes"
                            />
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
