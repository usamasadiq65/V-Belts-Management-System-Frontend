import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export type LedgerEntryType = 'DEBIT' | 'CREDIT';

export interface LedgerEntry {
    id: string;
    entryDate: string;
    vendorId: string;
    vendorName: string;
    description: string;
    entryType: LedgerEntryType;
    debit: string;
    credit: string;
    balance?: number; // computed server-side when filtering by customer
    purchaseId: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface LedgerEntryInput {
    vendorId: string;
    vendorName: string;
    description: string;
    entryType: LedgerEntryType;
    amount: number;
    entryDate?: string;
}

export interface VendorLedgerSummary {
    vendorName: string;
    vendorNumber: number;
    openingBalance: number;
    totalDebits: number;
    totalCredits: number;
    currentBalance: number;
}

export interface OverallPurchaseLedgerClosing {
    totalOpeningBalance: number;
    totalDebits: number;
    totalCredits: number;
    closingBalance: number;
    asOf: string | null;
}

interface LedgerStore {
    entries: LedgerEntry[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    summary: VendorLedgerSummary | null;
    overallClosing: OverallPurchaseLedgerClosing | null;
    fetchEntries: (params?: { page?: number; limit?: number; vendorId?: string; search?: string; from?: string; to?: string }) => Promise<void>;
    fetchSummary: (vendorId: string, params?: { from?: string; to?: string }) => Promise<void>;
    fetchOverallClosing: (to?: string) => Promise<void>;
    clearView: () => void;
    createEntry: (data: LedgerEntryInput) => Promise<void>;
    updateEntry: (id: string, data: Partial<LedgerEntryInput>) => Promise<void>;
    deleteEntry: (id: string) => Promise<void>;
}

export const usePurchaseLedgerStore = create<LedgerStore>((set) => ({
    entries: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,
    summary: null,
    overallClosing: null,

    fetchEntries: async (params) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/purchase-ledger', { params });
            set({ entries: data.entries, total: data.total, page: data.page, totalPages: data.totalPages, error: null });
        } catch (err) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ error: responseData?.error || err.message });
            } else {
                set({ error: err instanceof Error ? err.message : 'Failed to fetch ledger entries' });
            }
        } finally {
            set({ loading: false });
        }
    },

    fetchSummary: async (vendorId, params) => {
        try {
            const { data } = await api.get(`/purchase-ledger/summary/${vendorId}`, {
                params: {
                    from: params?.from || undefined,
                    to: params?.to || undefined,
                },
            });
            set({ summary: data, error: null });
        } catch (err) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ summary: null, error: responseData?.error || err.message });
            } else {
                set({ summary: null, error: err instanceof Error ? err.message : 'Failed to fetch ledger summary' });
            }
        }
    },

    fetchOverallClosing: async (to) => {
        try {
            const { data } = await api.get('/purchase-ledger/closing-balance', {
                params: { to: to || undefined },
            });
            set({ overallClosing: data, error: null });
        } catch (err) {
            if (axios.isAxiosError(err) && err.response?.status === 404) {
                try {
                    const { data } = await api.get('/purchase-ledger/closing_balance', {
                        params: { to: to || undefined },
                    });
                    set({ overallClosing: data, error: null });
                    return;
                } catch (fallbackErr) {
                    if (axios.isAxiosError(fallbackErr)) {
                        const responseData = fallbackErr.response?.data as { error?: string } | undefined;
                        set({ overallClosing: null, error: responseData?.error || fallbackErr.message });
                    } else {
                        set({ overallClosing: null, error: fallbackErr instanceof Error ? fallbackErr.message : 'Failed to fetch overall ledger closing balance' });
                    }
                }
            } else {
                if (axios.isAxiosError(err)) {
                    const responseData = err.response?.data as { error?: string } | undefined;
                    set({ overallClosing: null, error: responseData?.error || err.message });
                    return;
                }
                set({ overallClosing: null, error: err instanceof Error ? err.message : 'Failed to fetch overall ledger closing balance' });
                return;
            }
        }
    },

    clearView: () => {
        set({
            entries: [],
            total: 0,
            page: 1,
            totalPages: 1,
            summary: null,
            overallClosing: null,
            loading: false,
            error: null,
        });
    },

    createEntry: async (data) => {
        await api.post('/purchase-ledger', data);
    },

    updateEntry: async (id, data) => {
        await api.put(`/purchase-ledger/${id}`, data);
    },

    deleteEntry: async (id) => {
        await api.delete(`/purchase-ledger/${id}`);
    },
}));
