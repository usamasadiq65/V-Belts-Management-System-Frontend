import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth';
import { verifyToken } from '@/lib/jwt';

const protectedPrefixes = [
    '/dashboard',
    '/today-sales',
    '/today-purchases',
    '/products',
    '/stock',
    '/settings',
    '/categories',
    '/sub-categories',
    '/sales',
    '/sale-returns',
    '/customers',
    '/payment-receipts',
    '/ledger',
    '/purchase-ledger',
    '/purchases',
    '/misc-sales',
    '/analytics',
    '/vendor-payments',
    '/warehouses',
    '/vendors',
    '/banks',
];

function isProtectedPath(pathname: string) {
    if (pathname === '/') return true;
    return protectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export async function proxy(req: NextRequest) {
    const { pathname } = req.nextUrl;

    if (pathname.startsWith('/_next') || pathname.startsWith('/favicon') || pathname.startsWith('/api/auth')) {
        return NextResponse.next();
    }

    const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
    const payload = token ? await verifyToken(token) : null;
    const isAuthed = !!payload;

    if (pathname === '/login') {
        if (isAuthed) {
            return NextResponse.redirect(new URL('/dashboard', req.url));
        }
        return NextResponse.next();
    }

    if (isProtectedPath(pathname) && !isAuthed) {
        return NextResponse.redirect(new URL('/login', req.url));
    }

    if (token && !isAuthed) {
        const response = NextResponse.redirect(new URL('/login', req.url));
        response.cookies.delete(AUTH_COOKIE_NAME);
        return response;
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/((?!.*\\..*).*)'],
};
