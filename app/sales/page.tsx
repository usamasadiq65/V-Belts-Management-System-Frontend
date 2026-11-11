'use client';

import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useSaleStore } from '@/stores/saleStore';
import { Product } from '@/stores/productStore';
import { useCustomerStore, Customer } from '@/stores/customerStore';
import { useWarehouseStore } from '@/stores/warehouseStore';
import api from '@/lib/api';
import { askPdfTheme, askPrintMode, askPdfOptions } from '@/lib/pdfTheme';
import axios from 'axios';
import {
    HiOutlinePlus,
    HiOutlineShoppingCart,
    HiOutlineDocumentArrowDown,
    HiOutlineArrowDownTray,
    HiOutlinePrinter,
    HiOutlineTrash,
    HiOutlineMagnifyingGlass,
    HiOutlinePencil,
    HiOutlineEye,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';

/* ─── helpers: parse multiplier & size from product name ─── */

function extractMultiplier(baseName: string): number {
    const m = baseName.match(/^(\d+)/);
    return m ? parseInt(m[1], 10) : 1;
}

function getProductInchesPerPiece(product: any): number {
    const size = product.sizeValue ?? 0;
    const multiplier = extractMultiplier(product.baseName ?? '');
    const formula = product.category?.formula ?? inferLegacyFormulaFromCategoryName(product.category?.name ?? '');

    if (formula === 'MULTIPLIER_SIZE_MM') {
        return (multiplier * size) / 25.4;
    }
    if (formula === 'MULTIPLIER_SIZE') {
        return multiplier * size;
    }
    if (formula === 'SIZE_MM_QUANTITY') {
        return size / 25.4;
    }
    if (formula === 'DIRECT_INPUT') {
        return 1;
    }
    return size; // SIZE_ONLY
}

type CategoryFormula = 'SIZE_ONLY' | 'MULTIPLIER_SIZE' | 'MULTIPLIER_SIZE_MM' | 'SIZE_MM_QUANTITY' | 'DIRECT_INPUT';

function inferLegacyFormulaFromCategoryName(categoryName: string): CategoryFormula {
    const cat = categoryName.toLowerCase().trim();
    if (cat.includes('timing')) return 'DIRECT_INPUT';
    if (cat.includes('pk')) return 'MULTIPLIER_SIZE_MM';
    if (cat.includes('cogged banded') || cat.includes('cogged-banded')) return 'MULTIPLIER_SIZE';
    return 'SIZE_ONLY';
}

function calcPricePerInch(
    product: Product,
    pricePerInch: number,
    formula: CategoryFormula,
): number {
    const size = product.sizeValue ?? 0;
    const multiplier = extractMultiplier(product.baseName ?? '');

    if (formula === 'MULTIPLIER_SIZE_MM') {
        return (multiplier * size * pricePerInch) / 25.4;
    }

    if (formula === 'MULTIPLIER_SIZE') {
        return multiplier * size * pricePerInch;
    }

    if (formula === 'SIZE_MM_QUANTITY') {
        return (size * pricePerInch) / 25.4;
    }

    if (formula === 'DIRECT_INPUT') {
        return pricePerInch;
    }

    // SIZE_ONLY
    return size * pricePerInch;
}

function getSaleSerialRange(sale: any) {
    if (!sale.items || sale.items.length === 0) return '—';
    const serials = sale.items
        .map((item: any) => item.serialNo)
        .filter((sn: any) => sn != null)
        .sort((a: number, b: number) => a - b);
    if (serials.length === 0) return '—';
    if (serials.length === 1) return String(serials[0]);
    return `${serials[0]} - ${serials[serials.length - 1]}`;
}

function getCartItemSerialNo(item: CartItem, cart: CartItem[], nextSerialNo: number) {
    if (item.serialNo != null) return item.serialNo;
    const newItems = cart.filter(c => c.serialNo == null);
    const newIdx = newItems.indexOf(item);
    return nextSerialNo + (newIdx >= 0 ? newIdx : 0);
}

interface CartItem {
    lineId: string;
    productId: string;
    productName: string;
    categoryName: string;
    quantity: number;
    pricingMode: 'piece' | 'inch' | 'piece_inch';
    priceInput: number;
    unitPrice: number;
    subtotal: number;
    serialNo?: number;
    warehouse?: string;
}

type SaleItemForEdit = {
    productId: string;
    quantity: number;
    unitPrice: string | number;
    subtotal: string | number;
    pricingMode?: 'piece' | 'inch' | 'piece_inch';
    priceInput?: string | number;
    product?: { name?: string };
    serialNo?: number;
    warehouse?: string;
};

function extractErrorMessage(error: unknown, fallback: string) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        return data?.error || error.message || fallback;
    }
    if (error instanceof Error) return error.message;
    return fallback;
}

function parseProductSortParts(name: string) {
    const normalized = name.trim();
    const match = normalized.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?))?$/);
    const base = (match?.[1] ?? normalized).trim();
    const sizeRaw = match?.[2];
    const sizeParsed = sizeRaw != null ? Number(sizeRaw) : Number.POSITIVE_INFINITY;

    return {
        base,
        size: Number.isFinite(sizeParsed) ? sizeParsed : Number.POSITIVE_INFINITY,
        normalized,
    };
}

function compareProductNamesAscending(a: string, b: string): number {
    const aParts = parseProductSortParts(a);
    const bParts = parseProductSortParts(b);

    const baseCompare = aParts.base.localeCompare(bParts.base, undefined, {
        numeric: true,
        sensitivity: 'base',
    });
    if (baseCompare !== 0) return baseCompare;

    if (aParts.size !== bParts.size) return aParts.size - bParts.size;

    return aParts.normalized.localeCompare(bParts.normalized, undefined, {
        numeric: true,
        sensitivity: 'base',
    });
}

function sortCartItemsAscending(items: CartItem[]): CartItem[] {
    return [...items].sort((a, b) => compareProductNamesAscending(a.productName, b.productName));
}

/* ─── Portal dropdown: renders into document.body, escapes all stacking contexts ─── */

function PortalDropdown({ rect, children }: { rect: DOMRect | null; children: React.ReactNode }) {
    if (!rect || typeof document === 'undefined') return null;
    return createPortal(
        <div style={{
            position: 'fixed',
            top: rect.bottom + 4,
            left: rect.left,
            width: rect.width,
            zIndex: 99999,
            background: 'var(--color-bg-card)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: 'var(--shadow-lg)',
            color: 'var(--color-text-primary)',
        }}>
            {children}
        </div>,
        document.body
    );
}

/* ─── Add-product form (module-level to avoid focus loss) ─── */

/* ─── SubcatGroup helper type ─── */
interface SubcatGroup {
    prefix: string;
    categoryName: string;
    formula: CategoryFormula;
    isDirectInputCat: boolean;
    products: Product[];
}

type SelectionMode = 'none' | 'subcategory' | 'direct';

interface AddProductFormProps {
    products: Product[];
    productsLoading: boolean;
    onQueryChange: (query: string) => void;
    onAdd: (item: Omit<CartItem, 'lineId'>, silent?: boolean) => void;
    autoFocusTrigger?: number;
}

function AddProductForm({ products, productsLoading, onQueryChange, onAdd, autoFocusTrigger }: AddProductFormProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [ddRect, setDdRect] = useState<DOMRect | null>(null);
    const [search, setSearch] = useState('');
    const [showDropdown, setShowDropdown] = useState(false);
    const [searchHighlight, setSearchHighlight] = useState(-1);

    // What the user has selected
    const [selectionMode, setSelectionMode] = useState<SelectionMode>('none');
    const [selectedSubcat, setSelectedSubcat] = useState<SubcatGroup | null>(null);
    const [selectedDirectProduct, setSelectedDirectProduct] = useState<Product | null>(null);

    // Shared pricing state
    const [pricingMode, setPricingMode] = useState<'piece' | 'inch' | 'piece_inch'>('piece');
    const [priceInput, setPriceInput] = useState('');

    // Subcategory — piece mode
    const [selectedPieceProduct, setSelectedPieceProduct] = useState<Product | null>(null);
    const [pieceSearch, setPieceSearch] = useState('');
    const [showPieceDd, setShowPieceDd] = useState(false);
    const [pieceDdRect, setPieceDdRect] = useState<DOMRect | null>(null);
    const pieceDdRef = useRef<HTMLInputElement>(null);
    const [pieceHighlight, setPieceHighlight] = useState(-1);
    const [quantity, setQuantity] = useState('');
    const pieceQtyRef = useRef<HTMLInputElement>(null);

    // Subcategory — inch mode (multiple sizes)
    const [selectedInchProduct, setSelectedInchProduct] = useState<Product | null>(null);
    const [inchSearch, setInchSearch] = useState('');
    const [showInchDd, setShowInchDd] = useState(false);
    const [inchDdRect, setInchDdRect] = useState<DOMRect | null>(null);
    const inchDdRef = useRef<HTMLInputElement>(null);
    const [inchHighlight, setInchHighlight] = useState(-1);
    const [inchQtyInput, setInchQtyInput] = useState('');
    const inchQtyRef = useRef<HTMLInputElement>(null);
    const inchAddBtnRef = useRef<HTMLButtonElement>(null);
    const [pendingInchSizes, setPendingInchSizes] = useState<Array<{ id: string; product: Product; unitPrice: number; quantity: number; warehouse: string }>>([]);
    const pendingInchEntryCounterRef = useRef(0);
    const [directQuantity, setDirectQuantity] = useState('');
    const [isCombinedStockout, setIsCombinedStockout] = useState(false);
    const [warehouseQuantities, setWarehouseQuantities] = useState<Record<string, string>>({});

    const { warehouses } = useWarehouseStore();
    const [availableWarehouses, setAvailableWarehouses] = useState<{ warehouse: string; stock: number }[]>([]);
    const [selectedProductWarehouse, setSelectedProductWarehouse] = useState('');
    const [loadingWarehouses, setLoadingWarehouses] = useState(false);
    const [hasLoadedProductWarehouses, setHasLoadedProductWarehouses] = useState(false);

    const activeProductId = useMemo(() => {
        if (selectionMode === 'direct') return selectedDirectProduct?.id || null;
        if (selectionMode === 'subcategory') {
            if (!selectedSubcat?.products || selectedSubcat.products.length === 0) return null;
            return selectedSubcat.products.map(p => p.id).join(',');
        }
        return null;
    }, [selectionMode, selectedDirectProduct, selectedSubcat]);

    useEffect(() => {
        if (!activeProductId) {
            setAvailableWarehouses([]);
            setSelectedProductWarehouse('');
            setHasLoadedProductWarehouses(false);
            return;
        }

        let isMounted = true;
        setLoadingWarehouses(true);
        setHasLoadedProductWarehouses(false);
        api.get(`/products/${activeProductId}/warehouses`)
            .then(({ data }) => {
                if (!isMounted) return;
                const list = data.warehouses || [];
                setAvailableWarehouses(list);
                if (list.length === 1) {
                    setSelectedProductWarehouse(list[0].warehouse);
                } else {
                    setSelectedProductWarehouse('');
                }
                setHasLoadedProductWarehouses(true);
            })
            .catch(() => {
                if (!isMounted) return;
                setAvailableWarehouses([]);
                setSelectedProductWarehouse('');
                setHasLoadedProductWarehouses(true);
            })
            .finally(() => {
                if (isMounted) setLoadingWarehouses(false);
            });

        return () => {
            isMounted = false;
        };
    }, [activeProductId]);


    const subPieceRadioRef = useRef<HTMLInputElement>(null);
    const subInchRadioRef = useRef<HTMLInputElement>(null);
    const subPieceInchRadioRef = useRef<HTMLInputElement>(null);
    const subPriceInputRef = useRef<HTMLInputElement>(null);
    const directQtyRef = useRef<HTMLInputElement>(null);
    const directPieceRadioRef = useRef<HTMLInputElement>(null);
    const directInchRadioRef = useRef<HTMLInputElement>(null);
    const directPieceInchRadioRef = useRef<HTMLInputElement>(null);
    const directPriceInputRef = useRef<HTMLInputElement>(null);
    const addToSaleBtnRef = useRef<HTMLButtonElement>(null);
    const warehouseInputRef = useRef<HTMLInputElement>(null);
    const [showWarehouseDd, setShowWarehouseDd] = useState(false);
    const [warehouseDdRect, setWarehouseDdRect] = useState<DOMRect | null>(null);
    const [warehouseHighlight, setWarehouseHighlight] = useState(-1);

    const warehouseOptions = useMemo(() => {
        if (availableWarehouses.length > 0) {
            return availableWarehouses.map(w => ({ name: w.warehouse, stock: w.stock }));
        }
        return warehouses.map(w => ({ name: w.name, stock: 0 }));
    }, [availableWarehouses, warehouses]);

    const focusProductWarehouseAndOpen = useCallback(() => {
        const el = warehouseInputRef.current;
        if (el) {
            el.focus();
            setWarehouseDdRect(el.getBoundingClientRect());
            setShowWarehouseDd(true);
        }
    }, []);

    const handleSizeSelected = async (p: Product) => {
        try {
            setLoadingWarehouses(true);
            const { data } = await api.get(`/products/${p.id}/warehouses`);
            const list = data.warehouses || [];
            setAvailableWarehouses(list);
            if (list.length === 1) {
                setSelectedProductWarehouse(list[0].warehouse);
                // Move focus to next field automatically
                setTimeout(() => {
                    if (pricingMode === 'piece') {
                        pieceQtyRef.current?.focus();
                    } else if (pricingMode === 'inch') {
                        inchQtyRef.current?.focus();
                    }
                }, 50);
            } else {
                setSelectedProductWarehouse('');
                // Focus warehouse dropdown and open it!
                setTimeout(() => {
                    focusProductWarehouseAndOpen();
                }, 50);
            }
        } catch (err) {
            toast.error('Failed to load warehouses for selected size');
        } finally {
            setLoadingWarehouses(false);
        }
    };

    const productStockById = useMemo(() => {
        const map = new Map<string, number>();
        products.forEach((product) => {
            map.set(product.id, Math.max(0, Number(product.currentStock) || 0));
        });
        return map;
    }, [products]);

    const pendingInchQtyByProductId = useMemo(() => {
        const map = new Map<string, number>();
        pendingInchSizes.forEach((entry) => {
            const prev = map.get(entry.product.id) ?? 0;
            map.set(entry.product.id, prev + entry.quantity);
        });
        return map;
    }, [pendingInchSizes]);

    const getAvailableStock = useCallback((productId: string) => {
        return productStockById.get(productId) ?? 0;
    }, [productStockById]);

    const getRemainingInchStock = useCallback((productId: string) => {
        const available = getAvailableStock(productId);
        const reservedInPending = pendingInchQtyByProductId.get(productId) ?? 0;
        return Math.max(0, available - reservedInPending);
    }, [getAvailableStock, pendingInchQtyByProductId]);

    // ── Derive unique subcategory groups from products ──
    const subcatGroups = useMemo(() => {
        const map = new Map<string, SubcatGroup>();
        products.forEach((p) => {
            const prefix = p.subCategory?.prefix;
            if (!prefix) return;
            const catName = p.category?.name ?? '';
            const formula = (p.category?.formula ?? inferLegacyFormulaFromCategoryName(catName)) as CategoryFormula;
            const isDirectInputCat = formula === 'DIRECT_INPUT';
            if (!map.has(prefix)) map.set(prefix, { prefix, categoryName: catName, formula, isDirectInputCat, products: [] });
            map.get(prefix)!.products.push(p);
        });
        return Array.from(map.values()).sort((a, b) => a.prefix.localeCompare(b.prefix));
    }, [products]);

    // Products without a subcategory (e.g. timing products)
    const directProducts = useMemo(() => products.filter((p) => !p.subCategory?.prefix), [products]);

    const filteredSubcats = useMemo(() => {
        const inStockSubcats = subcatGroups.filter((group) =>
            group.products.some((product) => Number(product.currentStock) > 0),
        );
        const q = search.trim().toLowerCase();
        if (!q) return inStockSubcats;
        return inStockSubcats.filter((s) => s.prefix.toLowerCase().includes(q));
    }, [search, subcatGroups]);

    const filteredDirect = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return [];
        return directProducts.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
    }, [search, directProducts]);

    // All products in selected subcategory sorted by sizeValue ascending
    const sortedSubcatProducts = useMemo(() => {
        if (!selectedSubcat) return [];
        return [...selectedSubcat.products].sort((a, b) => (a.sizeValue ?? 0) - (b.sizeValue ?? 0));
    }, [selectedSubcat]);

    // Piece mode: dropdown options filtered by search
    const filteredPieceProducts = useMemo(() => {
        const q = pieceSearch.trim().toLowerCase();
        return sortedSubcatProducts.filter((p) =>
            Number(p.currentStock) > 0 &&
            (!q || String(p.sizeValue ?? '').includes(q) || p.name.toLowerCase().includes(q))
        );
    }, [sortedSubcatProducts, pieceSearch]);

    // Inch mode: dropdown options filtered by search (already-added sizes remain selectable)
    const filteredInchProducts = useMemo(() => {
        const q = inchSearch.trim().toLowerCase();
        return sortedSubcatProducts.filter((p) =>
            getRemainingInchStock(p.id) > 0 &&
            (!q || String(p.sizeValue ?? '').includes(q) || p.name.toLowerCase().includes(q))
        );
    }, [sortedSubcatProducts, inchSearch, getRemainingInchStock]);

    const priceNum = parseFloat(priceInput) || 0;

    const inchPreviewUnitPrice = useMemo(() => {
        if (!selectedInchProduct || priceNum <= 0) return 0;
        const formula = selectedSubcat?.formula ?? inferLegacyFormulaFromCategoryName(selectedSubcat?.categoryName ?? '');
        return calcPricePerInch(selectedInchProduct, priceNum, formula);
    }, [selectedInchProduct, priceNum, selectedSubcat]);

    const directFormula = (selectedDirectProduct?.category?.formula
        ?? inferLegacyFormulaFromCategoryName(selectedDirectProduct?.category?.name ?? '')) as CategoryFormula;
    const isDirectInputFormula = directFormula === 'DIRECT_INPUT';

    const directUnitPrice = useMemo(() => {
        if (!selectedDirectProduct || priceNum <= 0) return 0;
        if (pricingMode === 'piece' || isDirectInputFormula) return priceNum;
        return calcPricePerInch(selectedDirectProduct, priceNum, directFormula);
    }, [selectedDirectProduct, priceNum, pricingMode, isDirectInputFormula, directFormula]);

    const totalCombinedQty = useMemo(() => {
        return Object.values(warehouseQuantities).reduce((sum, val) => sum + (parseInt(val) || 0), 0);
    }, [warehouseQuantities]);

    const pieceQuantity = isCombinedStockout ? totalCombinedQty : Number(quantity);
    const inchQuantity = Number(inchQtyInput);
    const directQuantityValue = isCombinedStockout ? totalCombinedQty : Number(directQuantity);

    const openDropdown = () => {
        if (inputRef.current) setDdRect(inputRef.current.getBoundingClientRect());
        setShowDropdown(true);
        setSearchHighlight(-1);
    };

    useEffect(() => {
        if (autoFocusTrigger === undefined) return;

        if (selectionMode === 'none') {
            inputRef.current?.focus();
            openDropdown();
            return;
        }

        if (selectionMode === 'subcategory') {
            if (pricingMode === 'inch' && !selectedSubcat?.isDirectInputCat) {
                subInchRadioRef.current?.focus();
            } else if (pricingMode === 'piece_inch' && !selectedSubcat?.isDirectInputCat) {
                subPieceInchRadioRef.current?.focus();
            } else {
                subPieceRadioRef.current?.focus();
            }
            return;
        }
    }, [autoFocusTrigger, selectionMode, pricingMode, selectedSubcat]);

    useEffect(() => {
        if (!activeProductId || !hasLoadedProductWarehouses || loadingWarehouses) return;
        if (selectionMode === 'direct') {
            if (availableWarehouses.length === 1) {
                directQtyRef.current?.focus();
            } else {
                focusProductWarehouseAndOpen();
            }
        } else if (selectionMode === 'subcategory') {
            if (pricingMode === 'piece') {
                subPieceRadioRef.current?.focus();
            } else if (pricingMode === 'inch') {
                subInchRadioRef.current?.focus();
            } else if (pricingMode === 'piece_inch') {
                subPieceInchRadioRef.current?.focus();
            }
        }
        setHasLoadedProductWarehouses(false);
    }, [activeProductId, hasLoadedProductWarehouses, loadingWarehouses, availableWarehouses.length, selectionMode, pricingMode, focusProductWarehouseAndOpen]);


    const handleRadioKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, currentMode: 'piece' | 'inch' | 'piece_inch') => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            if (currentMode === 'piece') {
                if (subInchRadioRef.current) {
                    subInchRadioRef.current.focus();
                } else if (subPieceInchRadioRef.current) {
                    subPieceInchRadioRef.current.focus();
                }
            } else if (currentMode === 'inch') {
                if (subPieceInchRadioRef.current) {
                    subPieceInchRadioRef.current.focus();
                } else {
                    subPieceRadioRef.current?.focus();
                }
            } else if (currentMode === 'piece_inch') {
                subPieceRadioRef.current?.focus();
            }
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (currentMode === 'piece') {
                if (subPieceInchRadioRef.current) {
                    subPieceInchRadioRef.current.focus();
                } else if (subInchRadioRef.current) {
                    subInchRadioRef.current.focus();
                }
            } else if (currentMode === 'inch') {
                subPieceRadioRef.current?.focus();
            } else if (currentMode === 'piece_inch') {
                if (subInchRadioRef.current) {
                    subInchRadioRef.current.focus();
                } else {
                    subPieceRadioRef.current?.focus();
                }
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (currentMode === 'piece') {
                setPricingMode('piece');
                setPriceInput('');
                setSelectedPieceProduct(null);
                setPieceSearch('');
                setSelectedInchProduct(null);
                setInchSearch('');
                setPendingInchSizes([]);
                setTimeout(() => {
                    pieceDdRef.current?.focus();
                    if (pieceDdRef.current) setPieceDdRect(pieceDdRef.current.getBoundingClientRect());
                    setShowPieceDd(true);
                }, 50);
            } else if (currentMode === 'inch') {
                setPricingMode('inch');
                setPriceInput('');
                setSelectedPieceProduct(null);
                setPieceSearch('');
                setSelectedInchProduct(null);
                setInchSearch('');
                setPendingInchSizes([]);
                setTimeout(() => {
                    subPriceInputRef.current?.focus();
                }, 50);
            } else if (currentMode === 'piece_inch') {
                setPricingMode('piece_inch');
                setPriceInput('');
                setSelectedPieceProduct(null);
                setPieceSearch('');
                setSelectedInchProduct(null);
                setInchSearch('');
                setPendingInchSizes([]);
                setTimeout(() => {
                    subPriceInputRef.current?.focus();
                }, 50);
            }
        }
    };

    const clearSelection = () => {
        setSelectionMode('none');
        setSelectedSubcat(null);
        setSelectedDirectProduct(null);
        setSearch('');
        setPricingMode('piece');
        setPriceInput('');
        setSelectedPieceProduct(null);
        setPieceSearch('');
        setShowPieceDd(false);
        setQuantity('');
        setSelectedInchProduct(null);
        setInchSearch('');
        setShowInchDd(false);
        setInchQtyInput('');
        setPendingInchSizes([]);
        setDirectQuantity('');
        onQueryChange('');
        setSelectedProductWarehouse('');
        setAvailableWarehouses([]);
        setIsCombinedStockout(false);
        setWarehouseQuantities({});
    };

    const selectSubcat = (group: SubcatGroup) => {
        setSelectedSubcat(group);
        setSelectionMode('subcategory');
        setSearch(group.prefix);
        setShowDropdown(false);
        setPricingMode('piece');
        setPriceInput('');
        setSelectedPieceProduct(null);
        setPieceSearch('');
        setShowPieceDd(false);
        setPieceHighlight(-1);
        setQuantity('');
        setSelectedInchProduct(null);
        setInchSearch('');
        setShowInchDd(false);
        setInchHighlight(-1);
        setInchQtyInput('');
        setPendingInchSizes([]);
    };

    const selectDirect = (p: Product) => {
        setSelectedDirectProduct(p);
        setSelectionMode('direct');
        setSearch(p.name);
        setShowDropdown(false);
        setPricingMode('piece');
        setPriceInput('');
        setDirectQuantity('');
    };

    const addInchSize = () => {
        if (!selectedInchProduct) return toast.error('Select a size from the dropdown first');
        if (priceNum <= 0) return toast.error('Enter price first');

        if (isCombinedStockout) {
            const addedEntries: Array<{ id: string; product: Product; unitPrice: number; quantity: number; warehouse: string }> = [];
            let totalAddedQty = 0;

            for (const [wName, qtyStr] of Object.entries(warehouseQuantities)) {
                const qty = parseInt(qtyStr) || 0;
                if (qty > 0) {
                    const aw = availableWarehouses.find(x => x.warehouse === wName);
                    if (!aw || qty > aw.stock) {
                        return toast.error(`Requested quantity in ${wName} exceeds available stock`);
                    }

                    const available = getRemainingInchStock(selectedInchProduct.id) - totalAddedQty;
                    if (qty > available) {
                        return toast.error(`Only ${available} unit(s) available for this size`);
                    }
                    totalAddedQty += qty;

                    const up = Math.round(inchPreviewUnitPrice * 100) / 100;
                    const entryId = `${selectedInchProduct.id}-${Date.now()}-${pendingInchEntryCounterRef.current++}`;
                    addedEntries.push({ id: entryId, product: selectedInchProduct, unitPrice: up, quantity: qty, warehouse: wName });
                }
            }

            if (addedEntries.length === 0) {
                return toast.error('Please allocate quantity to at least one warehouse');
            }

            setPendingInchSizes((prev) => {
                const next = [...prev, ...addedEntries];
                next.sort((a, b) => {
                    const sizeA = a.product.sizeValue ?? Number.POSITIVE_INFINITY;
                    const sizeB = b.product.sizeValue ?? Number.POSITIVE_INFINITY;
                    if (sizeA !== sizeB) return sizeA - sizeB;
                    return compareProductNamesAscending(a.product.name, b.product.name);
                });
                return next;
            });

            setSelectedInchProduct(null);
            setInchSearch('');
            setInchQtyInput('');
            setWarehouseQuantities({});

            if (inchDdRef.current) {
                inchDdRef.current.focus();
                setInchDdRect(inchDdRef.current.getBoundingClientRect());
                setShowInchDd(true);
            }
        } else {
            if (!selectedProductWarehouse) return toast.error('Select a warehouse');
            if (!Number.isFinite(inchQuantity) || inchQuantity < 1 || !Number.isInteger(inchQuantity)) {
                return toast.error('Quantity must be a positive integer');
            }
            const available = getRemainingInchStock(selectedInchProduct.id);
            if (available < 1) {
                return toast.error('Selected size is out of stock');
            }
            if (inchQuantity > available) {
                return toast.error(`Only ${available} unit(s) available for this size`);
            }
            const up = Math.round(inchPreviewUnitPrice * 100) / 100;
            const entryId = `${selectedInchProduct.id}-${Date.now()}-${pendingInchEntryCounterRef.current++}`;
            setPendingInchSizes((prev) => {
                const next = [...prev, { id: entryId, product: selectedInchProduct, unitPrice: up, quantity: inchQuantity, warehouse: selectedProductWarehouse }];
                next.sort((a, b) => {
                    const sizeA = a.product.sizeValue ?? Number.POSITIVE_INFINITY;
                    const sizeB = b.product.sizeValue ?? Number.POSITIVE_INFINITY;
                    if (sizeA !== sizeB) return sizeA - sizeB;
                    return compareProductNamesAscending(a.product.name, b.product.name);
                });
                return next;
            });
            setSelectedInchProduct(null);
            setInchSearch('');
            setInchQtyInput('');
            if (availableWarehouses.length > 1) {
                setSelectedProductWarehouse('');
            }
            if (inchDdRef.current) {
                inchDdRef.current.focus();
                setInchDdRect(inchDdRef.current.getBoundingClientRect());
                setShowInchDd(true);
            }
        }
    };

    const removeInchSize = (entryId: string) => {
        setPendingInchSizes((prev) => prev.filter((s) => s.id !== entryId));
    };

    useEffect(() => {
        if (selectionMode !== 'none') return;
        onQueryChange(search);
    }, [search, selectionMode, onQueryChange]);

    const handleAdd = () => {
        if (selectionMode === 'none') return toast.error('Select a sub-category or product');

        if (isCombinedStockout && (pricingMode === 'piece' || selectionMode === 'direct')) {
            const addedItems: any[] = [];
            const activeProduct = selectionMode === 'direct' ? selectedDirectProduct : selectedPieceProduct;
            if (!activeProduct) return;

            for (const [wName, qtyStr] of Object.entries(warehouseQuantities)) {
                const qty = parseInt(qtyStr) || 0;
                if (qty > 0) {
                    const aw = availableWarehouses.find(x => x.warehouse === wName);
                    if (!aw || qty > aw.stock) {
                        return toast.error(`Requested quantity in ${wName} exceeds available stock`);
                    }
                    const itemUnitPrice = selectionMode === 'direct' ? directUnitPrice : priceNum;
                    addedItems.push({
                        productId: activeProduct.id,
                        productName: activeProduct.name,
                        categoryName: activeProduct.category?.name ?? '',
                        quantity: qty,
                        pricingMode: selectionMode === 'direct' && isDirectInputFormula ? 'piece' : pricingMode,
                        priceInput: priceNum,
                        unitPrice: Math.round(itemUnitPrice * 100) / 100,
                        subtotal: Math.round(itemUnitPrice * qty * 100) / 100,
                        warehouse: wName,
                    });
                }
            }

            if (addedItems.length === 0) return toast.error('Please allocate quantity to at least one warehouse');

            addedItems.forEach((item, index) => {
                onAdd(item, index < addedItems.length - 1);
            });
            toast.success(`Added ${addedItems.length} warehouse allocation(s) to sale`);
            clearSelection();
            return;
        }

        if (selectionMode === 'direct') {
            if (!selectedDirectProduct) return;
            if (!selectedProductWarehouse) return toast.error('Select a warehouse');
            if (priceNum <= 0) return toast.error('Enter a valid price');
            if (!Number.isFinite(directQuantityValue) || directQuantityValue < 1 || !Number.isInteger(directQuantityValue)) {
                return toast.error('Quantity must be a positive integer');
            }
            const available = getAvailableStock(selectedDirectProduct.id);
            if (directQuantityValue > available) {
                return toast.error(`Only ${available} unit(s) available`);
            }
            const up = directUnitPrice;
            onAdd({
                productId: selectedDirectProduct.id,
                productName: selectedDirectProduct.name,
                categoryName: selectedDirectProduct.category?.name ?? '',
                quantity: directQuantityValue,
                pricingMode: isDirectInputFormula ? 'piece' : pricingMode,
                priceInput: priceNum,
                unitPrice: Math.round(up * 100) / 100,
                subtotal: Math.round(up * directQuantityValue * 100) / 100,
                warehouse: selectedProductWarehouse,
            });
            clearSelection();
            return;
        }

        // Subcategory mode
        if (!selectedSubcat) return;

        if (pricingMode === 'piece') {
            if (!selectedPieceProduct) return toast.error('Select a size from the dropdown to identify the product');
            if (!selectedProductWarehouse) return toast.error('Select a warehouse');
            if (priceNum <= 0) return toast.error('Enter a valid price');
            if (!Number.isFinite(pieceQuantity) || pieceQuantity < 1 || !Number.isInteger(pieceQuantity)) {
                return toast.error('Quantity must be a positive integer');
            }
            const available = getAvailableStock(selectedPieceProduct.id);
            if (pieceQuantity > available) {
                return toast.error(`Only ${available} unit(s) available for this size`);
            }
            onAdd({
                productId: selectedPieceProduct.id,
                productName: selectedPieceProduct.name,
                categoryName: selectedPieceProduct.category?.name ?? '',
                quantity: pieceQuantity,
                pricingMode: 'piece',
                priceInput: priceNum,
                unitPrice: priceNum,
                subtotal: Math.round(priceNum * pieceQuantity * 100) / 100,
                warehouse: selectedProductWarehouse,
            });
        } else {
            if (pendingInchSizes.length === 0) return toast.error('Add at least one size');
            [...pendingInchSizes]
                .sort((a, b) => {
                    const sizeA = a.product.sizeValue ?? Number.POSITIVE_INFINITY;
                    const sizeB = b.product.sizeValue ?? Number.POSITIVE_INFINITY;
                    if (sizeA !== sizeB) return sizeA - sizeB;
                    return compareProductNamesAscending(a.product.name, b.product.name);
                })
                .forEach((entry) => {
                    onAdd({
                        productId: entry.product.id,
                        productName: entry.product.name,
                        categoryName: entry.product.category?.name ?? '',
                        quantity: entry.quantity,
                        pricingMode: pricingMode as 'inch' | 'piece_inch',
                        priceInput: priceNum,
                        unitPrice: entry.unitPrice,
                        subtotal: Math.round(entry.unitPrice * entry.quantity * 100) / 100,
                        warehouse: entry.warehouse,
                    }, true);
                });
            toast.success(`${pendingInchSizes.length} size(s) added to sale`);
        }
        if (selectionMode === 'subcategory' && pricingMode === 'piece') {
            setSelectedPieceProduct(null);
            setPieceSearch('');
            setQuantity('');
            setPriceInput('');
            if (availableWarehouses.length > 1) {
                setSelectedProductWarehouse('');
            }
            setTimeout(() => {
                pieceDdRef.current?.focus();
            }, 50);
        } else {
            clearSelection();
        }
    };

    // Close dropdowns on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
                setShowDropdown(false);
                setSearchHighlight(-1);
            }
            if (pieceDdRef.current && !pieceDdRef.current.contains(e.target as Node)) setShowPieceDd(false);
            if (inchDdRef.current && !inchDdRef.current.contains(e.target as Node)) setShowInchDd(false);
            if (warehouseInputRef.current && !warehouseInputRef.current.contains(e.target as Node)) setShowWarehouseDd(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    useEffect(() => {
        const hasOpenDropdown = showDropdown || showPieceDd || showInchDd || showWarehouseDd;
        if (!hasOpenDropdown) return;

        const updatePositions = () => {
            if (showDropdown && inputRef.current) {
                setDdRect(inputRef.current.getBoundingClientRect());
            }
            if (showPieceDd && pieceDdRef.current) {
                setPieceDdRect(pieceDdRef.current.getBoundingClientRect());
            }
            if (showInchDd && inchDdRef.current) {
                setInchDdRect(inchDdRef.current.getBoundingClientRect());
            }
            if (showWarehouseDd && warehouseInputRef.current) {
                setWarehouseDdRect(warehouseInputRef.current.getBoundingClientRect());
            }
        };

        updatePositions();
        window.addEventListener('scroll', updatePositions, true);
        window.addEventListener('resize', updatePositions);
        return () => {
            window.removeEventListener('scroll', updatePositions, true);
            window.removeEventListener('resize', updatePositions);
        };
    }, [showDropdown, showPieceDd, showInchDd, showWarehouseDd]);

    const renderWarehouseSelect = () => {
        if (!activeProductId) return null;
        return (
            <div className="form-group" style={{ marginBottom: 0, position: 'relative' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>Warehouse *</label>
                {loadingWarehouses ? (
                    <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', padding: '8px 0' }}>Loading...</div>
                ) : (
                    <>
                        <input
                            ref={warehouseInputRef}
                            className="form-input"
                            type="text"
                            readOnly
                            style={{ cursor: 'pointer' }}
                            placeholder="Select warehouse"
                            value={selectedProductWarehouse ? `${selectedProductWarehouse} (${warehouseOptions.find(w => w.name === selectedProductWarehouse)?.stock ?? 0} stock)` : ''}
                            onFocus={() => {
                                if (warehouseInputRef.current) setWarehouseDdRect(warehouseInputRef.current.getBoundingClientRect());
                                setShowWarehouseDd(true);
                            }}
                            onClick={() => {
                                if (warehouseInputRef.current) setWarehouseDdRect(warehouseInputRef.current.getBoundingClientRect());
                                setShowWarehouseDd(true);
                            }}
                            onKeyDown={(e) => {
                                if (showWarehouseDd && warehouseOptions.length > 0) {
                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setWarehouseHighlight((i) => {
                                            const next = Math.min(i + 1, warehouseOptions.length - 1);
                                            document.getElementById(`warehouse-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                            return next;
                                        });
                                        return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setWarehouseHighlight((i) => {
                                            const next = Math.max(i - 1, 0);
                                            document.getElementById(`warehouse-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                            return next;
                                        });
                                        return;
                                    }
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (warehouseHighlight >= 0) {
                                            const w = warehouseOptions[warehouseHighlight];
                                            setSelectedProductWarehouse(w.name);
                                            setShowWarehouseDd(false);
                                            setWarehouseHighlight(-1);
                                            setTimeout(() => {
                                                if (selectionMode === 'direct') {
                                                    directQtyRef.current?.focus();
                                                } else if (selectionMode === 'subcategory') {
                                                    if (pricingMode === 'piece') {
                                                        if (selectedPieceProduct) {
                                                            pieceQtyRef.current?.focus();
                                                        } else {
                                                            pieceDdRef.current?.focus();
                                                        }
                                                    } else if (pricingMode === 'inch' || pricingMode === 'piece_inch') {
                                                        if (selectedInchProduct) {
                                                            inchQtyRef.current?.focus();
                                                        } else {
                                                            if (!priceInput || parseFloat(priceInput) <= 0) {
                                                                subPriceInputRef.current?.focus();
                                                            } else {
                                                                inchDdRef.current?.focus();
                                                            }
                                                        }
                                                    } else {
                                                        subPieceRadioRef.current?.focus();
                                                    }
                                                }
                                            }, 50);
                                        } else if (selectedProductWarehouse) {
                                            setShowWarehouseDd(false);
                                            if (selectionMode === 'direct') {
                                                directQtyRef.current?.focus();
                                            } else if (selectionMode === 'subcategory') {
                                                if (pricingMode === 'piece') {
                                                    if (selectedPieceProduct) {
                                                        pieceQtyRef.current?.focus();
                                                    } else {
                                                        pieceDdRef.current?.focus();
                                                    }
                                                } else if (pricingMode === 'inch' || pricingMode === 'piece_inch') {
                                                    if (selectedInchProduct) {
                                                        inchQtyRef.current?.focus();
                                                    } else {
                                                        if (!priceInput || parseFloat(priceInput) <= 0) {
                                                            subPriceInputRef.current?.focus();
                                                        } else {
                                                            inchDdRef.current?.focus();
                                                        }
                                                    }
                                                } else {
                                                    subPieceRadioRef.current?.focus();
                                                }
                                            }
                                        }
                                        return;
                                    }
                                    if (e.key === 'Escape') {
                                        setShowWarehouseDd(false);
                                        setWarehouseHighlight(-1);
                                        return;
                                    }
                                } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (selectedProductWarehouse) {
                                        if (selectionMode === 'direct') {
                                            directQtyRef.current?.focus();
                                        } else if (selectionMode === 'subcategory') {
                                            if (pricingMode === 'piece') {
                                                if (selectedPieceProduct) {
                                                    pieceQtyRef.current?.focus();
                                                } else {
                                                    pieceDdRef.current?.focus();
                                                }
                                            } else if (pricingMode === 'inch' || pricingMode === 'piece_inch') {
                                                if (selectedInchProduct) {
                                                    inchQtyRef.current?.focus();
                                                } else {
                                                    if (!priceInput || parseFloat(priceInput) <= 0) {
                                                        subPriceInputRef.current?.focus();
                                                    } else {
                                                        inchDdRef.current?.focus();
                                                    }
                                                }
                                            } else {
                                                subPieceRadioRef.current?.focus();
                                            }
                                        }
                                    }
                                }
                            }}
                        />
                        {showWarehouseDd && warehouseOptions.length > 0 && (
                            <PortalDropdown rect={warehouseDdRect}>
                                {warehouseOptions.map((w, idx) => (
                                    <div
                                        key={w.name}
                                        id={`warehouse-dd-${idx}`}
                                        onMouseDown={() => {
                                            setSelectedProductWarehouse(w.name);
                                            setShowWarehouseDd(false);
                                            setWarehouseHighlight(-1);
                                            setTimeout(() => {
                                                if (selectionMode === 'direct') {
                                                    directQtyRef.current?.focus();
                                                } else if (selectionMode === 'subcategory') {
                                                    if (pricingMode === 'piece') {
                                                        if (selectedPieceProduct) {
                                                            pieceQtyRef.current?.focus();
                                                        } else {
                                                            pieceDdRef.current?.focus();
                                                        }
                                                    } else if (pricingMode === 'inch' || pricingMode === 'piece_inch') {
                                                        if (selectedInchProduct) {
                                                            inchQtyRef.current?.focus();
                                                        } else {
                                                            if (!priceInput || parseFloat(priceInput) <= 0) {
                                                                subPriceInputRef.current?.focus();
                                                            } else {
                                                                inchDdRef.current?.focus();
                                                            }
                                                        }
                                                    } else {
                                                        subPieceRadioRef.current?.focus();
                                                    }
                                                }
                                            }, 50);
                                        }}
                                        style={{
                                            padding: '8px 12px',
                                            cursor: 'pointer',
                                            fontSize: '13px',
                                            borderBottom: '1px solid var(--color-border)',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            background: idx === warehouseHighlight ? 'rgba(26,115,232,0.35)' : 'transparent',
                                        }}
                                        onMouseEnter={() => setWarehouseHighlight(idx)}
                                    >
                                        <span style={{ fontWeight: 600 }}>{w.name}</span>
                                        <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>{w.stock} stock</span>
                                    </div>
                                ))}
                            </PortalDropdown>
                        )}
                    </>
                )}
            </div>
        );
    };

    return (
        <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '16px', marginBottom: '16px', background: 'var(--color-bg-secondary)' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600 }}>Add Product</h4>

            {/* ── Step 1: Sub-category / product search (shown only before selection) ── */}
            {selectionMode === 'none' && (
                <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label">Sub-Category</label>
                    <div style={{ position: 'relative' }}>
                        <HiOutlineMagnifyingGlass style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                        <input
                            ref={inputRef}
                            className="form-input"
                            type="text"
                            placeholder="Search sub-category (e.g. 3PK)..."
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setSearchHighlight(-1); openDropdown(); }}
                            onFocus={openDropdown}
                            onKeyDown={(e) => {
                                const totalOptions = filteredSubcats.length + filteredDirect.length;

                                if (e.key === 'ArrowDown' && totalOptions > 0) {
                                    e.preventDefault();
                                    setSearchHighlight((i) => {
                                        const next = Math.min(i + 1, totalOptions - 1);
                                        document.getElementById(`search-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                        return next;
                                    });
                                    return;
                                }

                                if (e.key === 'ArrowUp' && totalOptions > 0) {
                                    e.preventDefault();
                                    setSearchHighlight((i) => {
                                        const next = Math.max(i - 1, 0);
                                        document.getElementById(`search-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                        return next;
                                    });
                                    return;
                                }

                                if (e.key === 'Escape') {
                                    setShowDropdown(false);
                                    setSearchHighlight(-1);
                                    return;
                                }

                                if (e.key !== 'Enter') return;
                                e.preventDefault();

                                if (searchHighlight >= 0 && totalOptions > 0) {
                                    if (searchHighlight < filteredSubcats.length) {
                                        selectSubcat(filteredSubcats[searchHighlight]);
                                        setTimeout(() => subPieceRadioRef.current?.focus(), 0);
                                        return;
                                    }
                                    const directIdx = searchHighlight - filteredSubcats.length;
                                    const directPick = filteredDirect[directIdx];
                                    if (directPick) {
                                        selectDirect(directPick);
                                        setTimeout(() => directQtyRef.current?.focus(), 0);
                                        return;
                                    }
                                }

                                if (filteredSubcats.length > 0) {
                                    selectSubcat(filteredSubcats[0]);
                                    setTimeout(() => subPieceRadioRef.current?.focus(), 0);
                                    return;
                                }
                                if (filteredDirect.length > 0) {
                                    selectDirect(filteredDirect[0]);
                                    setTimeout(() => directQtyRef.current?.focus(), 0);
                                }
                            }}
                            style={{ paddingLeft: 34 }}
                        />
                    </div>
                    {productsLoading && (
                        <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                            Loading all sub-categories and sizes...
                        </div>
                    )}
                    {showDropdown && (filteredSubcats.length > 0 || filteredDirect.length > 0) && (
                        <PortalDropdown rect={ddRect}>
                            {filteredSubcats.map((group, idx) => (
                                <div
                                    key={group.prefix}
                                    id={`search-dd-${idx}`}
                                    onMouseDown={() => selectSubcat(group)}
                                    style={{
                                        padding: '8px 12px',
                                        cursor: 'pointer',
                                        fontSize: '13px',
                                        borderBottom: '1px solid var(--color-border)',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        background: idx === searchHighlight ? 'rgba(26,115,232,0.35)' : 'transparent',
                                    }}
                                    onMouseEnter={(e) => {
                                        setSearchHighlight(idx);
                                        e.currentTarget.style.background = 'rgba(26,115,232,0.35)';
                                    }}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                >
                                    <span style={{ fontWeight: 700 }}>{group.prefix}</span>
                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>
                                        {group.categoryName} &bull; {(() => {
                                            const inStock = group.products.filter(p => Number(p.currentStock) > 0).length;
                                            return `${inStock} ${inStock === 1 ? 'size' : 'sizes'} available`;
                                        })()}
                                    </span>
                                </div>
                            ))}
                            {filteredDirect.length > 0 && (
                                <>
                                    <div style={{ padding: '4px 12px', fontSize: '11px', color: 'var(--color-text-muted)', background: 'var(--color-bg-secondary)', letterSpacing: '0.05em' }}>DIRECT PRODUCTS</div>
                                    {filteredDirect.map((p, idx) => (
                                        <div
                                            key={p.id}
                                            id={`search-dd-${filteredSubcats.length + idx}`}
                                            onMouseDown={() => selectDirect(p)}
                                            style={{
                                                padding: '8px 12px',
                                                cursor: 'pointer',
                                                fontSize: '13px',
                                                borderBottom: '1px solid var(--color-border)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                background: filteredSubcats.length + idx === searchHighlight ? 'rgba(26,115,232,0.35)' : 'transparent',
                                            }}
                                            onMouseEnter={(e) => {
                                                setSearchHighlight(filteredSubcats.length + idx);
                                                e.currentTarget.style.background = 'rgba(26,115,232,0.35)';
                                            }}
                                            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                        >
                                            <span style={{ fontWeight: 600 }}>{p.name}</span>
                                            <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>{p.category?.name} &bull; Stock: {getAvailableStock(p.id)}</span>
                                        </div>
                                    ))}
                                </>
                            )}
                        </PortalDropdown>
                    )}
                    {showDropdown && !productsLoading && filteredSubcats.length === 0 && filteredDirect.length === 0 && (
                        <PortalDropdown rect={ddRect}>
                            <div style={{ padding: '10px 12px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                                No matching products found.
                            </div>
                        </PortalDropdown>
                    )}
                    {showDropdown && productsLoading && (
                        <PortalDropdown rect={ddRect}>
                            <div style={{ padding: '10px 12px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                                Loading all sub-categories and sizes...
                            </div>
                        </PortalDropdown>
                    )}
                </div>
            )}

            {/* ── Selected subcategory header ── */}
            {selectionMode === 'subcategory' && selectedSubcat && (
                <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(0,150,255,0.08)', borderRadius: 'var(--radius-sm)', marginBottom: '12px' }}>
                        <div>
                            <span style={{ fontWeight: 700, fontSize: '15px' }}>{selectedSubcat.prefix}</span>
                            <span style={{ color: 'var(--color-text-secondary)', marginLeft: 8, fontSize: '12px' }}>
                                {selectedSubcat.categoryName} &bull; {(() => {
                                    const inStock = selectedSubcat.products.filter(p => Number(p.currentStock) > 0).length;
                                    return `${inStock} ${inStock === 1 ? 'size' : 'sizes'} available`;
                                })()}
                            </span>
                        </div>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={clearSelection}>Clear</button>
                    </div>
                </>
            )}

            {/* ── Selected direct product header ── */}
            {selectionMode === 'direct' && selectedDirectProduct && (
                <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(0,150,255,0.08)', borderRadius: 'var(--radius-sm)', marginBottom: '12px' }}>
                        <div>
                            <span style={{ fontWeight: 700, fontSize: '15px' }}>{selectedDirectProduct.name}</span>
                            <span style={{ color: 'var(--color-text-secondary)', marginLeft: 8, fontSize: '12px' }}>Stock: {getAvailableStock(selectedDirectProduct.id)}</span>
                        </div>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={clearSelection}>Clear</button>
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                        {availableWarehouses.length > 1 && (
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--color-text-secondary)', cursor: 'pointer', marginBottom: '8px' }}>
                                <input
                                    type="checkbox"
                                    checked={isCombinedStockout}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        setIsCombinedStockout(checked);
                                        setDirectQuantity('');
                                        setSelectedProductWarehouse('');
                                        setWarehouseQuantities({});
                                        if (checked) {
                                            setTimeout(() => {
                                                document.getElementById('wh-qty-direct-0')?.focus();
                                            }, 50);
                                        }
                                    }}
                                />
                                Combine stock from multiple warehouses
                            </label>
                        )}
                        {!isCombinedStockout && renderWarehouseSelect()}
                        {isCombinedStockout && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '12px', background: 'var(--color-bg-primary)' }}>
                                <label className="form-label" style={{ fontWeight: 600, margin: 0 }}>Warehouse Stock Allocations</label>
                                {availableWarehouses.map((aw, idx) => (
                                    <div key={aw.warehouse} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                                        <span style={{ fontSize: '13px', fontWeight: 500 }}>
                                            {aw.warehouse}
                                            <span style={{ color: 'var(--color-text-secondary)', marginLeft: '6px', fontSize: '11px' }}>
                                                ({aw.stock} available)
                                            </span>
                                        </span>
                                        <input
                                            id={`wh-qty-direct-${idx}`}
                                            className="form-input"
                                            type="number"
                                            min={0}
                                            max={aw.stock}
                                            placeholder="Qty"
                                            value={warehouseQuantities[aw.warehouse] ?? ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                const num = parseInt(val) || 0;
                                                if (num > aw.stock) {
                                                    toast.error(`Only ${aw.stock} unit(s) available in ${aw.warehouse}`);
                                                    return;
                                                }
                                                setWarehouseQuantities({
                                                    ...warehouseQuantities,
                                                    [aw.warehouse]: val
                                                });
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const nextInput = document.getElementById(`wh-qty-direct-${idx + 1}`);
                                                    if (nextInput) {
                                                        nextInput.focus();
                                                    } else {
                                                        directPriceInputRef.current?.focus();
                                                    }
                                                }
                                            }}
                                            style={{ width: '90px', padding: '6px 8px' }}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* ══ SUBCATEGORY MODE ══ */}
            {selectionMode === 'subcategory' && selectedSubcat && (
                <>
                    {/* Pricing mode */}
                    <div className="form-group" style={{ marginBottom: '12px' }}>
                        <label className="form-label">Pricing</label>
                        <div style={{ display: 'flex', gap: '16px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
                                <input
                                    ref={subPieceRadioRef}
                                    type="radio"
                                    checked={pricingMode === 'piece'}
                                    onChange={() => {
                                        setPricingMode('piece');
                                        setPriceInput('');
                                        setSelectedPieceProduct(null);
                                        setPieceSearch('');
                                        setSelectedInchProduct(null);
                                        setInchSearch('');
                                        setPendingInchSizes([]);
                                    }}
                                    onKeyDown={(e) => handleRadioKeyDown(e, 'piece')}
                                />
                                Price per Piece
                            </label>
                            {!selectedSubcat.isDirectInputCat && (
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
                                    <input
                                        ref={subInchRadioRef}
                                        type="radio"
                                        checked={pricingMode === 'inch'}
                                        onChange={() => {
                                            setPricingMode('inch');
                                            setPriceInput('');
                                            setSelectedPieceProduct(null);
                                            setPieceSearch('');
                                            setSelectedInchProduct(null);
                                            setInchSearch('');
                                            setPendingInchSizes([]);
                                        }}
                                        onKeyDown={(e) => handleRadioKeyDown(e, 'inch')}
                                    />
                                    Price per Inch
                                </label>
                            )}
                            {!selectedSubcat.isDirectInputCat && (
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
                                    <input
                                        ref={subPieceInchRadioRef}
                                        type="radio"
                                        checked={pricingMode === 'piece_inch'}
                                        onChange={() => {
                                            setPricingMode('piece_inch');
                                            setPriceInput('');
                                            setSelectedPieceProduct(null);
                                            setPieceSearch('');
                                            setSelectedInchProduct(null);
                                            setInchSearch('');
                                            setPendingInchSizes([]);
                                        }}
                                        onKeyDown={(e) => handleRadioKeyDown(e, 'piece_inch')}
                                    />
                                    Price per Piece-per Inch
                                </label>
                            )}
                        </div>
                    </div>

                    {/* Price input for inch mode */}
                    {(pricingMode === 'inch' || pricingMode === 'piece_inch') && (
                        <div className="form-group" style={{ marginBottom: '12px' }}>
                            <label className="form-label">Price per Inch (Rs.)</label>
                            <input
                                ref={subPriceInputRef}
                                className="form-input"
                                type="number"
                                min={0}
                                step="0.01"
                                placeholder="Enter price"
                                value={priceInput}
                                onChange={(e) => setPriceInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    inchDdRef.current?.focus();
                                    if (inchDdRef.current) setInchDdRect(inchDdRef.current.getBoundingClientRect());
                                    setShowInchDd(true);
                                }}
                            />
                        </div>
                    )}

                    {pricingMode === 'piece' && (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                                <div className="form-group" style={{ marginBottom: 0, position: 'relative' }}>
                                    <label className="form-label">Size</label>
                                    <input
                                        ref={pieceDdRef}
                                        className="form-input"
                                        type="text"
                                        placeholder="Search size..."
                                        value={pieceSearch}
                                        onChange={(e) => {
                                            setPieceSearch(e.target.value);
                                            setPieceHighlight(-1);
                                            setSelectedPieceProduct(null);
                                            if (pieceDdRef.current) setPieceDdRect(pieceDdRef.current.getBoundingClientRect());
                                            setShowPieceDd(true);
                                        }}
                                        onFocus={() => {
                                            if (pieceDdRef.current) setPieceDdRect(pieceDdRef.current.getBoundingClientRect());
                                            setShowPieceDd(true);
                                        }}
                                        onKeyDown={(e) => {
                                            if (showPieceDd && filteredPieceProducts.length > 0) {
                                                if (e.key === 'ArrowDown') {
                                                    e.preventDefault();
                                                    setPieceHighlight((i) => {
                                                        const next = Math.min(i + 1, filteredPieceProducts.length - 1);
                                                        document.getElementById(`piece-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                        return next;
                                                    });
                                                    return;
                                                }
                                                if (e.key === 'ArrowUp') {
                                                    e.preventDefault();
                                                    setPieceHighlight((i) => {
                                                        const next = Math.max(i - 1, 0);
                                                        document.getElementById(`piece-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                        return next;
                                                    });
                                                    return;
                                                }
                                                if (e.key === 'Enter' && pieceHighlight >= 0) {
                                                    e.preventDefault();
                                                    const p = filteredPieceProducts[pieceHighlight];
                                                    setSelectedPieceProduct(p);
                                                    setPieceSearch(String(p.sizeValue ?? p.name));
                                                    setShowPieceDd(false);
                                                    setPieceHighlight(-1);
                                                    void handleSizeSelected(p);
                                                    return;
                                                }
                                                if (e.key === 'Escape') {
                                                    setShowPieceDd(false);
                                                    setPieceHighlight(-1);
                                                    return;
                                                }
                                            }

                                            if (e.key === 'Enter' && selectedPieceProduct) {
                                                e.preventDefault();
                                                if (isCombinedStockout) {
                                                    setTimeout(() => {
                                                        document.getElementById('wh-qty-piece-0')?.focus();
                                                    }, 50);
                                                } else if (availableWarehouses.length === 1) {
                                                    pieceQtyRef.current?.focus();
                                                } else {
                                                    focusProductWarehouseAndOpen();
                                                }
                                            }
                                        }}
                                    />
                                    {showPieceDd && filteredPieceProducts.length > 0 && (
                                        <PortalDropdown rect={pieceDdRect}>
                                            {filteredPieceProducts.map((p, idx) => (
                                                <div
                                                    key={p.id}
                                                    id={`piece-dd-${idx}`}
                                                    onMouseDown={() => {
                                                        setSelectedPieceProduct(p);
                                                        setPieceSearch(String(p.sizeValue ?? p.name));
                                                        setShowPieceDd(false);
                                                        setPieceHighlight(-1);
                                                        void handleSizeSelected(p);
                                                    }}
                                                    style={{ padding: '8px 12px', cursor: 'pointer', fontSize: '13px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', background: idx === pieceHighlight ? 'rgba(26,115,232,0.35)' : 'transparent' }}
                                                    onMouseEnter={(e) => { if (idx !== pieceHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay)'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = idx === pieceHighlight ? 'rgba(26,115,232,0.35)' : 'transparent'; }}
                                                >
                                                    <span style={{ fontWeight: 600 }}>Size: {p.sizeValue}</span>
                                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>Stock: {getAvailableStock(p.id)}</span>
                                                </div>
                                            ))}
                                        </PortalDropdown>
                                    )}
                                </div>
                                {selectedPieceProduct && (
                                    <div style={{ marginBottom: 0 }}>
                                        {availableWarehouses.length > 1 && (
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--color-text-secondary)', cursor: 'pointer', marginBottom: '8px' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={isCombinedStockout}
                                                    onChange={(e) => {
                                                        const checked = e.target.checked;
                                                        setIsCombinedStockout(checked);
                                                        setQuantity('');
                                                        setSelectedProductWarehouse('');
                                                        setWarehouseQuantities({});
                                                        if (checked) {
                                                            setTimeout(() => {
                                                                document.getElementById('wh-qty-piece-0')?.focus();
                                                            }, 50);
                                                        }
                                                    }}
                                                />
                                                Combine stock from multiple warehouses
                                            </label>
                                        )}
                                        {!isCombinedStockout && renderWarehouseSelect()}
                                        {isCombinedStockout && (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '12px', background: 'var(--color-bg-primary)' }}>
                                                <label className="form-label" style={{ fontWeight: 600, margin: 0 }}>Warehouse Stock Allocations</label>
                                                {availableWarehouses.map((aw, idx) => (
                                                    <div key={aw.warehouse} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                                                        <span style={{ fontSize: '13px', fontWeight: 500 }}>
                                                            {aw.warehouse}
                                                            <span style={{ color: 'var(--color-text-secondary)', marginLeft: '6px', fontSize: '11px' }}>
                                                                ({aw.stock} available)
                                                            </span>
                                                        </span>
                                                        <input
                                                            id={`wh-qty-piece-${idx}`}
                                                            className="form-input"
                                                            type="number"
                                                            min={0}
                                                            max={aw.stock}
                                                            placeholder="Qty"
                                                            value={warehouseQuantities[aw.warehouse] ?? ''}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                const num = parseInt(val) || 0;
                                                                if (num > aw.stock) {
                                                                    toast.error(`Only ${aw.stock} unit(s) available in ${aw.warehouse}`);
                                                                    return;
                                                                }
                                                                setWarehouseQuantities({
                                                                    ...warehouseQuantities,
                                                                    [aw.warehouse]: val
                                                                });
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') {
                                                                    e.preventDefault();
                                                                    const nextInput = document.getElementById(`wh-qty-piece-${idx + 1}`);
                                                                    if (nextInput) {
                                                                        nextInput.focus();
                                                                    } else {
                                                                        subPriceInputRef.current?.focus();
                                                                    }
                                                                }
                                                            }}
                                                            style={{ width: '90px', padding: '6px 8px' }}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                            {selectedPieceProduct && (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Quantity</label>
                                        <input
                                            ref={pieceQtyRef}
                                            className="form-input"
                                            type="number"
                                            min={1}
                                            disabled={isCombinedStockout}
                                            placeholder={isCombinedStockout ? "Total Qty" : `Available: ${getAvailableStock(selectedPieceProduct.id)}`}
                                            value={isCombinedStockout ? totalCombinedQty || '' : quantity}
                                            onChange={(e) => {
                                                if (!isCombinedStockout) setQuantity(e.target.value);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key !== 'Enter') return;
                                                e.preventDefault();
                                                subPriceInputRef.current?.focus();
                                            }}
                                            style={isCombinedStockout ? { background: 'var(--color-bg-secondary)', cursor: 'not-allowed' } : undefined}
                                        />
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Price per Piece (Rs.)</label>
                                        <input
                                            ref={subPriceInputRef}
                                            className="form-input"
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            placeholder="Enter price"
                                            value={priceInput}
                                            onChange={(e) => setPriceInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key !== 'Enter') return;
                                                e.preventDefault();
                                                addToSaleBtnRef.current?.focus();
                                            }}
                                        />
                                    </div>
                                </div>
                            )}
                            {selectedPieceProduct && (
                                <div style={{ padding: '10px 12px', marginBottom: '12px', background: 'rgba(0,200,83,0.08)', borderRadius: 'var(--radius-sm)', fontSize: '13px', lineHeight: 1.8 }}>
                                    <div>Product: <strong>{selectedPieceProduct.name}</strong> &nbsp;&bull;&nbsp; Available: <strong>{getAvailableStock(selectedPieceProduct.id)}</strong> units</div>
                                    {priceNum > 0 && (
                                        <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                                            Total: Rs. {(priceNum * (Number.isFinite(pieceQuantity) ? pieceQuantity : 0)).toFixed(2)}
                                            <span style={{ fontWeight: 400, fontSize: '12px', color: 'var(--color-text-secondary)', marginLeft: 6 }}>({priceNum.toFixed(2)} &times; {Number.isFinite(pieceQuantity) ? pieceQuantity : 0})</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {/* ── INCH MODE: price once, multiple sizes ── */}
                    {(pricingMode === 'inch' || pricingMode === 'piece_inch') && (
                        <>
                            <div className="form-group" style={{ marginBottom: '12px' }}>
                                <label className="form-label">Size</label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        ref={inchDdRef}
                                        className="form-input"
                                        type="text"
                                        placeholder="Search size..."
                                        value={inchSearch}
                                        onChange={(e) => {
                                            setInchSearch(e.target.value);
                                            setInchHighlight(-1);
                                            setSelectedInchProduct(null);
                                            if (inchDdRef.current) setInchDdRect(inchDdRef.current.getBoundingClientRect());
                                            setShowInchDd(true);
                                        }}
                                        onFocus={() => {
                                            if (inchDdRef.current) setInchDdRect(inchDdRef.current.getBoundingClientRect());
                                            setShowInchDd(true);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                                                e.preventDefault();

                                                if (!showInchDd) {
                                                    if (inchDdRef.current) setInchDdRect(inchDdRef.current.getBoundingClientRect());
                                                    setShowInchDd(true);
                                                    return;
                                                }

                                                if (filteredInchProducts.length === 0) return;

                                                const delta = e.key === 'ArrowDown' ? 1 : -1;
                                                setInchHighlight((i) => {
                                                    const last = filteredInchProducts.length - 1;
                                                    const base = i < 0 ? (delta > 0 ? 0 : last) : i + delta;
                                                    const next = Math.max(0, Math.min(base, last));
                                                    document.getElementById(`inch-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                    return next;
                                                });
                                                return;
                                            }

                                            if (showInchDd && filteredInchProducts.length > 0) {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const pickIndex = inchHighlight >= 0 ? inchHighlight : 0;
                                                    const p = filteredInchProducts[pickIndex];
                                                    setSelectedInchProduct(p);
                                                    setInchSearch(String(p.sizeValue ?? p.name));
                                                    setShowInchDd(false);
                                                    setInchHighlight(-1);
                                                    void handleSizeSelected(p);
                                                    return;
                                                }
                                                if (e.key === 'Escape') {
                                                    setShowInchDd(false);
                                                    setInchHighlight(-1);
                                                    return;
                                                }
                                            }
                                            if (e.key === 'Enter' && selectedInchProduct) {
                                                e.preventDefault();
                                                if (isCombinedStockout) {
                                                    setTimeout(() => {
                                                        document.getElementById('wh-qty-inch-0')?.focus();
                                                    }, 50);
                                                } else if (availableWarehouses.length === 1) {
                                                    inchQtyRef.current?.focus();
                                                } else {
                                                    focusProductWarehouseAndOpen();
                                                }
                                            }
                                        }}
                                    />
                                    {showInchDd && filteredInchProducts.length > 0 && (
                                        <PortalDropdown rect={inchDdRect}>
                                            {filteredInchProducts.map((p, idx) => (
                                                <div
                                                    key={p.id}
                                                    id={`inch-dd-${idx}`}
                                                    onMouseDown={() => {
                                                        setSelectedInchProduct(p);
                                                        setInchSearch(String(p.sizeValue ?? p.name));
                                                        setShowInchDd(false);
                                                        setInchHighlight(-1);
                                                        void handleSizeSelected(p);
                                                    }}
                                                    style={{ padding: '8px 12px', cursor: 'pointer', fontSize: '13px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', background: idx === inchHighlight ? 'rgba(26,115,232,0.35)' : 'transparent' }}
                                                    onMouseEnter={(e) => { if (idx !== inchHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay)'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = idx === inchHighlight ? 'rgba(26,115,232,0.35)' : 'transparent'; }}
                                                >
                                                    <span style={{ fontWeight: 600 }}>Size: {p.sizeValue}</span>
                                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>Stock: {getRemainingInchStock(p.id)}</span>
                                                </div>
                                            ))}
                                        </PortalDropdown>
                                    )}
                                    {selectedInchProduct && priceNum > 0 && (
                                        <div style={{ fontSize: '11px', marginTop: '3px', color: 'var(--color-text-secondary)' }}>
                                            {selectedInchProduct.name} &rarr; Rs. <strong>{inchPreviewUnitPrice.toFixed(2)}</strong>
                                        </div>
                                    )}
                                </div>
                            </div>
                            {selectedInchProduct && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '12px' }}>
                                    <div style={{ marginBottom: 0 }}>
                                        {availableWarehouses.length > 1 && (
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--color-text-secondary)', cursor: 'pointer', marginBottom: '8px' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={isCombinedStockout}
                                                    onChange={(e) => {
                                                        const checked = e.target.checked;
                                                        setIsCombinedStockout(checked);
                                                        setInchQtyInput('');
                                                        setSelectedProductWarehouse('');
                                                        setWarehouseQuantities({});
                                                        if (checked) {
                                                            setTimeout(() => {
                                                                document.getElementById('wh-qty-inch-0')?.focus();
                                                            }, 50);
                                                        }
                                                    }}
                                                />
                                                Combine stock from multiple warehouses
                                            </label>
                                        )}
                                        {!isCombinedStockout && renderWarehouseSelect()}
                                        {isCombinedStockout && (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '12px', background: 'var(--color-bg-primary)' }}>
                                                <label className="form-label" style={{ fontWeight: 600, margin: 0 }}>Warehouse Stock Allocations</label>
                                                {availableWarehouses.map((aw, idx) => (
                                                    <div key={aw.warehouse} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                                                        <span style={{ fontSize: '13px', fontWeight: 500 }}>
                                                            {aw.warehouse}
                                                            <span style={{ color: 'var(--color-text-secondary)', marginLeft: '6px', fontSize: '11px' }}>
                                                                ({aw.stock} available)
                                                            </span>
                                                        </span>
                                                        <input
                                                            id={`wh-qty-inch-${idx}`}
                                                            className="form-input"
                                                            type="number"
                                                            min={0}
                                                            max={aw.stock}
                                                            placeholder="Qty"
                                                            value={warehouseQuantities[aw.warehouse] ?? ''}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                const num = parseInt(val) || 0;
                                                                if (num > aw.stock) {
                                                                    toast.error(`Only ${aw.stock} unit(s) available in ${aw.warehouse}`);
                                                                    return;
                                                                }
                                                                setWarehouseQuantities({
                                                                    ...warehouseQuantities,
                                                                    [aw.warehouse]: val
                                                                });
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') {
                                                                    e.preventDefault();
                                                                    const nextInput = document.getElementById(`wh-qty-inch-${idx + 1}`);
                                                                    if (nextInput) {
                                                                        nextInput.focus();
                                                                    } else {
                                                                        inchAddBtnRef.current?.focus();
                                                                    }
                                                                }
                                                            }}
                                                            style={{ width: '90px', padding: '6px 8px' }}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                                        <div className="form-group" style={{ marginBottom: 0, flex: 1 }}>
                                            <label className="form-label">Quantity</label>
                                            <input
                                                ref={inchQtyRef}
                                                className="form-input"
                                                type="number"
                                                min={1}
                                                disabled={isCombinedStockout}
                                                placeholder={isCombinedStockout ? "Total Qty" : "Qty"}
                                                value={isCombinedStockout ? totalCombinedQty || '' : inchQtyInput}
                                                onChange={(e) => {
                                                    if (!isCombinedStockout) setInchQtyInput(e.target.value);
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key !== 'Enter') return;
                                                    e.preventDefault();
                                                    inchAddBtnRef.current?.focus();
                                                }}
                                                style={isCombinedStockout ? { background: 'var(--color-bg-secondary)', cursor: 'not-allowed' } : undefined}
                                            />
                                        </div>
                                        <button
                                            ref={inchAddBtnRef}
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={addInchSize}
                                            onKeyDown={(e) => {
                                                if (e.key !== 'Enter') return;
                                                e.preventDefault();
                                                addInchSize();
                                            }}
                                            style={{ whiteSpace: 'nowrap', height: '38px' }}
                                        >
                                            + Add
                                        </button>
                                    </div>
                                </div>
                            )}

                            {pendingInchSizes.length > 0 && (
                                <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', marginBottom: '12px', overflow: 'hidden' }}>
                                    {pendingInchSizes.map((entry) => (
                                        <div key={entry.id} style={{ padding: '7px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '13px' }}>
                                            <div>
                                                <strong>{entry.product.name}</strong>
                                                <span style={{ marginLeft: 8, color: 'var(--color-text-secondary)', fontSize: '12px' }}>Warehouse: <strong>{entry.warehouse}</strong> &bull; Rs. {entry.unitPrice.toFixed(2)} &times; {entry.quantity} = <strong>Rs. {(entry.unitPrice * entry.quantity).toFixed(2)}</strong></span>
                                            </div>
                                            <button type="button" className="btn btn-danger btn-sm btn-icon" onClick={() => removeInchSize(entry.id)}>&#10005;</button>
                                        </div>
                                    ))}
                                    <div style={{ padding: '6px 12px', fontSize: '12px', color: 'var(--color-text-secondary)', background: 'rgba(0,0,0,0.15)' }}>
                                        {pendingInchSizes.length} size(s) &bull; Total: Rs. {pendingInchSizes.reduce((s, e) => s + e.unitPrice * e.quantity, 0).toFixed(2)}
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    <button ref={addToSaleBtnRef} type="button" className="btn btn-primary" onClick={handleAdd} style={{ width: '100%' }}>
                        <HiOutlinePlus /> {(pricingMode === 'inch' || pricingMode === 'piece_inch') ? `Add ${pendingInchSizes.length} Size(s) to Sale` : 'Add to Sale'}
                    </button>
                </>
            )}

            {/* ══ DIRECT PRODUCT MODE (timing etc.) ══ */}
            {selectionMode === 'direct' && selectedDirectProduct && (
                <>
                    <div className="form-group" style={{ marginBottom: '12px' }}>
                        <label className="form-label">Quantity</label>
                        <input
                            ref={directQtyRef}
                            className="form-input"
                            type="number"
                            min={1}
                            disabled={isCombinedStockout}
                            placeholder={isCombinedStockout ? "Total Qty" : `Available: ${getAvailableStock(selectedDirectProduct.id)}`}
                            value={isCombinedStockout ? totalCombinedQty || '' : directQuantity}
                            onChange={(e) => {
                                if (!isCombinedStockout) setDirectQuantity(e.target.value);
                            }}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                if (isDirectInputFormula) {
                                    directPriceInputRef.current?.focus();
                                } else if (pricingMode === 'piece') {
                                    directPieceRadioRef.current?.focus();
                                } else if (pricingMode === 'piece_inch') {
                                    directPieceInchRadioRef.current?.focus();
                                } else {
                                    directInchRadioRef.current?.focus();
                                }
                            }}
                            style={isCombinedStockout ? { background: 'var(--color-bg-secondary)', cursor: 'not-allowed' } : undefined}
                        />
                    </div>
                    {!isDirectInputFormula && (
                        <div className="form-group" style={{ marginBottom: '12px' }}>
                            <label className="form-label">Pricing</label>
                            <div style={{ display: 'flex', gap: '16px' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
                                    <input ref={directPieceRadioRef} type="radio" name="directPricingMode" checked={pricingMode === 'piece'} onChange={() => { setPricingMode('piece'); setPriceInput(''); }} onKeyDown={(e) => {
                                        if (e.key !== 'Enter') return;
                                        e.preventDefault();
                                        directPriceInputRef.current?.focus();
                                    }} />
                                    Price per Piece
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
                                    <input ref={directInchRadioRef} type="radio" name="directPricingMode" checked={pricingMode === 'inch'} onChange={() => { setPricingMode('inch'); setPriceInput(''); }} onKeyDown={(e) => {
                                        if (e.key !== 'Enter') return;
                                        e.preventDefault();
                                        directPriceInputRef.current?.focus();
                                    }} />
                                    Price per Inch
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
                                    <input ref={directPieceInchRadioRef} type="radio" name="directPricingMode" checked={pricingMode === 'piece_inch'} onChange={() => { setPricingMode('piece_inch'); setPriceInput(''); }} onKeyDown={(e) => {
                                        if (e.key !== 'Enter') return;
                                        e.preventDefault();
                                        directPriceInputRef.current?.focus();
                                    }} />
                                    Price per Piece-per Inch
                                </label>
                            </div>
                        </div>
                    )}
                    <div className="form-group" style={{ marginBottom: '12px' }}>
                        <label className="form-label">{pricingMode === 'piece' || isDirectInputFormula ? 'Price per Piece (Rs.)' : 'Price per Inch (Rs.)'}</label>
                        <input
                            ref={directPriceInputRef}
                            className="form-input"
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="Enter price"
                            value={priceInput}
                            onChange={(e) => setPriceInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                addToSaleBtnRef.current?.focus();
                            }}
                        />
                    </div>
                    {directUnitPrice > 0 && (
                        <div style={{ padding: '10px 12px', marginBottom: '12px', background: 'rgba(0,200,83,0.08)', borderRadius: 'var(--radius-sm)', fontSize: '13px', lineHeight: 1.8 }}>
                            <div>Price for 1 piece: <strong>Rs. {directUnitPrice.toFixed(2)}</strong></div>
                            <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>Total: Rs. {(directUnitPrice * (Number.isFinite(directQuantityValue) ? directQuantityValue : 0)).toFixed(2)}</div>
                        </div>
                    )}
                    <button ref={addToSaleBtnRef} type="button" className="btn btn-primary" onClick={handleAdd} style={{ width: '100%' }}>
                        <HiOutlinePlus /> Add to Sale
                    </button>
                </>
            )}
        </div>
    );
}

function toLocalDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/* ─── Main Sales Page ─── */

export default function SalesPage() {
    const { sales, total, page, totalPages, loading, error, fetchSales, clearView, createSale, updateSale, updateSaleRemarks, deleteSale, downloadInvoice } = useSaleStore();
    const { customers, fetchCustomers } = useCustomerStore();
    const { warehouses, fetchWarehouses } = useWarehouseStore();

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 100;
        const stored = window.localStorage.getItem('sales.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 100;
    });
    const [showModal, setShowModal] = useState(false);
    const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
    const [viewingSaleId, setViewingSaleId] = useState<string | null>(null);
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [datePreset, setDatePreset] = useState('custom');
    const fromDateRef = useRef<HTMLInputElement>(null);
    const toDateRef = useRef<HTMLInputElement>(null);

    const handlePresetChange = (preset: string) => {
        setDatePreset(preset);
        if (preset === 'custom') return;

        const todayDate = new Date();
        const toStr = toLocalDateString(todayDate);
        let fromStr = toStr;

        if (preset === 'daily') {
            fromStr = toStr;
        } else if (preset === 'weekly') {
            const d = new Date();
            d.setDate(d.getDate() - 6);
            fromStr = toLocalDateString(d);
        } else if (preset === 'monthly') {
            const d = new Date();
            d.setDate(d.getDate() - 29);
            fromStr = toLocalDateString(d);
        } else if (preset === 'quarterly') {
            const d = new Date();
            d.setDate(d.getDate() - 89);
            fromStr = toLocalDateString(d);
        } else if (preset === '6months') {
            const d = new Date();
            d.setDate(d.getDate() - 179);
            fromStr = toLocalDateString(d);
        } else if (preset === 'yearly') {
            const d = new Date();
            d.setDate(d.getDate() - 364);
            fromStr = toLocalDateString(d);
        }

        setFromDate(fromStr);
        setToDate(toStr);
        setCurrentPage(1);
    };
    const [saleDate, setSaleDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [manualInvoiceNo, setManualInvoiceNo] = useState('');
    const [nextAutoInvoiceNo, setNextAutoInvoiceNo] = useState<number | null>(null);
    const [selectedWarehouse, setSelectedWarehouse] = useState('');
    const [modeOfSale, setModeOfSale] = useState<'local' | 'outside_city'>('local');
    const [bookingNo, setBookingNo] = useState('');
    const [bookingCompany, setBookingCompany] = useState('');

    const focusSaleDate = useCallback(() => {
        saleDateRef.current?.focus();
    }, []);

    const [customerSearch, setCustomerSearch] = useState('');
    const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [cashCustomerName, setCashCustomerName] = useState('');
    const [cashCustomerCity, setCashCustomerCity] = useState('');
    const [cashCustomerPhone, setCashCustomerPhone] = useState('');
    const cashCustNameRef = useRef<HTMLInputElement>(null);
    const cashCustCityRef = useRef<HTMLInputElement>(null);
    const cashCustPhoneRef = useRef<HTMLInputElement>(null);
    const [showCustDropdown, setShowCustDropdown] = useState(false);
    const [custDdRect, setCustDdRect] = useState<DOMRect | null>(null);
    const [custHighlight, setCustHighlight] = useState(-1);
    const custInputRef = useRef<HTMLInputElement>(null);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [remarksSaleId, setRemarksSaleId] = useState<string | null>(null);
    const [remarksDraft, setRemarksDraft] = useState('');
    const [remarksSubmitting, setRemarksSubmitting] = useState(false);
    const [nextSerialNo, setNextSerialNo] = useState<number>(1);
    const [showRemarksModal, setShowRemarksModal] = useState(false);
    const [pendingRemarksFinalize, setPendingRemarksFinalize] = useState(false);
    const [salesSummary, setSalesSummary] = useState<{ totalSales: number; totalAmount: number } | null>(null);
    const [salesPdfLoading, setSalesPdfLoading] = useState(false);
    const [salesPrintLoading, setSalesPrintLoading] = useState(false);
    const [rowPrintLoadingId, setRowPrintLoadingId] = useState<string | null>(null);

    const [filterCustomerSearch, setFilterCustomerSearch] = useState('');
    const [filterCustomer, setFilterCustomer] = useState<Customer | null>(null);
    const [filterCashSearch, setFilterCashSearch] = useState('');
    const isCashSaleFilter = (filterCustomer?.name || filterCustomerSearch).trim().toLowerCase() === 'cash sale';
    const [filterCustomerResults, setFilterCustomerResults] = useState<Customer[]>([]);
    const [showFilterCustDropdown, setShowFilterCustDropdown] = useState(false);
    const [filterCustHighlight, setFilterCustHighlight] = useState(-1);
    const [filterCustDdRect, setFilterCustDdRect] = useState<DOMRect | null>(null);
    const filterCustInputRef = useRef<HTMLInputElement>(null);
    const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
    const [catalogQuery, setCatalogQuery] = useState('');
    const [catalogLoading, setCatalogLoading] = useState(false);
    const saleDateRef = useRef<HTMLInputElement>(null);
    const invoiceNoRef = useRef<HTMLInputElement>(null);
    const [addProductAutoFocusTrigger, setAddProductAutoFocusTrigger] = useState(0);
    const cartLineCounterRef = useRef(0);
    const isViewMode = viewingSaleId !== null;

    const remarksTextareaRef = useRef<HTMLTextAreaElement>(null);
    const modeLocalRadioRef = useRef<HTMLInputElement>(null);
    const modeOutsideRadioRef = useRef<HTMLInputElement>(null);
    const bookingNoRef = useRef<HTMLInputElement>(null);
    const bookingCompanyRef = useRef<HTMLInputElement>(null);
    const skipBtnRef = useRef<HTMLButtonElement>(null);
    const saveRemarksBtnRef = useRef<HTMLButtonElement>(null);
    const saveRemarksPrintBtnRef = useRef<HTMLButtonElement>(null);

    const editRemarksTextareaRef = useRef<HTMLTextAreaElement>(null);
    const editModeLocalRadioRef = useRef<HTMLInputElement>(null);
    const editModeOutsideRadioRef = useRef<HTMLInputElement>(null);
    const editBookingNoRef = useRef<HTMLInputElement>(null);
    const editBookingCompanyRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (showRemarksModal) {
            setTimeout(() => {
                remarksTextareaRef.current?.focus();
            }, 50);
        }
    }, [showRemarksModal]);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        window.localStorage.setItem('sales.pageSize', String(pageSize));
    }, [pageSize]);

    const loadCatalogProducts = useCallback(async (search = '') => {
        setCatalogLoading(true);
        try {
            const collected: Product[] = [];
            let currentPage = 1;
            let totalPages = 1;

            do {
                const { data } = await api.get('/products', {
                    params: {
                        page: currentPage,
                        limit: 200,
                        search: search.trim() || undefined,
                    },
                });

                const pageProducts = (data.products ?? []) as Product[];
                collected.push(...pageProducts);
                totalPages = Number(data.totalPages ?? 1);
                currentPage += 1;
            } while (currentPage <= totalPages);

            const unique = Array.from(new Map(collected.map((p) => [p.id, p])).values());
            setCatalogProducts(unique);
        } catch {
            setCatalogProducts([]);
        } finally {
            setCatalogLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchCustomers({ page: 1 });
    }, [fetchCustomers]);

    useEffect(() => {
        const queryParams = new URLSearchParams(window.location.search);
        const editId = queryParams.get('edit');
        if (editId && customers.length > 0) {
            window.history.replaceState(null, '', window.location.pathname);
            void openEditModal({ id: editId });
        }
    }, [customers]);

    useEffect(() => {
        fetchWarehouses({ page: 1, limit: 200 });
    }, [fetchWarehouses]);

    useEffect(() => {
        if (!showModal) return;
        const t = setTimeout(() => {
            void loadCatalogProducts(catalogQuery);
        }, 600);
        return () => clearTimeout(t);
    }, [showModal, catalogQuery, loadCatalogProducts]);

    useEffect(() => {
        if (!filterCustomer) {
            clearView();
            return;
        }
        fetchSales({
            page: currentPage,
            limit: pageSize,
            from: fromDate || undefined,
            to: toDate || undefined,
            customerId: filterCustomer.id,
            cashSearch: isCashSaleFilter && filterCashSearch.trim() ? filterCashSearch.trim() : undefined,
        });
    }, [fetchSales, clearView, currentPage, pageSize, fromDate, toDate, filterCustomer, isCashSaleFilter, filterCashSearch]);

    useEffect(() => {
        if (editingSaleId || !selectedCustomer) {
            setNextAutoInvoiceNo(null);
            return;
        }

        const loadNextInvoice = async () => {
            try {
                const { data } = await api.get('/sales/next-invoice', {
                    params: { customerName: selectedCustomer.name },
                });
                const next = Number(data?.nextAutoInvoice);
                setNextAutoInvoiceNo(Number.isInteger(next) && next > 0 ? next : null);
            } catch {
                setNextAutoInvoiceNo(null);
            }
        };

        void loadNextInvoice();
    }, [selectedCustomer, editingSaleId]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedCustomerSearch(customerSearch);
        }, 600);

        return () => window.clearTimeout(timer);
    }, [customerSearch]);

    useEffect(() => {
        if (!filterCustomer) {
            setSalesSummary(null);
            return;
        }
        const t = setTimeout(async () => {
            try {
                const { data } = await api.get('/sales/summary', {
                    params: {
                        ...(fromDate ? { from: fromDate } : {}),
                        ...(toDate ? { to: toDate } : {}),
                        customerId: filterCustomer.id,
                        ...(isCashSaleFilter && filterCashSearch.trim() ? { cashSearch: filterCashSearch.trim() } : {}),
                    },
                });
                setSalesSummary(data);
            } catch {
                setSalesSummary(null);
            }
        }, 200);
        return () => clearTimeout(t);
    }, [fromDate, toDate, filterCustomer, isCashSaleFilter, filterCashSearch]);

    useEffect(() => {
        if (filterCustomer || !showFilterCustDropdown) {
            setFilterCustomerResults([]);
            return;
        }

        const query = filterCustomerSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: Record<string, string | number> = { limit: 25 };
                if (query) params.search = query;
                const { data } = await api.get('/customers', { params });
                setFilterCustomerResults(data.customers ?? []);
            } catch {
                setFilterCustomerResults([]);
            }
        }, delay);

        return () => clearTimeout(t);
    }, [filterCustomerSearch, filterCustomer, showFilterCustDropdown]);

    useEffect(() => {
        fetchCustomers({ search: debouncedCustomerSearch || undefined });
    }, [debouncedCustomerSearch, fetchCustomers]);

    useEffect(() => {
        if (!showModal) return;
        const t = setTimeout(() => {
            if (custInputRef.current) {
                custInputRef.current.focus();
                setCustDdRect(custInputRef.current.getBoundingClientRect());
            }
            setShowCustDropdown(true);
            setCustHighlight(-1);
        }, 0);
        return () => clearTimeout(t);
    }, [showModal]);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (custInputRef.current && !custInputRef.current.contains(e.target as Node)) {
                setShowCustDropdown(false);
            }
            if (filterCustInputRef.current && !filterCustInputRef.current.contains(e.target as Node)) {
                setShowFilterCustDropdown(false);
                setFilterCustHighlight(-1);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    useEffect(() => {
        const hasOpenDropdown = showCustDropdown || showFilterCustDropdown;
        if (!hasOpenDropdown) return;

        const updatePositions = () => {
            if (showCustDropdown && custInputRef.current) {
                setCustDdRect(custInputRef.current.getBoundingClientRect());
            }
            if (showFilterCustDropdown && filterCustInputRef.current) {
                setFilterCustDdRect(filterCustInputRef.current.getBoundingClientRect());
            }
        };

        updatePositions();
        window.addEventListener('scroll', updatePositions, true);
        window.addEventListener('resize', updatePositions);
        return () => {
            window.removeEventListener('scroll', updatePositions, true);
            window.removeEventListener('resize', updatePositions);
        };
    }, [showCustDropdown, showFilterCustDropdown]);

    const openCustDropdown = () => {
        if (custInputRef.current) setCustDdRect(custInputRef.current.getBoundingClientRect());
        setShowCustDropdown(true);
        setCustHighlight(-1);
    };

    const filteredCustomers = useMemo(() => customers.slice(0, 15), [customers]);

    const openFilterCustDropdown = () => {
        if (filterCustInputRef.current) setFilterCustDdRect(filterCustInputRef.current.getBoundingClientRect());
        setShowFilterCustDropdown(true);
        setFilterCustHighlight(-1);
    };

    const selectFilterCustomer = (c: Customer) => {
        setFilterCustomer(c);
        setFilterCustomerSearch(c.name);
        setFilterCashSearch('');
        setFilterCustomerResults([]);
        setShowFilterCustDropdown(false);
        setFilterCustHighlight(-1);
        setCurrentPage(1);
    };

    const clearFilterCustomer = () => {
        setFilterCustomer(null);
        setFilterCustomerSearch('');
        setFilterCashSearch('');
        setFilterCustomerResults([]);
        setFilterCustHighlight(-1);
        setCurrentPage(1);
        setSalesSummary(null);
        clearView();
    };

    const addToCart = useCallback((item: Omit<CartItem, 'lineId'>, silent = false) => {
        const lineId = `cart-${Date.now()}-${cartLineCounterRef.current++}`;
        setCart((prev) => sortCartItemsAscending([...prev, { ...item, lineId }]));
        if (!silent) toast.success(`${item.productName} added`);
    }, []);

    const productsForModal = useMemo(() => {
        const reservedByProduct = new Map<string, number>();
        cart.forEach((entry) => {
            const prev = reservedByProduct.get(entry.productId) ?? 0;
            reservedByProduct.set(entry.productId, prev + entry.quantity);
        });

        return catalogProducts.map((product) => {
            const reserved = reservedByProduct.get(product.id) ?? 0;
            return {
                ...product,
                currentStock: Math.max(0, Number(product.currentStock) - reserved),
            };
        });
    }, [catalogProducts, cart]);

    const removeFromCart = (lineId: string) => {
        setCart((prev) => prev.filter((c) => c.lineId !== lineId));
    };

    const updateCartQuantity = (lineId: string, nextQuantity: number) => {
        if (!editingSaleId) return;
        const boundedQuantity = Math.max(0, nextQuantity);

        setCart((prev) => sortCartItemsAscending(prev.map((item) => (
            item.lineId === lineId
                ? { ...item, quantity: boundedQuantity, subtotal: Math.round(item.unitPrice * boundedQuantity * 100) / 100 }
                : item
        ))));
    };

    const updateCartPriceInput = (lineId: string, nextPriceInput: number) => {
        if (isViewMode) return;
        const boundedPriceInput = Math.max(0, nextPriceInput);

        setCart((prev) => sortCartItemsAscending(prev.map((item) => {
            if (item.lineId !== lineId) return item;

            let nextUnitPrice = boundedPriceInput;
            if (item.pricingMode === 'inch') {
                const sourceProduct = catalogProducts.find((p) => p.id === item.productId);
                if (sourceProduct) {
                    const sourceFormula = (sourceProduct.category?.formula
                        ?? inferLegacyFormulaFromCategoryName(sourceProduct.category?.name ?? item.categoryName)) as CategoryFormula;
                    nextUnitPrice = calcPricePerInch(sourceProduct, boundedPriceInput, sourceFormula);
                } else if (item.priceInput > 0) {
                    // Keep inch pricing proportional when product metadata is unavailable.
                    nextUnitPrice = (item.unitPrice / item.priceInput) * boundedPriceInput;
                }
            }

            const roundedUnitPrice = Math.round(nextUnitPrice * 100) / 100;
            return {
                ...item,
                priceInput: boundedPriceInput,
                unitPrice: roundedUnitPrice,
                subtotal: Math.round(roundedUnitPrice * item.quantity * 100) / 100,
            };
        })));
    };

    const cartTotal = cart.reduce((sum, c) => sum + c.subtotal, 0);

    const totalInchesSum = cart.reduce((sum, item) => {
        if (item.pricingMode !== 'inch') return sum;
        const prod = catalogProducts.find(p => p.id === item.productId);
        if (!prod) return sum;
        return sum + (getProductInchesPerPiece(prod) * item.quantity);
    }, 0);

    const brandGroupedInches = useMemo(() => {
        const groups: { [brand: string]: { inches: number; price: number; priceInputs: number[] } } = {};
        cart.forEach((item) => {
            const prod = catalogProducts.find(p => p.id === item.productId);
            if (!prod) return;

            const brand = prod.subCategory?.brandGroup?.trim() || prod.subCategory?.prefix || 'Other';
            if (!groups[brand]) {
                groups[brand] = { inches: 0, price: 0, priceInputs: [] };
            }

            groups[brand].price += item.subtotal;

            if (item.pricingMode === 'inch' || item.pricingMode === 'piece_inch') {
                if (!groups[brand].priceInputs.includes(item.priceInput)) {
                    groups[brand].priceInputs.push(item.priceInput);
                }
            }

            if (item.pricingMode === 'inch') {
                const inches = getProductInchesPerPiece(prod) * item.quantity;
                if (inches > 0) {
                    groups[brand].inches += inches;
                }
            }
        });
        return Object.entries(groups).map(([brand, data]) => ({ brand, ...data }));
    }, [cart, catalogProducts]);

    const openRemarksModal = (
        saleId: string,
        initialText = '',
        initialMode: 'local' | 'outside_city' = 'local',
        initialBookingNo = '',
        initialBookingCompany = '',
    ) => {
        setRemarksSaleId(saleId);
        setRemarksDraft(initialText);
        setModeOfSale(initialMode);
        setBookingNo(initialBookingNo);
        setBookingCompany(initialBookingCompany);
        setShowRemarksModal(true);
        setPendingRemarksFinalize(true);
    };

    const closeRemarksModal = () => {
        setShowRemarksModal(false);
        setRemarksSaleId(null);
        setRemarksDraft('');
        setModeOfSale('local');
        setBookingNo('');
        setBookingCompany('');
        if (pendingRemarksFinalize) {
            finalizeSaleFlow();
            setPendingRemarksFinalize(false);
        }
    };

    const finalizeSaleFlow = () => {
        setShowModal(false);
        setEditingSaleId(null);
        setViewingSaleId(null);
        setManualInvoiceNo('');
        setNextAutoInvoiceNo(null);
        setCustomerSearch('');
        setSelectedCustomer(null);
        setCashCustomerName('');
        setCashCustomerCity('');
        setCashCustomerPhone('');
        setSelectedWarehouse('');
        setModeOfSale('local');
        setBookingNo('');
        setBookingCompany('');
        setCart([]);
        setRemarksDraft('');
        if (filterCustomer) {
            fetchSales({ page: currentPage, limit: pageSize, from: fromDate || undefined, to: toDate || undefined, customerId: filterCustomer.id });
        } else {
            clearView();
        }
    };

    const handleSaveRemarks = async (shouldPrint: boolean) => {
        if (!remarksSaleId) return;

        if (modeOfSale === 'outside_city') {
            if (!bookingNo.trim()) {
                return toast.error('Booking No is required for outside city sales');
            }
            const parsed = Number(bookingNo.trim());
            if (!Number.isInteger(parsed) || parsed <= 0) {
                return toast.error('Booking No must be a positive integer');
            }
            if (!bookingCompany.trim()) {
                return toast.error('Booking Company is required for outside city sales');
            }
        }

        setRemarksSubmitting(true);
        try {
            await updateSaleRemarks(
                remarksSaleId,
                remarksDraft,
                modeOfSale,
                modeOfSale === 'outside_city' ? Number(bookingNo.trim()) : undefined,
                modeOfSale === 'outside_city' ? bookingCompany.trim() : undefined,
            );
            toast.success('Remarks and booking info saved');
            const saleIdToPrint = remarksSaleId;
            closeRemarksModal();
            if (filterCustomer) {
                fetchSales({ page: currentPage, limit: pageSize, from: fromDate || undefined, to: toDate || undefined, customerId: filterCustomer.id });
            } else {
                clearView();
            }
            if (shouldPrint) {
                void handlePrintInvoice(saleIdToPrint);
            }
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to save remarks'));
        } finally {
            setRemarksSubmitting(false);
        }
    };

    const handleSaveSale = async () => {
        if (isViewMode) return;
        if (!selectedCustomer) return toast.error('Select a customer');
        const missingWarehouse = cart.some(item => !item.warehouse);
        if (missingWarehouse) return toast.error('Please select a warehouse for all products in the cart');
        if (cart.length === 0) return toast.error('Add at least one product');

        const parsedManualInvoice = manualInvoiceNo.trim() ? Number(manualInvoiceNo.trim()) : undefined;
        if (parsedManualInvoice !== undefined && (!Number.isInteger(parsedManualInvoice) || parsedManualInvoice <= 0)) {
            return toast.error('Invoice No must be a positive integer');
        }

        setSubmitting(true);
        try {
            const payloadItems = sortCartItemsAscending(cart).map((c) => ({
                productId: c.productId,
                quantity: c.quantity,
                unitPrice: c.unitPrice,
                pricingMode: c.pricingMode,
                priceInput: c.priceInput,
                warehouse: c.warehouse,
            }));

            if (editingSaleId) {
                if (modeOfSale === 'outside_city') {
                    if (!bookingNo.trim()) {
                        return toast.error('Booking No is required for outside city sales');
                    }
                    const parsed = Number(bookingNo.trim());
                    if (!Number.isInteger(parsed) || parsed <= 0) {
                        return toast.error('Booking No must be a positive integer');
                    }
                    if (!bookingCompany.trim()) {
                        return toast.error('Booking Company is required for outside city sales');
                    }
                }

                await updateSale(editingSaleId, selectedCustomer.name, payloadItems, saleDate, selectedWarehouse, cashCustomerName, cashCustomerCity, cashCustomerPhone);
                await updateSaleRemarks(
                    editingSaleId,
                    remarksDraft,
                    modeOfSale,
                    modeOfSale === 'outside_city' ? Number(bookingNo.trim()) : undefined,
                    modeOfSale === 'outside_city' ? bookingCompany.trim() : undefined,
                );
                toast.success('Sale updated successfully!');
                finalizeSaleFlow();
                return;
            } else {
                const created = await createSale(selectedCustomer.name, payloadItems, saleDate, parsedManualInvoice, selectedWarehouse, cashCustomerName, cashCustomerCity, cashCustomerPhone);
                toast.success('Sale completed successfully!');
                if (created?.id) {
                    openRemarksModal(created.id);
                }
                return;
            }
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to save sale'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleDownload = async (sale: { id: string; invoiceNumber: number; customerName: string; saleDate: string }) => {
        const theme = await askPdfTheme();
        if (!theme) return;

        const printMode = await askPrintMode();
        if (!printMode) return;

        const pdfOptions = await askPdfOptions(false);
        if (!pdfOptions) return;

        try {
            const saved = await downloadInvoice(
                sale.id,
                theme,
                pdfOptions.includePreviousBalance,
                {
                    invoiceNumber: sale.invoiceNumber,
                    customerName: sale.customerName,
                    saleDate: sale.saleDate,
                },
                printMode,
                {
                    includeAddress: pdfOptions.includeAddress,
                    includeCell: pdfOptions.includeCell,
                    includePtcl: pdfOptions.includePtcl,
                }
            );
            if (saved) {
                toast.success('Invoice saved!');
            }
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to download invoice'));
        }
    };

    const savePdfWithLocationPicker = async (blob: Blob, suggestedName: string) => {
        const showSaveFilePicker = (window as Window & {
            showSaveFilePicker?: (options?: {
                suggestedName?: string;
                types?: Array<{ description: string; accept: Record<string, string[]> }>;
            }) => Promise<{
                createWritable: () => Promise<{
                    write: (data: Blob) => Promise<void>;
                    close: () => Promise<void>;
                }>;
            }>;
        }).showSaveFilePicker;

        if (showSaveFilePicker) {
            try {
                const handle = await showSaveFilePicker({
                    suggestedName,
                    types: [{
                        description: 'PDF files',
                        accept: { 'application/pdf': ['.pdf'] },
                    }],
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
                return true;
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return false;
                }
                throw err;
            }
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = suggestedName;
        link.click();
        URL.revokeObjectURL(url);
        return true;
    };

    const handlePrintInvoice = async (saleId: string) => {
        const theme = await askPdfTheme();
        if (!theme) return;

        const printMode = await askPrintMode();
        if (!printMode) return;

        const pdfOptions = await askPdfOptions(false);
        if (!pdfOptions) return;

        setRowPrintLoadingId(saleId);
        try {
            const { data } = await api.get(`/sales/${saleId}/invoice`, {
                params: {
                    theme,
                    includePreviousBalance: pdfOptions.includePreviousBalance ? '1' : '0',
                    includeAddress: pdfOptions.includeAddress ? '1' : '0',
                    includeCell: pdfOptions.includeCell ? '1' : '0',
                    includePtcl: pdfOptions.includePtcl ? '1' : '0',
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to open invoice'));
        } finally {
            setRowPrintLoadingId(null);
        }
    };

    const openModal = async () => {
        setEditingSaleId(null);
        setViewingSaleId(null);
        setCatalogQuery('');
        setCustomerSearch('');
        setSelectedCustomer(null);
        setSelectedWarehouse('');
        setModeOfSale('local');
        setBookingNo('');
        setBookingCompany('');
        setCart([]);
        setSaleDate(new Date().toISOString().split('T')[0]);
        setManualInvoiceNo('');
        setNextAutoInvoiceNo(null);
        setRemarksDraft('');

        setNextSerialNo(1);

        setShowModal(true);
    };

    const openEditModal = async (sale: { id: string }) => {
        try {
            const { data } = await api.get(`/sales/${sale.id}`);
            const sourceSale = data ?? sale;

            setEditingSaleId(sourceSale.id);
            setViewingSaleId(null);
            const existingCustomer = customers.find((c) => c.name === sourceSale.customerName);
            const selected = existingCustomer ?? ({ id: `sale-${sourceSale.id}`, name: sourceSale.customerName } as Customer);
            setSelectedCustomer(selected);
            setCustomerSearch(sourceSale.customerName);
            setCashCustomerName(sourceSale.cashCustomerName ?? '');
            setCashCustomerCity(sourceSale.cashCustomerCity ?? '');
            setCashCustomerPhone(sourceSale.cashCustomerPhone ?? '');
            setSelectedWarehouse(sourceSale.warehouse ?? '');
            setModeOfSale((sourceSale.modeOfSale as 'local' | 'outside_city') ?? 'local');
            setBookingNo(sourceSale.bookingNo != null ? String(sourceSale.bookingNo) : '');
            setBookingCompany(sourceSale.bookingCompany ?? '');
            setSaleDate(new Date(sourceSale.saleDate).toISOString().split('T')[0]);
            setManualInvoiceNo('');
            setNextAutoInvoiceNo(null);
            setRemarksDraft(String(sourceSale.remarks ?? ''));

            const maxExistingSerial = (sourceSale.items ?? []).reduce((max: number, item: any) => {
                return item.serialNo != null ? Math.max(max, Number(item.serialNo)) : max;
            }, 0);
            setNextSerialNo(maxExistingSerial + 1);

            setCart(
                sortCartItemsAscending(sourceSale.items.map((item: SaleItemForEdit, idx: number) => ({
                    lineId: `edit-${sourceSale.id}-${idx}-${item.productId}`,
                    productId: item.productId,
                    productName: item.product?.name ?? 'Unknown Product',
                    categoryName: '',
                    quantity: Number(item.quantity),
                    pricingMode: (item.pricingMode as 'piece' | 'inch') ?? 'piece',
                    priceInput: Number(item.priceInput ?? item.unitPrice),
                    unitPrice: Number(item.unitPrice),
                    subtotal: Number(item.subtotal),
                    serialNo: item.serialNo != null ? Number(item.serialNo) : undefined,
                    warehouse: item.warehouse,
                })))
            );
            setShowModal(true);
        } catch {
            toast.error('Failed to load latest sale details');
        }
    };

    const openViewModal = async (sale: { id: string }) => {
        try {
            const { data } = await api.get(`/sales/${sale.id}`);
            const sourceSale = data ?? sale;

            setEditingSaleId(null);
            setViewingSaleId(sourceSale.id);
            const existingCustomer = customers.find((c) => c.name === sourceSale.customerName);
            const selected = existingCustomer ?? ({ id: `sale-${sourceSale.id}`, name: sourceSale.customerName } as Customer);
            setSelectedCustomer(selected);
            setCustomerSearch(sourceSale.customerName);
            setCashCustomerName(sourceSale.cashCustomerName ?? '');
            setCashCustomerCity(sourceSale.cashCustomerCity ?? '');
            setCashCustomerPhone(sourceSale.cashCustomerPhone ?? '');
            setSelectedWarehouse(sourceSale.warehouse ?? '');
            setModeOfSale((sourceSale.modeOfSale as 'local' | 'outside_city') ?? 'local');
            setBookingNo(sourceSale.bookingNo != null ? String(sourceSale.bookingNo) : '');
            setBookingCompany(sourceSale.bookingCompany ?? '');
            setSaleDate(new Date(sourceSale.saleDate).toISOString().split('T')[0]);
            setManualInvoiceNo('');
            setNextAutoInvoiceNo(null);
            setRemarksDraft(String(sourceSale.remarks ?? ''));
            setCart(
                sortCartItemsAscending(sourceSale.items.map((item: SaleItemForEdit, idx: number) => ({
                    lineId: `view-${sourceSale.id}-${idx}-${item.productId}`,
                    productId: item.productId,
                    productName: item.product?.name ?? 'Unknown Product',
                    categoryName: '',
                    quantity: Number(item.quantity),
                    pricingMode: (item.pricingMode as 'piece' | 'inch') ?? 'piece',
                    priceInput: Number(item.priceInput ?? item.unitPrice),
                    unitPrice: Number(item.unitPrice),
                    subtotal: Number(item.subtotal),
                    serialNo: item.serialNo != null ? Number(item.serialNo) : undefined,
                    warehouse: item.warehouse,
                })))
            );
            setShowModal(true);
        } catch {
            toast.error('Failed to load sale details');
        }
    };

    const handleDeleteSale = async (saleId: string) => {
        if (!confirm('Delete this sale? Stock and ledger will be adjusted.')) return;
        try {
            await deleteSale(saleId);
            toast.success('Sale deleted successfully');
            fetchSales({ page: currentPage, limit: pageSize, from: fromDate || undefined, to: toDate || undefined, customerId: filterCustomer?.id || undefined });
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to delete sale'));
        }
    };

    const handleCustomerSalesPdf = async () => {
        if (!filterCustomer) {
            toast.error('Select a customer first');
            return;
        }
        if (fromDate && toDate && fromDate > toDate) {
            toast.error('From date cannot be after To date');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;

        const printMode = await askPrintMode();
        if (!printMode) return;

        setSalesPdfLoading(true);
        try {
            const { data } = await api.get(`/sales/pdf/customer/${filterCustomer.id}`, {
                params: {
                    ...(fromDate ? { from: fromDate } : {}),
                    ...(toDate ? { to: toDate } : {}),
                    ...(isCashSaleFilter && filterCashSearch.trim() ? { cashSearch: filterCashSearch.trim() } : {}),
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const blob = new Blob([data], { type: 'application/pdf' });
            const safe = filterCustomer.name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            const rangePart =
                fromDate && toDate ? `${fromDate}-to-${toDate}` :
                    fromDate ? `from-${fromDate}` :
                        toDate ? `up-to-${toDate}` :
                            'all-dates';
            const fileName = `sales-${safe}-${rangePart}.pdf`;
            await savePdfWithLocationPicker(blob, fileName);
        } catch {
            toast.error('Failed to generate customer sales PDF');
        } finally {
            setSalesPdfLoading(false);
        }
    };

    const handleCustomerSalesPrint = async () => {
        if (!filterCustomer) {
            toast.error('Select a customer first');
            return;
        }
        if (fromDate && toDate && fromDate > toDate) {
            toast.error('From date cannot be after To date');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;

        const printMode = await askPrintMode();
        if (!printMode) return;

        setSalesPrintLoading(true);
        try {
            const { data } = await api.get(`/sales/pdf/customer/${filterCustomer.id}`, {
                params: {
                    ...(fromDate ? { from: fromDate } : {}),
                    ...(toDate ? { to: toDate } : {}),
                    ...(isCashSaleFilter && filterCashSearch.trim() ? { cashSearch: filterCashSearch.trim() } : {}),
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch {
            toast.error('Failed to open customer sales PDF');
        } finally {
            setSalesPrintLoading(false);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Sales" subtitle="Create sales transactions and download PDF invoices" />
            <div className="page-content">
                {salesSummary && filterCustomer && (
                    <div className="stats-grid" style={{ marginBottom: 14 }}>
                        <div className="stat-card">
                            <div className="stat-title">Total Sales ({filterCustomer.name})</div>
                            <div className="stat-value">{salesSummary.totalSales.toLocaleString('en-PK')}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Sales Amount ({filterCustomer.name})</div>
                            <div className="stat-value">Rs. {Number(salesSummary.totalAmount).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        </div>
                    </div>
                )}

                <div className="toolbar">
                    <div className="toolbar-left">
                        <div style={{ position: 'relative' }}>
                            <input
                                ref={filterCustInputRef}
                                className="form-input"
                                type="text"
                                placeholder="Filter by customer..."
                                value={filterCustomerSearch}
                                onChange={(e) => {
                                    setFilterCustomerSearch(e.target.value);
                                    setFilterCustomer(null);
                                    setFilterCustHighlight(-1);
                                    openFilterCustDropdown();
                                    setCurrentPage(1);
                                }}
                                onFocus={openFilterCustDropdown}
                                onBlur={() => setTimeout(() => { setShowFilterCustDropdown(false); setFilterCustHighlight(-1); }, 150)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setShowFilterCustDropdown(false);
                                        setFilterCustHighlight(-1);
                                        return;
                                    }

                                    if (!showFilterCustDropdown || filterCustomerResults.length === 0) return;

                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setFilterCustHighlight((i) => {
                                            const n = Math.min(i + 1, filterCustomerResults.length - 1);
                                            document.getElementById(`sales-filter-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }

                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setFilterCustHighlight((i) => {
                                            const n = Math.max(i - 1, 0);
                                            document.getElementById(`sales-filter-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                            return n;
                                        });
                                        return;
                                    }

                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const pickIndex = filterCustHighlight >= 0 ? filterCustHighlight : 0;
                                        const picked = filterCustomerResults[pickIndex];
                                        if (picked) selectFilterCustomer(picked);
                                    }
                                }}
                                style={{ width: 220, paddingRight: filterCustomer ? 30 : undefined }}
                            />
                            {filterCustomer && (
                                <button
                                    type="button"
                                    onClick={clearFilterCustomer}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', fontSize: 16, lineHeight: 1 }}
                                >
                                    ✕
                                </button>
                            )}
                            {showFilterCustDropdown && filterCustomerResults.length > 0 && (
                                <PortalDropdown rect={filterCustDdRect}>
                                    {filterCustomerResults.map((c, idx) => (
                                        <div
                                            key={c.id}
                                            id={`sales-filter-dd-${idx}`}
                                            onMouseDown={() => selectFilterCustomer(c)}
                                            style={{
                                                padding: '8px 12px',
                                                cursor: 'pointer',
                                                fontSize: '13px',
                                                borderBottom: '1px solid var(--color-border)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                background: idx === filterCustHighlight ? 'rgba(26,115,232,0.35)' : 'transparent',
                                            }}
                                            onMouseEnter={() => setFilterCustHighlight(idx)}
                                        >
                                            <span style={{ fontWeight: 600 }}>{c.name}</span>
                                            <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>{c.city ?? ''}</span>
                                        </div>
                                    ))}
                                </PortalDropdown>
                            )}
                        </div>

                        {isCashSaleFilter && (
                            <div style={{ position: 'relative' }}>
                                <input
                                    className="form-input"
                                    type="text"
                                    placeholder="Search cash customer (Name / Phone / City)..."
                                    value={filterCashSearch}
                                    onChange={(e) => {
                                        setFilterCashSearch(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    style={{ width: 270, paddingRight: filterCashSearch ? 28 : undefined }}
                                />
                                {filterCashSearch && (
                                    <button
                                        type="button"
                                        onClick={() => { setFilterCashSearch(''); setCurrentPage(1); }}
                                        style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', fontSize: 16, lineHeight: 1 }}
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        )}

                        <select
                            className="form-input"
                            style={{ width: 140, padding: '6px 8px' }}
                            value={datePreset}
                            onChange={(e) => handlePresetChange(e.target.value)}
                        >
                            <option value="custom">Custom Range</option>
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                            <option value="quarterly">Quarterly</option>
                            <option value="6months">6 Months</option>
                            <option value="yearly">Yearly</option>
                        </select>

                        <div className="date-range">
                            <input
                                ref={fromDateRef}
                                type="date"
                                value={fromDate}
                                onChange={(e) => { setFromDate(e.target.value); setDatePreset('custom'); setCurrentPage(1); }}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    toDateRef.current?.focus();
                                }}
                            />
                            <span className="date-range-separator">to</span>
                            <input
                                ref={toDateRef}
                                type="date"
                                value={toDate}
                                onChange={(e) => { setToDate(e.target.value); setDatePreset('custom'); setCurrentPage(1); }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        toDateRef.current?.blur();
                                    }
                                }}
                            />
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            className="btn btn-secondary"
                            onClick={handleCustomerSalesPrint}
                            disabled={!filterCustomer || salesPrintLoading}
                            title="Open customer sales PDF in browser"
                        >
                            <HiOutlinePrinter /> {salesPrintLoading ? 'Opening...' : 'Customer Print'}
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={handleCustomerSalesPdf}
                            disabled={!filterCustomer || salesPdfLoading}
                            title="Customer sales PDF (date range optional)"
                        >
                            <HiOutlineArrowDownTray /> {salesPdfLoading ? 'Generating...' : 'Customer PDF'}
                        </button>
                        <button className="btn btn-primary" onClick={openModal}>
                            <HiOutlinePlus /> New Sale
                        </button>
                    </div>
                </div>

                <div className="card animate-in">
                    <div className="table-container">
                        {!filterCustomer ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineShoppingCart /></div>
                                <h3>Select a customer</h3>
                                <p>Choose a customer from the filter to view sales data.</p>
                            </div>
                        ) : loading ? (
                            <div className="loading-spinner" />
                        ) : sales.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineShoppingCart /></div>
                                <h3>No sales found</h3>
                                <p>No sales found for the selected customer.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>S.No</th>
                                        <th>Invoice #</th>
                                        <th>Customer</th>
                                        <th>Warehouse</th>
                                        <th>Mode of Sale</th>
                                        <th>Items</th>
                                        <th>Remarks</th>
                                        <th>Total</th>
                                        <th>Date</th>
                                        <th style={{ width: 420 }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sales.map((s) => (
                                        <tr key={s.id}>
                                            <td style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>{getSaleSerialRange(s)}</td>
                                            <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>#{s.invoiceNumber}</td>
                                            <td style={{ fontWeight: 600 }}>
                                                {s.customerName?.trim().toLowerCase() === 'cash sale' && s.cashCustomerName ? (
                                                    <div>
                                                        <span>CASH SALE</span>
                                                        <div style={{ fontSize: '11px', color: 'var(--color-accent)', fontWeight: 500 }}>
                                                            {s.cashCustomerName}{s.cashCustomerCity ? `, ${s.cashCustomerCity}` : ''} {s.cashCustomerPhone ? ` • ${s.cashCustomerPhone}` : ''}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    s.customerName
                                                )}
                                            </td>
                                            <td>{s.warehouse || Array.from(new Set(s.items.map((item: any) => item.warehouse?.trim()).filter(Boolean))).join(', ') || '—'}</td>
                                            <td>
                                                {s.modeOfSale === 'outside_city' ? (
                                                    <span style={{ display: 'inline-flex', flexDirection: 'column' }}>
                                                        <span style={{ fontWeight: 600 }}>Outside City</span>
                                                        {(s.bookingCompany || s.bookingNo != null) && (
                                                            <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
                                                                {s.bookingCompany ?? '—'} {s.bookingNo != null ? `#${s.bookingNo}` : ''}
                                                            </span>
                                                        )}
                                                    </span>
                                                ) : (
                                                    'Local'
                                                )}
                                            </td>
                                            <td>
                                                <span className="badge badge-medium">{s.items.length} items</span>
                                            </td>
                                            <td style={{ maxWidth: 220, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                                                {s.remarks || '—'}
                                            </td>
                                            <td style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                                                Rs. {Number(s.totalAmount).toFixed(2)}
                                            </td>
                                            <td style={{ color: 'var(--color-text-secondary)' }}>
                                                {new Date(s.saleDate).toLocaleDateString()}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => handleDownload(s)}>
                                                        <HiOutlineDocumentArrowDown /> PDF
                                                    </button>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => void handlePrintInvoice(s.id)}
                                                        disabled={rowPrintLoadingId === s.id}
                                                    >
                                                        <HiOutlinePrinter /> {rowPrintLoadingId === s.id ? 'Opening...' : 'Print'}
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => void openViewModal(s)}>
                                                        <HiOutlineEye /> View
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => void openEditModal(s)}>
                                                        <HiOutlinePencil /> Edit
                                                    </button>
                                                    {/* <button className="btn btn-danger btn-sm" onClick={() => handleDeleteSale(s.id)}>
                                                        <HiOutlineTrash /> Delete
                                                    </button> */}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {filterCustomer && (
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
                            <button className="pagination-btn" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}>Previous</button>
                            <span className="pagination-info">Page {page} of {totalPages} ({total} sales)</span>
                            <button className="pagination-btn" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>Next</button>
                        </div>
                    )}
                </div>

                {/* ─── New Sale Modal ─── */}
                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 780 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">{'🛒'} {isViewMode ? 'View Sale' : editingSaleId ? 'Edit Sale' : 'New Sale'}</h2>
                                {isViewMode && (
                                    <span
                                        style={{
                                            marginLeft: 'auto',
                                            marginRight: '10px',
                                            padding: '4px 10px',
                                            borderRadius: '999px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            letterSpacing: '0.02em',
                                            color: 'var(--color-warning)',
                                            border: '1px solid rgba(255,193,7,0.45)',
                                            background: 'rgba(255,193,7,0.12)',
                                        }}
                                    >
                                        Read-only
                                    </span>
                                )}
                                <button className="modal-close" onClick={() => { setShowModal(false); setViewingSaleId(null); }}>{'✕'}</button>
                            </div>

                            {/* Customer search */}
                            <div className="form-group" style={{ marginBottom: '16px' }}>
                                <label className="form-label">Customer Name *</label>
                                <div style={{ position: 'relative' }}>
                                    <HiOutlineMagnifyingGlass style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                                    <input
                                        ref={custInputRef}
                                        className="form-input"
                                        type="text"
                                        placeholder="Search customer..."
                                        value={customerSearch}
                                        readOnly={isViewMode}
                                        disabled={isViewMode}
                                        onChange={(e) => {
                                            if (isViewMode) return;
                                            setCustomerSearch(e.target.value);
                                            setSelectedCustomer(null);
                                            setCustHighlight(-1);
                                            openCustDropdown();
                                        }}
                                        onFocus={() => {
                                            if (isViewMode) return;
                                            openCustDropdown();
                                        }}
                                        onKeyDown={(e) => {
                                            if (isViewMode) return;
                                            if (e.key === 'Escape') {
                                                setShowCustDropdown(false);
                                                setCustHighlight(-1);
                                                return;
                                            }

                                            if (showCustDropdown && filteredCustomers.length > 0) {
                                                if (e.key === 'ArrowDown') {
                                                    e.preventDefault();
                                                    setCustHighlight((i) => {
                                                        const next = Math.min(i + 1, filteredCustomers.length - 1);
                                                        document.getElementById(`sale-cust-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                        return next;
                                                    });
                                                    return;
                                                }
                                                if (e.key === 'ArrowUp') {
                                                    e.preventDefault();
                                                    setCustHighlight((i) => {
                                                        const next = Math.max(i - 1, 0);
                                                        document.getElementById(`sale-cust-dd-${next}`)?.scrollIntoView({ block: 'nearest' });
                                                        return next;
                                                    });
                                                    return;
                                                }
                                            }

                                            if (e.key !== 'Enter') return;
                                            e.preventDefault();

                                            if (showCustDropdown && filteredCustomers.length > 0) {
                                                const pickIdx = custHighlight >= 0 ? custHighlight : 0;
                                                const picked = filteredCustomers[pickIdx];
                                                if (picked) {
                                                    setSelectedCustomer(picked);
                                                    setCustomerSearch(picked.name);
                                                    setShowCustDropdown(false);
                                                    setCustHighlight(-1);
                                                    if (picked.name.trim().toLowerCase() === 'cash sale') {
                                                        setTimeout(() => cashCustNameRef.current?.focus(), 50);
                                                    } else if (editingSaleId) {
                                                        focusSaleDate();
                                                    } else {
                                                        invoiceNoRef.current?.focus();
                                                    }
                                                    return;
                                                }
                                            }

                                            if (selectedCustomer) {
                                                if (selectedCustomer.name.trim().toLowerCase() === 'cash sale') {
                                                    cashCustNameRef.current?.focus();
                                                } else if (editingSaleId) {
                                                    focusSaleDate();
                                                } else {
                                                    invoiceNoRef.current?.focus();
                                                }
                                                return;
                                            }
                                            const fallback = filteredCustomers[0];
                                            if (fallback) {
                                                setSelectedCustomer(fallback);
                                                setCustomerSearch(fallback.name);
                                                setShowCustDropdown(false);
                                                setCustHighlight(-1);
                                                if (fallback.name.trim().toLowerCase() === 'cash sale') {
                                                    setTimeout(() => cashCustNameRef.current?.focus(), 50);
                                                } else if (editingSaleId) {
                                                    focusSaleDate();
                                                } else {
                                                    invoiceNoRef.current?.focus();
                                                }
                                            }
                                        }}
                                        style={{ paddingLeft: 34 }}
                                    />
                                </div>
                                {!isViewMode && showCustDropdown && filteredCustomers.length > 0 && (
                                    <PortalDropdown rect={custDdRect}>
                                        {filteredCustomers.map((c, idx) => (
                                            <div
                                                key={c.id}
                                                id={`sale-cust-dd-${idx}`}
                                                onMouseDown={() => {
                                                    setSelectedCustomer(c);
                                                    setCustomerSearch(c.name);
                                                    setShowCustDropdown(false);
                                                    setCustHighlight(-1);
                                                    if (c.name.trim().toLowerCase() === 'cash sale') {
                                                        setTimeout(() => cashCustNameRef.current?.focus(), 50);
                                                    }
                                                }}
                                                style={{
                                                    padding: '8px 12px', cursor: 'pointer', fontSize: '13px',
                                                    borderBottom: '1px solid var(--color-border)',
                                                    display: 'flex', justifyContent: 'space-between',
                                                    background: idx === custHighlight ? 'rgba(26,115,232,0.35)' : 'transparent',
                                                }}
                                                onMouseEnter={(e) => {
                                                    setCustHighlight(idx);
                                                    e.currentTarget.style.background = 'rgba(26,115,232,0.35)';
                                                }}
                                                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                            >
                                                <span style={{ fontWeight: 600 }}>{c.name}</span>
                                                <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>
                                                    {c.city ?? ''} {c.phone ? `• ${c.phone}` : ''}
                                                </span>
                                            </div>
                                        ))}
                                    </PortalDropdown>
                                )}
                                {selectedCustomer && (
                                    <div style={{
                                        marginTop: '6px', fontSize: '12px', color: 'var(--color-success)',
                                        fontWeight: 600,
                                    }}>
                                        {'\u2713'} Selected: {selectedCustomer.name}
                                    </div>
                                )}
                            </div>

                            {((selectedCustomer?.name || customerSearch).trim().toLowerCase() === 'cash sale') && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: '16px' }}>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Cash Sale Customer Name</label>
                                        <input
                                            ref={cashCustNameRef}
                                            className="form-input"
                                            type="text"
                                            placeholder="e.g. Ali"
                                            value={cashCustomerName}
                                            readOnly={isViewMode}
                                            disabled={isViewMode}
                                            onChange={(e) => setCashCustomerName(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    cashCustCityRef.current?.focus();
                                                }
                                            }}
                                        />
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">City</label>
                                        <input
                                            ref={cashCustCityRef}
                                            className="form-input"
                                            type="text"
                                            placeholder="e.g. Lahore"
                                            value={cashCustomerCity}
                                            readOnly={isViewMode}
                                            disabled={isViewMode}
                                            onChange={(e) => setCashCustomerCity(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    cashCustPhoneRef.current?.focus();
                                                }
                                            }}
                                        />
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Phone No</label>
                                        <input
                                            ref={cashCustPhoneRef}
                                            className="form-input"
                                            type="text"
                                            placeholder="e.g. 03001234567"
                                            value={cashCustomerPhone}
                                            readOnly={isViewMode}
                                            disabled={isViewMode}
                                            onChange={(e) => setCashCustomerPhone(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    if (editingSaleId) {
                                                        focusSaleDate();
                                                    } else {
                                                        invoiceNoRef.current?.focus();
                                                    }
                                                }
                                            }}
                                        />
                                    </div>
                                </div>
                            )}

                            {!editingSaleId && !isViewMode && (
                                <div className="form-group" style={{ marginBottom: '16px' }}>
                                    <label className="form-label">Invoice No (optional)</label>
                                    <input
                                        ref={invoiceNoRef}
                                        className="form-input"
                                        type="number"
                                        min={1}
                                        placeholder="Leave empty for auto"
                                        value={manualInvoiceNo}
                                        onChange={(e) => setManualInvoiceNo(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter') return;
                                            e.preventDefault();
                                            saleDateRef.current?.focus();
                                        }}
                                    />
                                    {selectedCustomer && (
                                        <div style={{ marginTop: 6, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                            Next auto invoice: <strong style={{ color: 'var(--color-text-primary)' }}>{nextAutoInvoiceNo ?? '—'}</strong>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Sale date */}
                            <div className="form-group" style={{ marginBottom: '16px' }}>
                                <label className="form-label">Sale Date *</label>
                                <input
                                    ref={saleDateRef}
                                    className="form-input"
                                    type="date"
                                    value={saleDate}
                                    readOnly={isViewMode}
                                    disabled={isViewMode}
                                    onChange={(e) => setSaleDate(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (isViewMode) return;
                                        if (e.key !== 'Enter') return;
                                        e.preventDefault();
                                        if (editingSaleId) {
                                            editRemarksTextareaRef.current?.focus();
                                        } else {
                                            setAddProductAutoFocusTrigger((v) => v + 1);
                                        }
                                    }}
                                />
                            </div>

                            {(editingSaleId || isViewMode) && (
                                <>
                                    <div className="form-group" style={{ marginBottom: '16px' }}>
                                        <label className="form-label">Remarks (optional)</label>
                                        <textarea
                                            ref={editRemarksTextareaRef}
                                            className="form-input"
                                            rows={3}
                                            placeholder="Add notes for this sale..."
                                            value={remarksDraft}
                                            readOnly={isViewMode}
                                            disabled={isViewMode}
                                            style={{ textTransform: 'uppercase' }}
                                            onChange={(e) => setRemarksDraft(e.target.value.toUpperCase())}
                                            onKeyDown={(e) => {
                                                if (isViewMode) return;
                                                if (e.key === 'Enter') {
                                                    if (e.shiftKey) return; // Allow Shift+Enter for new line
                                                    e.preventDefault();
                                                    if (modeOfSale === 'outside_city') {
                                                        editModeOutsideRadioRef.current?.focus();
                                                    } else {
                                                        editModeLocalRadioRef.current?.focus();
                                                    }
                                                }
                                            }}
                                        />
                                    </div>

                                    <div className="form-group" style={{ marginBottom: '16px' }}>
                                        <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>Mode of Sale</label>
                                        <div style={{ display: 'flex', gap: '16px' }}>
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: isViewMode ? 'default' : 'pointer', color: 'var(--color-text-primary)' }}>
                                                <input
                                                    ref={editModeLocalRadioRef}
                                                    type="radio"
                                                    name="editModeOfSale"
                                                    value="local"
                                                    checked={modeOfSale === 'local'}
                                                    disabled={isViewMode}
                                                    onChange={() => setModeOfSale('local')}
                                                    style={{ cursor: isViewMode ? 'default' : 'pointer' }}
                                                    onKeyDown={(e) => {
                                                        if (isViewMode) return;
                                                        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                                            e.preventDefault();
                                                            setModeOfSale('outside_city');
                                                            editModeOutsideRadioRef.current?.focus();
                                                        } else if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            setAddProductAutoFocusTrigger((v) => v + 1);
                                                        }
                                                    }}
                                                />
                                                Local
                                            </label>
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: isViewMode ? 'default' : 'pointer', color: 'var(--color-text-primary)' }}>
                                                <input
                                                    ref={editModeOutsideRadioRef}
                                                    type="radio"
                                                    name="editModeOfSale"
                                                    value="outside_city"
                                                    checked={modeOfSale === 'outside_city'}
                                                    disabled={isViewMode}
                                                    onChange={() => setModeOfSale('outside_city')}
                                                    style={{ cursor: isViewMode ? 'default' : 'pointer' }}
                                                    onKeyDown={(e) => {
                                                        if (isViewMode) return;
                                                        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                                            e.preventDefault();
                                                            setModeOfSale('local');
                                                            editModeLocalRadioRef.current?.focus();
                                                        } else if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            setTimeout(() => {
                                                                editBookingNoRef.current?.focus();
                                                            }, 50);
                                                        }
                                                    }}
                                                />
                                                Outside City
                                            </label>
                                        </div>
                                    </div>

                                    {modeOfSale === 'outside_city' && (
                                        <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }} className="animate-in">
                                            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                                <label className="form-label">Booking No</label>
                                                <input
                                                    ref={editBookingNoRef}
                                                    type="number"
                                                    min={1}
                                                    className="form-input"
                                                    placeholder="Booking number"
                                                    value={bookingNo}
                                                    readOnly={isViewMode}
                                                    disabled={isViewMode}
                                                    onChange={(e) => setBookingNo(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (isViewMode) return;
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            editBookingCompanyRef.current?.focus();
                                                        }
                                                    }}
                                                />
                                            </div>
                                            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                                <label className="form-label">Booking Company</label>
                                                <input
                                                    ref={editBookingCompanyRef}
                                                    type="text"
                                                    className="form-input"
                                                    placeholder="Booking company name"
                                                    value={bookingCompany}
                                                    readOnly={isViewMode}
                                                    disabled={isViewMode}
                                                    onChange={(e) => setBookingCompany(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (isViewMode) return;
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            setAddProductAutoFocusTrigger((v) => v + 1);
                                                        }
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}

                            {/* Add product form */}
                            {!isViewMode && (
                                <AddProductForm
                                    products={productsForModal}
                                    productsLoading={catalogLoading}
                                    onQueryChange={setCatalogQuery}
                                    onAdd={addToCart}
                                    autoFocusTrigger={addProductAutoFocusTrigger}
                                />
                            )}

                            {/* Cart grid */}
                            {cart.length > 0 && (
                                <div className="table-container" style={{ marginBottom: '16px' }}>
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>S.No</th>
                                                <th>Product</th>
                                                <th>Category</th>
                                                <th>Warehouse</th>
                                                <th>Qty</th>
                                                <th>Mode</th>
                                                <th>Price Input (Per Piece/Inch)</th>
                                                <th>Unit Price</th>
                                                <th>Inches Qty</th>
                                                <th>Subtotal</th>
                                                <th style={{ width: 50 }}></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(() => {
                                                const renderedRows: React.ReactNode[] = [];
                                                const brandGroupsMap: { [brand: string]: typeof cart } = {};
                                                cart.forEach((c) => {
                                                    const prod = catalogProducts.find(p => p.id === c.productId);
                                                    const brand = prod?.subCategory?.brandGroup?.trim() || prod?.subCategory?.prefix || 'Other';
                                                    if (!brandGroupsMap[brand]) {
                                                        brandGroupsMap[brand] = [];
                                                    }
                                                    brandGroupsMap[brand].push(c);
                                                });

                                                Object.entries(brandGroupsMap).forEach(([brand, items]) => {
                                                    items.forEach((c) => {
                                                        renderedRows.push(
                                                            <tr key={c.lineId}>
                                                                <td style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>{getCartItemSerialNo(c, cart, nextSerialNo)}</td>
                                                                <td style={{ fontWeight: 600 }}>{c.productName}</td>
                                                                <td style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>{c.categoryName}</td>
                                                                <td>
                                                                    {!isViewMode ? (
                                                                        <select
                                                                            className="form-input"
                                                                            value={c.warehouse || ''}
                                                                            onChange={(e) => {
                                                                                const nextWh = e.target.value;
                                                                                setCart((prev) => prev.map((item) => item.lineId === c.lineId ? { ...item, warehouse: nextWh } : item));
                                                                            }}
                                                                            style={{ padding: '4px 8px', fontSize: '12px', width: '110px' }}
                                                                        >
                                                                            <option value="">Select</option>
                                                                            {warehouses.map((w) => (
                                                                                <option key={w.id} value={w.name}>
                                                                                    {w.name}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                    ) : (
                                                                        <span className="badge badge-secondary" style={{ textTransform: 'capitalize' }}>
                                                                            {c.warehouse || 'Global'}
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td>
                                                                    {editingSaleId && !isViewMode ? (
                                                                        <input
                                                                            className="form-input"
                                                                            type="number"
                                                                            min={0}
                                                                            value={c.quantity}
                                                                            onChange={(e) => {
                                                                                const entered = Number(e.target.value);
                                                                                updateCartQuantity(c.lineId, Number.isNaN(entered) ? 0 : entered);
                                                                            }}
                                                                            style={{ width: 86, padding: '6px 8px', fontSize: 13 }}
                                                                        />
                                                                    ) : (
                                                                        c.quantity
                                                                    )}
                                                                </td>
                                                                <td>
                                                                    <span className={`badge ${c.pricingMode === 'inch' ? 'badge-low' : c.pricingMode === 'piece_inch' ? 'badge-low' : 'badge-high'}`}>
                                                                        {c.pricingMode === 'piece' ? 'Per Piece' : c.pricingMode === 'piece_inch' ? 'Per Piece-per Inch' : 'Per Inch'}
                                                                    </span>
                                                                </td>
                                                                <td>
                                                                    {!isViewMode ? (
                                                                        <input
                                                                            className="form-input"
                                                                            type="number"
                                                                            min={0}
                                                                            step="0.01"
                                                                            value={c.priceInput}
                                                                            onChange={(e) => {
                                                                                const entered = Number(e.target.value);
                                                                                updateCartPriceInput(c.lineId, Number.isNaN(entered) ? 0 : entered);
                                                                            }}
                                                                            style={{ width: 120, padding: '6px 8px', fontSize: 13 }}
                                                                            aria-label={c.pricingMode === 'piece' ? 'Price per piece' : 'Price per inch'}
                                                                        />
                                                                    ) : (
                                                                        `Rs. ${Number(c.priceInput).toFixed(2)}`
                                                                    )}
                                                                </td>
                                                                <td>Rs. {c.unitPrice.toFixed(2)}</td>
                                                                <td>
                                                                    {(() => {
                                                                        if (c.pricingMode !== 'inch') return '—';
                                                                        const prod = catalogProducts.find(p => p.id === c.productId);
                                                                        if (!prod) return '—';
                                                                        return (getProductInchesPerPiece(prod) * c.quantity).toFixed(2);
                                                                    })()}
                                                                </td>
                                                                <td style={{ fontWeight: 600 }}>Rs. {c.subtotal.toFixed(2)}</td>
                                                                <td>
                                                                    {!isViewMode && (
                                                                        <button className="btn btn-danger btn-sm btn-icon" onClick={() => removeFromCart(c.lineId)}>
                                                                            <HiOutlineTrash />
                                                                        </button>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    });

                                                    let brandInches = 0;
                                                    let brandPrice = 0;
                                                    const priceInputs: number[] = [];
                                                    items.forEach((item) => {
                                                        brandPrice += item.subtotal;
                                                        if (item.pricingMode === 'inch' || item.pricingMode === 'piece_inch') {
                                                            if (!priceInputs.includes(item.priceInput)) {
                                                                priceInputs.push(item.priceInput);
                                                            }
                                                        }
                                                        if (item.pricingMode === 'inch') {
                                                            const prod = catalogProducts.find(p => p.id === item.productId);
                                                            if (prod) {
                                                                brandInches += getProductInchesPerPiece(prod) * item.quantity;
                                                            }
                                                        }
                                                    });

                                                    renderedRows.push(
                                                        <tr key={`summary-${brand}`} style={{ backgroundColor: 'rgba(0, 200, 83, 0.04)' }}>
                                                            <td colSpan={11} style={{ textAlign: 'right', padding: '8px 16px' }}>
                                                                {brandInches > 0 && (
                                                                    <span style={{ fontSize: '13.5px', color: 'var(--color-text-secondary)', marginRight: '20px', fontWeight: 700 }}>
                                                                        {brand} Total Inches: <span style={{ color: 'var(--color-primary)' }}>{brandInches.toFixed(2)}</span>
                                                                    </span>
                                                                )}
                                                                <span style={{ fontSize: '13.5px', color: 'var(--color-text-secondary)', fontWeight: 700 }}>
                                                                    {brand} Total Price {priceInputs.length > 0 ? `@ ${priceInputs.join(', ')}` : ''}: <span style={{ color: 'var(--color-success)' }}>Rs. {brandPrice.toFixed(2)}</span>
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    );
                                                });
                                                return renderedRows;
                                            })()}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {cart.length > 0 && (
                                <div style={{
                                    textAlign: 'right',
                                    padding: '16px',
                                    background: 'rgba(0,200,83,0.06)',
                                    borderRadius: 'var(--radius-md)',
                                    marginBottom: '16px',
                                }}>
                                    <span style={{ fontSize: '14px', color: 'var(--color-text-secondary)' }}>Grand Total: </span>
                                    <span style={{ fontSize: '22px', fontWeight: 800, color: 'var(--color-success)' }}>
                                        Rs. {cartTotal.toFixed(2)}
                                    </span>
                                </div>
                            )}

                            <div className="modal-actions">
                                <button type="button" className="btn btn-secondary" onClick={() => { setShowModal(false); setViewingSaleId(null); }}>{isViewMode ? 'Close' : 'Cancel'}</button>
                                {!isViewMode && (
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        onClick={handleSaveSale}
                                        disabled={cart.length === 0 || submitting}
                                    >
                                        {submitting ? 'Saving...' : editingSaleId ? 'Update Sale' : 'Complete Sale'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {showRemarksModal && (
                    <div className="modal-overlay">
                        <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
                            <div className="modal-header">
                                <h2 className="modal-title">Add Remarks (Optional)</h2>
                                <button className="modal-close" onClick={closeRemarksModal}>{'✕'}</button>
                            </div>

                            <div className="form-group" style={{ marginBottom: '16px' }}>
                                <label className="form-label">Remarks</label>
                                <textarea
                                    ref={remarksTextareaRef}
                                    className="form-input"
                                    rows={4}
                                    placeholder="Add any notes for this sale..."
                                    value={remarksDraft}
                                    style={{ textTransform: 'uppercase' }}
                                    onChange={(e) => setRemarksDraft(e.target.value.toUpperCase())}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            if (e.shiftKey) return; // Allow Shift+Enter for new line
                                            e.preventDefault();
                                            if (modeOfSale === 'outside_city') {
                                                modeOutsideRadioRef.current?.focus();
                                            } else {
                                                modeLocalRadioRef.current?.focus();
                                            }
                                        }
                                    }}
                                />
                            </div>

                            <div className="form-group" style={{ marginBottom: '16px' }}>
                                <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>Mode of Sale</label>
                                <div style={{ display: 'flex', gap: '16px' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: 'var(--color-text-primary)' }}>
                                        <input
                                            ref={modeLocalRadioRef}
                                            type="radio"
                                            name="modeOfSale"
                                            value="local"
                                            checked={modeOfSale === 'local'}
                                            onChange={() => setModeOfSale('local')}
                                            style={{ cursor: 'pointer' }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                                    e.preventDefault();
                                                    setModeOfSale('outside_city');
                                                    modeOutsideRadioRef.current?.focus();
                                                } else if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    saveRemarksBtnRef.current?.focus();
                                                }
                                            }}
                                        />
                                        Local
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: 'var(--color-text-primary)' }}>
                                        <input
                                            ref={modeOutsideRadioRef}
                                            type="radio"
                                            name="modeOfSale"
                                            value="outside_city"
                                            checked={modeOfSale === 'outside_city'}
                                            onChange={() => setModeOfSale('outside_city')}
                                            style={{ cursor: 'pointer' }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                                    e.preventDefault();
                                                    setModeOfSale('local');
                                                    modeLocalRadioRef.current?.focus();
                                                } else if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    bookingNoRef.current?.focus();
                                                }
                                            }}
                                        />
                                        Outside City
                                    </label>
                                </div>
                            </div>

                            {modeOfSale === 'outside_city' && (
                                <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }} className="animate-in">
                                    <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                        <label className="form-label">Booking No *</label>
                                        <input
                                            ref={bookingNoRef}
                                            type="number"
                                            min={1}
                                            className="form-input"
                                            placeholder="Booking number"
                                            value={bookingNo}
                                            onChange={(e) => setBookingNo(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    bookingCompanyRef.current?.focus();
                                                }
                                            }}
                                        />
                                    </div>
                                    <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                        <label className="form-label">Booking Company *</label>
                                        <input
                                            ref={bookingCompanyRef}
                                            type="text"
                                            className="form-input"
                                            placeholder="Booking company name"
                                            value={bookingCompany}
                                            onChange={(e) => setBookingCompany(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    saveRemarksBtnRef.current?.focus();
                                                }
                                            }}
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="modal-actions">
                                <button
                                    ref={skipBtnRef}
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={closeRemarksModal}
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            saveRemarksBtnRef.current?.focus();
                                        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            saveRemarksPrintBtnRef.current?.focus();
                                        }
                                    }}
                                >
                                    Skip
                                </button>
                                <button
                                    ref={saveRemarksBtnRef}
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => handleSaveRemarks(false)}
                                    disabled={remarksSubmitting}
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            saveRemarksPrintBtnRef.current?.focus();
                                        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            skipBtnRef.current?.focus();
                                        }
                                    }}
                                >
                                    Save Remarks and Exit
                                </button>
                                <button
                                    ref={saveRemarksPrintBtnRef}
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => handleSaveRemarks(true)}
                                    disabled={remarksSubmitting}
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            skipBtnRef.current?.focus();
                                        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            saveRemarksBtnRef.current?.focus();
                                        }
                                    }}
                                >
                                    {remarksSubmitting ? 'Saving...' : 'Save Remarks and Print'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
