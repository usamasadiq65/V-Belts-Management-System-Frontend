'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useStockStore } from '@/stores/stockStore';
import { Product } from '@/stores/productStore';
import { useCategoryStore } from '@/stores/categoryStore';
import { useSubCategoryStore } from '@/stores/subCategoryStore';
import { useWarehouseStore } from '@/stores/warehouseStore';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';
import axios from 'axios';
import {
    HiOutlineArrowDownTray,
    HiOutlineArrowUpTray,
    HiOutlineArchiveBox,
    HiOutlinePencil,
    HiMagnifyingGlass,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';

export default function StockPage() {
    const { movements, total, page, totalPages, totalIn, totalOut, loading, error, fetchMovements, stockIn, stockOut, updateMovement } = useStockStore();
    const { categories, fetchCategories } = useCategoryStore();
    const { subCategories, fetchSubCategories } = useSubCategoryStore();
    const { warehouses, fetchWarehouses } = useWarehouseStore();

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 50;
        const stored = window.localStorage.getItem('stock.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 50;
    });
    const [showModal, setShowModal] = useState(false);
    const [modalType, setModalType] = useState<'in' | 'out'>('in');
    const [modalProducts, setModalProducts] = useState<Product[]>([]);
    const [subCategoryWithSizeList, setSubCategoryWithSizeList] = useState<Array<{ subCategoryId: string; sizeValue: number; prefix: string }>>([]);
    const [remainingStockSummary, setRemainingStockSummary] = useState<{ totalRemaining: number; singleName: string | null }>({
        totalRemaining: 0,
        singleName: null,
    });
    const [refreshStatsTrigger, setRefreshStatsTrigger] = useState(0);
    const [editingMovementId, setEditingMovementId] = useState<string | null>(null);
    const [selectedProduct, setSelectedProduct] = useState('');
    const [productHighlight, setProductHighlight] = useState(-1);
    const [quantity, setQuantity] = useState('');
    const [filterType, setFilterType] = useState('');
    const [movementSearch, setMovementSearch] = useState('');
    const [debouncedMovementSearch, setDebouncedMovementSearch] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterSubCategory, setFilterSubCategory] = useState('');
    const [filterSubCategoryWithSize, setFilterSubCategoryWithSize] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [productSearch, setProductSearch] = useState('');
    const [debouncedProductSearch, setDebouncedProductSearch] = useState('');
    const [modalProductsLoading, setModalProductsLoading] = useState(false);
    const [modalCategory, setModalCategory] = useState('');
    const [modalSubCategory, setModalSubCategory] = useState('');
    const [modalWarehouse, setModalWarehouse] = useState('');
    const [modalSubCategories, setModalSubCategories] = useState<Array<{ id: string; prefix: string }>>([]);
    const [movementDate, setMovementDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const dateFromRef = useRef<HTMLInputElement>(null);
    const dateToRef = useRef<HTMLInputElement>(null);
    const modalProductInputRef = useRef<HTMLInputElement>(null);
    const modalProductListRef = useRef<HTMLDivElement>(null);
    const modalQuantityRef = useRef<HTMLInputElement>(null);
    const modalDateRef = useRef<HTMLInputElement>(null);
    const modalCategoryWrapRef = useRef<HTMLDivElement>(null);
    const modalSubCategoryWrapRef = useRef<HTMLDivElement>(null);
    const modalWarehouseWrapRef = useRef<HTMLDivElement>(null);
    const modalCancelRef = useRef<HTMLButtonElement>(null);
    const modalActionRef = useRef<HTMLButtonElement>(null);
    const modalSaveRef = useRef<HTMLButtonElement>(null);

    const handleModalActionArrowKeys = (
        e: React.KeyboardEvent<HTMLButtonElement>,
        leftTarget?: React.RefObject<HTMLButtonElement | null>,
        rightTarget?: React.RefObject<HTMLButtonElement | null>,
    ) => {
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            leftTarget?.current?.focus();
            return;
        }
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            rightTarget?.current?.focus();
        }
    };

    const playUnavailableBeep = () => {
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
            // Ignore audio failures and keep toast feedback.
        }
    };

    const notifyUnavailableSize = (message: string) => {
        playUnavailableBeep();
        toast.error(message);
        setTimeout(() => {
            modalProductInputRef.current?.focus();
            modalProductInputRef.current?.select();
        }, 0);
    };

    const notifyEmptyQuantity = () => {
        playUnavailableBeep();
        toast.error('Quantity cannot be empty');
        setTimeout(() => {
            modalQuantityRef.current?.focus();
            modalQuantityRef.current?.select();
        }, 0);
    };

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('stock.pageSize', String(pageSize));
    }, [pageSize]);

    useEffect(() => {
        fetchCategories();
        fetchWarehouses({ page: 1, limit: 200 });
    }, [fetchCategories, fetchWarehouses]);

    useEffect(() => {
        const loadRemainingSummary = async () => {
            try {
                const { data } = await api.get('/products/remaining-summary', {
                    params: {
                        categoryId: filterCategory || undefined,
                        subCategoryId: filterSubCategory || undefined,
                        subCategoryWithSize: filterSubCategoryWithSize || undefined,
                        search: debouncedMovementSearch.trim() || undefined,
                    },
                });
                setRemainingStockSummary(data ?? { totalRemaining: 0, singleName: null });
            } catch (err) {
                console.error('Failed to load remaining stock summary:', err);
                setRemainingStockSummary({ totalRemaining: 0, singleName: null });
            }
        };
        void loadRemainingSummary();
    }, [filterCategory, filterSubCategory, filterSubCategoryWithSize, debouncedMovementSearch, refreshStatsTrigger]);

    useEffect(() => {
        const loadSubCategoriesSizes = async () => {
            try {
                const { data } = await api.get('/products/sub-categories-sizes', {
                    params: {
                        categoryId: filterCategory || undefined,
                        subCategoryId: filterSubCategory || undefined,
                    },
                });
                setSubCategoryWithSizeList(data ?? []);
            } catch (err) {
                console.error('Failed to load subcategory sizes:', err);
                setSubCategoryWithSizeList([]);
            }
        };
        void loadSubCategoriesSizes();
    }, [filterCategory, filterSubCategory]);

    useEffect(() => {
        fetchSubCategories(filterCategory || undefined);
    }, [fetchSubCategories, filterCategory]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedMovementSearch(movementSearch);
        }, 600);

        return () => window.clearTimeout(timer);
    }, [movementSearch]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedProductSearch(productSearch);
        }, 500);

        return () => window.clearTimeout(timer);
    }, [productSearch]);

    const filterParams = useMemo(() => ({
        type: filterType || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: debouncedMovementSearch.trim() || undefined,
        categoryId: filterCategory || undefined,
        subCategoryId: filterSubCategory || undefined,
        subCategoryWithSize: filterSubCategoryWithSize || undefined,
    }), [filterType, dateFrom, dateTo, debouncedMovementSearch, filterCategory, filterSubCategory, filterSubCategoryWithSize]);

    useEffect(() => {
        fetchMovements({
            page: currentPage,
            limit: pageSize,
            ...filterParams,
        });
    }, [fetchMovements, currentPage, pageSize, filterParams]);

    const getProductStockInWarehouse = (p: Product, warehouseName: string) => {
        if (!warehouseName) return Number(p.currentStock) || 0;
        const entry = p.warehouses?.find(
            (w) => w.warehouse.trim().toLowerCase() === warehouseName.trim().toLowerCase()
        );
        return entry ? Number(entry.stock) || 0 : 0;
    };

    const submitStockMovement = async (closeAfterSubmit: boolean) => {
        if (!selectedProduct) {
            if (productSearch.trim()) {
                notifyUnavailableSize('This size is unavailable');
                return;
            }
            return toast.error('Select a product');
        }
        if (!modalWarehouse) return toast.error('Select a warehouse');
        const parsedQuantity = Number(quantity);
        if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0 || !Number.isInteger(parsedQuantity)) {
            return toast.error('Quantity must be a positive integer');
        }

        const selectedProductObj = modalProducts.find((p) => p.id === selectedProduct);
        if (modalType === 'out' && modalWarehouse && selectedProductObj && !editingMovementId) {
            const availableInWh = getProductStockInWarehouse(selectedProductObj, modalWarehouse);
            if (parsedQuantity > availableInWh) {
                toast.error(`Cannot stock out ${parsedQuantity} units from ${modalWarehouse}. Only ${availableInWh} unit(s) available in this warehouse.`);
                modalQuantityRef.current?.focus();
                return;
            }
        }

        try {
            if (editingMovementId) {
                await updateMovement(editingMovementId, parsedQuantity, movementDate, modalWarehouse);
                toast.success('Stock entry updated successfully!');
            } else if (modalType === 'in') {
                await stockIn(selectedProduct, parsedQuantity, movementDate, modalWarehouse);
                toast.success('Stock added successfully!');
            } else {
                await stockOut(selectedProduct, parsedQuantity, movementDate, modalWarehouse);
                toast.success('Stock deducted successfully!');
            }

            fetchMovements({
                page: currentPage,
                limit: pageSize,
                ...filterParams,
            });
            setRefreshStatsTrigger((t) => t + 1);

            if (closeAfterSubmit) {
                setShowModal(false);
                setEditingMovementId(null);
                setSelectedProduct('');
                setProductSearch('');
                setProductHighlight(-1);
                setQuantity('');
                setModalWarehouse('');
                setMovementDate(new Date().toISOString().slice(0, 10));
            } else {
                setEditingMovementId(null);
                setSelectedProduct('');
                setProductSearch('');
                setProductHighlight(-1);
                setQuantity('');
                setTimeout(() => {
                    modalProductInputRef.current?.focus();
                    modalProductListRef.current?.scrollTo({ top: 0 });
                }, 0);
            }
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                toast.error(responseData?.error || err.message);
            } else {
                toast.error(err instanceof Error ? err.message : 'Failed to save stock movement');
            }
        }
    };

    const openModal = (type: 'in' | 'out') => {
        setModalType(type);
        setEditingMovementId(null);
        setSelectedProduct('');
        setProductHighlight(-1);
        setQuantity('');
        setProductSearch('');
        setModalCategory('');
        setModalSubCategory('');
        setModalWarehouse('');
        setModalSubCategories([]);
        setMovementDate(new Date().toISOString().slice(0, 10));
        setShowModal(true);
    };

    const canEditMovement = (referenceType?: string | null) => {
        const base = String(referenceType ?? '').split(':')[0]?.trim();
        return base === 'supplier' || base === 'manual';
    };

    const openEditModal = (movement: (typeof movements)[number]) => {
        if (!canEditMovement(movement.referenceType)) {
            toast.error('Only manual stock in/out entries can be edited');
            return;
        }

        if (movement.movementType !== 'IN' && movement.movementType !== 'OUT') {
            toast.error('Only stock in/out entries can be edited');
            return;
        }

        setModalType(movement.movementType === 'IN' ? 'in' : 'out');
        setEditingMovementId(movement.id);
        setSelectedProduct(movement.product.id);
        setProductSearch(movement.product.name);
        setProductHighlight(-1);
        setQuantity(String(movement.quantity));
        setModalWarehouse(movement.warehouse ?? '');
        setMovementDate(new Date(movement.movementDate).toISOString().slice(0, 10));
        setModalCategory('');
        setModalSubCategory('');
        setModalSubCategories([]);
        setShowModal(true);
    };

    useEffect(() => {
        if (!showModal) return;

        const loadProductsForModal = async () => {
            setModalProductsLoading(true);
            try {
                const { data } = await api.get<{ products: Product[] }>('/products', {
                    params: {
                        page: 1,
                        limit: 100,
                        search: debouncedProductSearch.trim() || undefined,
                        categoryId: modalCategory || undefined,
                        subCategoryId: modalSubCategory || undefined,
                    },
                });
                setModalProducts(data.products ?? []);
            } catch (err) {
                console.error('Failed to load products for modal:', err);
                setModalProducts([]);
            } finally {
                setModalProductsLoading(false);
            }
        };

        void loadProductsForModal();
    }, [showModal, debouncedProductSearch, modalCategory, modalSubCategory]);

    useEffect(() => {
        if (!showModal) return;
        if (!modalCategory) {
            setModalSubCategories([]);
            setModalSubCategory('');
            return;
        }

        const loadModalSubCategories = async () => {
            try {
                const { data } = await api.get('/sub-categories', { params: { categoryId: modalCategory } });
                setModalSubCategories(data ?? []);
            } catch {
                setModalSubCategories([]);
            }
        };

        void loadModalSubCategories();
    }, [showModal, modalCategory]);

    useEffect(() => {
        if (!showModal) return;
        const t = setTimeout(() => {
            const categoryButton = modalCategoryWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
            if (categoryButton) {
                categoryButton.focus();
                return;
            }
            modalProductInputRef.current?.focus();
        }, 0);
        return () => clearTimeout(t);
    }, [showModal]);

    const filteredProducts = useMemo(() => {
        const result = modalProducts.filter((p) => {
            if (modalCategory && p.categoryId !== modalCategory) return false;
            if (modalSubCategory && p.subCategoryId !== modalSubCategory) return false;
            if (modalType === 'out') {
                if (modalWarehouse) {
                    const whStock = getProductStockInWarehouse(p, modalWarehouse);
                    if (whStock <= 0) return false;
                } else if (Number(p.currentStock) <= 0) {
                    return false;
                }
            }
            const rawQuery = productSearch.trim().toLowerCase();
            if (!rawQuery) return true;

            const normalizedQuery = rawQuery.replace(/[^a-z0-9]+/g, '');
            const name = p.name.toLowerCase();
            const normalizedName = name.replace(/[^a-z0-9]+/g, '');

            if (name.includes(rawQuery)) return true;
            if (normalizedQuery && normalizedName.includes(normalizedQuery)) return true;

            const parts = rawQuery.split(/\s+/).filter(Boolean);
            return parts.every((part) => {
                const normalizedPart = part.replace(/[^a-z0-9]+/g, '');
                return name.includes(part) || (normalizedPart ? normalizedName.includes(normalizedPart) : false);
            });
        });

        const rawQuery = productSearch.trim().toLowerCase();
        if (!rawQuery) {
            // Sort alphabetically when there's no search query
            return [...result].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        }

        // Parse query numbers for exact size match
        const queryNumbers = rawQuery.match(/\d+(?:\.\d+)?/g) || [];

        return [...result].sort((a, b) => {
            const getScore = (product: Product) => {
                const pName = product.name.toLowerCase();
                let score = 0;

                if (pName === rawQuery) {
                    score += 10000;
                }
                if (pName.startsWith(rawQuery)) {
                    score += 5000;
                }

                // Exact size match scoring
                if (product.sizeValue != null && queryNumbers.length > 0) {
                    const hasExactSize = queryNumbers.some((numStr) => product.sizeValue === Number(numStr));
                    if (hasExactSize) {
                        score += 3000;
                    }
                }

                const index = pName.indexOf(rawQuery);
                if (index !== -1) {
                    score += (1000 - index);
                }

                const queryParts = rawQuery.split(/\s+/).filter(Boolean);
                let matchedPartsCount = 0;
                queryParts.forEach((part) => {
                    if (pName.includes(part)) {
                        matchedPartsCount++;
                    }
                });
                score += matchedPartsCount * 100;

                return score;
            };

            const scoreA = getScore(a);
            const scoreB = getScore(b);

            if (scoreA !== scoreB) {
                return scoreB - scoreA; // descending score
            }

            // Tie breaker: alphabetical
            return a.name.localeCompare(b.name, undefined, { numeric: true });
        });
    }, [modalProducts, modalCategory, modalSubCategory, modalType, modalWarehouse, productSearch]);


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

    const sortedMovements = useMemo(() => {
        return [...movements].sort((a, b) => {
            const aKey = parseProductSortKey(a.product.name);
            const bKey = parseProductSortKey(b.product.name);

            const baseCompare = aKey.base.localeCompare(bKey.base, undefined, {
                numeric: true,
                sensitivity: 'base',
            });
            if (baseCompare !== 0) return baseCompare;

            if (aKey.size !== bKey.size) return aKey.size - bKey.size;

            const nameCompare = aKey.normalized.localeCompare(bKey.normalized, undefined, {
                numeric: true,
                sensitivity: 'base',
            });
            if (nameCompare !== 0) return nameCompare;

            return new Date(a.movementDate).getTime() - new Date(b.movementDate).getTime();
        });
    }, [movements]);

    const handleSelectProduct = (product: Product, highlightIndex = -1) => {
        setSelectedProduct(product.id);
        setProductSearch(product.name);
        setProductHighlight(highlightIndex);

        if (modalType === 'out') {
            if (modalWarehouse) {
                const whStock = getProductStockInWarehouse(product, modalWarehouse);
                if (whStock <= 0) {
                    setModalWarehouse('');
                }
            }

            setTimeout(() => {
                const warehouseButton = modalWarehouseWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
                if (warehouseButton) {
                    warehouseButton.focus();
                    if (warehouseButton.getAttribute('aria-expanded') !== 'true') {
                        warehouseButton.click();
                    }
                }
            }, 0);
        } else {
            // Stock In: focus quantity input directly
            setTimeout(() => {
                modalQuantityRef.current?.focus();
            }, 0);
        }
    };

    const selectedProductObj = modalProducts.find((p) => p.id === selectedProduct) ?? null;
    const selectedProductName = selectedProductObj?.name ?? null;

    const subCategoryWithSizeOptions = useMemo(() => {
        return [
            { value: '', label: 'All Sub Category + Size' },
            ...subCategoryWithSizeList.map((item) => ({
                value: `${item.subCategoryId}|${item.sizeValue}`,
                label: `${item.prefix} ${item.sizeValue}`,
            })),
        ];
    }, [subCategoryWithSizeList]);

    const movementTypeOptions = [
        { value: '', label: 'All Types' },
        { value: 'IN', label: 'Stock In' },
        { value: 'OUT', label: 'Stock Out' },
        { value: 'ADJUSTMENT', label: 'Adjustment' },
    ];

    const categoryOptions = [
        { value: '', label: 'All Categories' },
        ...categories.map((category) => ({ value: category.id, label: category.name })),
    ];

    const modalCategoryOptions = [
        { value: '', label: 'All Categories' },
        ...categories.map((category) => ({ value: category.id, label: category.name })),
    ];

    const modalSubCategoryOptions = [
        { value: '', label: 'All Sub Categories' },
        ...modalSubCategories.map((subCategory) => ({ value: subCategory.id, label: subCategory.prefix })),
    ];

    const modalWarehouseOptions = useMemo(() => {
        if (!selectedProductObj || modalType === 'in') {
            return [
                { value: '', label: 'Select warehouse' },
                ...warehouses.map((warehouse) => ({ value: warehouse.name, label: warehouse.name })),
            ];
        }
        const totalStock = Number(selectedProductObj.currentStock) || 0;
        const availableWarehouses = warehouses
            .map((warehouse) => ({
                name: warehouse.name,
                stock: getProductStockInWarehouse(selectedProductObj, warehouse.name),
            }))
            .filter((w) => w.stock > 0);

        return [
            {
                value: '',
                label: availableWarehouses.length === 0
                    ? 'No warehouse with stock available'
                    : `Select warehouse (Total Stock: ${totalStock})`,
            },
            ...availableWarehouses.map((w) => ({
                value: w.name,
                label: `${w.name} (Stock: ${w.stock})`,
            })),
        ];
    }, [warehouses, selectedProductObj, modalType]);

    const subCategoryOptions = [
        { value: '', label: 'All Sub Categories' },
        ...subCategories.map((subCategory) => ({ value: subCategory.id, label: subCategory.prefix })),
    ];

    // remainingStockSummary is loaded dynamically via API and stored in state

    const downloadPdf = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPdfLoading(true);
            const { data } = await api.get('/stock/movements/pdf', {
                params: {
                    ...filterParams,
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `stock-movements-${new Date().toISOString().slice(0, 10)}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                toast.error(responseData?.error || err.message || 'Failed to download PDF');
            } else {
                toast.error(err instanceof Error ? err.message : 'Failed to download PDF');
            }
        } finally {
            setPdfLoading(false);
        }
    };

    const printPdf = async () => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        try {
            setPrintLoading(true);
            const { data } = await api.get('/stock/movements/pdf', {
                params: {
                    ...filterParams,
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                toast.error(responseData?.error || err.message || 'Failed to open PDF');
            } else {
                toast.error(err instanceof Error ? err.message : 'Failed to open PDF');
            }
        } finally {
            setPrintLoading(false);
        }
    };

    const getMovementBadge = (type: string) => {
        if (type === 'IN') return <span className="badge badge-high"><span className="badge-dot" /> IN</span>;
        if (type === 'OUT') return <span className="badge badge-low"><span className="badge-dot" /> OUT</span>;
        return <span className="badge badge-medium"><span className="badge-dot" /> ADJUST</span>;
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Stock Management" subtitle="Track stock movements — ledger-based inventory system" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="search-input" style={{ width: 220, flex: '0 0 220px' }}>
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search product or warehouse..."
                                value={movementSearch}
                                onChange={(e) => { setMovementSearch(e.target.value); setCurrentPage(1); }}
                                style={{ width: '100%' }}
                            />
                        </div>
                        <CustomDropdown
                            className="form-select"
                            style={{ width: 160 }}
                            value={filterType}
                            options={movementTypeOptions}
                            onChange={(nextValue) => { setFilterType(nextValue); setCurrentPage(1); }}
                        />
                        <CustomDropdown
                            className="form-select"
                            style={{ width: 180 }}
                            value={filterCategory}
                            options={categoryOptions}
                            searchable
                            searchPlaceholder="Search category..."
                            onChange={(nextValue) => {
                                setFilterCategory(nextValue);
                                setFilterSubCategory('');
                                setFilterSubCategoryWithSize('');
                                setCurrentPage(1);
                            }}
                        />
                        <CustomDropdown
                            className="form-select"
                            style={{ width: 180 }}
                            value={filterSubCategory}
                            options={subCategoryOptions}
                            searchable
                            searchPlaceholder="Search subcategory..."
                            onChange={(nextValue) => {
                                setFilterSubCategory(nextValue);
                                setFilterSubCategoryWithSize('');
                                setCurrentPage(1);
                            }}
                        />
                        <CustomDropdown
                            className="form-select"
                            style={{ width: 210 }}
                            value={filterSubCategoryWithSize}
                            options={subCategoryWithSizeOptions}
                            onChange={(nextValue) => {
                                setFilterSubCategoryWithSize(nextValue);
                                setCurrentPage(1);
                            }}
                        />
                        <div className="date-range">
                            <input
                                ref={dateFromRef}
                                type="date"
                                value={dateFrom}
                                onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    dateToRef.current?.focus();
                                }}
                            />
                            <span className="date-range-separator">to</span>
                            <input
                                ref={dateToRef}
                                type="date"
                                value={dateTo}
                                onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        dateToRef.current?.blur();
                                    }
                                }}
                            />
                            {(dateFrom || dateTo) && (
                                <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => { setDateFrom(''); setDateTo(''); setCurrentPage(1); }}
                                >
                                    ✕ Dates
                                </button>
                            )}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px' }}>
                        <button className="btn btn-secondary" onClick={() => void downloadPdf()} disabled={pdfLoading}>
                            {pdfLoading ? 'Downloading…' : 'Download PDF'}
                        </button>
                        <button className="btn btn-secondary" onClick={() => void printPdf()} disabled={printLoading}>
                            <HiOutlinePrinter /> {printLoading ? 'Opening…' : 'Print'}
                        </button>
                        <button className="btn btn-success" onClick={() => openModal('in')}>
                            <HiOutlineArrowDownTray /> Stock In
                        </button>
                        <button className="btn btn-danger" onClick={() => openModal('out')}>
                            <HiOutlineArrowUpTray /> Stock Out
                        </button>
                    </div>
                </div>

                <div className="stats-grid" style={{ marginBottom: 12 }}>
                    <div className="stat-card" style={{ minHeight: 'auto', padding: '12px 14px' }}>
                        <div className="stat-title">
                            {remainingStockSummary.singleName
                                ? `Remaining Qty (${remainingStockSummary.singleName})`
                                : 'Remaining Qty'}
                        </div>
                        <div className="stat-value" style={{ color: 'var(--color-primary)' }}>
                            {remainingStockSummary.totalRemaining.toLocaleString('en-PK')}
                        </div>
                    </div>
                    <div className="stat-card" style={{ minHeight: 'auto', padding: '12px 14px' }}>
                        <div className="stat-title">Total Stock In</div>
                        <div className="stat-value" style={{ color: 'var(--color-success)' }}>+{totalIn.toLocaleString('en-PK')}</div>
                    </div>
                    <div className="stat-card" style={{ minHeight: 'auto', padding: '12px 14px' }}>
                        <div className="stat-title">Total Stock Out</div>
                        <div className="stat-value" style={{ color: 'var(--color-danger)' }}>-{totalOut.toLocaleString('en-PK')}</div>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {loading ? (
                            <div className="loading-spinner" />
                        ) : movements.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineArchiveBox /></div>
                                <h3>No stock movements</h3>
                                <p>Stock in/out operations will be recorded here.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Product</th>
                                        <th>Type</th>
                                        <th>Quantity</th>
                                        <th>Warehouse</th>
                                        <th>Reference</th>
                                        <th>Date</th>
                                        <th style={{ width: 72 }}>Edit</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sortedMovements.map((m) => (
                                        <tr key={m.id}>
                                            <td style={{ fontWeight: 600 }}>{m.product.name}</td>
                                            <td>{getMovementBadge(m.movementType)}</td>
                                            <td style={{ fontWeight: 600 }}>
                                                <span style={{ color: m.movementType === 'IN' ? 'var(--color-success)' : 'var(--color-danger)' }}>
                                                    {m.movementType === 'IN' ? '+' : '-'}{m.quantity}
                                                </span>
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{m.warehouse ?? '—'}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>{m.referenceType}</td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                {new Date(m.movementDate).toLocaleDateString()}
                                            </td>
                                            <td>
                                                {canEditMovement(m.referenceType) ? (
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm btn-icon"
                                                        onClick={() => openEditModal(m)}
                                                        title="Edit entry"
                                                        aria-label="Edit stock entry"
                                                    >
                                                        <HiOutlinePencil />
                                                    </button>
                                                ) : (
                                                    <span style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>—</span>
                                                )}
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
                        <span className="pagination-info">Page {page} of {totalPages} ({total} records)</span>
                        <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
                            Next
                        </button>
                    </div>
                </div>

                {/* Stock In/Out Modal */}
                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2 className="modal-title">
                                    {editingMovementId
                                        ? (modalType === 'in' ? '✏ Edit Stock In' : '✏ Edit Stock Out')
                                        : (modalType === 'in' ? '📥 Stock In' : '📤 Stock Out')}
                                </h2>
                                <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
                            </div>
                            <form onSubmit={(e) => e.preventDefault()}>
                                <div className="form-row" style={{ marginBottom: 10 }}>
                                    <div ref={modalCategoryWrapRef} className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Category</label>
                                        <CustomDropdown
                                            className="form-select"
                                            value={modalCategory}
                                            options={modalCategoryOptions}
                                            searchable
                                            searchPlaceholder="Search category..."
                                            onChange={(nextValue) => {
                                                if (editingMovementId) return;
                                                setModalCategory(nextValue);
                                                setModalSubCategory('');
                                                setSelectedProduct('');
                                                setProductHighlight(-1);

                                                setTimeout(() => {
                                                    if (nextValue) {
                                                        const subCategoryButton = modalSubCategoryWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
                                                        subCategoryButton?.focus();
                                                    } else {
                                                        modalProductInputRef.current?.focus();
                                                    }
                                                }, 0);
                                            }}
                                            disabled={Boolean(editingMovementId)}
                                        />
                                    </div>
                                    <div ref={modalSubCategoryWrapRef} className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Sub Category</label>
                                        <CustomDropdown
                                            className="form-select"
                                            value={modalSubCategory}
                                            options={modalSubCategoryOptions}
                                            searchable
                                            searchPlaceholder="Search subcategory..."
                                            onChange={(nextValue) => {
                                                setModalSubCategory(nextValue);
                                                setSelectedProduct('');
                                                setProductHighlight(-1);

                                                setTimeout(() => {
                                                    if (modalType === 'out') {
                                                        modalProductInputRef.current?.focus();
                                                    } else {
                                                        const warehouseButton = modalWarehouseWrapRef.current?.querySelector<HTMLButtonElement>('button.form-select');
                                                        warehouseButton?.focus();
                                                    }
                                                }, 0);
                                            }}
                                            disabled={!modalCategory || Boolean(editingMovementId)}
                                        />
                                    </div>
                                </div>

                                {modalType === 'in' && (
                                    <div ref={modalWarehouseWrapRef} className="form-group">
                                        <label className="form-label">Warehouse</label>
                                        <CustomDropdown
                                            className="form-select"
                                            value={modalWarehouse}
                                            options={modalWarehouseOptions}
                                            searchable
                                            searchPlaceholder="Search warehouse..."
                                            onChange={(nextValue) => {
                                                setModalWarehouse(nextValue);
                                                setTimeout(() => {
                                                    modalProductInputRef.current?.focus();
                                                }, 0);
                                            }}
                                        />
                                    </div>
                                )}

                                <div className="form-group">
                                    <label className="form-label">Product</label>
                                    {/* Search input */}
                                    <div className="search-input" style={{ marginBottom: 6 }}>
                                        <span className="search-input-icon"><HiMagnifyingGlass /></span>
                                        <input
                                            ref={modalProductInputRef}
                                            className="form-input"
                                            type="text"
                                            placeholder="Search products..."
                                            value={productSearch}
                                            onChange={(e) => {
                                                if (editingMovementId) return;
                                                setProductSearch(e.target.value);
                                                setProductHighlight(-1);
                                            }}
                                            onKeyDown={(e) => {
                                                if (editingMovementId && e.key === 'Enter') {
                                                    e.preventDefault();
                                                    modalQuantityRef.current?.focus();
                                                    return;
                                                }
                                                if (editingMovementId) return;
                                                if (filteredProducts.length === 0) {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        notifyUnavailableSize('This size is unavailable');
                                                    }
                                                    return;
                                                }
                                                if (e.key === 'ArrowDown') {
                                                    e.preventDefault();
                                                    setProductHighlight((idx) => {
                                                        const next = Math.min(idx + 1, filteredProducts.length - 1);
                                                        document.getElementById(`stock-product-option-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                        return next;
                                                    });
                                                    return;
                                                }
                                                if (e.key === 'ArrowUp') {
                                                    e.preventDefault();
                                                    setProductHighlight((idx) => {
                                                        const next = Math.max(idx - 1, 0);
                                                        document.getElementById(`stock-product-option-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                        return next;
                                                    });
                                                    return;
                                                }
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const pickIndex = productHighlight >= 0 ? productHighlight : 0;
                                                    const picked = filteredProducts[pickIndex];
                                                    if (picked) {
                                                        handleSelectProduct(picked, pickIndex);
                                                    }
                                                }
                                            }}
                                            readOnly={Boolean(editingMovementId)}
                                        />
                                    </div>
                                    {/* Scrollable product list */}
                                    <div style={{
                                        maxHeight: 220,
                                        overflowY: 'auto',
                                        border: '1px solid var(--color-border)',
                                        borderRadius: 8,
                                        background: 'var(--color-bg-card)',
                                    }} ref={modalProductListRef}>
                                        {modalProductsLoading ? (
                                            <div style={{ padding: '12px 14px', color: 'var(--color-text-secondary)', fontSize: 13 }}>
                                                Searching products...
                                            </div>
                                        ) : filteredProducts.length === 0 ? (
                                            <div style={{ padding: '12px 14px', color: 'var(--color-text-secondary)', fontSize: 13 }}>
                                                No products found
                                            </div>
                                        ) : (
                                            filteredProducts.map((p, idx) => {
                                                const whStock = modalWarehouse ? getProductStockInWarehouse(p, modalWarehouse) : null;
                                                return (
                                                    <div
                                                        key={p.id}
                                                        id={`stock-product-option-${idx}`}
                                                        onClick={() => {
                                                            if (editingMovementId) return;
                                                            handleSelectProduct(p, idx);
                                                        }}
                                                        style={{
                                                            padding: '10px 14px',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            alignItems: 'center',
                                                            borderBottom: '1px solid var(--color-border)',
                                                            background: selectedProduct === p.id || idx === productHighlight ? 'var(--color-primary)' : 'transparent',
                                                            color: selectedProduct === p.id || idx === productHighlight ? '#fff' : 'var(--color-text-primary)',
                                                            fontSize: 13,
                                                            transition: 'background 0.15s',
                                                        }}
                                                    >
                                                        <span style={{ fontWeight: selectedProduct === p.id || idx === productHighlight ? 600 : 400 }}>{p.name}</span>
                                                        <span style={{ fontSize: 12, opacity: 0.85 }}>
                                                            {modalType === 'out' && modalWarehouse
                                                                ? `Stock in ${modalWarehouse}: ${whStock}`
                                                                : modalWarehouse
                                                                ? `In ${modalWarehouse}: ${whStock} (Total: ${p.currentStock})`
                                                                : `Stock: ${p.currentStock}`}
                                                        </span>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                    {selectedProductName && (
                                        <p style={{ marginTop: 6, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                            Selected: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedProductName}</strong>
                                            {modalType === 'out' && modalWarehouse && selectedProductObj && (
                                                <span style={{ marginLeft: 8, color: 'var(--color-primary)', fontWeight: 600 }}>
                                                    (Available in {modalWarehouse}: {getProductStockInWarehouse(selectedProductObj, modalWarehouse)})
                                                </span>
                                            )}
                                            {modalType === 'in' && modalWarehouse && selectedProductObj && (
                                                <span style={{ marginLeft: 8, color: 'var(--color-success)', fontWeight: 500 }}>
                                                    (Current in {modalWarehouse}: {getProductStockInWarehouse(selectedProductObj, modalWarehouse)} | Total: {selectedProductObj.currentStock})
                                                </span>
                                            )}
                                        </p>
                                    )}
                                    {/* Hidden required input trick */}
                                    <input type="text" value={selectedProduct} required onChange={() => {}} style={{ opacity: 0, height: 0, position: 'absolute' }} />
                                </div>

                                {modalType === 'out' && (
                                    <div ref={modalWarehouseWrapRef} className="form-group">
                                        <label className="form-label">Warehouse</label>
                                        <CustomDropdown
                                            className="form-select"
                                            value={modalWarehouse}
                                            options={modalWarehouseOptions}
                                            searchable
                                            searchPlaceholder="Search warehouse..."
                                            onChange={(nextValue) => {
                                                setModalWarehouse(nextValue);
                                                if (selectedProduct) {
                                                    const prod = modalProducts.find((p) => p.id === selectedProduct);
                                                    if (prod && getProductStockInWarehouse(prod, nextValue) <= 0) {
                                                        toast(`Selected product has 0 stock in ${nextValue}`, { icon: 'ℹ' });
                                                    }
                                                }
                                                setTimeout(() => {
                                                    modalQuantityRef.current?.focus();
                                                }, 0);
                                            }}
                                        />
                                    </div>
                                )}
                                <div className="form-group">
                                    <label className="form-label">Quantity</label>
                                    <input
                                        ref={modalQuantityRef}
                                        className="form-input"
                                        type="number"
                                        min={1}
                                        max={modalType === 'out' && modalWarehouse && selectedProductObj ? getProductStockInWarehouse(selectedProductObj, modalWarehouse) : undefined}
                                        value={quantity}
                                        onChange={(e) => setQuantity(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter' && e.key !== 'Tab') return;
                                            if (quantity.trim() === '') {
                                                e.preventDefault();
                                                notifyEmptyQuantity();
                                                return;
                                            }
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                modalDateRef.current?.focus();
                                            }
                                        }}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Date</label>
                                    <input
                                        ref={modalDateRef}
                                        className="form-input"
                                        type="date"
                                        value={movementDate}
                                        max={new Date().toISOString().slice(0, 10)}
                                        onChange={(e) => setMovementDate(e.target.value)}
                                        onFocus={() => {
                                            if (quantity.trim() !== '') return;
                                            notifyEmptyQuantity();
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter') return;
                                            e.preventDefault();
                                            modalActionRef.current?.focus();
                                        }}
                                        required
                                    />
                                    {movementDate !== new Date().toISOString().slice(0, 10) && (
                                        <p style={{ marginTop: 4, fontSize: 12, color: '#f59e0b' }}>
                                            ⚠ Backdated entry — recording for {new Date(movementDate + 'T00:00:00').toDateString()}
                                        </p>
                                    )}
                                </div>
                                <div className="modal-actions">
                                    <button
                                        ref={modalCancelRef}
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setShowModal(false)}
                                        onKeyDown={(e) => handleModalActionArrowKeys(e, undefined, modalActionRef)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        ref={modalActionRef}
                                        type="button"
                                        className={`btn ${modalType === 'in' ? 'btn-success' : 'btn-danger'}`}
                                        onClick={() => void submitStockMovement(false)}
                                        onKeyDown={(e) => handleModalActionArrowKeys(e, modalCancelRef, modalSaveRef)}
                                    >
                                        {editingMovementId
                                            ? 'Update & Continue'
                                            : (modalType === 'in' ? 'Add & Continue' : 'Deduct & Continue')}
                                    </button>
                                    <button
                                        ref={modalSaveRef}
                                        type="button"
                                        className="btn btn-primary"
                                        onClick={() => void submitStockMovement(true)}
                                        onKeyDown={(e) => handleModalActionArrowKeys(e, modalActionRef, undefined)}
                                    >
                                        {editingMovementId
                                            ? 'Update & Save'
                                            : (modalType === 'in' ? 'Add & Save' : 'Deduct & Save')}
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
