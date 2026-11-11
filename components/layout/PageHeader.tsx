'use client';

import ThemeToggle from './ThemeToggle';

interface PageHeaderProps {
    title: string;
    subtitle?: string;
}

export default function PageHeader({ title, subtitle }: PageHeaderProps) {
    return (
        <div className="page-header">
            <div className="page-header-content">
                <div className="page-header-text">
                    <h1>{title}</h1>
                    {subtitle && <p>{subtitle}</p>}
                </div>
                <div className="page-header-actions">
                    <ThemeToggle />
                </div>
            </div>
        </div>
    );
}
