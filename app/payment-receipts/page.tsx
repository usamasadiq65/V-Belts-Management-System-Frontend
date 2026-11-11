'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePaymentReceiptStore, PaymentReceipt, PaymentMethod, PaymentReceiptInput } from '@/stores/paymentReceiptStore';
import { Customer } from '@/stores/customerStore';
import api from '@/lib/api';
import axios from 'axios';
import { askPdfTheme, askPrintMode } from '@/lib/pdfTheme';
import {
    HiOutlinePlus,
    HiOutlinePencil,
    HiOutlineTrash,
    HiOutlineBanknotes,
    HiMagnifyingGlass,
    HiOutlineArrowDownTray,
    HiOutlineDocumentArrowDown,
    HiOutlinePrinter,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';
import CustomDropdown from '@/components/ui/CustomDropdown';

/* ─── Portal dropdown: escapes modal stacking context ─── */
function PortalDropdown({ rect, children }: { rect: DOMRect | null; children: React.ReactNode }) {
    if (!rect || typeof document === 'undefined') return null;
    return createPortal(
        <div style={{
            position: 'absolute',
            top: rect.bottom + window.scrollY + 4,
            left: rect.left + window.scrollX,
            width: rect.width,
            zIndex: 99999,
            background: 'var(--color-bg-input)',
            color: 'var(--color-text-primary)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md, 8px)',
            maxHeight: 220,
            overflowY: 'auto',
            boxShadow: 'var(--shadow-md, 0 12px 32px rgba(0,0,0,0.25))',
        }}>
            {children}
        </div>,
        document.body,
    );
}

/* ─── Receipt form (module-level to avoid re-mount on parent re-render) ─── */
interface ReceiptFormProps {
    initial?: Partial<PaymentReceiptInput & { id: string }>;
    onSave: (data: PaymentReceiptInput) => Promise<void>;
    onSaveAndContinue?: (data: PaymentReceiptInput) => Promise<void>;
    onCancel: () => void;
    editMode: boolean;
}

function ReceiptForm({ initial, onSave, onSaveAndContinue, onCancel, editMode }: ReceiptFormProps) {
    const [custSearch, setCustSearch] = useState(initial?.customerName ?? '');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [custResults, setCustResults] = useState<Customer[]>([]);
    const [showCustDd, setShowCustDd] = useState(false);
    const [custDdRect, setCustDdRect] = useState<DOMRect | null>(null);
    const [custHighlight, setCustHighlight] = useState(-1);
    const custRef = useRef<HTMLInputElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const cashDateRef = useRef<HTMLInputElement>(null);
    const discountRef = useRef<HTMLInputElement>(null);
    const bankNameInputRef = useRef<HTMLInputElement>(null);
    const receiverBankDropdownRef = useRef<HTMLButtonElement>(null);
    const transactionDateRef = useRef<HTMLInputElement>(null);
    const chequeNumberRef = useRef<HTMLInputElement>(null);
    const receiverNameInputRef = useRef<HTMLInputElement>(null);
    const receiverNameDropdownRef = useRef<HTMLButtonElement>(null);
    const notesRef = useRef<HTMLTextAreaElement>(null);
    const continueRef = useRef<HTMLButtonElement>(null);
    const submitRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const cashMethodRef = useRef<HTMLInputElement>(null);
    const chequeMethodRef = useRef<HTMLInputElement>(null);
    const onlineMethodRef = useRef<HTMLInputElement>(null);

    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial?.paymentMethod ?? 'CASH');
    const [amount, setAmount] = useState(initial?.amount !== undefined ? String(initial.amount) : '');
    const [discountAmount, setDiscountAmount] = useState(initial?.discountAmount !== undefined ? String(initial.discountAmount) : '');
    const [cashDate, setCashDate] = useState(initial?.receiptDate ? initial.receiptDate.split('T')[0] : new Date().toISOString().split('T')[0]);
    const [bankName, setBankName] = useState(initial?.bankName ?? '');
    const [transactionDate, setTransactionDate] = useState(initial?.transactionDate ?? '');
    const [chequeNumber, setChequeNumber] = useState(initial?.chequeNumber ?? '');
    const [receiverName, setReceiverName] = useState(initial?.receiverName ?? '');
    const [notes, setNotes] = useState(initial?.notes ?? '');
    const [saving, setSaving] = useState(false);
    const [currentBalance, setCurrentBalance] = useState<number | null>(null);
    const [balanceLoading, setBalanceLoading] = useState(false);
    const [bankEntries, setBankEntries] = useState<Array<{ id: string; receiverBank: string; receiverName: string }>>([]);
    const [bankEntriesLoading, setBankEntriesLoading] = useState(false);
    const [bankEntriesLoaded, setBankEntriesLoaded] = useState(false);

    // Pre-fill for edit mode
    useEffect(() => {
        if (editMode && initial?.customerId && initial?.customerName) {
            setSelectedCustomer({ id: initial.customerId, name: initial.customerName } as Customer);
            setCustSearch(initial.customerName);
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const t = setTimeout(() => {
            if (editMode) {
                amountRef.current?.focus();
            } else {
                if (custRef.current) {
                    custRef.current.focus();
                    setCustDdRect(custRef.current.getBoundingClientRect());
                    setShowCustDd(true);
                }
            }
        }, 0);
        return () => clearTimeout(t);
    }, [editMode]);

    // Live customer search via API
    useEffect(() => {
        if (selectedCustomer || !showCustDd) { setCustResults([]); return; }
        const query = custSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: Record<string, string | number> = { limit: 30 };
                if (query) params.search = query;
                const { data } = await api.get('/customers', { params });
                const fetched = data.customers ?? [];
                const sorted = fetched.slice().sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
                setCustResults(sorted);
            } catch {
                setCustResults([]);
            }
        }, delay);
        return () => clearTimeout(t);
    }, [custSearch, selectedCustomer, showCustDd]);

    const openDd = () => {
        if (custRef.current) { setCustDdRect(custRef.current.getBoundingClientRect()); setShowCustDd(true); }
    };

    const handleCustInput = (v: string) => {
        setCustSearch(v); setSelectedCustomer(null); setCustHighlight(-1);
        if (custRef.current) setCustDdRect(custRef.current.getBoundingClientRect());
        setShowCustDd(true);
    };

    const selectCustomer = (c: Customer) => {
        setSelectedCustomer(c); setCustSearch(c.name);
        setCustResults([]); setShowCustDd(false); setCustHighlight(-1);
    };

    useEffect(() => {
        if (!selectedCustomer) {
            setCurrentBalance(null);
            return;
        }

        const fetchBalance = async () => {
            try {
                setBalanceLoading(true);
                const { data } = await api.get(`/ledger/summary/${selectedCustomer.id}`);
                setCurrentBalance(Number(data?.currentBalance ?? 0));
            } catch {
                setCurrentBalance(null);
            } finally {
                setBalanceLoading(false);
            }
        };

        void fetchBalance();
    }, [selectedCustomer]);

    useEffect(() => {
        if (paymentMethod !== 'ONLINE_TRANSFER') return;
        if (bankEntriesLoaded || bankEntriesLoading) return;

        const fetchBanks = async () => {
            try {
                setBankEntriesLoading(true);
                const collected: Array<{ id: string; receiverBank: string; receiverName: string }> = [];
                let currentPage = 1;
                let totalPages = 1;

                do {
                    const { data } = await api.get('/banks', { params: { page: currentPage, limit: 200 } });
                    const pageBanks = (data.banks ?? []) as Array<{ id: string; receiverBank: string; receiverName: string }>;
                    collected.push(...pageBanks);
                    totalPages = Number(data.totalPages ?? 1);
                    currentPage += 1;
                } while (currentPage <= totalPages && currentPage <= 20);

                const unique = Array.from(new Map(collected.map((b) => [b.id, b])).values());
                setBankEntries(unique);
            } catch {
                setBankEntries([]);
            } finally {
                setBankEntriesLoading(false);
                setBankEntriesLoaded(true);
            }
        };

        void fetchBanks();
    }, [paymentMethod, bankEntriesLoaded, bankEntriesLoading]);

    const receiverBankDropdownOptions = useMemo(() => {
        const seen = new Set<string>();
        const values: string[] = [];
        for (const entry of bankEntries) {
            const label = entry.receiverBank?.trim();
            if (!label || seen.has(label)) continue;
            seen.add(label);
            values.push(label);
        }
        const sorted = values.sort((a, b) => a.localeCompare(b));
        const options = sorted.map((value) => ({ value, label: value }));
        const current = bankName.trim();
        if (current && !options.some((opt) => opt.value === current)) {
            options.unshift({ value: current, label: current });
        }
        return options;
    }, [bankEntries, bankName]);

    const receiverNameDropdownOptions = useMemo(() => {
        const seen = new Set<string>();
        const values: string[] = [];
        const selectedBank = bankName.trim().toLowerCase();
        for (const entry of bankEntries) {
            if (selectedBank && entry.receiverBank?.trim().toLowerCase() !== selectedBank) {
                continue;
            }
            const label = entry.receiverName?.trim();
            if (!label || seen.has(label)) continue;
            seen.add(label);
            values.push(label);
        }
        const sorted = values.sort((a, b) => a.localeCompare(b));
        const options = sorted.map((value) => ({ value, label: value }));
        const current = receiverName.trim();
        if (current && !options.some((opt) => opt.value === current)) {
            options.unshift({ value: current, label: current });
        }
        return options;
    }, [bankEntries, receiverName, bankName]);

    const focusCurrentPaymentMethod = () => {
        if (paymentMethod === 'CASH') {
            cashMethodRef.current?.focus();
            return;
        }
        if (paymentMethod === 'CHEQUE') {
            chequeMethodRef.current?.focus();
            return;
        }
        onlineMethodRef.current?.focus();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const payload = buildPayload();
        if (!payload) return;

        setSaving(true);
        try {
            await onSave(payload);
        } finally {
            setSaving(false);
        }
    };

    const buildPayload = (): PaymentReceiptInput | null => {
        if (!selectedCustomer) {
            toast.error('Please select a customer');
            return null;
        }
        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0) {
            toast.error('Enter a valid amount');
            return null;
        }
        const discount = discountAmount.trim() === '' ? 0 : parseFloat(discountAmount);
        if (Number.isNaN(discount) || discount < 0) {
            toast.error('Discount must be 0 or greater');
            return null;
        }
        if (paymentMethod === 'CHEQUE') {
            if (!bankName.trim()) {
                toast.error('Bank name is required for cheque');
                return null;
            }
            if (!transactionDate) {
                toast.error('Cheque date is required');
                return null;
            }
            if (!chequeNumber.trim()) {
                toast.error('Cheque number is required');
                return null;
            }
        }
        if (paymentMethod === 'ONLINE_TRANSFER') {
            if (!receiverName.trim()) {
                toast.error('Receiver name is required');
                return null;
            }
            if (!bankName.trim()) {
                toast.error('Receiver bank is required');
                return null;
            }
            if (!transactionDate) {
                toast.error('Transfer date is required');
                return null;
            }
        }

        return {
            customerId: selectedCustomer.id,
            customerName: selectedCustomer.name,
            paymentMethod,
            amount: amt,
            discountAmount: discount > 0 ? discount : undefined,
            receiptDate: paymentMethod === 'CASH' ? cashDate : undefined,
            bankName: paymentMethod !== 'CASH' ? bankName.trim() : undefined,
            transactionDate: paymentMethod !== 'CASH' ? transactionDate : undefined,
            chequeNumber: paymentMethod === 'CHEQUE' ? chequeNumber.trim() :
                paymentMethod === 'ONLINE_TRANSFER' ? chequeNumber.trim() || undefined : undefined,
            receiverName: paymentMethod === 'ONLINE_TRANSFER' ? receiverName.trim() : undefined,
            notes: notes.trim() || undefined,
        };
    };

    const handleSaveAndContinue = async () => {
        if (!onSaveAndContinue || editMode) return;
        const payload = buildPayload();
        if (!payload) return;

        setSaving(true);
        try {
            await onSaveAndContinue(payload);
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            {/* Customer */}
            <div className="form-group">
                <label className="form-label">Customer</label>
                <div style={{ position: 'relative' }}>
                    <input
                        ref={custRef}
                        type="text"
                        className="form-input"
                        placeholder="Search by name or ID…"
                        value={custSearch}
                        onFocus={openDd}
                        onChange={e => handleCustInput(e.target.value)}
                        onBlur={() => setTimeout(() => { setShowCustDd(false); setCustHighlight(-1); }, 150)}
                        autoComplete="off"
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                setShowCustDd(false);
                                setCustHighlight(-1);
                                return;
                            }

                            if (showCustDd && custResults.length > 0) {
                                if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    setCustHighlight(i => {
                                        const n = Math.min(i + 1, custResults.length - 1);
                                        document.getElementById(`cust-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                        return n;
                                    });
                                    return;
                                }
                                if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    setCustHighlight(i => {
                                        const n = Math.max(i - 1, 0);
                                        document.getElementById(`cust-dd-${n}`)?.scrollIntoView({ block: 'nearest' });
                                        return n;
                                    });
                                    return;
                                }
                            }

                            if (e.key !== 'Enter') return;
                            e.preventDefault();

                            if (showCustDd && custResults.length > 0) {
                                const pickIdx = custHighlight >= 0 ? custHighlight : 0;
                                const picked = custResults[pickIdx];
                                if (picked) {
                                    selectCustomer(picked);
                                    focusCurrentPaymentMethod();
                                    return;
                                }
                            }

                            if (selectedCustomer) {
                                focusCurrentPaymentMethod();
                            }
                        }}
                    />
                    {showCustDd && custResults.length > 0 && (
                        <PortalDropdown rect={custDdRect}>
                            {custResults.map((c, idx) => (
                                <div
                                    key={c.id}
                                    id={`cust-dd-${idx}`}
                                    onMouseDown={() => selectCustomer(c)}
                                    style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--color-border)', fontSize: 13, background: idx === custHighlight ? 'rgba(26,115,232,0.18)' : 'transparent' }}
                                    onMouseEnter={e => { if (idx !== custHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay, rgba(255,255,255,0.04))'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = idx === custHighlight ? 'rgba(26,115,232,0.18)' : 'transparent'; }}
                                >
                                    <span style={{ fontWeight: 600 }}>{c.name}</span>
                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: 11, marginLeft: 8 }}>({c.id})</span>
                                </div>
                            ))}
                        </PortalDropdown>
                    )}
                </div>
            </div>
            <div className="form-group" style={{ marginTop: -8 }}>
                <div className="form-help" style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>
                    Current Balance: {balanceLoading ? 'Loading...' : currentBalance != null ? `Rs. ${currentBalance.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                </div>
            </div>

            {/* Payment method */}
            <div className="form-group">
                <label className="form-label">Payment Method</label>
                <div style={{ display: 'flex', gap: '20px', marginTop: 4 }}>
                    {(['CASH', 'CHEQUE', 'ONLINE_TRANSFER'] as PaymentMethod[]).map(m => (
                        <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 14 }}>
                            <input
                                ref={m === 'CASH' ? cashMethodRef : m === 'CHEQUE' ? chequeMethodRef : onlineMethodRef}
                                type="radio"
                                name="paymentMethod"
                                value={m}
                                checked={paymentMethod === m}
                                onChange={() => setPaymentMethod(m)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    setPaymentMethod(m);
                                    amountRef.current?.focus();
                                }}
                            />
                            {m === 'CASH' ? 'Cash' : m === 'CHEQUE' ? 'Cheque' : 'Online Transfer'}
                        </label>
                    ))}
                </div>
            </div>

            {/* Amount */}
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label">Amount (Rs.)</label>
                    <input
                        ref={amountRef}
                        type="number"
                        min={0}
                        step={0.01}
                        className="form-input"
                        placeholder="0.00"
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            discountRef.current?.focus();
                        }}
                        required
                    />
                </div>
                <div className="form-group">
                    <label className="form-label">Discount (Rs.) (optional)</label>
                    <input
                        ref={discountRef}
                        type="number"
                        min={0}
                        step={0.01}
                        className="form-input"
                        placeholder="0.00"
                        value={discountAmount}
                        onChange={e => setDiscountAmount(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            if (paymentMethod === 'CASH') {
                                cashDateRef.current?.focus();
                            } else if (paymentMethod === 'ONLINE_TRANSFER' && (receiverBankDropdownOptions.length > 0 || bankEntriesLoading)) {
                                receiverBankDropdownRef.current?.focus();
                            } else {
                                bankNameInputRef.current?.focus();
                            }
                        }}
                    />
                </div>
            </div>

            {/* Bank name + date (Cheque & Online Transfer) */}
            {paymentMethod === 'CASH' && (
                <div className="form-group">
                    <label className="form-label">Payment Date</label>
                    <input
                        ref={cashDateRef}
                        type="date"
                        className="form-input"
                        value={cashDate}
                        onChange={e => setCashDate(e.target.value)}
                        onFocus={(e) => {
                            try {
                                e.currentTarget.showPicker();
                            } catch {}
                        }}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            notesRef.current?.focus();
                        }}
                    />
                </div>
            )}
            {paymentMethod !== 'CASH' && (
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">
                            {paymentMethod === 'CHEQUE' ? 'Customer\'s Bank' : 'Receiver\'s Bank'}
                        </label>
                        {paymentMethod === 'ONLINE_TRANSFER' && (receiverBankDropdownOptions.length > 0 || bankEntriesLoading) ? (
                            <CustomDropdown
                                options={receiverBankDropdownOptions}
                                value={bankName}
                                onChange={(value) => {
                                    setBankName(value);
                                    transactionDateRef.current?.focus();
                                }}
                                placeholder={bankEntriesLoading ? 'Loading banks...' : 'Select receiver bank'}
                                searchable
                                searchPlaceholder="Search banks..."
                                buttonRef={receiverBankDropdownRef}
                            />
                        ) : (
                            <input
                                ref={bankNameInputRef}
                                type="text"
                                className="form-input"
                                placeholder={paymentMethod === 'CHEQUE' ? 'e.g. HBL, UBL…' : 'Receiver\'s bank name…'}
                                value={bankName}
                                onChange={e => setBankName(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    transactionDateRef.current?.focus();
                                }}
                            />
                        )}
                    </div>
                    <div className="form-group">
                        <label className="form-label">{paymentMethod === 'CHEQUE' ? 'Cheque Date' : 'Transfer Date'}</label>
                        <input
                            ref={transactionDateRef}
                            type="date"
                            className="form-input"
                            value={transactionDate}
                            onChange={e => setTransactionDate(e.target.value)}
                            onFocus={(e) => {
                                try {
                                    e.currentTarget.showPicker();
                                } catch {}
                            }}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                if (paymentMethod === 'CHEQUE') {
                                    chequeNumberRef.current?.focus();
                                } else if (receiverNameDropdownOptions.length > 0 || bankEntriesLoading) {
                                    receiverNameDropdownRef.current?.focus();
                                } else {
                                    receiverNameInputRef.current?.focus();
                                }
                            }}
                        />
                    </div>
                </div>
            )}

            {/* Cheque: cheque number */}
            {paymentMethod === 'CHEQUE' && (
                <div className="form-group">
                    <label className="form-label">Cheque Number</label>
                    <input
                        ref={chequeNumberRef}
                        type="text"
                        className="form-input"
                        placeholder="Cheque #"
                        value={chequeNumber}
                        onChange={e => setChequeNumber(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            notesRef.current?.focus();
                        }}
                    />
                </div>
            )}

            {/* Online Transfer: receiver name + transaction reference */}
            {paymentMethod === 'ONLINE_TRANSFER' && (
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Receiver Name</label>
                        {receiverNameDropdownOptions.length > 0 || bankEntriesLoading ? (
                            <CustomDropdown
                                options={receiverNameDropdownOptions}
                                value={receiverName}
                                onChange={(value) => {
                                    setReceiverName(value);
                                    chequeNumberRef.current?.focus();
                                }}
                                placeholder={bankEntriesLoading ? 'Loading receivers...' : 'Select receiver name'}
                                searchable
                                searchPlaceholder="Search receivers..."
                                buttonRef={receiverNameDropdownRef}
                            />
                        ) : (
                            <input
                                ref={receiverNameInputRef}
                                type="text"
                                className="form-input"
                                placeholder="Receiver / beneficiary name…"
                                value={receiverName}
                                onChange={e => setReceiverName(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    chequeNumberRef.current?.focus();
                                }}
                            />
                        )}
                    </div>
                    <div className="form-group">
                        <label className="form-label">Transaction Reference (optional)</label>
                        <input
                            ref={chequeNumberRef}
                            type="text"
                            className="form-input"
                            placeholder="TXN ID / Ref #"
                            value={chequeNumber}
                            onChange={e => setChequeNumber(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                notesRef.current?.focus();
                            }}
                        />
                    </div>
                </div>
            )}

            {/* Notes */}
            <div className="form-group">
                <label className="form-label">Notes (optional)</label>
                <textarea
                    ref={notesRef}
                    className="form-input"
                    rows={2}
                    placeholder="Any additional notes…"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={{ resize: 'none' }}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter' || e.shiftKey) return;
                        e.preventDefault();
                        (continueRef.current ?? submitRef.current)?.focus();
                    }}
                />
            </div>

            <div className="modal-actions">
                <button
                    ref={cancelRef}
                    type="button"
                    className="btn btn-secondary"
                    onClick={onCancel}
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
                {!editMode && onSaveAndContinue && (
                    <button
                        ref={continueRef}
                        type="button"
                        className="btn btn-success"
                        disabled={saving}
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
                        {saving ? 'Saving…' : 'Add & Continue'}
                    </button>
                )}
                <button
                    ref={submitRef}
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving}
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
                    {saving ? 'Saving…' : editMode ? 'Update Receipt' : 'Save Receipt'}
                </button>
            </div>
        </form>
    );
}

/* ─── Helpers ─── */

function methodLabel(m: PaymentMethod) {
    return m === 'CASH' ? 'Cash' : m === 'CHEQUE' ? 'Cheque' : 'Online Transfer';
}

function methodBadge(m: PaymentMethod) {
    const base: React.CSSProperties = { padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', display: 'inline-block' };
    const styles: Record<PaymentMethod, React.CSSProperties> = {
        CASH: { ...base, background: 'rgba(34,197,94,0.15)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.3)' },
        CHEQUE: { ...base, background: 'rgba(234,179,8,0.15)', color: '#facc15', border: '1px solid rgba(234,179,8,0.3)' },
        ONLINE_TRANSFER: { ...base, background: 'rgba(96,165,250,0.15)', color: '#60a5fa', border: '1px solid rgba(96,165,250,0.3)' },
    };
    return <span style={styles[m]}>{methodLabel(m)}</span>;
}

function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtMoney(v: number | string) {
    const n = typeof v === 'string' ? parseFloat(v) : v;
    return n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function extractErrorMessage(error: unknown, fallback: string) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        return data?.error ?? error.message ?? fallback;
    }
    if (error instanceof Error) return error.message;
    return fallback;
}

/* ─── Main Page ─── */

export default function PaymentReceiptsPage() {
    const { receipts, loading, total, page, totalPages, error, fetchReceipts, clearView, createReceipt, updateReceipt, deleteReceipt } = usePaymentReceiptStore();

    const [showModal, setShowModal] = useState(false);
    const [editReceipt, setEditReceipt] = useState<PaymentReceipt | null>(null);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(() => {
        if (typeof window === 'undefined') return 20;
        const stored = window.localStorage.getItem('paymentReceipts.pageSize');
        const parsed = Number(stored);
        return [20, 50, 100].includes(parsed) ? parsed : 20;
    });
    const [formKey, setFormKey] = useState(0);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);
    const [printLoading, setPrintLoading] = useState(false);
    const [rowPdfLoadingId, setRowPdfLoadingId] = useState<string | null>(null);
    const [rowPrintLoadingId, setRowPrintLoadingId] = useState<string | null>(null);

    const [filteredTotals, setFilteredTotals] = useState<{ totalReceipts: number; totalAmount: number; totalDiscount: number; totalPostedToLedger: number } | null>(null);
    const [customerBalance, setCustomerBalance] = useState<{ currentBalance: number } | null>(null);
    const [balanceLoading, setBalanceLoading] = useState(false);

    // Customer filter in toolbar
    const [custFilterSearch, setCustFilterSearch] = useState('');
    const [selectedCustFilter, setSelectedCustFilter] = useState<Customer | null>(null);
    const [custFilterResults, setCustFilterResults] = useState<Customer[]>([]);
    const [showCustFilterDd, setShowCustFilterDd] = useState(false);
    const [custFilterRect, setCustFilterRect] = useState<DOMRect | null>(null);
    const [custFilterHighlight, setCustFilterHighlight] = useState(-1);
    const custFilterRef = useRef<HTMLInputElement>(null);
    const dateFromRef = useRef<HTMLInputElement>(null);
    const dateToRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (error) toast.error(error);
    }, [error]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search);
        }, 600);

        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        window.localStorage.setItem('paymentReceipts.pageSize', String(pageSize));
    }, [pageSize]);

    // Live search for customer filter
    useEffect(() => {
        if (selectedCustFilter || !showCustFilterDd) { setCustFilterResults([]); return; }
        const query = custFilterSearch.trim();
        const delay = query ? 600 : 0;
        const t = setTimeout(async () => {
            try {
                const params: Record<string, string | number> = { limit: 30 };
                if (query) params.search = query;
                const { data } = await api.get('/customers', { params });
                setCustFilterResults(data.customers ?? []);
            } catch {
                setCustFilterResults([]);
            }
        }, delay);
        return () => clearTimeout(t);
    }, [custFilterSearch, selectedCustFilter, showCustFilterDd]);

    const openCustFilterDd = () => {
        if (custFilterRef.current) { setCustFilterRect(custFilterRef.current.getBoundingClientRect()); setShowCustFilterDd(true); }
    };

    const selectCustFilter = (c: Customer) => {
        setSelectedCustFilter(c);
        setCustFilterSearch(c.name);
        setCustFilterResults([]);
        setShowCustFilterDd(false);
        setCustFilterHighlight(-1);
        setCurrentPage(1);
    };

    const clearCustFilter = () => {
        setSelectedCustFilter(null);
        setCustFilterSearch('');
        setCustFilterResults([]);
        setCurrentPage(1);
        setFilteredTotals(null);
        setCustomerBalance(null);
        void clearView();
    };

    const fetchTotals = useCallback(async () => {
        if (!selectedCustFilter) {
            setFilteredTotals(null);
            return;
        }
        try {
            const { data } = await api.get('/payment-receipts/summary', {
                params: {
                    customerId: selectedCustFilter.id,
                    from: dateFrom || undefined,
                    to: dateTo || undefined,
                },
            });
            setFilteredTotals(data);
        } catch {
            setFilteredTotals(null);
        }
    }, [selectedCustFilter, dateFrom, dateTo]);

    const fetchBalance = useCallback(async () => {
        if (!selectedCustFilter) {
            setCustomerBalance(null);
            return;
        }
        try {
            setBalanceLoading(true);
            const { data } = await api.get(`/ledger/summary/${selectedCustFilter.id}`, {
                params: {
                    from: dateFrom || undefined,
                    to: dateTo || undefined,
                },
            });
            setCustomerBalance(data);
        } catch {
            setCustomerBalance(null);
        } finally {
            setBalanceLoading(false);
        }
    }, [selectedCustFilter, dateFrom, dateTo]);

    useEffect(() => {
        if (!selectedCustFilter) {
            void clearView();
            return;
        }
        fetchReceipts({
            page: currentPage,
            limit: pageSize,
            customerId: selectedCustFilter.id,
            search: debouncedSearch.trim() || undefined,
            from: dateFrom || undefined,
            to: dateTo || undefined,
        });
    }, [fetchReceipts, clearView, currentPage, pageSize, selectedCustFilter, debouncedSearch, dateFrom, dateTo]);

    useEffect(() => {
        void fetchTotals();
    }, [fetchTotals, receipts.length]);

    useEffect(() => {
        void fetchBalance();
    }, [fetchBalance, receipts.length]);

    const sortedReceipts = useMemo(() => {
        return [...receipts].sort((a, b) => {
            if (a.receiptNumber !== b.receiptNumber) {
                return a.receiptNumber - b.receiptNumber;
            }

            const dateCompare = new Date(a.receiptDate).getTime() - new Date(b.receiptDate).getTime();
            if (dateCompare !== 0) return dateCompare;

            return a.customerName.localeCompare(b.customerName, undefined, { sensitivity: 'base' });
        });
    }, [receipts]);

    const openAdd = () => { setEditReceipt(null); setFormKey(k => k + 1); setShowModal(true); };
    const openEdit = (r: PaymentReceipt) => { setEditReceipt(r); setFormKey(k => k + 1); setShowModal(true); };
    const closeModal = () => { setShowModal(false); setEditReceipt(null); };

    const handleSave = async (data: PaymentReceiptInput) => {
        if (editReceipt) {
            await updateReceipt(editReceipt.id, data);
            toast.success('Receipt updated!');
        } else {
            await createReceipt(data);
            toast.success('Receipt saved!');
        }
        closeModal();
        if (selectedCustFilter) {
            fetchReceipts({ page: currentPage, limit: pageSize, search: search.trim() || undefined, customerId: selectedCustFilter.id, from: dateFrom || undefined, to: dateTo || undefined });
        } else {
            void clearView();
        }
        void fetchTotals();
        void fetchBalance();
    };

    const handleSaveAndContinue = async (data: PaymentReceiptInput) => {
        await createReceipt(data);
        toast.success('Receipt saved!');
        if (selectedCustFilter) {
            fetchReceipts({ page: currentPage, limit: pageSize, search: search.trim() || undefined, customerId: selectedCustFilter.id, from: dateFrom || undefined, to: dateTo || undefined });
        } else {
            void clearView();
        }
        void fetchTotals();
        void fetchBalance();
        setFormKey((k) => k + 1);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this receipt? This cannot be undone.')) return;
        try {
            await deleteReceipt(id);
            toast.success('Receipt deleted');
            if (selectedCustFilter) {
                fetchReceipts({ page: currentPage, limit: pageSize, search: search.trim() || undefined, customerId: selectedCustFilter.id, from: dateFrom || undefined, to: dateTo || undefined });
            } else {
                void clearView();
            }
            void fetchTotals();
            void fetchBalance();
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Error deleting receipt'));
        }
    };

    const handleCustomerPdfDownload = async () => {
        if (!selectedCustFilter) {
            toast.error('Select a customer first for customer-wise PDF');
            return;
        }
        if (dateFrom && dateTo && dateFrom > dateTo) {
            toast.error('From date cannot be after To date');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPdfLoading(true);
        try {
            const { data } = await api.get(`/payment-receipts/pdf/customer/${selectedCustFilter.id}`, {
                params: {
                    ...(dateFrom ? { from: dateFrom } : {}),
                    ...(dateTo ? { to: dateTo } : {}),
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const a = document.createElement('a');
            a.href = url;
            const safe = selectedCustFilter.name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            const rangePart =
                dateFrom && dateTo ? `${dateFrom}-to-${dateTo}` :
                    dateFrom ? `from-${dateFrom}` :
                        dateTo ? `up-to-${dateTo}` :
                            'all-dates';
            a.download = `payment-receipts-${safe}-${rangePart}.pdf`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to generate customer receipts PDF'));
        } finally {
            setPdfLoading(false);
        }
    };

    const handleCustomerPrintOpen = async () => {
        if (!selectedCustFilter) {
            toast.error('Select a customer first for customer-wise PDF');
            return;
        }
        if (dateFrom && dateTo && dateFrom > dateTo) {
            toast.error('From date cannot be after To date');
            return;
        }

        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setPrintLoading(true);
        try {
            const { data } = await api.get(`/payment-receipts/pdf/customer/${selectedCustFilter.id}`, {
                params: {
                    ...(dateFrom ? { from: dateFrom } : {}),
                    ...(dateTo ? { to: dateTo } : {}),
                    theme,
                    printMode,
                },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to open customer receipts PDF'));
        } finally {
            setPrintLoading(false);
        }
    };

    const handleEntryPdfDownload = async (receipt: PaymentReceipt) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setRowPdfLoadingId(receipt.id);
        try {
            const { data } = await api.get(`/payment-receipts/pdf/entry/${receipt.id}`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            const a = document.createElement('a');
            const safe = receipt.customerName.replace(/[^a-z0-9]/gi, '-').toLowerCase();
            a.href = url;
            a.download = `payment-receipt-${safe}-#${receipt.receiptNumber}.pdf`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to generate receipt PDF'));
        } finally {
            setRowPdfLoadingId(null);
        }
    };

    const handleEntryPrintOpen = async (receipt: PaymentReceipt) => {
        const theme = await askPdfTheme();
        if (!theme) return;
        const printMode = await askPrintMode();
        if (!printMode) return;

        setRowPrintLoadingId(receipt.id);
        try {
            const { data } = await api.get(`/payment-receipts/pdf/entry/${receipt.id}`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
            window.open(`${url}#view=Fit`, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err: unknown) {
            toast.error(extractErrorMessage(err, 'Failed to open receipt PDF'));
        } finally {
            setRowPrintLoadingId(null);
        }
    };

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Payment Receipts" subtitle="Track customer payments by cash, cheque, or online transfer" />

            <div className="page-content">
                {filteredTotals && selectedCustFilter && (
                    <div className="stat-grid" style={{ marginBottom: 14 }}>
                        <div className="stat-card">
                            <div className="stat-title">Total Receipts ({selectedCustFilter.name})</div>
                            <div className="stat-value">{filteredTotals.totalReceipts.toLocaleString('en-PK')}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Amount ({selectedCustFilter.name})</div>
                            <div className="stat-value">Rs. {fmtMoney(filteredTotals.totalAmount)}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Discount ({selectedCustFilter.name})</div>
                            <div className="stat-value">Rs. {fmtMoney(filteredTotals.totalDiscount)}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Total Posted To Ledger ({selectedCustFilter.name})</div>
                            <div className="stat-value">Rs. {fmtMoney(filteredTotals.totalPostedToLedger)}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Current Balance ({selectedCustFilter.name})</div>
                            <div className="stat-value">
                                {balanceLoading ? 'Loading...' : customerBalance ? `Rs. ${fmtMoney(customerBalance.currentBalance)}` : '-'}
                            </div>
                        </div>
                    </div>
                )}

                {/* Toolbar */}
                <div className="toolbar">
                    <div className="toolbar-left" style={{ gap: '8px', flexWrap: 'wrap' }}>
                        {/* Customer filter dropdown */}
                        <div style={{ position: 'relative', minWidth: 220 }}>
                            <input
                                ref={custFilterRef}
                                className="form-input"
                                type="text"
                                placeholder="Filter by customer…"
                                value={custFilterSearch}
                                onChange={e => { setCustFilterSearch(e.target.value); setSelectedCustFilter(null); setCustFilterHighlight(-1); openCustFilterDd(); }}
                                onFocus={openCustFilterDd}
                                onBlur={() => setTimeout(() => { setShowCustFilterDd(false); setCustFilterHighlight(-1); }, 150)}
                                autoComplete="off"
                                style={{ paddingRight: selectedCustFilter ? 28 : undefined }}
                                onKeyDown={e => {
                                    if (!showCustFilterDd || custFilterResults.length === 0) return;
                                    if (e.key === 'ArrowDown') { e.preventDefault(); setCustFilterHighlight(i => { const n = Math.min(i + 1, custFilterResults.length - 1); document.getElementById(`cfilter-dd-${n}`)?.scrollIntoView({ block: 'nearest' }); return n; }); }
                                    else if (e.key === 'ArrowUp') { e.preventDefault(); setCustFilterHighlight(i => { const n = Math.max(i - 1, 0); document.getElementById(`cfilter-dd-${n}`)?.scrollIntoView({ block: 'nearest' }); return n; }); }
                                    else if (e.key === 'Enter' && custFilterHighlight >= 0) { e.preventDefault(); selectCustFilter(custFilterResults[custFilterHighlight]); }
                                    else if (e.key === 'Escape') { setShowCustFilterDd(false); setCustFilterHighlight(-1); }
                                }}
                            />
                            {selectedCustFilter && (
                                <button
                                    type="button"
                                    onClick={clearCustFilter}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', fontSize: 16, lineHeight: 1 }}
                                    title="Clear customer filter"
                                >&#10005;</button>
                            )}
                            {showCustFilterDd && custFilterResults.length > 0 && (
                                <PortalDropdown rect={custFilterRect}>
                                    {custFilterResults.map((c, idx) => (
                                        <div
                                            key={c.id}
                                            id={`cfilter-dd-${idx}`}
                                            onMouseDown={() => selectCustFilter(c)}
                                            style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--color-border)', fontSize: 13, background: idx === custFilterHighlight ? 'rgba(26,115,232,0.18)' : 'transparent' }}
                                            onMouseEnter={e => { if (idx !== custFilterHighlight) e.currentTarget.style.background = 'var(--color-hover-overlay, rgba(255,255,255,0.04))'; }}
                                            onMouseLeave={e => { e.currentTarget.style.background = idx === custFilterHighlight ? 'rgba(26,115,232,0.18)' : 'transparent'; }}
                                        >
                                            <span style={{ fontWeight: 600 }}>{c.name}</span>
                                        </div>
                                    ))}
                                </PortalDropdown>
                            )}
                        </div>
                        {/* Text search */}
                        <div className="search-input">
                            <span className="search-input-icon"><HiMagnifyingGlass /></span>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Search by cheque #, bank, notes…"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                        </div>

                        <input
                            ref={dateFromRef}
                            type="date"
                            className="form-input"
                            style={{ width: 155 }}
                            value={dateFrom}
                            onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
                            onFocus={(e) => {
                                try {
                                    e.currentTarget.showPicker();
                                } catch {}
                            }}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                dateToRef.current?.focus();
                            }}
                            title="From date"
                        />
                        <input
                            ref={dateToRef}
                            type="date"
                            className="form-input"
                            style={{ width: 155 }}
                            value={dateTo}
                            onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
                            onFocus={(e) => {
                                try {
                                    e.currentTarget.showPicker();
                                } catch {}
                            }}
                            title="To date"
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
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            className="btn btn-secondary"
                            onClick={handleCustomerPrintOpen}
                            disabled={!selectedCustFilter || printLoading}
                            title="Customer-wise PDF (open in browser)"
                        >
                            <HiOutlinePrinter /> {printLoading ? 'Opening…' : 'Customer Print'}
                        </button>
                        {/* <button
                            className="btn btn-secondary"
                            onClick={handleAllCustomersPdfDownload}
                            disabled={allPdfLoading}
                            title="All customers PDF (date range optional)"
                        >
                            <HiOutlineArrowDownTray /> {allPdfLoading ? 'Generating…' : 'All Customers PDF'}
                        </button> */}
                        <button
                            className="btn btn-secondary"
                            onClick={handleCustomerPdfDownload}
                            disabled={!selectedCustFilter || pdfLoading}
                            title="Customer-wise PDF (date range optional)"
                        >
                            <HiOutlineArrowDownTray /> {pdfLoading ? 'Generating…' : 'Customer PDF'}
                        </button>
                        <button className="btn btn-primary" onClick={openAdd}>
                            <HiOutlinePlus /> Add Receipt
                        </button>
                    </div>
                </div>

                {/* Table card */}
                <div className="card animate-in">
                    <div className="table-container">
                        {!selectedCustFilter ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineBanknotes /></div>
                                <h3>Select a customer</h3>
                                <p>Choose a customer from the filter to view receipt data.</p>
                            </div>
                        ) : receipts.length === 0 && !loading ? (
                            <div className="empty-state">
                                <div className="empty-state-icon"><HiOutlineBanknotes /></div>
                                <h3>No receipts found</h3>
                                <p>No receipts found for the selected customer.</p>
                            </div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Receipt #</th>
                                        <th>Customer</th>
                                        <th>Method</th>
                                        <th style={{ textAlign: 'right' }}>Amount (Rs.)</th>
                                        <th style={{ textAlign: 'right' }}>Discount (Rs.)</th>
                                        <th style={{ textAlign: 'right' }}>Ledger Total (Rs.)</th>
                                        <th>Bank / Cheque Info</th>
                                        <th>Notes</th>
                                        <th className="col-actions">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sortedReceipts.map(r => (
                                        <tr key={r.id}>
                                            <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.receiptDate)}</td>
                                            <td style={{ fontWeight: 600, color: 'var(--color-primary)', whiteSpace: 'nowrap' }}>#{r.receiptNumber}</td>
                                            <td>
                                                <div style={{ fontWeight: 600 }}>{r.customerName}</div>
                                            </td>
                                            <td>{methodBadge(r.paymentMethod)}</td>
                                            <td style={{ textAlign: 'right', fontWeight: 600, fontFamily: 'monospace' }}>
                                                {parseFloat(r.amount).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td style={{ textAlign: 'right', fontWeight: 600, fontFamily: 'monospace' }}>
                                                {parseFloat(r.discountAmount).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                                                {(parseFloat(r.amount) + parseFloat(r.discountAmount)).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                            <td style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                                {r.paymentMethod === 'CHEQUE' && (
                                                    <>
                                                        {r.bankName && <div>Bank: {r.bankName}</div>}
                                                        {r.chequeNumber && <div>Cheque #: {r.chequeNumber}</div>}
                                                        {r.transactionDate && <div>Date: {r.transactionDate}</div>}
                                                    </>
                                                )}
                                                {r.paymentMethod === 'ONLINE_TRANSFER' && (
                                                    <>
                                                        {r.receiverName && <div>To: {r.receiverName}</div>}
                                                        {r.bankName && <div>Bank: {r.bankName}</div>}
                                                        {r.transactionDate && <div>Date: {r.transactionDate}</div>}
                                                        {r.chequeNumber && <div>Ref: {r.chequeNumber}</div>}
                                                    </>
                                                )}
                                                {r.paymentMethod === 'CASH' && '—'}
                                            </td>
                                            <td style={{ fontSize: 12, color: 'var(--color-text-secondary)', maxWidth: 160 }}>
                                                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {r.notes ?? '—'}
                                                </div>
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => void handleEntryPdfDownload(r)}
                                                        title="Download PDF"
                                                        disabled={rowPdfLoadingId === r.id}
                                                    >
                                                        <HiOutlineDocumentArrowDown />
                                                        <span className="btn-text-responsive">
                                                            {rowPdfLoadingId === r.id ? '...' : 'PDF'}
                                                        </span>
                                                    </button>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => void handleEntryPrintOpen(r)}
                                                        title="Open PDF in browser"
                                                        disabled={rowPrintLoadingId === r.id}
                                                    >
                                                        <HiOutlinePrinter />
                                                        <span className="btn-text-responsive">
                                                            {rowPrintLoadingId === r.id ? 'Opening...' : 'Print'}
                                                        </span>
                                                    </button>
                                                    <button className="btn btn-secondary btn-sm" onClick={() => openEdit(r)} title="Edit">
                                                        <HiOutlinePencil />
                                                    </button>
                                                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r.id)} title="Delete">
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
                    {selectedCustFilter && (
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
                                onClick={() => setCurrentPage(p => p - 1)}
                            >
                                Previous
                            </button>
                            <span className="pagination-info">
                                Page {page} of {totalPages} ({total} receipts)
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
            </div>

            {/* Modal */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal animate-in" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 className="modal-title">{editReceipt ? 'Edit Receipt' : 'New Payment Receipt'}</h2>
                            <button className="modal-close" onClick={closeModal}>✕</button>
                        </div>
                        <ReceiptForm
                            key={formKey}
                            initial={editReceipt ? {
                                id: editReceipt.id,
                                customerId: editReceipt.customerId,
                                customerName: editReceipt.customerName,
                                paymentMethod: editReceipt.paymentMethod,
                                amount: parseFloat(editReceipt.amount),
                                discountAmount: parseFloat(editReceipt.discountAmount),
                                bankName: editReceipt.bankName ?? undefined,
                                transactionDate: editReceipt.transactionDate ?? undefined,
                                chequeNumber: editReceipt.chequeNumber ?? undefined,
                                receiverName: editReceipt.receiverName ?? undefined,
                                notes: editReceipt.notes ?? undefined,
                            } : undefined}
                            onSave={handleSave}
                            onSaveAndContinue={!editReceipt ? handleSaveAndContinue : undefined}
                            onCancel={closeModal}
                            editMode={!!editReceipt}
                        />
                    </div>
                </div>
            )}
        </>
    );
}
