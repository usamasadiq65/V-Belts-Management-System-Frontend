import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

interface StockMovement {
    id: string;
    movementType: 'IN' | 'OUT' | 'ADJUSTMENT';
    quantity: number;
    referenceType: string;
    warehouse?: string | null;
    movementDate: string;
    createdAt: string;
    product: {
        id: string;
        name: string;
        sizeValue?: number | null;
        category?: { id: string; name: string };
        subCategory?: { id: string; prefix: string } | null;
    };
}

interface StockMovementFilters {
    page?: number;
    limit?: number;
    productId?: string;
    type?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    categoryId?: string;
    subCategoryId?: string;
    sizeValue?: string;
    subCategoryWithSize?: string;
}

interface StockStore {
    movements: StockMovement[];
    total: number;
    page: number;
    totalPages: number;
    totalIn: number;
    totalOut: number;
    loading: boolean;
    error: string | null;
    fetchMovements: (params?: StockMovementFilters) => Promise<void>;
    stockIn: (productId: string, quantity: number, movementDate?: string, warehouse?: string) => Promise<void>;
    stockOut: (productId: string, quantity: number, movementDate?: string, warehouse?: string) => Promise<void>;
    updateMovement: (movementId: string, quantity: number, movementDate?: string, warehouse?: string) => Promise<void>;
}

export const useStockStore = create<StockStore>((set) => ({
    movements: [],
    total: 0,
    page: 1,
    totalPages: 1,
    totalIn: 0,
    totalOut: 0,
    loading: false,
    error: null,

    fetchMovements: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/stock/movements', { params });
            set({
                movements: data.movements,
                total: data.total,
                page: data.page,
                totalPages: data.totalPages,
                totalIn: Number(data.totalIn ?? 0),
                totalOut: Number(data.totalOut ?? 0),
                loading: false,
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ error: responseData?.error || err.message, loading: false });
            } else {
                set({ error: err instanceof Error ? err.message : 'Failed to fetch stock movements', loading: false });
            }
        }
    },

    stockIn: async (productId: string, quantity: number, movementDate?: string, warehouse?: string) => {
        try {
            await api.post('/stock/in', {
                productId,
                quantity,
                ...(movementDate && { movementDate }),
                ...(warehouse && { warehouse }),
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to stock in');
        }
    },

    stockOut: async (productId: string, quantity: number, movementDate?: string, warehouse?: string) => {
        try {
            await api.post('/stock/out', {
                productId,
                quantity,
                ...(movementDate && { movementDate }),
                ...(warehouse && { warehouse }),
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to stock out');
        }
    },

    updateMovement: async (movementId: string, quantity: number, movementDate?: string, warehouse?: string) => {
        try {
            await api.put(`/stock/movements/${movementId}`, {
                quantity,
                ...(movementDate && { movementDate }),
                ...(warehouse && { warehouse }),
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to update stock movement');
        }
    },
}));
