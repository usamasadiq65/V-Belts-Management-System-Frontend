import { create } from 'zustand';
import api from '../lib/api';
import axios from 'axios';

interface SaleItem {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: string;
    subtotal: string;
    pricingMode?: string;
    priceInput?: string;
    product: { name: string };
}

interface Sale {
    id: string;
    invoiceNumber: number;
    saleDate: string;
    customerName: string;
    cashCustomerName?: string | null;
    cashCustomerCity?: string | null;
    cashCustomerPhone?: string | null;
    remarks?: string | null;
    totalAmount: string;
    createdAt: string;
    items: SaleItem[];
    warehouse?: string | null;
    modeOfSale?: string | null;
    bookingNo?: number | null;
    bookingCompany?: string | null;
}

interface SaleStore {
    sales: Sale[];
    total: number;
    page: number;
    totalPages: number;
    loading: boolean;
    error: string | null;
    fetchSales: (params?: { page?: number; limit?: number; from?: string; to?: string; customerId?: string; cashSearch?: string }) => Promise<void>;
    clearView: () => void;
    createSale: (
        customerName: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number; warehouse?: string }[],
        saleDate?: string,
        invoiceNumber?: number,
        warehouse?: string,
        cashCustomerName?: string,
        cashCustomerCity?: string,
        cashCustomerPhone?: string,
    ) => Promise<Sale>;
    updateSaleRemarks: (
        saleId: string,
        remarks?: string,
        modeOfSale?: string,
        bookingNo?: number | string,
        bookingCompany?: string,
    ) => Promise<Sale>;
    updateSale: (
        saleId: string,
        customerName: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number; warehouse?: string }[],
        saleDate?: string,
        warehouse?: string,
        cashCustomerName?: string,
        cashCustomerCity?: string,
        cashCustomerPhone?: string,
    ) => Promise<Sale>;
    deleteSale: (saleId: string) => Promise<void>;
    downloadInvoice: (
        saleId: string,
        theme: 'AMAM' | 'WAJID',
        includePreviousBalance?: boolean,
        meta?: { invoiceNumber?: number; customerName?: string; saleDate?: string },
        printMode?: 'color' | 'bw',
        pdfFields?: { includeAddress?: boolean; includeCell?: boolean; includePtcl?: boolean },
    ) => Promise<boolean>;
}

export const useSaleStore = create<SaleStore>((set) => ({
    sales: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: false,
    error: null,

    fetchSales: async (params = {}) => {
        set({ loading: true, error: null });
        try {
            const { data } = await api.get('/sales', { params });
            set({
                sales: data.sales,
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
                set({ error: err instanceof Error ? err.message : 'Failed to fetch sales', loading: false });
            }
        }
    },

    clearView: () => {
        set({
            sales: [],
            total: 0,
            page: 1,
            totalPages: 1,
            loading: false,
            error: null,
        });
    },

    createSale: async (
        customerName: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number; warehouse?: string }[],
        saleDate?: string,
        invoiceNumber?: number,
        warehouse?: string,
        cashCustomerName?: string,
        cashCustomerCity?: string,
        cashCustomerPhone?: string,
    ) => {
        try {
            const { data } = await api.post('/sales', { customerName, items, saleDate, invoiceNumber, warehouse, cashCustomerName, cashCustomerCity, cashCustomerPhone });
            return data;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to create sale');
        }
    },

    updateSaleRemarks: async (
        saleId: string,
        remarks?: string,
        modeOfSale?: string,
        bookingNo?: number | string,
        bookingCompany?: string,
    ) => {
        try {
            const { data } = await api.patch(`/sales/${saleId}/remarks`, { remarks, modeOfSale, bookingNo, bookingCompany });
            return data;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to update remarks');
        }
    },

    updateSale: async (
        saleId: string,
        customerName: string,
        items: { productId: string; quantity: number; unitPrice: number; pricingMode?: string; priceInput?: number; warehouse?: string }[],
        saleDate?: string,
        warehouse?: string,
        cashCustomerName?: string,
        cashCustomerCity?: string,
        cashCustomerPhone?: string,
    ) => {
        try {
            const { data } = await api.put(`/sales/${saleId}`, { customerName, items, saleDate, warehouse, cashCustomerName, cashCustomerCity, cashCustomerPhone });
            return data;
            return data;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to update sale');
        }
    },

    deleteSale: async (saleId: string) => {
        try {
            await api.delete(`/sales/${saleId}`);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to delete sale');
        }
    },

    downloadInvoice: async (
        saleId: string,
        theme: 'AMAM' | 'WAJID',
        includePreviousBalance?: boolean,
        meta?: { invoiceNumber?: number; customerName?: string; saleDate?: string },
        printMode?: 'color' | 'bw',
        pdfFields?: { includeAddress?: boolean; includeCell?: boolean; includePtcl?: boolean },
    ) => {
        try {
            const response = await api.get(`/sales/${saleId}/invoice`, {
                params: {
                    theme,
                    includePreviousBalance,
                    printMode,
                    includeAddress: pdfFields?.includeAddress !== false ? '1' : '0',
                    includeCell: pdfFields?.includeCell !== false ? '1' : '0',
                    includePtcl: pdfFields?.includePtcl !== false ? '1' : '0',
                },
                responseType: 'blob',
            });
            const pdfBlob = new Blob([response.data], { type: 'application/pdf' });
            const saleDate = meta?.saleDate?.trim();
            let generatedDate = new Date().toISOString().slice(0, 10);
            if (saleDate) {
                if (/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) {
                    generatedDate = saleDate;
                } else {
                    const parsed = new Date(saleDate);
                    if (!Number.isNaN(parsed.valueOf())) {
                        const yyyy = parsed.getFullYear();
                        const mm = String(parsed.getMonth() + 1).padStart(2, '0');
                        const dd = String(parsed.getDate()).padStart(2, '0');
                        generatedDate = `${yyyy}-${mm}-${dd}`;
                    }
                }
            }
            const invoicePart = meta?.invoiceNumber ? `inv-${meta.invoiceNumber}` : `sale-${saleId}`;
            const customerPart = (meta?.customerName || 'customer')
                .trim()
                .replace(/[^a-z0-9]+/gi, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '')
                .toLowerCase() || 'customer';
            const fileName = `${invoicePart}-${generatedDate}-${customerPart}.pdf`;

            const showSaveFilePicker = (window as Window & {
                showSaveFilePicker?: (options?: {
                    suggestedName?: string;
                    types?: Array<{ description: string; accept: Record<string, string[]> }>;
                }) => Promise<{
                    createWritable: () => Promise<{
                        write: (data: Blob) => Promise<void>;
                        close: () => Promise<void>;
                    }>;
                }>;
            }).showSaveFilePicker;

            if (showSaveFilePicker) {
                try {
                    const handle = await showSaveFilePicker({
                        suggestedName: fileName,
                        types: [{
                            description: 'PDF files',
                            accept: { 'application/pdf': ['.pdf'] },
                        }],
                    });
                    const writable = await handle.createWritable();
                    await writable.write(pdfBlob);
                    await writable.close();
                    return true;
                } catch (pickerErr: unknown) {
                    if (pickerErr instanceof DOMException && pickerErr.name === 'AbortError') {
                        return false;
                    }
                    throw pickerErr;
                }
            }

            const url = window.URL.createObjectURL(pdfBlob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            return true;
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const responseData = err.response?.data as { error?: string } | undefined;
                throw new Error(responseData?.error || err.message);
            }
            throw new Error(err instanceof Error ? err.message : 'Failed to download invoice');
        }
    },
}));
