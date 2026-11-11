import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

export type PaymentMethod = 'CASH' | 'CHEQUE' | 'ONLINE_TRANSFER';

export interface PaymentReceipt {
    id: string;
    receiptNumber: number;
    receiptDate: string;
    customerId: string;
    customerName: string;
    paymentMethod: PaymentMethod;
    amount: string;
    discountAmount: string;
    bankName: string | null;
    transactionDate: string | null;
    chequeNumber: string | null;
    receiverName: string | null;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface PaymentReceiptInput {
    customerId: string;
    customerName: string;
    paymentMethod: PaymentMethod;
    amount: number;
    discountAmount?: number;
    bankName?: string;
    transactionDate?: string;
    chequeNumber?: string;
    receiverName?: string;
    notes?: string;
    receiptDate?: string;
}

interface PaymentReceiptStore {
    receipts: PaymentReceipt[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchReceipts: (params?: { page?: number; limit?: number; search?: string; customerId?: string; from?: string; to?: string }) => Promise<void>;
    clearView: () => void;
    createReceipt: (data: PaymentReceiptInput) => Promise<void>;
    updateReceipt: (id: string, data: Partial<PaymentReceiptInput>) => Promise<void>;
    deleteReceipt: (id: string) => Promise<void>;
}

export const usePaymentReceiptStore = create<PaymentReceiptStore>((set) => ({
    receipts: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchReceipts: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/payment-receipts', { params });
            set({
                receipts: data.receipts,
                total: data.total,
                page: data.page,
                totalPages: data.totalPages,
                loading: false,
                error: null,
            });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                set({ loading: false, error: responseData?.error || err.message });
            } else {
                set({ loading: false, error: err instanceof Error ? err.message : 'Failed to fetch payment receipts' });
            }
        }
    },

    clearView: async () => {
        set({
            receipts: [],
            total: 0,
            page: 1,
            totalPages: 1,
            loading: false,
            error: null,
        });
    },

    createReceipt: async (receiptData) => {
        await api.post('/payment-receipts', receiptData);
    },

    updateReceipt: async (id, receiptData) => {
        await api.put(`/payment-receipts/${id}`, receiptData);
    },

    deleteReceipt: async (id) => {
        await api.delete(`/payment-receipts/${id}`);
    },
}));
