'use client';

import { useRef, useState } from 'react';
import api from '@/lib/api';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import PageLoader from '@/components/ui/PageLoader';

export default function AnalyticsPage() {
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const fromDateRef = useRef<HTMLInputElement>(null);
    const toDateRef = useRef<HTMLInputElement>(null);
    const loadBtnRef = useRef<HTMLButtonElement>(null);
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(false);

    const fetchAnalytics = async () => {
        if (!fromDate || !toDate) return toast.error('Select date range');
        setLoading(true);
        try {
            const { data: res } = await api.get('/analytics/dashboard', { params: { from: fromDate, to: toDate } });
            setData(res);
        } catch { toast.error('Failed to load analytics'); }
        finally { setLoading(false); }
    };

    const revenueData = data?.revenue?.map((r: any) => ({
        date: new Date(r.saleDate).toLocaleDateString(),
        revenue: Number(r._sum?.totalAmount || 0),
    })) || [];

    const stockData = (data?.stockIn || []).map((si: any, i: number) => ({
        date: new Date(si.movementDate).toLocaleDateString(),
        stockIn: si._sum?.quantity || 0,
        stockOut: data?.stockOut?.[i]?._sum?.quantity || 0,
    }));

    return (
        <>
            <PageLoader loading={loading} />
            <PageHeader title="Analytics" subtitle="Visual insights into revenue and stock trends" />
            <div className="page-content">
                <div className="toolbar">
                    <div className="toolbar-left">
                        <div className="date-range">
                            <input
                                ref={fromDateRef}
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return;
                                    e.preventDefault();
                                    toDateRef.current?.focus();
                                }}
                            />
                            <span className="date-range-separator">to</span>
                            <input
                                ref={toDateRef}
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        loadBtnRef.current?.focus();
                                    }
                                }}
                            />
                        </div>
                        <button ref={loadBtnRef} className="btn btn-primary" onClick={fetchAnalytics} disabled={loading}>
                            {loading ? 'Loading...' : 'Load Analytics'}
                        </button>
                    </div>
                </div>

                {data ? (
                    <>
                        <div className="chart-grid animate-in">
                            {/* Revenue Trend */}
                            <div className="chart-card">
                                <h3 className="card-title">💰 Daily Revenue Trend</h3>
                                <ResponsiveContainer width="100%" height={300}>
                                    <LineChart data={revenueData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                        <XAxis dataKey="date" stroke="#8b92a5" fontSize={12} />
                                        <YAxis stroke="#8b92a5" fontSize={12} />
                                        <Tooltip contentStyle={{ background: '#1c1f2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#f1f3f5' }} />
                                        <Line type="monotone" dataKey="revenue" stroke="#1a73e8" strokeWidth={2} dot={{ fill: '#1a73e8' }} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Stock In vs Out */}
                            <div className="chart-card">
                                <h3 className="card-title">📦 Stock In vs Stock Out</h3>
                                <ResponsiveContainer width="100%" height={300}>
                                    <BarChart data={stockData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                        <XAxis dataKey="date" stroke="#8b92a5" fontSize={12} />
                                        <YAxis stroke="#8b92a5" fontSize={12} />
                                        <Tooltip contentStyle={{ background: '#1c1f2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#f1f3f5' }} />
                                        <Legend />
                                        <Bar dataKey="stockIn" fill="#00c853" name="Stock In" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="stockOut" fill="#ff1744" name="Stock Out" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* Top Selling + Low Stock */}
                        <div className="chart-grid">
                            <div className="card animate-in">
                                <h3 className="card-title">🏆 Top Selling Products</h3>
                                {data.topProducts?.length > 0 ? (
                                    <div className="table-container">
                                        <table>
                                            <thead><tr><th>Product</th><th>Qty Sold</th><th>Revenue</th></tr></thead>
                                            <tbody>
                                                {data.topProducts.map((p: any) => (
                                                    <tr key={p.productId}>
                                                        <td style={{ fontWeight: 600 }}>{p.productName}</td>
                                                        <td>{p.totalQuantity}</td>
                                                        <td style={{ color: 'var(--color-success)', fontWeight: 600 }}>Rs. {Number(p.totalRevenue).toFixed(2)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : <div className="empty-state"><p>No sales data for this period.</p></div>}
                            </div>

                            <div className="card animate-in">
                                <h3 className="card-title">⚠️ Low Stock Products</h3>
                                {data.lowStockProducts?.length > 0 ? (
                                    <div className="table-container">
                                        <table>
                                            <thead><tr><th>Product</th><th>Category</th><th>Stock</th></tr></thead>
                                            <tbody>
                                                {data.lowStockProducts.map((p: any) => (
                                                    <tr key={p.id}>
                                                        <td style={{ fontWeight: 600 }}>{p.name}</td>
                                                        <td style={{ color: 'var(--color-text-secondary)' }}>{p.category?.name}</td>
                                                        <td><span className="badge badge-low"><span className="badge-dot" /> {p.currentStock}</span></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : <div className="empty-state"><p>No low stock items! 🎉</p></div>}
                            </div>
                        </div>
                    </>
                ) : !loading && (
                    <div className="card">
                        <div className="empty-state">
                            <div className="empty-state-icon">📈</div>
                            <h3>Select a date range</h3>
                            <p>Choose dates and click Load Analytics to view graphs.</p>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
