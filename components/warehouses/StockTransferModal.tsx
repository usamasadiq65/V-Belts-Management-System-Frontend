'use client';

import { useEffect, useState, useRef } from 'react';
import { HiOutlineArrowsRightLeft, HiOutlineCheck, HiOutlineXMark, HiOutlineLockClosed, HiMagnifyingGlass } from 'react-icons/hi2';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { useWarehouseStore } from '@/stores/warehouseStore';

interface StockTransferModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    initialProductId?: string;
    initialFromWarehouse?: string;
    lockFromWarehouse?: boolean;
}

interface ProductItem {
    id: string;
    name: string;
    currentStock: number;
    warehouses?: Array<{ warehouse: string; stock: number }>;
}

interface WarehouseItem {
    id: string;
    name: string;
}

interface WarehouseStock {
    warehouse: string;
    stock: number;
}

export default function StockTransferModal({
    isOpen,
    onClose,
    onSuccess,
    initialProductId,
    initialFromWarehouse,
    lockFromWarehouse,
}: StockTransferModalProps) {
    const { transferStock } = useWarehouseStore();

    const [products, setProducts] = useState<ProductItem[]>([]);
    const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
    const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId || '');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [isOpenDropdown, setIsOpenDropdown] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(0);

    const [fromWarehouse, setFromWarehouse] = useState<string>(initialFromWarehouse || '');
    const [toWarehouse, setToWarehouse] = useState<string>('');
    const [quantity, setQuantity] = useState<string>('');
    const [warehouseStocks, setWarehouseStocks] = useState<WarehouseStock[]>([]);
    const [loadingProducts, setLoadingProducts] = useState(false);
    const [loadingStocks, setLoadingStocks] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const dropdownRef = useRef<HTMLDivElement>(null);
    const productSearchInputRef = useRef<HTMLInputElement>(null);
    const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
    const fromWhRef = useRef<HTMLSelectElement>(null);
    const toWhRef = useRef<HTMLSelectElement>(null);
    const quantityRef = useRef<HTMLInputElement>(null);
    const continueBtnRef = useRef<HTMLButtonElement>(null);
    const submitBtnRef = useRef<HTMLButtonElement>(null);
    const cancelBtnRef = useRef<HTMLButtonElement>(null);

    const isFromLocked = Boolean(initialFromWarehouse) || Boolean(lockFromWarehouse);

    // Filter products based on search query
    const filteredProducts = products.filter(p =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
    );

    // Helper to focus and auto-expand select dropdowns
    const openSelectDropdown = (ref: React.RefObject<HTMLSelectElement | null>) => {
        if (!ref.current) return;
        ref.current.focus();
        try {
            if ('showPicker' in HTMLSelectElement.prototype) {
                (ref.current as any).showPicker();
            }
        } catch {
            // Ignore browsers restricting showPicker without direct click
        }
    };

    // Close product dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpenDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Auto-focus on search input when modal opens or loading finishes
    useEffect(() => {
        if (!isOpen) return;
        const focusInput = () => {
            if (productSearchInputRef.current) {
                productSearchInputRef.current.focus();
            }
        };
        focusInput();
        const timer1 = setTimeout(focusInput, 50);
        const timer2 = setTimeout(focusInput, 150);
        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
        };
    }, [isOpen, loadingProducts]);

    // Load products and warehouses on open
    useEffect(() => {
        if (!isOpen) return;

        const loadData = async () => {
            try {
                setLoadingProducts(true);
                const [prodRes, whRes] = await Promise.all([
                    api.get('/products?limit=5000'),
                    api.get('/warehouses?limit=200'),
                ]);
                const prodList: ProductItem[] = prodRes.data.products || [];
                const whList: WarehouseItem[] = whRes.data.warehouses || [];

                setProducts(prodList);
                setWarehouses(whList);

                // Determine selected product: ONLY preselect if initialProductId was explicitly passed
                if (initialProductId) {
                    const chosenProd = prodList.find(p => p.id === initialProductId);
                    if (chosenProd) {
                        setSelectedProductId(chosenProd.id);
                        setSearchQuery(chosenProd.name);
                    } else {
                        setSelectedProductId(initialProductId);
                        setSearchQuery('');
                    }
                } else {
                    setSelectedProductId('');
                    setSearchQuery('');
                    setWarehouseStocks([]);
                }

                // Resolve source warehouse (matching ID or name)
                const targetFromRaw = initialFromWarehouse || (whList.length > 0 ? whList[0].name : '');
                const matchedWh = whList.find(
                    w => w.id === targetFromRaw || w.name.trim().toLowerCase() === targetFromRaw.trim().toLowerCase()
                );
                const resolvedFrom = matchedWh ? matchedWh.name : targetFromRaw;
                setFromWarehouse(resolvedFrom);

                if (whList.length > 1) {
                    const dest = whList.find(w => w.name.trim().toLowerCase() !== resolvedFrom.trim().toLowerCase());
                    if (dest) setToWarehouse(dest.name);
                }
            } catch {
                toast.error('Failed to load products or warehouses for transfer');
            } finally {
                setLoadingProducts(false);
            }
        };

        void loadData();
    }, [isOpen, initialProductId, initialFromWarehouse]);

    // Fetch product warehouse stocks breakdown whenever selectedProductId changes
    useEffect(() => {
        if (!isOpen || !selectedProductId) {
            setWarehouseStocks([]);
            return;
        }

        const fetchStocks = async () => {
            try {
                setLoadingStocks(true);
                const { data } = await api.get(`/products/${selectedProductId}`);
                if (data && Array.isArray(data.warehouses) && data.warehouses.length > 0) {
                    setWarehouseStocks(data.warehouses);
                } else {
                    const whRes = await api.get(`/products/${selectedProductId}/warehouses`);
                    setWarehouseStocks(whRes.data?.warehouses || []);
                }
            } catch {
                setWarehouseStocks([]);
            } finally {
                setLoadingStocks(false);
            }
        };

        void fetchStocks();
    }, [isOpen, selectedProductId]);

    if (!isOpen) return null;

    const currentFromStock = warehouseStocks.find(
        w => w.warehouse.trim().toLowerCase() === fromWarehouse.trim().toLowerCase()
    )?.stock ?? 0;

    const otherStockLocations = warehouseStocks.filter(
        w => w.stock > 0 && w.warehouse.trim().toLowerCase() !== fromWarehouse.trim().toLowerCase()
    );

    const getAvailableStockLabel = () => {
        if (!selectedProductId) return 'Select a product first';
        if (loadingStocks) return 'Checking stock...';
        if (currentFromStock > 0) return `Available: ${currentFromStock} units`;
        if (otherStockLocations.length > 0) {
            const locStr = otherStockLocations.map(w => `${w.stock} in ${w.warehouse}`).join(', ');
            return `Available: 0 units in ${fromWarehouse} (${locStr})`;
        }
        return 'Available: 0 units';
    };

    const selectProduct = (prod: ProductItem) => {
        setSelectedProductId(prod.id);
        setSearchQuery(prod.name);
        setIsOpenDropdown(false);
        setQuantity('');

        setTimeout(() => {
            if (isFromLocked) {
                openSelectDropdown(toWhRef);
            } else {
                openSelectDropdown(fromWhRef);
            }
        }, 60);
    };

    const handleProductKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!isOpenDropdown) {
                setIsOpenDropdown(true);
                setHighlightedIndex(0);
            } else {
                setHighlightedIndex((prev) => {
                    const next = Math.min(prev + 1, filteredProducts.length - 1);
                    itemRefs.current[next]?.scrollIntoView({ block: 'nearest' });
                    return next;
                });
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (isOpenDropdown) {
                setHighlightedIndex((prev) => {
                    const next = Math.max(prev - 1, 0);
                    itemRefs.current[next]?.scrollIntoView({ block: 'nearest' });
                    return next;
                });
            }
        } else if (e.key === 'Enter') {
            if (isOpenDropdown && filteredProducts.length > 0 && highlightedIndex >= 0 && highlightedIndex < filteredProducts.length) {
                e.preventDefault();
                const selected = filteredProducts[highlightedIndex];
                selectProduct(selected);
            }
        } else if (e.key === 'Escape') {
            setIsOpenDropdown(false);
        }
    };

    const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
        if (e.key !== 'Enter') return;
        if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        const target = e.target as HTMLElement;

        if (target.tagName === 'BUTTON') return;

        e.preventDefault();

        if (target === fromWhRef.current) {
            openSelectDropdown(toWhRef);
            return;
        }

        if (target === toWhRef.current) {
            quantityRef.current?.focus();
            quantityRef.current?.select();
            return;
        }

        if (target === quantityRef.current) {
            continueBtnRef.current?.focus();
            return;
        }
    };

    const handleButtonArrowNav = (e: React.KeyboardEvent<HTMLButtonElement>, target: 'continue' | 'submit' | 'cancel') => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();

        const buttons = [
            continueBtnRef.current,
            submitBtnRef.current,
            cancelBtnRef.current,
        ].filter((el): el is HTMLButtonElement => !!el);

        const current =
            target === 'continue' ? continueBtnRef.current :
            target === 'submit' ? submitBtnRef.current :
            cancelBtnRef.current;

        const idx = buttons.indexOf(current!);
        if (idx === -1) return;

        if (e.key === 'ArrowLeft') {
            buttons[Math.max(0, idx - 1)]?.focus();
        } else {
            buttons[Math.min(buttons.length - 1, idx + 1)]?.focus();
        }
    };

    const executeTransfer = async (shouldKeepOpen: boolean = false) => {
        if (!selectedProductId) {
            toast.error('Please select a product');
            return;
        }
        if (!fromWarehouse.trim()) {
            toast.error('Please select source warehouse');
            return;
        }
        if (!toWarehouse.trim()) {
            toast.error('Please select destination warehouse');
            return;
        }
        if (fromWarehouse.trim().toLowerCase() === toWarehouse.trim().toLowerCase()) {
            toast.error('Source and Destination warehouses must be different');
            return;
        }

        const qtyNum = Number(quantity);
        if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
            toast.error('Please enter a valid positive quantity');
            return;
        }

        if (qtyNum > currentFromStock) {
            toast.error(`Quantity (${qtyNum}) exceeds available stock (${currentFromStock}) in ${fromWarehouse}`);
            return;
        }

        try {
            setSubmitting(true);
            const res = await transferStock({
                productId: selectedProductId,
                fromWarehouse,
                toWarehouse,
                quantity: qtyNum,
            });

            toast.success(res.message || 'Stock transferred successfully');

            if (onSuccess) onSuccess();

            if (shouldKeepOpen) {
                setSelectedProductId('');
                setSearchQuery('');
                setQuantity('');
                setWarehouseStocks([]);

                try {
                    const prodRes = await api.get('/products?limit=5000');
                    if (prodRes.data?.products) {
                        setProducts(prodRes.data.products);
                    }
                } catch {
                    // non-critical if refetch fails
                }

                setTimeout(() => {
                    if (productSearchInputRef.current) {
                        productSearchInputRef.current.focus();
                        productSearchInputRef.current.select();
                    }
                }, 50);
            } else {
                onClose();
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || 'Transfer failed');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await executeTransfer(false);
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal animate-in" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
                <div className="modal-header">
                    <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <HiOutlineArrowsRightLeft style={{ color: 'var(--primary)' }} />
                        Transfer Product Quantity
                    </h2>
                    <button className="modal-close" onClick={onClose}>
                        <HiOutlineXMark />
                    </button>
                </div>

                <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
                        {/* Select Product Combobox */}
                        <div className="form-group" style={{ position: 'relative' }} ref={dropdownRef}>
                            <label className="form-label">
                                Select Product <span style={{ color: '#ef4444' }}>*</span>
                            </label>

                            <div style={{ position: 'relative' }}>
                                <input
                                    ref={productSearchInputRef}
                                    type="text"
                                    className="form-input"
                                    placeholder={loadingProducts ? 'Loading products...' : 'Type or press Down Arrow to select product...'}
                                    value={searchQuery}
                                    onFocus={() => {
                                        setIsOpenDropdown(true);
                                        setHighlightedIndex(0);
                                    }}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setIsOpenDropdown(true);
                                        setHighlightedIndex(0);
                                    }}
                                    onKeyDown={handleProductKeyDown}
                                    style={{ paddingRight: 32 }}
                                />
                                <span
                                    style={{
                                        position: 'absolute',
                                        right: 10,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        color: 'var(--muted-foreground)',
                                        pointerEvents: 'none',
                                    }}
                                >
                                    <HiMagnifyingGlass size={16} />
                                </span>
                            </div>

                            {/* Custom Dropdown List */}
                            {isOpenDropdown && (
                                <div
                                    style={{
                                        position: 'absolute',
                                        top: '100%',
                                        left: 0,
                                        right: 0,
                                        zIndex: 999,
                                        maxHeight: 220,
                                        overflowY: 'auto',
                                        backgroundColor: '#1e293b',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        borderRadius: 8,
                                        marginTop: 4,
                                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.6)',
                                    }}
                                >
                                    {filteredProducts.length === 0 ? (
                                        <div style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 13 }}>
                                            No matching products found
                                        </div>
                                    ) : (
                                        filteredProducts.map((p, idx) => {
                                            const isHighlighted = idx === highlightedIndex;
                                            const isSelected = p.id === selectedProductId;
                                            const targetWhName = fromWarehouse.trim().toLowerCase();
                                            const whMatch = targetWhName && Array.isArray(p.warehouses)
                                                ? p.warehouses.find(w => w.warehouse.trim().toLowerCase() === targetWhName)
                                                : null;
                                            const sourceStockVal = whMatch ? whMatch.stock : (fromWarehouse ? 0 : null);

                                            return (
                                                <div
                                                    key={p.id}
                                                    ref={(el) => { itemRefs.current[idx] = el; }}
                                                    style={{
                                                        padding: '10px 14px',
                                                        cursor: 'pointer',
                                                        backgroundColor: isHighlighted ? 'rgba(59, 130, 246, 0.25)' : 'transparent',
                                                        color: isHighlighted ? '#60a5fa' : '#f8fafc',
                                                        fontWeight: isSelected ? 700 : 400,
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        alignItems: 'center',
                                                        fontSize: 13,
                                                        borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                                                    }}
                                                    onMouseEnter={() => setHighlightedIndex(idx)}
                                                    onClick={() => selectProduct(p)}
                                                >
                                                    <span>{p.name}</span>
                                                    {sourceStockVal !== null ? (
                                                        <span style={{ fontSize: 11, color: sourceStockVal > 0 ? '#10b981' : '#f59e0b', marginLeft: 8, fontWeight: 600 }}>
                                                            Stock in {fromWarehouse}: {sourceStockVal} units
                                                        </span>
                                                    ) : (
                                                        <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 8 }}>
                                                            Total (All Whs): {p.currentStock}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Warehouses Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            {/* Source Warehouse */}
                            <div className="form-group">
                                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    From (Source Warehouse)
                                    {isFromLocked && (
                                        <span
                                            style={{
                                                fontSize: 11,
                                                color: '#3b82f6',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 3,
                                                fontWeight: 600,
                                            }}
                                        >
                                            <HiOutlineLockClosed size={12} /> Locked
                                        </span>
                                    )}
                                </label>
                                <select
                                    ref={fromWhRef}
                                    className="form-input"
                                    value={fromWarehouse}
                                    onChange={(e) => setFromWarehouse(e.target.value)}
                                    disabled={isFromLocked}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            openSelectDropdown(toWhRef);
                                        }
                                    }}
                                    style={isFromLocked ? { opacity: 0.8, cursor: 'not-allowed', backgroundColor: 'rgba(255, 255, 255, 0.05)' } : {}}
                                >
                                    {!fromWarehouse && <option value="">-- From Warehouse --</option>}
                                    {warehouses.map((w) => (
                                        <option key={w.id} value={w.name}>
                                            {w.name}
                                        </option>
                                    ))}
                                    {fromWarehouse && !warehouses.some(w => w.name.trim().toLowerCase() === fromWarehouse.trim().toLowerCase()) && (
                                        <option value={fromWarehouse}>{fromWarehouse}</option>
                                    )}
                                </select>
                                <div style={{ fontSize: 12, marginTop: 4, color: selectedProductId && currentFromStock > 0 ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                                    {getAvailableStockLabel()}
                                </div>
                            </div>

                            {/* Destination Warehouse */}
                            <div className="form-group">
                                <label className="form-label">To (Destination Warehouse)</label>
                                <select
                                    ref={toWhRef}
                                    className="form-input"
                                    value={toWarehouse}
                                    onChange={(e) => setToWarehouse(e.target.value)}
                                    onFocus={() => openSelectDropdown(toWhRef)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            quantityRef.current?.focus();
                                            quantityRef.current?.select();
                                        }
                                    }}
                                >
                                    <option value="">-- To Warehouse --</option>
                                    {warehouses
                                        .filter((w) => w.name.trim().toLowerCase() !== fromWarehouse.trim().toLowerCase())
                                        .map((w) => (
                                            <option key={w.id} value={w.name}>
                                                {w.name}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        </div>

                        {/* Transfer Quantity */}
                        <div className="form-group">
                            <label className="form-label">
                                Transfer Quantity <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <input
                                ref={quantityRef}
                                className="form-input"
                                type="number"
                                min="1"
                                max={currentFromStock}
                                placeholder="e.g. 20"
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                                required
                            />
                            {currentFromStock > 0 && (
                                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                                    {[5, 10, 20, 50, currentFromStock]
                                        .filter((val, i, arr) => val <= currentFromStock && arr.indexOf(val) === i)
                                        .map((val) => (
                                            <button
                                                key={val}
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                style={{ padding: '2px 8px', fontSize: 12 }}
                                                onClick={() => setQuantity(String(val))}
                                            >
                                                {val === currentFromStock ? `All (${val})` : val}
                                            </button>
                                        ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="modal-actions" style={{ marginTop: 24 }}>
                        <button
                            ref={continueBtnRef}
                            type="button"
                            className="btn btn-secondary"
                            disabled={submitting || loadingStocks || !selectedProductId || currentFromStock <= 0}
                            onClick={() => void executeTransfer(true)}
                            onKeyDown={(e) => handleButtonArrowNav(e, 'continue')}
                        >
                            Transfer & Continue
                        </button>
                        <button
                            ref={submitBtnRef}
                            type="submit"
                            className="btn btn-primary"
                            disabled={submitting || loadingStocks || !selectedProductId || currentFromStock <= 0}
                            onKeyDown={(e) => handleButtonArrowNav(e, 'submit')}
                        >
                            <HiOutlineCheck /> {submitting ? 'Transferring...' : 'Transfer Stock'}
                        </button>
                        <button
                            ref={cancelBtnRef}
                            type="button"
                            className="btn btn-secondary"
                            onClick={onClose}
                            disabled={submitting}
                            onKeyDown={(e) => handleButtonArrowNav(e, 'cancel')}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
