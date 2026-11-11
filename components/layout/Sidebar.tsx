'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
    HiOutlineHome,
    HiOutlineCube,
    HiOutlineArchiveBox,
    HiOutlineDocumentChartBar,
    HiOutlineShoppingCart,
    HiOutlineChartBarSquare,
    HiOutlineTag,
    HiOutlineUsers,
    HiOutlineBanknotes,
    HiOutlineBookOpen,
    HiOutlineRectangleGroup,
    HiOutlineArrowUturnLeft,
    HiOutlineCog6Tooth,
    HiOutlineArrowRightOnRectangle,
    HiChevronDown,
} from 'react-icons/hi2';
import toast from 'react-hot-toast';

const topNavItems = [
    { href: '/dashboard', label: 'Dashboard', icon: HiOutlineHome },
    { href: '/today-sales', label: "Today's Sales", icon: HiOutlineDocumentChartBar },
    { href: '/today-purchases', label: "Today's Purchases", icon: HiOutlineDocumentChartBar },
    { href: '/categories', label: 'Categories', icon: HiOutlineTag },
    { href: '/sub-categories', label: 'Sub Categories', icon: HiOutlineRectangleGroup },
    { href: '/products', label: 'Products', icon: HiOutlineCube },
];

const bottomNavItems = [
    { href: '/payment-receipts', label: 'Customer Receipt', icon: HiOutlineBanknotes },
    { href: '/vendor-payments', label: 'Vendor Receipt', icon: HiOutlineBanknotes },
    { href: '/ledger', label: 'customer ledger', icon: HiOutlineBookOpen },
    { href: '/purchase-ledger', label: 'purchase ledger', icon: HiOutlineBookOpen },
    // { href: '/analytics', label: 'Analytics', icon: HiOutlineChartBarSquare },
    { href: '/settings/change-password', label: 'Settings', icon: HiOutlineCog6Tooth },
];

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const [stockOpen, setStockOpen] = useState(pathname.startsWith('/stock'));
    const [salesOpen, setSalesOpen] = useState(pathname.startsWith('/sales') || pathname.startsWith('/sale-returns') || pathname.startsWith('/misc-sales'));

    const onLogout = async () => {
        try {
            const res = await fetch('/api/auth/logout', { method: 'POST' });
            if (!res.ok) {
                toast.error('Logout failed');
                return;
            }
            toast.success('Logged out');
            router.push('/login');
            router.refresh();
        } catch {
            toast.error('Logout failed');
        }
    };

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <div className="sidebar-brand">
                    <div className="sidebar-brand-icon" style={{ background: 'transparent', boxShadow: 'none', overflow: 'visible' }}>
                        <div className="sidebar-logo-frame">
                            <img
                                src="/images/Amam-logo.png"
                                alt="AMAM Enterprises"
                                className="sidebar-logo logo-variant logo-variant--light"
                            />
                            <img
                                src="/images/AMAM-dark.png"
                                alt="AMAM Enterprises"
                                className="sidebar-logo logo-variant logo-variant--dark"
                            />
                        </div>
                    </div>
                </div>
            </div>
            <nav className="sidebar-nav">
                {topNavItems.map((item) => {
                    const isActive = pathname === item.href ||
                        (item.href !== '/' && pathname.startsWith(item.href));
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`sidebar-link ${isActive ? 'active' : ''}`}
                        >
                            <span className="sidebar-link-icon">
                                <Icon />
                            </span>
                            {item.label}
                        </Link>
                    );
                })}

                <div className="sidebar-group">
                    <div className={`sidebar-group-header ${(pathname === '/stock' || pathname.startsWith('/stock')) ? 'active' : ''}`}>
                        <Link
                            href="/stock"
                            className={`sidebar-link sidebar-group-link ${(pathname === '/stock' || pathname.startsWith('/stock')) ? 'active' : ''}`}
                        >
                            <span className="sidebar-link-icon">
                                <HiOutlineArchiveBox />
                            </span>
                            <span style={{ flex: 1 }}>Stock</span>
                        </Link>
                        <button
                            type="button"
                            className="sidebar-group-chevron-btn"
                            onClick={() => setStockOpen((prev) => !prev)}
                            aria-label="Toggle Stock submenu"
                        >
                            <HiChevronDown className={`sidebar-group-chevron ${stockOpen ? 'open' : ''}`} />
                        </button>
                    </div>

                    {stockOpen && (
                        <div className="sidebar-submenu">
                            <Link
                                href="/stock/sale-record"
                                className={`sidebar-sublink ${(pathname === '/stock/sale-record' || pathname.startsWith('/stock/sale-record')) ? 'active' : ''}`}
                            >
                                <span className="sidebar-link-icon">
                                    <HiOutlineDocumentChartBar />
                                </span>
                                Sale Record
                            </Link>
                        </div>
                    )}
                </div>

                <div className="sidebar-group">
                    <div className={`sidebar-group-header ${(pathname === '/sales' || pathname.startsWith('/sales') || pathname === '/sale-returns' || pathname.startsWith('/sale-returns') || pathname === '/misc-sales' || pathname.startsWith('/misc-sales')) ? 'active' : ''}`}>
                        <Link
                            href="/sales"
                            className={`sidebar-link sidebar-group-link ${(pathname === '/sales' || pathname.startsWith('/sales')) ? 'active' : ''}`}
                        >
                            <span className="sidebar-link-icon">
                                <HiOutlineShoppingCart />
                            </span>
                            <span style={{ flex: 1 }}>Sales</span>
                        </Link>
                        <button
                            type="button"
                            className="sidebar-group-chevron-btn"
                            onClick={() => setSalesOpen((prev) => !prev)}
                            aria-label="Toggle Sales submenu"
                        >
                            <HiChevronDown className={`sidebar-group-chevron ${salesOpen ? 'open' : ''}`} />
                        </button>
                    </div>

                    {salesOpen && (
                        <div className="sidebar-submenu">
                            <Link
                                href="/sale-returns"
                                className={`sidebar-sublink ${(pathname === '/sale-returns' || pathname.startsWith('/sale-returns')) ? 'active' : ''}`}
                            >
                                <span className="sidebar-link-icon">
                                    <HiOutlineArrowUturnLeft />
                                </span>
                                Sale Returns
                            </Link>
                            <Link
                                href="/misc-sales"
                                className={`sidebar-sublink ${(pathname === '/misc-sales' || pathname.startsWith('/misc-sales')) ? 'active' : ''}`}
                            >
                                <span className="sidebar-link-icon">
                                    <HiOutlineTag />
                                </span>
                                Misc Sales
                            </Link>
                        </div>
                    )}
                </div>

                <Link
                    href="/purchases"
                    className={`sidebar-link ${(pathname === '/purchases' || pathname === '/purchases/' || pathname.startsWith('/purchases?') || pathname.startsWith('/purchases/')) ? 'active' : ''}`}
                >
                    <span className="sidebar-link-icon">
                        <HiOutlineShoppingCart />
                    </span>
                    Purchases
                </Link>

                <Link
                    href="/customers"
                    className={`sidebar-link ${(pathname === '/customers' || pathname === '/customers/' || pathname === '/customers/page' || pathname.startsWith('/customers?') || pathname.startsWith('/customers/')) ? 'active' : ''}`}
                >
                    <span className="sidebar-link-icon">
                        <HiOutlineUsers />
                    </span>
                    Customers
                </Link>

                <Link
                    href="/vendors"
                    className={`sidebar-link ${(pathname === '/vendors' || pathname === '/vendors/' || pathname.startsWith('/vendors?') || pathname.startsWith('/vendors/')) ? 'active' : ''}`}
                >
                    <span className="sidebar-link-icon">
                        <HiOutlineUsers />
                    </span>
                    Vendors
                </Link>

                <Link
                    href="/banks"
                    className={`sidebar-link ${(pathname === '/banks' || pathname === '/banks/' || pathname.startsWith('/banks?') || pathname.startsWith('/banks/')) ? 'active' : ''}`}
                >
                    <span className="sidebar-link-icon">
                        <HiOutlineBanknotes />
                    </span>
                    Bank
                </Link>

                <Link
                    href="/warehouses"
                    className={`sidebar-link ${(pathname === '/warehouses' || pathname === '/warehouses/' || pathname.startsWith('/warehouses?') || pathname.startsWith('/warehouses/')) ? 'active' : ''}`}
                >
                    <span className="sidebar-link-icon">
                        <HiOutlineArchiveBox />
                    </span>
                    Warehouses
                </Link>

                {bottomNavItems.map((item) => {
                    const isActive = pathname === item.href ||
                        (item.href !== '/' && pathname.startsWith(item.href));
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`sidebar-link ${isActive ? 'active' : ''}`}
                        >
                            <span className="sidebar-link-icon">
                                <Icon />
                            </span>
                            {item.label}
                        </Link>
                    );
                })}

                <button
                    type="button"
                    className="sidebar-link"
                    onClick={onLogout}
                    style={{ marginTop: 'auto', width: '100%', textAlign: 'left', background: 'transparent', border: 'none' }}
                >
                    <span className="sidebar-link-icon">
                        <HiOutlineArrowRightOnRectangle />
                    </span>
                    Logout
                </button>
            </nav>
        </aside>
    );
}
