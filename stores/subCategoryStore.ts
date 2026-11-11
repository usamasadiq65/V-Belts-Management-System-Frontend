import { create } from 'zustand';
import api from '../lib/api';

export interface SubCategory {
    id: string;
    prefix: string;
    brandGroup?: string | null;
    categoryId: string;
    category?: { name: string };
    _count?: { products: number };
    createdAt: string;
    updatedAt: string;
}

interface SubCategoryStore {
    subCategories: SubCategory[];
    loading: boolean;
    error: string | null;
    fetchSubCategories: (categoryId?: string) => Promise<void>;
    createSubCategory: (prefix: string, categoryId: string, brandGroup?: string | null) => Promise<void>;
    updateSubCategory: (id: string, data: { prefix?: string; categoryId?: string; brandGroup?: string | null }) => Promise<void>;
    deleteSubCategory: (id: string) => Promise<void>;
}

export const useSubCategoryStore = create<SubCategoryStore>((set) => ({
    subCategories: [],
    loading: false,
    error: null,

    fetchSubCategories: async (categoryId?: string) => {
        set({ loading: true, error: null });
        try {
            const params: any = {};
            if (categoryId) params.categoryId = categoryId;
            const { data } = await api.get('/sub-categories', { params });
            set({ subCategories: data, loading: false });
        } catch (err: any) {
            set({ error: err.response?.data?.error || err.message, loading: false });
        }
    },

    createSubCategory: async (prefix: string, categoryId: string, brandGroup?: string | null) => {
        try {
            await api.post('/sub-categories', { prefix, categoryId, brandGroup });
            // Refetch
            const { data } = await api.get('/sub-categories');
            set({ subCategories: data });
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    updateSubCategory: async (id: string, updateData: { prefix?: string; categoryId?: string; brandGroup?: string | null }) => {
        try {
            await api.put(`/sub-categories/${id}`, updateData);
            const { data } = await api.get('/sub-categories');
            set({ subCategories: data });
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },

    deleteSubCategory: async (id: string) => {
        try {
            await api.delete(`/sub-categories/${id}`);
            const { data } = await api.get('/sub-categories');
            set({ subCategories: data });
        } catch (err: any) {
            throw new Error(err.response?.data?.error || err.message);
        }
    },
}));
