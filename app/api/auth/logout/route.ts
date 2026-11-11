import { NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export async function POST(req: Request) {
    try {
        const cookie = req.headers.get('cookie') || '';
        const upstream = await fetch(`${API_BASE_URL}/auth/logout`, {
            method: 'POST',
            headers: { cookie },
            cache: 'no-store',
        });

        const data = await upstream.json();
        const response = NextResponse.json(data, { status: upstream.status });
        const setCookie = upstream.headers.get('set-cookie');
        if (setCookie) response.headers.set('set-cookie', setCookie);
        return response;
    } catch {
        return NextResponse.json({ error: 'Logout failed' }, { status: 500 });
    }
}
