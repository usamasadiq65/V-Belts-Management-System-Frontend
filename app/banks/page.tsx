'use client';

import { useEffect, useRef, useState } from 'react';
import { useBankStore, Bank } from '@/stores/bankStore';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineBanknotes,
    HiMagnifyingGlass,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

const emptyForm = {
    receiverBank: '',
    receiverName: '',
    accountNo: '',
    ibanNo: '',
};

type FormValues = typeof emptyForm;

function BankForm({
    form,
    setForm,
    onSubmit,
    onCancel,
    submitLabel,
    focusNonce,
}: {
    form: FormValues;
    setForm: (f: FormValues) => void;
    onSubmit: (e: React.FormEvent) => void;
    onCancel: () => void;
    submitLabel: string;
    focusNonce?: number;
}) {
    const bankRef = useRef<HTMLInputElement>(null);
    const nameRef = useRef<HTMLInputElement>(null);
    const accountNoRef = useRef<HTMLInputElement>(null);
    const ibanNoRef = useRef<HTMLInputElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);

    const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
        if (e.key !== 'Enter') return;
        if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        if ((e.target as HTMLElement).tagName === 'BUTTON') return;
        e.preventDefault();

        if (e.target === bankRef.current) {
            nameRef.current?.focus();
            return;
        }
        if (e.target === nameRef.current) {
            accountNoRef.current?.focus();
            return;
        }
        if (e.target === accountNoRef.current) {
            ibanNoRef.current?.focus();
            return;
        }
        if (e.target === ibanNoRef.current) {
            submitRef.current?.focus();
            return;
        }

        submitRef.current?.focus();
    };

    const handleActionArrowNav = (e: React.KeyboardEvent<HTMLButtonElement>, target: 'submit' | 'cancel') => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();

        const ordered = [submitRef.current, cancelRef.current].filter((el): el is HTMLButtonElement => !!el);
        const current = target === 'submit' ? submitRef.current : cancelRef.current;
        const idx = ordered.findIndex((el) => el === current);
        if (idx === -1) return;

        if (e.key === 'ArrowLeft') {
            ordered[Math.max(0, idx - 1)]?.focus();
            return;
        }

        ordered[Math.min(ordered.length - 1, idx + 1)]?.focus();
    };

    useEffect(() => {
        const t = setTimeout(() => bankRef.current?.focus(), 0);
        return () => clearTimeout(t);
    }, [focusNonce]);

    return (
        <form onSubmit={onSubmit} onKeyDown={handleFormKeyDown}>
            <div className="form-group">
                <label className="form-label">Receiver Bank <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                    ref={bankRef}
                    className="form-input"
                    type="text"
                    value={form.receiverBank}
                    onChange={(e) => setForm({ ...form, receiverBank: e.target.value })}
                    required
                />
            </div>
            <div className="form-group">
                <label className="form-label">Receiver Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                    ref={nameRef}
                    className="form-input"
                    type="text"
                    value={form.receiverName}
                    onChange={(e) => setForm({ ...form, receiverName: e.target.value })}
                    required
                />
            </div>
            <div className="form-group">
                <label className="form-label">Account No (max 18 digits)</label>
                <input
                    ref={accountNoRef}
                    className="form-input"
                    type="text"
                    maxLength={18}
                    placeholder="Enter up to 18 digits"
                    value={form.accountNo}
                    onChange={(e) => setForm({ ...form, accountNo: e.target.value.replace(/\D/g, '') })}
                />
            </div>
            <div className="form-group">
                <label className="form-label">IBAN No</label>
                <input
                    ref={ibanNoRef}
                    className="form-input"
                    type="text"
                    placeholder="Enter IBAN number"
                    value={form.ibanNo}
                    onChange={(e) => setForm({ ...form, ibanNo: e.target.value })}
                />
            </div>

            <div className="modal-actions">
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

export default function BanksPage() {
    const { banks, total, page, totalPages, loading, error, fetchBanks, createBank, updateBank, deleteBank } = useBankStore();

    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('banks.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });

    const [showModal, setShowModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [form, setForm] = useState<FormValues>({ ...emptyForm });
    const [addFocusNonce, setAddFocusNonce] = useState(0);
    const [editBank, setEditBank] = useState<Bank | null>(null);
    const [editForm, setEditForm] = useState<FormValues>({ ...emptyForm });
    const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);

    const isAllSelected = banks.length > 0 && banks.every(b => selectedBankIds.includes(b.id));

    const handleToggleSelectAll = () => {
        if (isAllSelected) {
            setSelectedBankIds([]);
        } else {
            setSelectedBankIds(banks.map(b => b.id));
        }
    };

    const handleToggleSelectOne = (id: string) => {
        setSelectedBankIds(prev =>
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const handlePdfDownload = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPdfLoading(true);
            const params: any = { theme, printMode };
            if (selectedBankIds.length > 0) {
                params.ids = selectedBankIds.join(',');
            } else if (search.trim()) {
                params.search = search.trim();
            }

            const { data } = await api.get('/banks/pdf/export', {
                params,
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = selectedBankIds.length > 0 ? 'selected-banks-report.pdf' : 'banks-report.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Failed to generate banks PDF');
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
            const params: any = { theme, printMode };
            if (selectedBankIds.length > 0) {
                params.ids = selectedBankIds.join(',');
            } else if (search.trim()) {
                params.search = search.trim();
            }

            const { data } = await api.get('/banks/pdf/export', {
                params,
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open banks PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    const handleSingleBankPrint = async (bank: Bank) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            const { data } = await api.get(`/banks/${bank.id}/pdf`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to generate bank PDF');
        }
    };

    useEffect(() => {
        const delay = search.trim() ? 600 : 0;
        const timer = window.setTimeout(() => setDebouncedSearch(search), delay);
        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        void fetchBanks({ page: currentPage, limit: pageSize, search: debouncedSearch });
    }, [fetchBanks, currentPage, pageSize, debouncedSearch]);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('banks.pageSize', String(pageSize));
    }, [pageSize]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await createBank(form);
            toast.success('Bank created');
            setShowModal(false);
            setForm({ ...emptyForm });
            void fetchBanks({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const openEdit = (bank: Bank) => {
        setEditBank(bank);
        setEditForm({
            receiverBank: bank.receiverBank,
            receiverName: bank.receiverName,
            accountNo: bank.accountNo || '',
            ibanNo: bank.ibanNo || '',
        });
        setShowEditModal(true);
    };

    const handleEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editBank) return;
        try {
            await updateBank(editBank.id, editForm);
            toast.success('Bank updated');
            setShowEditModal(false);
            void fetchBanks({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    const handleDelete = async (id: string, label: string) => {
        if (!confirm(`Delete bank "${label}"? This cannot be undone.`)) return;
        try {
            await deleteBank(id);
            toast.success('Bank deleted');
            void fetchBanks({ page: currentPage, limit: pageSize, search });
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Bank" subtitle="Manage receiver bank details" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search by bank or receiver..."
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                            />
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        {selectedBankIds.length > 0 && (
                            <button
                                className="btn btn-secondary btn-sm"
                                style={{ color: '#ef4444' }}
                                onClick={() => setSelectedBankIds([])}
                            >
                                Clear ({selectedBankIds.length})
                            </button>
                        )}
                        <button className="btn btn-secondary" onClick={() => void handlePdfDownload()} disabled={pdfLoading}>
                            <HiOutlinePrinter /> {pdfLoading ? 'Generating...' : selectedBankIds.length > 0 ? `Download PDF (${selectedBankIds.length})` : 'Download PDF'}
                        </button>
                        <button className="btn btn-secondary" onClick={() => void handlePdfPrint()} disabled={printLoading}>
                            <HiOutlinePrinter /> {printLoading ? 'Opening...' : selectedBankIds.length > 0 ? `Print Selected (${selectedBankIds.length})` : 'Print'}
                        </button>
                        <button className="btn btn-primary" onClick={() => { setShowModal(true); setAddFocusNonce((v) => v + 1); }}>
                            <HiOutlinePlus /> Add Bank
                        </button>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : banks.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineBanknotes /></div>
                                <h3>No banks found</h3>
                                <p>Add a receiver bank to get started.</p>
                                <button className="btn btn-primary" onClick={() => { setShowModal(true); setAddFocusNonce((v) => v + 1); }}>
                                    <HiOutlinePlus /> Create Bank
                                </button>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th style={{ width: 40, textAlign: 'center' }}>
                                            <input
                                                type="checkbox"
                                                checked={isAllSelected}
                                                onChange={handleToggleSelectAll}
                                                title="Select All Banks"
                                                style={{ cursor: 'pointer', width: 16, height: 16 }}
                                            />
                                        </th>
                                        <th>Receiver Bank</th>
                                        <th>Receiver Name</th>
                                        <th>Account No</th>
                                        <th>IBAN No</th>
                                        <th style={{ width: 140 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {banks.map((b) => {
                                        const isChecked = selectedBankIds.includes(b.id);
                                        return (
                                            <tr key={b.id} style={isChecked ? { backgroundColor: 'rgba(59, 130, 246, 0.12)' } : {}}>
                                                <td style={{ textAlign: 'center' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => handleToggleSelectOne(b.id)}
                                                        style={{ cursor: 'pointer', width: 16, height: 16 }}
                                                    />
                                                </td>
                                                <td style={{ fontWeight: 600 }}>{b.receiverBank}</td>
                                                <td>{b.receiverName}</td>
                                                <td>{b.accountNo || '—'}</td>
                                                <td>{b.ibanNo || '—'}</td>
                                                <td>
                                                    <div style={{ display: 'flex', gap: 8 }}>
                                                        <button className="btn btn-secondary btn-sm" title="Print / PDF" onClick={() => void handleSingleBankPrint(b)}>
                                                            <HiOutlinePrinter />
                                                        </button>
                                                        <button className="btn btn-secondary btn-sm" title="Edit" onClick={() => openEdit(b)}>
                                                            <HiOutlinePencil />
                                                        </button>
                                                        <button className="btn btn-danger btn-sm" title="Delete" onClick={() => handleDelete(b.id, b.receiverBank)}>
                                                            <HiOutlineTrash />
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
                        <span className="pagination-info">Page {page} of {totalPages} ({total} banks)</span>
                        <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
                            Next
                        </button>
                    </div>
                </div>

                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Add Bank</h2>
                                <button className="modal-close" onClick={() => setShowModal(false)}>x</button>
                            </div>
                            <BankForm
                                form={form}
                                setForm={setForm}
                                onSubmit={handleCreate}
                                onCancel={() => setShowModal(false)}
                                submitLabel="Create Bank"
                                focusNonce={addFocusNonce}
                            />
                        </div>
                    </div>
                )}

                {showEditModal && editBank && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit {editBank.receiverBank}</h2>
                                <button className="modal-close" onClick={() => setShowEditModal(false)}>x</button>
                            </div>
                            <BankForm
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
