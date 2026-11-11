import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export interface SaleReturnItem {
    id: string;
    quantity: number;
    unitPrice: string;
    subtotal: string;
    productId: string;
    saleReturnId: string;
    product: { name: string };
}

export interface SaleReturn {
    id: string;
    returnNumber: number;
    returnDate: string;
    customerName: string;
    totalAmount: string;
    reason: string | null;
    createdAt: string;
    saleId?: string | null;
    items: SaleReturnItem[];
}

export interface SaleReturnItemInput {
    productId: string;
    quantity: number;
    unitPrice: number;
}

export interface SaleReturnInput {
    customerName: string;
    items: SaleReturnItemInput[];
    returnDate?: string;
    reason?: string;
    saleId?: string;
}

interface SaleReturnStore {
    returns: SaleReturn[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchReturns: (params?: { page?: number; limit?: number; search?: string }) => Promise<void>;
    createReturn: (data: SaleReturnInput) => Promise<void>;
    updateReturn: (id: string, data: SaleReturnInput) => Promise<void>;
    deleteReturn: (id: string) => Promise<void>;
}

export const useSaleReturnStore = create<SaleReturnStore>((set) => ({
    returns: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchReturns: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/sale-returns', { params });
            set({
                returns: data.returns,
                total: data.total,
                page: data.page,
                totalPages: data.totalPages,
                error: null,
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ error: responseData?.error || err.message });
            } else {
                set({ error: err instanceof Error ? err.message : 'Failed to fetch sale returns' });
            }
        } finally {
            set({ loading: false });
        }
    },

    createReturn: async (input) => {
        await api.post('/sale-returns', input);
    },

    updateReturn: async (id, input) => {
        await api.put(`/sale-returns/${id}`, input);
    },

    deleteReturn: async (id) => {
        await api.delete(`/sale-returns/${id}`);
    },
}));
