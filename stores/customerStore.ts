import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export interface Customer {
    id: string;
    customerNumber: number;
    name: string;
    email: string | null;
    phone: string | null;
    cell: string | null;
    openingBalance: string;
    outstandingBalance?: number;
    homeAddress: string | null;
    city: string | null;
    entryDate: string;
    remarks: string | null;
    createdAt: string;
    updatedAt: string;
}

interface CustomerInput {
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

interface CustomerStore {
    customers: Customer[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchCustomers: (params?: { page?: number; limit?: number; search?: string; hasMiscSales?: boolean }) => Promise<void>;
    createCustomer: (data: CustomerInput) => Promise<void>;
    updateCustomer: (id: string, data: CustomerInput) => Promise<void>;
    deleteCustomer: (id: string) => Promise<void>;
}

export const useCustomerStore = create<CustomerStore>((set) => ({
    customers: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchCustomers: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/customers', { params });
            const fetched = data.customers ?? [];
            const sorted = fetched.slice().sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
            set({ customers: sorted, total: data.total, page: data.page, totalPages: data.totalPages, loading: false, error: null });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ loading: false, error: responseData?.error || err.message });
            } else {
                set({ loading: false, error: err instanceof Error ? err.message : 'Failed to fetch customers' });
            }
        }
    },

    createCustomer: async (customerData) => {
        await api.post('/customers', customerData);
    },

    updateCustomer: async (id, customerData) => {
        await api.put(`/customers/${id}`, customerData);
    },

    deleteCustomer: async (id) => {
        await api.delete(`/customers/${id}`);
    },
}));
