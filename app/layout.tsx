import type { Metadata } from "next";
import "./globals.css";
import AppShell from "@/components/layout/AppShell";

export const metadata: Metadata = {
    title: "AMAM ENTERPRISES - Inventory & Sales",
    description: "Ledger-based inventory tracking, sales management, PDF invoicing, and analytics dashboard.",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body>
                <AppShell>{children}</AppShell>
            </body>
        </html>
    );
}
