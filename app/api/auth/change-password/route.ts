import { NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const cookie = req.headers.get('cookie') || '';

        const upstream = await fetch(`${API_BASE_URL}/auth/change-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                cookie,
            },
            body: JSON.stringify(body),
            cache: 'no-store',
        });

        const data = await upstream.json();
        return NextResponse.json(data, { status: upstream.status });
    } catch {
        return NextResponse.json({ error: 'Change password failed' }, { status: 500 });
    }
}
