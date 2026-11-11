import { jwtVerify } from 'jose';

export interface AuthJwtPayload {
    userId: number;
}

export async function verifyToken(token: string): Promise<AuthJwtPayload | null> {
    const configuredSecret = process.env.JWT_SECRET;
    if (!configuredSecret) return null;

    try {
        const secret = new TextEncoder().encode(configuredSecret);
        const { payload } = await jwtVerify(token, secret);
        const userId = payload.userId;
        if (typeof userId !== 'number') return null;
        return { userId };
    } catch {
        return null;
    }
}
