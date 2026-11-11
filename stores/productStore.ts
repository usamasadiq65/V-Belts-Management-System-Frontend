import { create } from 'zustand';
import api from '../lib/api';

export interface Product {
    id: string;
    name: string;
    baseName: string | null;
    sizeValue: number | null;
    price: string;
    currentStock: number;
    lowThreshold: number;
    mediumThreshold: number;
    highThreshold: number;
    isActive: boolean;
    categoryId: string;
    subCategoryId?: string | null;
    category?: {
        name: string;
        formula?: 'SIZE_ONLY' | 'MULTIPLIER_SIZE' | 'MULTIPLIER_SIZE_MM' | 'SIZE_MM_QUANTITY' | 'DIRECT_INPUT';
    };
    subCategory?: { prefix: string; brandGroup?: string | null } | null;
    warehouse?: string | null;
    warehouses?: { warehouse: string; stock: number }[];
    stockStatus?: 'HIGH' | 'MEDIUM' | 'LOW';
    createdAt: string;
    updatedAt: string;
}

interface ProductsResponse {
    products: Product[];
    total: number;
    page: number;
    totalPages: number;
}

export interface ProductDetail extends Product {
    category: { id: string; name: string; description?: string };
}

interface ProductStore {
    products: Product[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchProducts: (params?: { page?: number; limit?: number; categoryId?: string; subCategoryId?: string; search?: string; sizeFrom?: number; sizeTo?: number }) => Promise<void>;
    fetchProductById: (id: string) => Promise<ProductDetail>;
    createSingleProduct: (data: any) => Promise<void>;
    createRangeProducts: (data: any) => Promise<void>;
    createTimingProduct: (data: any) => Promise<void>;
    updateProduct: (id: string, data: any) => Promise<void>;
    deleteProduct: (id: string) => Promise<void>;
}

export const useProductStore = create<ProductStore>((set) => ({
    products: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchProducts: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get<ProductsResponse>('/products', { params });
            set({
                products: data.products,
                total: data.total,
                page: data.page,
                totalPages: data.totalPages,
                loading: false,
            });
        } catch (err: any) {
            set({ error: err.response?.data?.error || err.message, loading: false });
        }
    },

    fetchProductById: async (id: string) => {
        const { data } = await api.get<ProductDetail>(`/products/${id}`);
        return data;
    },

    createSingleProduct: async (productData: any) => {
        try {
            await api.post('/products/single', productData);
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    createRangeProducts: async (productData: any) => {
        try {
            await api.post('/products/range', productData);
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    createTimingProduct: async (productData: any) => {
        try {
            await api.post('/products/timing', productData);
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    updateProduct: async (id: string, data: any) => {
        try {
            await api.put(`/products/${id}`, data);
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    deleteProduct: async (id: string) => {
        try {
            await api.delete(`/products/${id}`);
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },
}));
