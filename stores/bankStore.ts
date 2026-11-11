import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export interface Bank {
    id: string;
    receiverBank: string;
    receiverName: string;
    accountNo?: string | null;
    ibanNo?: string | null;
    createdAt: string;
    updatedAt: string;
}

interface BankInput {
    receiverBank?: string;
    receiverName?: string;
    accountNo?: string | null;
    ibanNo?: string | null;
}

interface BankStore {
    banks: Bank[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchBanks: (params?: { page?: number; limit?: number; search?: string }) => Promise<void>;
    createBank: (data: BankInput) => Promise<void>;
    updateBank: (id: string, data: BankInput) => Promise<void>;
    deleteBank: (id: string) => Promise<void>;
}

export const useBankStore = create<BankStore>((set) => ({
    banks: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchBanks: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/banks', { params });
            set({ banks: data.banks, total: data.total, page: data.page, totalPages: data.totalPages, loading: false, error: null });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ loading: false, error: responseData?.error || err.message });
            } else {
                set({ loading: false, error: err instanceof Error ? err.message : 'Failed to fetch banks' });
            }
        }
    },

    createBank: async (bankData) => {
        await api.post('/banks', bankData);
    },

    updateBank: async (id, bankData) => {
        await api.put(`/banks/${id}`, bankData);
    },

    deleteBank: async (id) => {
        await api.delete(`/banks/${id}`);
    },
}));
