'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProductStore, Product } from '@/stores/productStore';
import { useCategoryStore } from '@/stores/categoryStore';
import { SubCategory } from '@/stores/subCategoryStore';
import api from '@/lib/api';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineCube,
    HiMagnifyingGlass,
    HiOutlineEye,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';

export default function ProductsPage() {
    const {
        products, total, page, totalPages, loading, error,
        fetchProducts, createSingleProduct, createRangeProducts, createTimingProduct, updateProduct, deleteProduct,
    } = useProductStore();
    const { categories, fetchCategories } = useCategoryStore();

    const router = useRouter();

    const [showModal, setShowModal] = useState(false);
    const [mode, setMode] = useState<'single' | 'range'>('single');
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterSubCategory, setFilterSubCategory] = useState('');
    const [filterSubCategories, setFilterSubCategories] = useState<SubCategory[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('products.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });

    const [pdfMode, setPdfMode] = useState<'all' | 'category' | 'subcategory' | 'subcategory-size'>('all');
    const [pdfCategoryId, setPdfCategoryId] = useState('');
    const [pdfSubCategoryId, setPdfSubCategoryId] = useState('');
    const [pdfSubCategories, setPdfSubCategories] = useState<SubCategory[]>([]);
    const [pdfSizeFrom, setPdfSizeFrom] = useState('');
    const [pdfSizeTo, setPdfSizeTo] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);

    // Sub categories for the selected category in modal
    const [modalSubCategories, setModalSubCategories] = useState<SubCategory[]>([]);

    // Form state
    const [form, setForm] = useState({
        categoryId: '',
        subCategoryId: '',
        prefix: '',
        size: '',
        timingCode: '',
        start: '',
        end: '',
        interval: 1,
        price: 0,
        lowThreshold: 5,
        mediumThreshold: 15,
        highThreshold: 30,
    });

    // Detect timing category
    const isTimingCategory = categories.find((c) => c.id === form.categoryId)?.name?.toLowerCase() === 'timing';

    // Edit modal
    const [showEditModal, setShowEditModal] = useState(false);
    const [editProduct, setEditProduct] = useState<Product | null>(null);
    const [activeWarehouseProductId, setActiveWarehouseProductId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState({
        name: '',
        price: 0,
        lowThreshold: 0,
        mediumThreshold: 0,
        highThreshold: 0,
    });
    const createModalRef = useRef<HTMLDivElement>(null);
    const editModalRef = useRef<HTMLDivElement>(null);
    const createContinueBtnRef = useRef<HTMLButtonElement>(null);
    const editContinueBtnRef = useRef<HTMLButtonElement>(null);
    const createCancelBtnRef = useRef<HTMLButtonElement>(null);
    const createSubmitBtnRef = useRef<HTMLButtonElement>(null);
    const editCancelBtnRef = useRef<HTMLButtonElement>(null);
    const editSubmitBtnRef = useRef<HTMLButtonElement>(null);
    const createCategoryWrapRef = useRef<HTMLDivElement>(null);
    const createSubCategoryWrapRef = useRef<HTMLDivElement>(null);
    const createSizeRef = useRef<HTMLInputElement>(null);
    const createStartSizeRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('products.pageSize', String(pageSize));
    }, [pageSize]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search);
        }, 600);

        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearch]);

    const parsedPdfSizeFrom = pdfSizeFrom.trim() === '' ? undefined : Number(pdfSizeFrom.trim());
    const parsedPdfSizeTo = pdfSizeTo.trim() === '' ? undefined : Number(pdfSizeTo.trim());
    const effectiveSizeFrom = Number.isFinite(parsedPdfSizeFrom) ? parsedPdfSizeFrom : undefined;
    const effectiveSizeTo = Number.isFinite(parsedPdfSizeTo) ? parsedPdfSizeTo : undefined;

    const effectiveCategoryId = pdfMode === 'all'
        ? (filterCategory || undefined)
        : (pdfCategoryId || undefined);
    const effectiveSubCategoryId = pdfMode === 'all'
        ? (filterSubCategory || undefined)
        : (pdfMode === 'subcategory' || pdfMode === 'subcategory-size' ? (pdfSubCategoryId || undefined) : undefined);

    useEffect(() => {
        fetchProducts({
            page: currentPage,
            limit: pageSize,
            search: debouncedSearch,
            categoryId: effectiveCategoryId,
            subCategoryId: effectiveSubCategoryId,
            sizeFrom: pdfMode === 'subcategory-size' ? effectiveSizeFrom : undefined,
            sizeTo: pdfMode === 'subcategory-size' ? effectiveSizeTo : undefined,
        });
    }, [
        fetchProducts,
        currentPage,
        pageSize,
        debouncedSearch,
        effectiveCategoryId,
        effectiveSubCategoryId,
        pdfMode,
        effectiveSizeFrom,
        effectiveSizeTo,
    ]);

    // Load subcategories for the filter toolbar when filterCategory changes
    useEffect(() => {
        setFilterSubCategory('');
        if (filterCategory) {
            const cat = categories.find((c) => c.id === filterCategory);
            const isTiming = cat?.name?.toLowerCase() === 'timing';
            if (!isTiming) {
                api.get('/sub-categories', { params: { categoryId: filterCategory } })
                    .then(res => setFilterSubCategories(res.data))
                    .catch(() => setFilterSubCategories([]));
            } else {
                setFilterSubCategories([]);
            }
        } else {
            setFilterSubCategories([]);
        }
    }, [filterCategory, categories]);

    useEffect(() => {
        setPdfSubCategoryId('');
        if (pdfCategoryId) {
            api.get('/sub-categories', { params: { categoryId: pdfCategoryId } })
                .then(res => setPdfSubCategories(res.data))
                .catch(() => setPdfSubCategories([]));
        } else {
            setPdfSubCategories([]);
        }
    }, [pdfCategoryId]);

    // Load subcategories when category changes in modal
    useEffect(() => {
        if (form.categoryId && !isTimingCategory) {
            api.get('/sub-categories', { params: { categoryId: form.categoryId } })
                .then(res => setModalSubCategories(res.data))
                .catch(() => setModalSubCategories([]));
        } else {
            setModalSubCategories([]);
        }
    }, [form.categoryId, isTimingCategory]);

    useEffect(() => {
        if (!showModal) return;
        const t = setTimeout(() => {
            const categoryButton = createCategoryWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
            if (categoryButton) {
                categoryButton.focus();
                return;
            }
            const first = createModalRef.current?.querySelector<HTMLElement>('button.form-select, input.form-input, textarea.form-input');
            first?.focus();
        }, 0);
        return () => clearTimeout(t);
    }, [showModal, mode, isTimingCategory]);

    useEffect(() => {
        if (!showEditModal) return;
        const t = setTimeout(() => {
            const first = editModalRef.current?.querySelector<HTMLElement>('input.form-input, button.form-select, textarea.form-input');
            first?.focus();
        }, 0);
        return () => clearTimeout(t);
    }, [showEditModal]);

    useEffect(() => {
        const handleOutsideClick = () => {
            setActiveWarehouseProductId(null);
        };
        window.addEventListener('click', handleOutsideClick);
        return () => window.removeEventListener('click', handleOutsideClick);
    }, []);

    useEffect(() => {
        if (!showModal || !form.categoryId || isTimingCategory) return;
        const t = setTimeout(() => {
            const subCategoryButton = createSubCategoryWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
            subCategoryButton?.focus();
        }, 0);
        return () => clearTimeout(t);
    }, [showModal, form.categoryId, isTimingCategory]);

    useEffect(() => {
        if (!showModal || !form.subCategoryId || isTimingCategory) return;
        const t = setTimeout(() => {
            if (mode === 'single') {
                createSizeRef.current?.focus();
            } else {
                createStartSizeRef.current?.focus();
            }
        }, 0);
        return () => clearTimeout(t);
    }, [showModal, form.subCategoryId, isTimingCategory, mode]);

    const focusNextOnEnter = (e: React.KeyboardEvent<HTMLElement>) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const current = e.target as HTMLElement;
        const formElement = current.closest('form');
        if (!formElement) return;

        const focusables = Array.from(
            formElement.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])'),
        ).filter((el) => {
            if ((el as HTMLInputElement).type === 'hidden') return false;
            if (el.hasAttribute('disabled')) return false;
            if (el.getAttribute('aria-hidden') === 'true') return false;
            return el.offsetParent !== null || el === document.activeElement;
        });

        const index = focusables.indexOf(current);
        if (index >= 0 && index < focusables.length - 1) {
            focusables[index + 1].focus();
        }
    };

    const refreshCurrentProducts = () => {
        fetchProducts({
            page: currentPage,
            limit: pageSize,
            search: debouncedSearch,
            categoryId: effectiveCategoryId,
            subCategoryId: effectiveSubCategoryId,
            sizeFrom: pdfMode === 'subcategory-size' ? effectiveSizeFrom : undefined,
            sizeTo: pdfMode === 'subcategory-size' ? effectiveSizeTo : undefined,
        });
    };

    const playSystemBeep = () => {
        if (typeof window === 'undefined') return;
        try {
            const AudioContextClass = window.AudioContext
                || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioContextClass) return;

            const audioContext = new AudioContextClass();
            const now = audioContext.currentTime;
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.type = 'square';
            oscillator.frequency.setValueAtTime(1100, now);

            gainNode.gain.setValueAtTime(0.0001, now);
            gainNode.gain.exponentialRampToValueAtTime(0.25, now + 0.01);
            gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
            gainNode.gain.setValueAtTime(0.0001, now + 0.16);
            gainNode.gain.exponentialRampToValueAtTime(0.25, now + 0.17);
            gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            oscillator.start(now);
            oscillator.stop(now + 0.3);
            oscillator.onended = () => {
                void audioContext.close();
            };
        } catch {
            // Ignore audio errors; visual feedback still applies.
        }
    };

    const focusAndHighlightSizeInput = () => {
        setTimeout(() => {
            const sizeInput = createSizeRef.current;
            if (!sizeInput) return;
            sizeInput.focus();
            sizeInput.select();
        }, 0);
    };

    const notifyEmptySize = () => {
        playSystemBeep();
        toast.error('Size textbox cannot be empty');
        focusAndHighlightSizeInput();
    };

    const submitCreate = async (closeAfterSubmit: boolean) => {
        try {
            if (isTimingCategory) {
                if (!form.timingCode.trim()) return toast.error('Timing code is required');
                await createTimingProduct({
                    categoryId: form.categoryId,
                    timingCode: form.timingCode.trim(),
                    price: form.price,
                    lowThreshold: form.lowThreshold,
                    mediumThreshold: form.mediumThreshold,
                    highThreshold: form.highThreshold,
                });
                toast.success('Timing product created!');
            } else if (mode === 'single') {
                if (!form.subCategoryId) return toast.error('Please select a subcategory');
                const size = Number(form.size);
                if (!Number.isFinite(size) || size <= 0) return toast.error('Please enter a valid size');
                const selectedSub = modalSubCategories.find(s => s.id === form.subCategoryId);
                await createSingleProduct({
                    categoryId: form.categoryId,
                    subCategoryId: form.subCategoryId,
                    prefix: selectedSub?.prefix || form.prefix,
                    size,
                    price: form.price,
                    lowThreshold: form.lowThreshold,
                    mediumThreshold: form.mediumThreshold,
                    highThreshold: form.highThreshold,
                });
                toast.success('Product created!');
            } else {
                if (!form.subCategoryId) return toast.error('Please select a subcategory');
                const start = Number(form.start);
                const end = Number(form.end);
                if (!Number.isFinite(start) || !Number.isFinite(end) || start <= 0 || end <= 0) {
                    return toast.error('Please enter a valid size range');
                }
                const selectedSub = modalSubCategories.find(s => s.id === form.subCategoryId);
                await createRangeProducts({
                    categoryId: form.categoryId,
                    subCategoryId: form.subCategoryId,
                    prefix: selectedSub?.prefix || form.prefix,
                    start,
                    end,
                    interval: form.interval,
                    price: form.price,
                    lowThreshold: form.lowThreshold,
                    mediumThreshold: form.mediumThreshold,
                    highThreshold: form.highThreshold,
                });
                toast.success('Range products created!');
            }

            if (closeAfterSubmit) {
                setShowModal(false);
                setForm({ categoryId: '', subCategoryId: '', prefix: '', size: '', timingCode: '', start: '', end: '', interval: 1, price: 0, lowThreshold: 5, mediumThreshold: 15, highThreshold: 30 });
            } else {
                setForm((prev) => ({
                    ...prev,
                    timingCode: '',
                    size: '',
                    start: '',
                    end: '',
                }));

                setTimeout(() => {
                    if (isTimingCategory) {
                        const timingInput = createModalRef.current?.querySelector<HTMLInputElement>('input[placeholder="e.g., timing4Ujx, 112XL, H5M-900"]');
                        timingInput?.focus();
                    } else if (mode === 'single') {
                        createSizeRef.current?.focus();
                    } else {
                        createStartSizeRef.current?.focus();
                    }
                }, 0);
            }

            refreshCurrentProducts();
        } catch (err: any) {
            const errorMessage = err?.message || 'Failed to create product';
            toast.error(errorMessage);

            const isDuplicateEntry = /already exists|duplicate/i.test(errorMessage);
            if (!isTimingCategory && mode === 'single' && isDuplicateEntry) {
                playSystemBeep();
                focusAndHighlightSizeInput();
            }
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitCreate(true);
    };

    const handleCreateAndContinue = async () => {
        await submitCreate(false);
    };

    const submitEdit = async (closeAfterSubmit: boolean) => {
        if (!editProduct) return;
        try {
            await updateProduct(editProduct.id, editForm);
            toast.success('Product updated!');

            if (closeAfterSubmit) {
                setShowEditModal(false);
            } else {
                setTimeout(() => {
                    const first = editModalRef.current?.querySelector<HTMLInputElement>('input.form-input');
                    first?.focus();
                }, 0);
            }

            refreshCurrentProducts();
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitEdit(true);
    };

    const handleEditAndContinue = async () => {
        await submitEdit(false);
    };

    const openEdit = (product: Product) => {
        setEditProduct(product);
        setEditForm({
            name: product.name,
            price: Number(product.price),
            lowThreshold: product.lowThreshold,
            mediumThreshold: product.mediumThreshold,
            highThreshold: product.highThreshold,
        });
        setShowEditModal(true);
    };

    const handleDeactivate = async (id: string, currentStock: number) => {
        if (currentStock > 0) {
            toast.error('Cannot delete a product with stock greater than 0. Please reduce stock first.');
            return;
        }
        if (!confirm('Delete this product? This action cannot be undone.')) return;
        try {
            await deleteProduct(id);
            toast.success('Product deleted');
            fetchProducts({
                page: currentPage,
                limit: pageSize,
                search: debouncedSearch,
                categoryId: effectiveCategoryId,
                subCategoryId: effectiveSubCategoryId,
                sizeFrom: pdfMode === 'subcategory-size' ? effectiveSizeFrom : undefined,
                sizeTo: pdfMode === 'subcategory-size' ? effectiveSizeTo : undefined,
            });
        } catch (err: any) {
            toast.error(err.message);
        }
    };

    const getStatusBadge = (status?: string) => {
        if (status === 'HIGH') return <span className="badge badge-high"><span className="badge-dot" /> HIGH</span>;
        if (status === 'MEDIUM') return <span className="badge badge-medium"><span className="badge-dot" /> MEDIUM</span>;
        return <span className="badge badge-low"><span className="badge-dot" /> LOW</span>;
    };

    const parseProductSortKey = (productName: string) => {
        const normalized = productName.trim();
        const match = normalized.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?))?$/);
        const base = (match?.[1] ?? normalized).trim();
        const sizeRaw = match?.[2];
        const size = sizeRaw != null ? Number(sizeRaw) : Number.POSITIVE_INFINITY;
        return {
            base,
            size: Number.isFinite(size) ? size : Number.POSITIVE_INFINITY,
            normalized,
        };
    };

    const sortedProducts = useMemo(() => {
        return [...products].sort((a, b) => {
            const aSubCategory = (a.subCategory?.prefix ?? '').trim();
            const bSubCategory = (b.subCategory?.prefix ?? '').trim();

            if (aSubCategory && !bSubCategory) return -1;
            if (!aSubCategory && bSubCategory) return 1;

            const subCategoryCompare = aSubCategory.localeCompare(bSubCategory, undefined, {
                numeric: true,
                sensitivity: 'base',
            });
            if (subCategoryCompare !== 0) return subCategoryCompare;

            const aKey = parseProductSortKey(a.name);
            const bKey = parseProductSortKey(b.name);

            const baseCompare = aKey.base.localeCompare(bKey.base, undefined, {
                numeric: true,
                sensitivity: 'base',
            });
            if (baseCompare !== 0) return baseCompare;

            if (aKey.size !== bKey.size) return aKey.size - bKey.size;

            return aKey.normalized.localeCompare(bKey.normalized, undefined, {
                numeric: true,
                sensitivity: 'base',
            });
        });
    }, [products]);

    const categoryFilterOptions = [
        { value: '', label: 'All Categories' },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
    ];

    const subCategoryFilterOptions = [
        { value: '', label: 'All Sub-Cats' },
        ...filterSubCategories.map((sc) => ({ value: sc.id, label: sc.prefix })),
    ];

    const categoryModalOptions = [
        { value: '', label: 'Select category' },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
    ];

    const subCategoryModalOptions = [
        { value: '', label: 'Select subcategory' },
        ...modalSubCategories.map((s) => ({ value: s.id, label: s.prefix })),
    ];

    const pdfModeOptions = [
        { value: 'all', label: 'All products (current filters)' },
        { value: 'category', label: 'By category' },
        { value: 'subcategory', label: 'By sub-category' },
        { value: 'subcategory-size', label: 'Sub-category + size range' },
    ];

    const pdfCategoryOptions = [
        { value: '', label: 'Select category' },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
    ];

    const pdfSubCategoryOptions = [
        { value: '', label: 'Select sub-category' },
        ...pdfSubCategories.map((s) => ({ value: s.id, label: s.prefix })),
    ];

    const pdfCategoryLabel = categories.find((c) => c.id === pdfCategoryId)?.name || '—';
    const pdfSubCategoryLabel = pdfSubCategories.find((s) => s.id === pdfSubCategoryId)?.prefix || '—';

    const pdfFilterSummary = (() => {
        if (pdfMode === 'all') {
            return `Mode: All products (current filters) | Search: ${search.trim() || '—'} | Category: ${categories.find((c) => c.id === filterCategory)?.name || 'All'} | Sub-category: ${filterSubCategories.find((s) => s.id === filterSubCategory)?.prefix || 'All'}`;
        }
        if (pdfMode === 'category') {
            return `Mode: Category | Category: ${pdfCategoryLabel}`;
        }
        if (pdfMode === 'subcategory') {
            return `Mode: Sub-category | Category: ${pdfCategoryLabel} | Sub-category: ${pdfSubCategoryLabel}`;
        }
        const from = pdfSizeFrom.trim();
        const to = pdfSizeTo.trim();
        const sizeText = from && to ? `${from} to ${to}` : 'Not set (all sizes)';
        return `Mode: Sub-category + size range | Category: ${pdfCategoryLabel} | Sub-category: ${pdfSubCategoryLabel} | Size: ${sizeText}`;
    })();

    const handleDownloadPdf = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPdfLoading(true);
        try {
            const needsCategory = pdfMode !== 'all';
            const needsSubCategory = pdfMode === 'subcategory' || pdfMode === 'subcategory-size';

            if (needsCategory && !pdfCategoryId) {
                toast.error('Select a category');
                return;
            }
            if (needsSubCategory && !pdfSubCategoryId) {
                toast.error('Select a sub-category');
                return;
            }

            let params: Record<string, any> = {
                theme,
                printMode,
            };
            let title = 'Products';
            let subtitle = '';

            if (pdfMode === 'all') {
                params = {
                    ...params,
                    search: search || undefined,
                    categoryId: filterCategory || undefined,
                    subCategoryId: filterSubCategory || undefined,
                };
                title = 'Products (Filtered)';
            }

            if (pdfMode === 'category') {
                params.categoryId = pdfCategoryId;
                title = 'Products by Category';
                subtitle = categories.find((c) => c.id === pdfCategoryId)?.name ?? '';
            }

            if (pdfMode === 'subcategory' || pdfMode === 'subcategory-size') {
                params.categoryId = pdfCategoryId;
                params.subCategoryId = pdfSubCategoryId;
                title = 'Products by Sub-Category';
                subtitle = pdfSubCategories.find((s) => s.id === pdfSubCategoryId)?.prefix ?? '';
            }

            if (pdfMode === 'subcategory-size') {
                const fromRaw = pdfSizeFrom.trim();
                const toRaw = pdfSizeTo.trim();
                if ((fromRaw && !toRaw) || (!fromRaw && toRaw)) {
                    toast.error('Enter both From and To sizes, or leave both empty');
                    return;
                }
                if (fromRaw && toRaw) {
                    const from = Number(fromRaw);
                    const to = Number(toRaw);
                    if (!Number.isFinite(from) || !Number.isFinite(to)) {
                        toast.error('Enter valid size range');
                        return;
                    }
                    const min = Math.min(from, to);
                    const max = Math.max(from, to);
                    params.sizeFrom = min;
                    params.sizeTo = max;
                    subtitle = `${subtitle} (${min} - ${max})`;
                }
            }

            params.title = title;
            if (subtitle) params.subtitle = subtitle;

            const { data } = await api.get('/products/pdf/export', {
                params,
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `products-${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || 'Failed to generate PDF');
        } finally {
            setPdfLoading(false);
        }
    };

    const handlePrintPdf = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPrintLoading(true);
        try {
            const needsCategory = pdfMode !== 'all';
            const needsSubCategory = pdfMode === 'subcategory' || pdfMode === 'subcategory-size';

            if (needsCategory && !pdfCategoryId) {
                toast.error('Select a category');
                return;
            }
            if (needsSubCategory && !pdfSubCategoryId) {
                toast.error('Select a sub-category');
                return;
            }

            let params: Record<string, any> = {
                theme,
                printMode,
            };
            let title = 'Products';
            let subtitle = '';

            if (pdfMode === 'all') {
                params = {
                    ...params,
                    search: search || undefined,
                    categoryId: filterCategory || undefined,
                    subCategoryId: filterSubCategory || undefined,
                };
                title = 'Products (Filtered)';
            }

            if (pdfMode === 'category') {
                params.categoryId = pdfCategoryId;
                title = 'Products by Category';
                subtitle = categories.find((c) => c.id === pdfCategoryId)?.name ?? '';
            }

            if (pdfMode === 'subcategory' || pdfMode === 'subcategory-size') {
                params.categoryId = pdfCategoryId;
                params.subCategoryId = pdfSubCategoryId;
                title = 'Products by Sub-Category';
                subtitle = pdfSubCategories.find((s) => s.id === pdfSubCategoryId)?.prefix ?? '';
            }

            if (pdfMode === 'subcategory-size') {
                const fromRaw = pdfSizeFrom.trim();
                const toRaw = pdfSizeTo.trim();
                if ((fromRaw && !toRaw) || (!fromRaw && toRaw)) {
                    toast.error('Enter both From and To sizes, or leave both empty');
                    return;
                }
                if (fromRaw && toRaw) {
                    const from = Number(fromRaw);
                    const to = Number(toRaw);
                    if (!Number.isFinite(from) || !Number.isFinite(to)) {
                        toast.error('Enter valid size range');
                        return;
                    }
                    const min = Math.min(from, to);
                    const max = Math.max(from, to);
                    params.sizeFrom = min;
                    params.sizeTo = max;
                    subtitle = `${subtitle} (${min} - ${max})`;
                }
            }

            params.title = title;
            if (subtitle) params.subtitle = subtitle;

            const { data } = await api.get('/products/pdf/export', {
                params,
                responseType: 'blob',
            });

            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || 'Failed to open PDF');
        } finally {
            setPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Products" subtitle="Manage your product inventory — single and range creation modes" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search products or warehouse..."
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); }}
                            />
                        </div>
                        <CustomDropdown
                            className="form-select"
                            value={filterCategory}
                            options={categoryFilterOptions}
                            searchable
                            searchPlaceholder="Search category..."
                            onChange={(nextValue) => { setFilterCategory(nextValue); setCurrentPage(1); }}
                            style={{ width: 180 }}
                        />
                        {filterSubCategories.length > 0 && (
                            <CustomDropdown
                                className="form-select"
                                value={filterSubCategory}
                                options={subCategoryFilterOptions}
                                searchable
                                searchPlaceholder="Search subcategory..."
                                onChange={(nextValue) => { setFilterSubCategory(nextValue); setCurrentPage(1); }}
                                style={{ width: 160 }}
                            />
                        )}
                    </div>
                    <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                        <HiOutlinePlus /> Add Product
                    </button>
                </div>

                <div className="card" style={{ marginBottom: 16 }}>
                    <div className="card-header">
                        <h2 className="card-title">Export Products PDF</h2>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                        <CustomDropdown
                            className="form-select"
                            value={pdfMode}
                            options={pdfModeOptions}
                            onChange={(value) => {
                                setPdfMode(value as typeof pdfMode);
                                setCurrentPage(1);
                            }}
                            style={{ width: 260 }}
                        />

                        {(pdfMode === 'category' || pdfMode === 'subcategory' || pdfMode === 'subcategory-size') && (
                            <CustomDropdown
                                className="form-select"
                                value={pdfCategoryId}
                                options={pdfCategoryOptions}
                                searchable
                                searchPlaceholder="Search category..."
                                onChange={(value) => {
                                    setPdfCategoryId(value);
                                    setCurrentPage(1);
                                }}
                                style={{ width: 200 }}
                            />
                        )}

                        {(pdfMode === 'subcategory' || pdfMode === 'subcategory-size') && (
                            <CustomDropdown
                                className="form-select"
                                value={pdfSubCategoryId}
                                options={pdfSubCategoryOptions}
                                searchable
                                searchPlaceholder="Search subcategory..."
                                onChange={(value) => {
                                    setPdfSubCategoryId(value);
                                    setCurrentPage(1);
                                }}
                                style={{ width: 180 }}
                            />
                        )}

                        {pdfMode === 'subcategory-size' && (
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <input
                                    className="form-input"
                                    type="number"
                                    placeholder="From"
                                    value={pdfSizeFrom}
                                    onChange={(e) => {
                                        setPdfSizeFrom(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    style={{ width: 90 }}
                                />
                                <span style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>to</span>
                                <input
                                    className="form-input"
                                    type="number"
                                    placeholder="To"
                                    value={pdfSizeTo}
                                    onChange={(e) => {
                                        setPdfSizeTo(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    style={{ width: 90 }}
                                />
                            </div>
                        )}

                        <button className="btn btn-secondary" onClick={handleDownloadPdf} disabled={pdfLoading}>
                            {pdfLoading ? 'Generating...' : 'Download PDF'}
                        </button>
                        <button className="btn btn-secondary" onClick={handlePrintPdf} disabled={printLoading}>
                            <HiOutlinePrinter /> {printLoading ? 'Opening...' : 'Print'}
                        </button>
                    </div>
                    <div style={{ marginTop: 10, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                        Selected filters: {pdfFilterSummary}
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : products.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineCube /></div>
                                <h3>No products found</h3>
                                <p>Create products using single or range mode to get started.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Category</th>
                                        <th>Sub Category</th>
                                        <th>Warehouse</th>
                                        <th>Price</th>
                                        <th>Stock</th>
                                        <th>Status</th>
                                        <th style={{ width: 150 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sortedProducts.map((p) => (
                                        <tr key={p.id}>
                                            <td style={{ fontWeight: 600 }}>{p.name}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{p.category?.name}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{(p as any).subCategory?.prefix ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                <div style={{ position: 'relative' }}>
                                                    {p.warehouse ? (
                                                        (p as any).warehouses && (p as any).warehouses.length > 1 ? (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setActiveWarehouseProductId(activeWarehouseProductId === p.id ? null : p.id);
                                                                }}
                                                                className="btn btn-secondary btn-sm"
                                                                style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '4px',
                                                                    padding: '4px 8px',
                                                                    fontSize: '12px',
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer',
                                                                    whiteSpace: 'nowrap',
                                                                    backgroundColor: 'var(--color-primary-light, rgba(59, 130, 246, 0.1))',
                                                                    color: 'var(--color-primary, #3b82f6)',
                                                                    border: '1px solid var(--color-primary, #3b82f6)',
                                                                }}
                                                            >
                                                                {(p as any).warehouses[0].warehouse} (+{(p as any).warehouses.length - 1})
                                                                <span style={{ fontSize: '10px', opacity: 0.8 }}>▼</span>
                                                            </button>
                                                        ) : (
                                                            <span style={{ fontSize: '13px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
                                                                {((p as any).warehouses && (p as any).warehouses[0]) ? (p as any).warehouses[0].warehouse : p.warehouse}
                                                            </span>
                                                        )
                                                    ) : (
                                                        '—'
                                                    )}

                                                    {activeWarehouseProductId === p.id && (
                                                        <div
                                                            onClick={(e) => e.stopPropagation()}
                                                            style={{
                                                                position: 'absolute',
                                                                top: '100%',
                                                                left: 0,
                                                                zIndex: 100,
                                                                background: 'var(--color-bg-primary)',
                                                                border: '1px solid var(--color-border)',
                                                                borderRadius: 'var(--radius-sm)',
                                                                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                                                padding: '10px 14px',
                                                                minWidth: '180px',
                                                                marginTop: '6px'
                                                            }}
                                                        >
                                                            <h4 style={{ margin: '0 0 8px 0', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-text-muted)', letterSpacing: '0.05em' }}>
                                                                Stock Breakdown
                                                            </h4>
                                                            {(p as any).warehouses && (p as any).warehouses.length > 0 ? (
                                                                (p as any).warehouses.map((w: any) => (
                                                                    <div
                                                                        key={w.warehouse}
                                                                        style={{
                                                                            display: 'flex',
                                                                            justifyContent: 'space-between',
                                                                            fontSize: '12px',
                                                                            padding: '6px 0',
                                                                            borderBottom: '1px solid var(--color-border)',
                                                                            color: 'var(--color-text-primary)'
                                                                        }}
                                                                    >
                                                                        <span style={{ fontWeight: 500 }}>{w.warehouse}</span>
                                                                        <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                                                                            {w.stock} stock
                                                                        </span>
                                                                    </div>
                                                                ))
                                                            ) : (
                                                                <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                                                                    No warehouse stock found
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td>Rs. {Number(p.price).toFixed(2)}</td>
                                            <td style={{ fontWeight: 600 }}>{p.currentStock}</td>
                                            <td>{getStatusBadge(p.stockStatus)}</td>
                                        <td>
                                                <div style={{ display: 'flex', gap: '8px' }}>
                                                    <button className="btn btn-secondary btn-sm" title="View Details" onClick={() => router.push(`/products/${p.id}`)}>  
                                                        <HiOutlineEye />
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}>
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => handleDeactivate(p.id, p.currentStock)}>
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

                    {/* Pagination */}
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
                            onClick={() => setCurrentPage((p) => p - 1)}
                        >
                            Previous
                        </button>
                        <span className="pagination-info">
                            Page {page} of {totalPages} ({total} products)
                        </span>
                        <button
                            className="pagination-btn"
                            disabled={currentPage >= totalPages}
                            onClick={() => setCurrentPage((p) => p + 1)}
                        >
                            Next
                        </button>
                    </div>
                </div>

                {/* Create Modal */}
                {showModal && (
                    <div className="modal-overlay">
                        <div ref={createModalRef} className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Create Product</h2>
                                <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
                            </div>

                            {/* Tabs — hide Range Mode for timing category */}
                            <div className="tabs">
                                <button className={`tab ${mode === 'single' ? 'active' : ''}`} onClick={() => setMode('single')}>
                                    {isTimingCategory ? 'Timing Mode' : 'Single Mode'}
                                </button>
                                {!isTimingCategory && (
                                    <button className={`tab ${mode === 'range' ? 'active' : ''}`} onClick={() => setMode('range')}>
                                        Range Mode
                                    </button>
                                )}
                            </div>

                            <form onSubmit={handleCreate}>
                                <div className="form-row">
                                    <div ref={createCategoryWrapRef} className="form-group">
                                        <label className="form-label">Category</label>
                                        <CustomDropdown
                                            className="form-select"
                                            value={form.categoryId}
                                            options={categoryModalOptions}
                                            searchable
                                            searchPlaceholder="Search category..."
                                            onChange={(nextValue) => setForm({ ...form, categoryId: nextValue, subCategoryId: '', prefix: '', timingCode: '' })}
                                            required
                                            name="categoryId"
                                        />
                                    </div>
                                    {!isTimingCategory && (
                                        <div ref={createSubCategoryWrapRef} className="form-group">
                                            <label className="form-label">Sub Category</label>
                                            <CustomDropdown
                                                className="form-select"
                                                value={form.subCategoryId}
                                                options={subCategoryModalOptions}
                                                searchable
                                                searchPlaceholder="Search subcategory..."
                                                onChange={(nextValue) => {
                                                    const sub = modalSubCategories.find((s) => s.id === nextValue);
                                                    setForm({ ...form, subCategoryId: nextValue, prefix: sub?.prefix || '' });
                                                }}
                                                required
                                                name="subCategoryId"
                                            />
                                        </div>
                                    )}
                                </div>

                                {isTimingCategory ? (
                                    /* Timing-specific fields */
                                    <div className="form-group">
                                        <label className="form-label">Timing Code</label>
                                        <input
                                            className="form-input"
                                            type="text"
                                            placeholder="e.g., timing4Ujx, 112XL, H5M-900"
                                            value={form.timingCode}
                                            onChange={(e) => setForm({ ...form, timingCode: e.target.value })}
                                            onKeyDown={focusNextOnEnter}
                                            required
                                        />
                                    </div>
                                ) : mode === 'single' ? (
                                    <div className="form-group">
                                        <label className="form-label">Size</label>
                                        <input
                                            ref={createSizeRef}
                                            className="form-input"
                                            type="number"
                                            value={form.size}
                                            onChange={(e) => setForm({ ...form, size: e.target.value })}
                                            onKeyDown={(e) => {
                                                if (e.key !== 'Enter' && e.key !== 'Tab') return;
                                                if (!form.size.trim()) {
                                                    e.preventDefault();
                                                    notifyEmptySize();
                                                    return;
                                                }
                                                if (e.key === 'Enter') {
                                                    focusNextOnEnter(e);
                                                }
                                            }}
                                            required
                                        />
                                    </div>
                                ) : (
                                    <div className="form-row">
                                        <div className="form-group">
                                            <label className="form-label">Start Size</label>
                                            <input ref={createStartSizeRef} className="form-input" type="number" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} onKeyDown={focusNextOnEnter} required />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">End Size</label>
                                            <input className="form-input" type="number" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} onKeyDown={focusNextOnEnter} required />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">Interval</label>
                                            <input className="form-input" type="number" value={form.interval} onChange={(e) => setForm({ ...form, interval: +e.target.value })} onKeyDown={focusNextOnEnter} min={1} required />
                                        </div>
                                    </div>
                                )}

                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label">Low Threshold</label>
                                        <input
                                            className="form-input"
                                            type="number"
                                            value={form.lowThreshold}
                                            onChange={(e) => setForm({ ...form, lowThreshold: +e.target.value })}
                                            onFocus={() => {
                                                if (!isTimingCategory && mode === 'single' && !form.size.trim()) {
                                                    notifyEmptySize();
                                                }
                                            }}
                                            onKeyDown={focusNextOnEnter}
                                            required
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Medium Threshold</label>
                                        <input className="form-input" type="number" value={form.mediumThreshold} onChange={(e) => setForm({ ...form, mediumThreshold: +e.target.value })} onKeyDown={focusNextOnEnter} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">High Threshold</label>
                                        <input className="form-input" type="number" value={form.highThreshold} onChange={(e) => setForm({ ...form, highThreshold: +e.target.value })} onKeyDown={focusNextOnEnter} required />
                                    </div>
                                </div>

                                <div className="modal-actions">
                                    <button
                                        ref={createContinueBtnRef}
                                        type="button"
                                        className="btn btn-success"
                                        onClick={() => void handleCreateAndContinue()}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'ArrowRight') return;
                                            e.preventDefault();
                                            createSubmitBtnRef.current?.focus();
                                        }}
                                    >
                                        Add & Continue
                                    </button>
                                    <button
                                        ref={createSubmitBtnRef}
                                        type="submit"
                                        className="btn btn-primary"
                                        onKeyDown={(e) => {
                                            if (e.key === 'ArrowLeft') {
                                                e.preventDefault();
                                                createContinueBtnRef.current?.focus();
                                                return;
                                            }
                                            if (e.key === 'ArrowRight') {
                                                e.preventDefault();
                                                createCancelBtnRef.current?.focus();
                                            }
                                        }}
                                    >
                                        Create
                                    </button>
                                    <button
                                        ref={createCancelBtnRef}
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setShowModal(false)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'ArrowLeft') return;
                                            e.preventDefault();
                                            createSubmitBtnRef.current?.focus();
                                        }}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Edit Modal */}
                {showEditModal && editProduct && (
                    <div className="modal-overlay">
                        <div ref={editModalRef} className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Edit {editProduct.name}</h2>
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
                                        onKeyDown={focusNextOnEnter}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Price</label>
                                    <input className="form-input" type="number" step="0.01" value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: +e.target.value })} onKeyDown={focusNextOnEnter} required />
                                </div>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label">Low Threshold</label>
                                        <input className="form-input" type="number" value={editForm.lowThreshold} onChange={(e) => setEditForm({ ...editForm, lowThreshold: +e.target.value })} onKeyDown={focusNextOnEnter} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Medium Threshold</label>
                                        <input className="form-input" type="number" value={editForm.mediumThreshold} onChange={(e) => setEditForm({ ...editForm, mediumThreshold: +e.target.value })} onKeyDown={focusNextOnEnter} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">High Threshold</label>
                                        <input className="form-input" type="number" value={editForm.highThreshold} onChange={(e) => setEditForm({ ...editForm, highThreshold: +e.target.value })} onKeyDown={focusNextOnEnter} required />
                                    </div>
                                </div>
                                <div className="modal-actions">
                                    <button
                                        ref={editContinueBtnRef}
                                        type="button"
                                        className="btn btn-success"
                                        onClick={() => void handleEditAndContinue()}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'ArrowRight') return;
                                            e.preventDefault();
                                            editSubmitBtnRef.current?.focus();
                                        }}
                                    >
                                        Update & Continue
                                    </button>
                                    <button
                                        ref={editSubmitBtnRef}
                                        type="submit"
                                        className="btn btn-primary"
                                        onKeyDown={(e) => {
                                            if (e.key === 'ArrowLeft') {
                                                e.preventDefault();
                                                editContinueBtnRef.current?.focus();
                                                return;
                                            }
                                            if (e.key === 'ArrowRight') {
                                                e.preventDefault();
                                                editCancelBtnRef.current?.focus();
                                            }
                                        }}
                                    >
                                        Update
                                    </button>
                                    <button
                                        ref={editCancelBtnRef}
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setShowEditModal(false)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'ArrowLeft') return;
                                            e.preventDefault();
                                            editSubmitBtnRef.current?.focus();
                                        }}
                                    >
                                        Cancel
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
