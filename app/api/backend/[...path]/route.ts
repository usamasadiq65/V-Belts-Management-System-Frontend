import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    const backendBase = process.env.BACKEND_API_URL
        || (process.env.NODE_ENV !== 'production' ? 'http://localhost:5000/api' : undefined);
    if (!backendBase) {
        return Response.json({ error: 'Backend API is not configured' }, { status: 503 });
    }

    const { path } = await context.params;
    const target = new URL(`${backendBase.replace(/\/$/, '')}/${path.map(encodeURIComponent).join('/')}`);
    target.search = request.nextUrl.search;

    const headers = new Headers();
    for (const name of ['accept', 'content-type', 'cookie', 'authorization']) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
    }

    const method = request.method;
    const upstream = await fetch(target, {
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer(),
        cache: 'no-store',
        redirect: 'manual',
    });

    const responseHeaders = new Headers();
    for (const name of ['content-type', 'content-disposition', 'cache-control']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
    }
    const cookies = upstream.headers.getSetCookie?.() ?? [];
    for (const cookie of cookies) responseHeaders.append('set-cookie', cookie);

    return new Response(method === 'HEAD' ? null : await upstream.arrayBuffer(), {
        status: upstream.status,
        headers: responseHeaders,
    });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
