import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export interface Warehouse {
    id: string;
    name: string;
    createdAt: string;
    updatedAt?: string;
}

export interface WarehouseProduct {
    id: string;
    name: string;
    baseName: string;
    sizeValue: number | null;
    price: number;
    warehouseStock: number;
    totalStock: number;
    categoryName: string;
    subCategoryPrefix: string;
    brandGroup: string | null;
}

export interface WarehouseStockDetail {
    warehouse: Warehouse;
    totalWarehouseStock: number;
    totalWarehouseProducts: number;
    products: WarehouseProduct[];
    page: number;
    total: number;
    totalPages: number;
}

export interface TransferInput {
    productId: string;
    fromWarehouse: string;
    toWarehouse: string;
    quantity: number;
}

interface WarehouseInput {
    name?: string;
}

interface WarehouseStore {
    warehouses: Warehouse[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchWarehouses: (params?: { page?: number; limit?: number; search?: string }) => Promise<void>;
    fetchWarehouseStock: (id: string, params?: { page?: number; limit?: number; search?: string }) => Promise<WarehouseStockDetail>;
    transferStock: (data: TransferInput) => Promise<{ success: boolean; message: string }>;
    createWarehouse: (data: WarehouseInput) => Promise<void>;
    updateWarehouse: (id: string, data: WarehouseInput) => Promise<void>;
    deleteWarehouse: (id: string) => Promise<void>;
}

export const useWarehouseStore = create<WarehouseStore>((set) => ({
    warehouses: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchWarehouses: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/warehouses', { params });
            set({ warehouses: data.warehouses, total: data.total, page: data.page, totalPages: data.totalPages, loading: false, error: null });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ loading: false, error: responseData?.error || err.message });
            } else {
                set({ loading: false, error: err instanceof Error ? err.message : 'Failed to fetch warehouses' });
            }
        }
    },

    fetchWarehouseStock: async (id, params = {}) => {
        const { data } = await api.get(`/warehouses/${encodeURIComponent(id)}/stock`, { params });
        return data;
    },

    transferStock: async (transferData) => {
        const { data } = await api.post('/warehouses/transfer', transferData);
        return data;
    },

    createWarehouse: async (warehouseData) => {
        await api.post('/warehouses', warehouseData);
    },

    updateWarehouse: async (id, warehouseData) => {
        await api.put(`/warehouses/${id}`, warehouseData);
    },

    deleteWarehouse: async (id) => {
        await api.delete(`/warehouses/${id}`);
    },
}));
