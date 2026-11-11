'use client';

import { Toaster } from 'react-hot-toast';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import Sidebar from '@/components/layout/Sidebar';
import { usePathname } from 'next/navigation';

export default function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isLoginPage = pathname === '/login';

    return (
        <ThemeProvider attribute="data-theme" defaultTheme="dark" enableSystem={false}>
            <Toaster
                position="top-right"
                toastOptions={{
                    style: {
                        background: 'var(--color-bg-card)',
                        color: 'var(--color-text-primary)',
                        border: '1px solid var(--color-border)',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                    },
                }}
            />
            <div className="app-layout">
                {!isLoginPage && <Sidebar />}
                <main className="main-content" style={isLoginPage ? { marginLeft: 0 } : undefined}>
                    {children}
                </main>
            </div>
        </ThemeProvider>
    );
}
