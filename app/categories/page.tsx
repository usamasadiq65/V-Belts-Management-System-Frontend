'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useCategoryStore } from '@/stores/categoryStore';
import { HiOutlinePlus, HiOutlinePencil, HiOutlineTrash, HiOutlineTag, HiMagnifyingGlass } from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';

export default function CategoriesPage() {
    const { categories, loading, fetchCategories, createCategory, updateCategory, deleteCategory } = useCategoryStore();
    const [showModal, setShowModal] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [editId, setEditId] = useState('');
    const [search, setSearch] = useState('');
    const [name, setName] = useState('');
    const [formula, setFormula] = useState<'SIZE_ONLY' | 'MULTIPLIER_SIZE' | 'MULTIPLIER_SIZE_MM' | 'SIZE_MM_QUANTITY' | 'DIRECT_INPUT'>('SIZE_ONLY');
    const nameRef = useRef<HTMLInputElement>(null);
    const formulaFieldRef = useRef<HTMLDivElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const formulaOptions = [
        { value: 'SIZE_ONLY', label: 'Size × Price/Inch' },
        { value: 'MULTIPLIER_SIZE', label: 'Multiplier × Size × Price/Inch' },
        { value: 'MULTIPLIER_SIZE_MM', label: 'Multiplier × Size × Price/Inch ÷ 25.4' },
        { value: 'SIZE_MM_QUANTITY', label: 'Size ÷ 25.4 × Quantity' },
        { value: 'DIRECT_INPUT', label: 'Direct Input (no inch formula)' },
    ];

    const formulaLabels: Record<'SIZE_ONLY' | 'MULTIPLIER_SIZE' | 'MULTIPLIER_SIZE_MM' | 'SIZE_MM_QUANTITY' | 'DIRECT_INPUT', string> = {
        SIZE_ONLY: 'Size × Price/Inch',
        MULTIPLIER_SIZE: 'Multiplier × Size × Price/Inch',
        MULTIPLIER_SIZE_MM: 'Multiplier × Size × Price/Inch ÷ 25.4',
        SIZE_MM_QUANTITY: 'Size ÷ 25.4 × Quantity',
        DIRECT_INPUT: 'Direct Input (no inch formula)',
    };

    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    useEffect(() => {
        setCurrentPage(1);
    }, [search]);

    const filteredCategories = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return categories;

        return categories.filter((category) => {
            const formulaLabel = formulaLabels[category.formula] ?? category.formula;
            return (
                category.name.toLowerCase().includes(q)
                || formulaLabel.toLowerCase().includes(q)
            );
        });
    }, [categories, search, formulaLabels]);

    const totalPages = Math.ceil(filteredCategories.length / pageSize);
    const paginatedCategories = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        const end = start + pageSize;
        return filteredCategories.slice(start, end);
    }, [filteredCategories, currentPage, pageSize]);

    const saveCategory = async (stayOpen: boolean) => {
        if (!name.trim()) return toast.error('Category name is required');

        try {
            if (editMode) {
                await updateCategory(editId, name, formula);
                toast.success('Category updated!');
                resetForm();
            } else {
                await createCategory(name, formula);
                toast.success('Category created!');
                if (stayOpen) {
                    setName('');
                    setFormula('SIZE_ONLY');
                    setTimeout(() => {
                        nameRef.current?.focus();
                    }, 0);
                } else {
                    resetForm();
                }
            }
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await saveCategory(false);
    };

    const handleSaveAndContinue = async () => {
        await saveCategory(true);
    };

    const handleEdit = (category: any) => {
        setEditMode(true);
        setEditId(category.id);
        setName(category.name);
        setFormula(category.formula ?? 'SIZE_ONLY');
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this category?')) return;
        try {
            await deleteCategory(id);
            toast.success('Category deleted!');
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const resetForm = () => {
        setShowModal(false);
        setEditMode(false);
        setEditId('');
        setName('');
        setFormula('SIZE_ONLY');
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Categories" subtitle="Manage product categories (PK, Cogged, Timing, etc.)" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search categories..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                    </div>
                    <button className="btn btn-primary" onClick={() => { resetForm(); setShowModal(true); }}>
                        <HiOutlinePlus /> Add Category
                    </button>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : categories.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineTag /></div>
                                <h3>No categories yet</h3>
                                <p>Create your first category to start adding products.</p>
                            </div>
                        ) : filteredCategories.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineTag /></div>
                                <h3>No categories found</h3>
                                <p>Try a different search term.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Formula</th>
                                        <th>Products</th>
                                        <th>Created</th>
                                        <th style={{ width: 120 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedCategories.map((cat) => (
                                        <tr key={cat.id}>
                                            <td style={{ fontWeight: 600 }}>{cat.name}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{formulaLabels[cat.formula] ?? cat.formula}</td>
                                            <td>
                                                <span className="badge badge-medium">
                                                    {cat._count?.products || 0} products
                                                </span>
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                {new Date(cat.createdAt).toLocaleDateString()}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '8px' }}>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => handleEdit(cat)}>
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(cat.id)}>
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

                    {filteredCategories.length > 0 && (
                        <div className="pagination" style={{ marginTop: 16 }}>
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
                                onClick={() => setCurrentPage(p => p - 1)}
                            >
                                Previous
                            </button>
                            <span className="pagination-info">
                                Page {currentPage} of {totalPages || 1} ({filteredCategories.length} categories)
                            </span>
                            <button
                                className="pagination-btn"
                                disabled={currentPage >= totalPages}
                                onClick={() => setCurrentPage(p => p + 1)}
                            >
                                Next
                            </button>
                        </div>
                    )}
                </div>

                {/* Modal */}
                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2 className="modal-title">{editMode ? 'Edit Category' : 'New Category'}</h2>
                                <button className="modal-close" onClick={resetForm}>✕</button>
                            </div>
                            <form onSubmit={handleSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Category Name</label>
                                    <input
                                        ref={nameRef}
                                        className="form-input"
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter') return;
                                            e.preventDefault();
                                            const trigger = formulaFieldRef.current?.querySelector('button');
                                            if (trigger instanceof HTMLButtonElement) {
                                                trigger.focus();
                                                trigger.click();
                                            }
                                        }}
                                        placeholder="e.g., PK, Cogged, Timing"
                                        autoFocus
                                    />
                                </div>
                                <div ref={formulaFieldRef} className="form-group">
                                    <label className="form-label">Pricing Formula</label>
                                    <CustomDropdown
                                        className="form-input"
                                        value={formula}
                                        options={formulaOptions}
                                        onChange={(nextValue) => {
                                            setFormula(nextValue as typeof formula);
                                            setTimeout(() => {
                                                (continueRef.current ?? submitRef.current)?.focus();
                                            }, 0);
                                        }}
                                        required
                                        name="formula"
                                    />
                                    <div style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                                        <div>Examples:</div>
                                        <div>Size × Price/Inch: 120 × 10 = 1200</div>
                                        <div>Multiplier × Size × Price/Inch: 3 × 120 × 10 = 3600</div>
                                        <div>Multiplier × Size × Price/Inch ÷ 25.4: (3 × 120 × 10) ÷ 25.4 = 1417.32</div>
                                        <div>Size ÷ 25.4 × Quantity: (120 ÷ 25.4) × 10 = 47.24</div>
                                        <div>Direct Input: unit price = entered price</div>
                                    </div>
                                </div>
                                <div className="modal-actions">
                                    <button
                                        ref={cancelRef}
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={resetForm}
                                        onKeyDown={(e) => {
                                            if (e.key === 'ArrowRight') {
                                                e.preventDefault();
                                                (continueRef.current ?? submitRef.current)?.focus();
                                                return;
                                            }
                                            if (e.key === 'ArrowLeft') {
                                                e.preventDefault();
                                                submitRef.current?.focus();
                                            }
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    {!editMode && (
                                        <button
                                            ref={continueRef}
                                            type="button"
                                            className="btn btn-success"
                                            onClick={() => void handleSaveAndContinue()}
                                            onKeyDown={(e) => {
                                                if (e.key === 'ArrowLeft') {
                                                    e.preventDefault();
                                                    cancelRef.current?.focus();
                                                    return;
                                                }
                                                if (e.key === 'ArrowRight') {
                                                    e.preventDefault();
                                                    submitRef.current?.focus();
                                                }
                                            }}
                                        >
                                            Add & Continue
                                        </button>
                                    )}
                                    <button
                                        ref={submitRef}
                                        type="submit"
                                        className="btn btn-primary"
                                        onKeyDown={(e) => {
                                            if (e.key === 'ArrowLeft') {
                                                e.preventDefault();
                                                (continueRef.current ?? cancelRef.current)?.focus();
                                                return;
                                            }
                                            if (e.key === 'ArrowRight') {
                                                e.preventDefault();
                                                cancelRef.current?.focus();
                                            }
                                        }}
                                    >
                                        {editMode ? 'Update' : 'Create'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
