import { create } from 'zustand';
import api from '../lib/api';

interface Category {
    id: string;
    name: string;
    formula: 'SIZE_ONLY' | 'MULTIPLIER_SIZE' | 'MULTIPLIER_SIZE_MM' | 'SIZE_MM_QUANTITY' | 'DIRECT_INPUT';
    createdAt: string;
    _count?: { products: number };
}

interface CategoryStore {
    categories: Category[];
    loading: boolean;
    error: string | null;
    fetchCategories: () => Promise<void>;
    createCategory: (name: string, formula: Category['formula']) => Promise<void>;
    updateCategory: (id: string, name: string, formula: Category['formula']) => Promise<void>;
    deleteCategory: (id: string) => Promise<void>;
}

export const useCategoryStore = create<CategoryStore>((set) => ({
    categories: [],
    loading: false,
    error: null,

    fetchCategories: async () => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/categories');
            set({ categories: data, loading: false });
        } catch (err: any) {
            set({ error: err.response?.data?.error || err.message, loading: false });
        }
    },

    createCategory: async (name: string, formula: Category['formula']) => {
        try {
            await api.post('/categories', { name, formula });
            const { data } = await api.get('/categories');
            set({ categories: data });
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    updateCategory: async (id: string, name: string, formula: Category['formula']) => {
        try {
            await api.put(`/categories/${id}`, { name, formula });
            const { data } = await api.get('/categories');
            set({ categories: data });
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    deleteCategory: async (id: string) => {
        try {
            await api.delete(`/categories/${id}`);
            const { data } = await api.get('/categories');
            set({ categories: data });
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },
}));
