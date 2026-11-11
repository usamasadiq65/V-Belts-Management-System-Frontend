import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export interface Vendor {
    id: string;
    vendorNumber: number;
    name: string;
    email: string | null;
    phone: string | null;
    cell: string | null;
    openingBalance: string;
    homeAddress: string | null;
    city: string | null;
    entryDate: string;
    remarks: string | null;
    createdAt: string;
    updatedAt: string;
}

interface VendorInput {
    name?: string;
    email?: string | null;
    phone?: string | null;
    cell?: string | null;
    openingBalance?: number;
    homeAddress?: string | null;
    city?: string | null;
    entryDate?: string;
    remarks?: string | null;
}

interface VendorStore {
    vendors: Vendor[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchVendors: (params?: { page?: number; limit?: number; search?: string }) => Promise<void>;
    createVendor: (data: VendorInput) => Promise<void>;
    updateVendor: (id: string, data: VendorInput) => Promise<void>;
    deleteVendor: (id: string) => Promise<void>;
}

export const useVendorStore = create<VendorStore>((set) => ({
    vendors: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchVendors: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/vendors', { params });
            set({ vendors: data.vendors, total: data.total, page: data.page, totalPages: data.totalPages, loading: false, error: null });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ loading: false, error: responseData?.error || err.message });
            } else {
                set({ loading: false, error: err instanceof Error ? err.message : 'Failed to fetch vendors' });
            }
        }
    },

    createVendor: async (vendorData) => {
        await api.post('/vendors', vendorData);
    },

    updateVendor: async (id, vendorData) => {
        await api.put(`/vendors/${id}`, vendorData);
    },

    deleteVendor: async (id) => {
        await api.delete(`/vendors/${id}`);
    },
}));
