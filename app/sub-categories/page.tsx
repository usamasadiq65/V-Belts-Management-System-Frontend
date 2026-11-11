'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSubCategoryStore, SubCategory } from '@/stores/subCategoryStore';
import { useCategoryStore } from '@/stores/categoryStore';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineRectangleGroup,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';

export default function SubCategoriesPage() {
    const { subCategories, loading, fetchSubCategories, createSubCategory, updateSubCategory, deleteSubCategory } = useSubCategoryStore();
    const { categories, fetchCategories } = useCategoryStore();

    const [showModal, setShowModal] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [editId, setEditId] = useState('');
    const [prefix, setPrefix] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [brandGroup, setBrandGroup] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterSubCategory, setFilterSubCategory] = useState('');
    const filterSubCategoryWrapRef = useRef<HTMLDivElement>(null);
    const categoryFieldRef = useRef<HTMLDivElement>(null);
    const prefixRef = useRef<HTMLInputElement>(null);
    const brandGroupRef = useRef<HTMLInputElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    // Non-timing categories only
    const nonTimingCategories = categories.filter(c => c.name.toLowerCase() !== 'timing');

    const categoryFilterOptions = [
        { value: '', label: 'All Categories' },
        ...nonTimingCategories.map((c) => ({ value: c.id, label: c.name })),
    ];

    const categorySelectOptions = [
        { value: '', label: 'Select category' },
        ...nonTimingCategories.map((c) => ({ value: c.id, label: c.name })),
    ];

    const subCategoryFilterOptions = [
        { value: '', label: 'All Sub Categories' },
        ...subCategories.map((s) => ({ value: s.id, label: s.prefix })),
    ];

    useEffect(() => {
        fetchCategories();
        fetchSubCategories();
    }, [fetchCategories, fetchSubCategories]);

    useEffect(() => {
        setFilterSubCategory('');
        fetchSubCategories(filterCategory || undefined);
        setCurrentPage(1);
    }, [filterCategory, fetchSubCategories]);

    useEffect(() => {
        setCurrentPage(1);
    }, [filterSubCategory]);

    const visibleSubCategories = useMemo(() => {
        if (!filterSubCategory) return subCategories;
        return subCategories.filter((s) => s.id === filterSubCategory);
    }, [subCategories, filterSubCategory]);

    const totalPages = Math.ceil(visibleSubCategories.length / pageSize);
    const paginatedSubCategories = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        const end = start + pageSize;
        return visibleSubCategories.slice(start, end);
    }, [visibleSubCategories, currentPage, pageSize]);

    useEffect(() => {
        if (!showModal) return;
        const t = setTimeout(() => {
            const trigger = categoryFieldRef.current?.querySelector('button');
            if (trigger instanceof HTMLButtonElement) trigger.focus();
        }, 0);
        return () => clearTimeout(t);
    }, [showModal]);

    const extractBrandGroupSuggestion = (pref: string): string => {
        const trimmed = pref.trim();
        const match = trimmed.match(/^\d+[a-zA-Z]+\s+(.+)$/);
        if (match) {
            return match[1].trim();
        }
        return trimmed;
    };

    const handlePrefixChange = (val: string) => {
        setPrefix(val);
        const oldSuggested = extractBrandGroupSuggestion(prefix);
        const newSuggested = extractBrandGroupSuggestion(val);
        if (!brandGroup || brandGroup === oldSuggested) {
            setBrandGroup(newSuggested);
        }
    };

    const saveSubCategory = async (stayOpen: boolean) => {
        if (!prefix.trim()) return toast.error('Prefix is required');
        if (!categoryId) return toast.error('Please select a category');

        try {
            if (editMode) {
                await updateSubCategory(editId, { prefix: prefix.trim(), categoryId, brandGroup: brandGroup.trim() || null });
                toast.success('Subcategory updated!');
                resetForm();
            } else {
                await createSubCategory(prefix.trim(), categoryId, brandGroup.trim() || null);
                toast.success('Subcategory created!');
                if (stayOpen) {
                    setPrefix('');
                    setBrandGroup('');
                    setTimeout(() => {
                        prefixRef.current?.focus();
                    }, 0);
                } else {
                    resetForm();
                }
            }
            fetchSubCategories(filterCategory || undefined);
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await saveSubCategory(false);
    };

    const handleSaveAndContinue = async () => {
        await saveSubCategory(true);
    };

    const handleEdit = (sub: SubCategory) => {
        setEditMode(true);
        setEditId(sub.id);
        setPrefix(sub.prefix);
        setCategoryId(sub.categoryId);
        setBrandGroup(sub.brandGroup || '');
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this subcategory?')) return;
        try {
            await deleteSubCategory(id);
            toast.success('Subcategory deleted!');
            fetchSubCategories(filterCategory || undefined);
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const resetForm = () => {
        setShowModal(false);
        setEditMode(false);
        setEditId('');
        setPrefix('');
        setCategoryId('');
        setBrandGroup('');
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Sub Categories" subtitle="Manage subcategories (prefixes) for each product category" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <CustomDropdown
                            className="form-select"
                            value={filterCategory}
                            options={categoryFilterOptions}
                            searchable
                            searchPlaceholder="Search category..."
                            onChange={(nextValue) => {
                                setFilterCategory(nextValue);
                                setTimeout(() => {
                                    const subCategoryButton = filterSubCategoryWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
                                    subCategoryButton?.focus();
                                }, 0);
                            }}
                            style={{ width: 200 }}
                        />
                        <div ref={filterSubCategoryWrapRef}>
                            <CustomDropdown
                                className="form-select"
                                value={filterSubCategory}
                                options={subCategoryFilterOptions}
                                searchable
                                searchPlaceholder="Search subcategory..."
                                onChange={(nextValue) => setFilterSubCategory(nextValue)}
                                style={{ width: 220 }}
                            />
                        </div>
                    </div>
                    <button className="btn btn-primary" onClick={() => { resetForm(); setShowModal(true); }}>
                        <HiOutlinePlus /> Add Sub Category
                    </button>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : visibleSubCategories.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineRectangleGroup /></div>
                                <h3>No subcategories found</h3>
                                <p>Try changing your category or subcategory filters.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Prefix</th>
                                        <th>Brand Group</th>
                                        <th>Category</th>
                                        <th>Products</th>
                                        <th>Created</th>
                                        <th style={{ width: 120 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedSubCategories.map(sub => (
                                        <tr key={sub.id}>
                                            <td style={{ fontWeight: 600 }}>{sub.prefix}</td>
                                            <td style={{ color: 'var(--color-text-secondary)', fontWeight: 500 }}>
                                                {sub.brandGroup || <em style={{ opacity: 0.5 }}>None</em>}
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{sub.category?.name}</td>
                                            <td>
                                                <span className="badge badge-medium">
                                                    {sub._count?.products || 0} products
                                                </span>
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                {new Date(sub.createdAt).toLocaleDateString()}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '8px' }}>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => handleEdit(sub)}>
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(sub.id)}>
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

                    {visibleSubCategories.length > 0 && (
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
                                Page {currentPage} of {totalPages || 1} ({visibleSubCategories.length} subcategories)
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
                        <div className="modal animate-in" onClick={e => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2 className="modal-title">{editMode ? 'Edit Sub Category' : 'New Sub Category'}</h2>
                                <button className="modal-close" onClick={resetForm}>✕</button>
                            </div>
                            <form onSubmit={handleSubmit}>
                                <div ref={categoryFieldRef} className="form-group">
                                    <label className="form-label">Category</label>
                                    <CustomDropdown
                                        className="form-select"
                                        value={categoryId}
                                        options={categorySelectOptions}
                                        searchable
                                        searchPlaceholder="Search category..."
                                        onChange={(nextValue) => {
                                            setCategoryId(nextValue);
                                            setTimeout(() => {
                                                prefixRef.current?.focus();
                                            }, 0);
                                        }}
                                        required
                                        name="categoryId"
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Prefix</label>
                                    <input
                                        ref={prefixRef}
                                        className="form-input"
                                        type="text"
                                        value={prefix}
                                        onChange={e => handlePrefixChange(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter') return;
                                            e.preventDefault();
                                            brandGroupRef.current?.focus();
                                        }}
                                        placeholder="e.g., 3PK, 4PK, 3RB, 2RB"
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Brand Group (Optional)</label>
                                    <input
                                        ref={brandGroupRef}
                                        className="form-input"
                                        type="text"
                                        value={brandGroup}
                                        onChange={e => setBrandGroup(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter') return;
                                            e.preventDefault();
                                            (continueRef.current ?? submitRef.current)?.focus();
                                        }}
                                        placeholder="e.g., POWERLIFT, HEIYI SHOP, LOT"
                                    />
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
