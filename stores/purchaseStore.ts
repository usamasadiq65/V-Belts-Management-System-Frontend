import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

interface PurchaseItem {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: string;
    subtotal: string;
    pricingMode?: string;
    priceInput?: string;
    product: { name: string };
}

interface Purchase {
    id: string;
    invoiceNumber: number;
    purchaseDate: string;
    vendorName: string;
    warehouse: string;
    totalAmount: string;
    createdAt: string;
    items: PurchaseItem[];
}

interface PurchaseStore {
    purchases: Purchase[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchPurchases: (params?: { page?: number; limit?: number; from?: string; to?: string; vendorId?: string; warehouse?: string }) => Promise<void>;
    clearView: () => void;
    createPurchase: (
        vendorName: string,
        warehouse: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number }[],
        purchaseDate?: string,
        invoiceNumber?: number,
        remarks?: string,
        modeOfPurchase?: string,
        bookingNo?: number,
        bookingCompany?: string,
    ) => Promise<Purchase>;
    updatePurchase: (
        purchaseId: string,
        vendorName: string,
        warehouse: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number }[],
        purchaseDate?: string,
        remarks?: string,
        modeOfPurchase?: string,
        bookingNo?: number,
        bookingCompany?: string,
    ) => Promise<Purchase>;
    deletePurchase: (purchaseId: string) => Promise<void>;
    updatePurchaseRemarks: (
        purchaseId: string,
        remarks?: string,
        modeOfPurchase?: string,
        bookingNo?: number,
        bookingCompany?: string,
    ) => Promise<Purchase>;
    downloadInvoice: (purchaseId: string, theme: 'AMAM' | 'WAJID', printMode?: 'color' | 'bw') => Promise<void>;
}

export const usePurchaseStore = create<PurchaseStore>((set) => ({
    purchases: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchPurchases: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/purchases', { params });
            set({
                purchases: data.purchases,
                total: data.total,
                page: data.page,
                totalPages: data.totalPages,
                loading: false,
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ error: responseData?.error || err.message, loading: false });
            } else {
                set({ error: err instanceof Error ? err.message : 'Failed to fetch purchases', loading: false });
            }
        }
    },

    clearView: () => {
        set({
            purchases: [],
            total: 0,
            page: 1,
            totalPages: 1,
            loading: false,
            error: null,
        });
    },

    createPurchase: async (
        vendorName: string,
        warehouse: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number }[],
        purchaseDate?: string,
        invoiceNumber?: number,
        remarks?: string,
        modeOfPurchase?: string,
        bookingNo?: number,
        bookingCompany?: string,
    ) => {
        try {
            const { data } = await api.post('/purchases', { vendorName, warehouse, items, purchaseDate, invoiceNumber, remarks, modeOfPurchase, bookingNo, bookingCompany });
            return data;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to create purchase');
        }
    },

    updatePurchase: async (
        purchaseId: string,
        vendorName: string,
        warehouse: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number }[],
        purchaseDate?: string,
        remarks?: string,
        modeOfPurchase?: string,
        bookingNo?: number,
        bookingCompany?: string,
    ) => {
        try {
            const { data } = await api.put(`/purchases/${purchaseId}`, { vendorName, warehouse, items, purchaseDate, remarks, modeOfPurchase, bookingNo, bookingCompany });
            return data;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to update purchase');
        }
    },

    updatePurchaseRemarks: async (
        purchaseId: string,
        remarks?: string,
        modeOfPurchase?: string,
        bookingNo?: number,
        bookingCompany?: string,
    ) => {
        try {
            const { data } = await api.patch(`/purchases/${purchaseId}/remarks`, { remarks, modeOfPurchase, bookingNo, bookingCompany });
            return data;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to update purchase remarks');
        }
    },

    deletePurchase: async (purchaseId: string) => {
        try {
            await api.delete(`/purchases/${purchaseId}`);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to delete purchase');
        }
    },

    downloadInvoice: async (purchaseId: string, theme: 'AMAM' | 'WAJID', printMode?: 'color' | 'bw') => {
        try {
            const response = await api.get(`/purchases/${purchaseId}/invoice`, {
                params: { theme, printMode },
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `purchase-invoice-${purchaseId}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to download invoice');
        }
    },
}));
