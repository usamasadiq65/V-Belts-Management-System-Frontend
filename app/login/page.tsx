'use client';

import { useState } from 'react';
import Image from 'next/image';
import toast from 'react-hot-toast';

function BrandLogo() {
    return (
        <div className="brand-logo-frame">
            <Image
                src="/images/Amam-logo.png"
                alt="AMAM Enterprises"
                width={180}
                height={120}
                style={{ width: 180, height: 'auto' }}
                className="logo-variant logo-variant--light"
                priority
            />
            <Image
                src="/images/AMAM-dark.png"
                alt="AMAM Enterprises"
                width={180}
                height={120}
                style={{ width: 180, height: 'auto' }}
                className="logo-variant logo-variant--dark"
                priority
            />
        </div>
    );
}

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!username.trim() || !password) {
            toast.error('Username and password are required');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: username.trim(), password }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast.error(data?.error || 'Login failed');
                return;
            }
            toast.success('Login successful');
            window.location.replace('/dashboard');
        } catch {
            toast.error('Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            style={{
                minHeight: '100vh',
                display: 'grid',
                placeItems: 'center',
                padding: 16,
                background: 'radial-gradient(circle at 20% 20%, rgba(26,115,232,0.12), transparent 30%), radial-gradient(circle at 80% 80%, rgba(255,107,44,0.08), transparent 30%)',
            }}
        >
            <div className="card animate-in" style={{ width: '100%', maxWidth: 520, padding: '28px 24px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 20, textAlign: 'center', width: '100%' }}>
                    <BrandLogo />
                    <div style={{ textAlign: 'center' }}>
                        <h1 style={{ fontSize: '1.25rem', lineHeight: 1.2, margin: 0, fontWeight: 800, letterSpacing: 0.2 }}>AMAM ENTERPRISES</h1>
                        <p style={{ margin: '4px 0 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>Inventory & Sales Management</p>
                    </div>
                </div>

                <div className="card-header" style={{ padding: 0, marginBottom: 16, display: 'block' }}>
                    <h2 className="card-title" style={{ textAlign: 'center', margin: 0, width: '100%' }}>Admin Login</h2>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">Username</label>
                        <input
                            className="form-input"
                            type="text"
                            placeholder="Enter your username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            autoComplete="username"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Password</label>
                        <input
                            className="form-input"
                            type="password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            required
                        />
                    </div>

                    <div className="modal-actions" style={{ justifyContent: 'flex-end', paddingTop: 8 }}>
                        <button className="btn btn-primary" type="submit" disabled={loading} style={{ minWidth: 110 }}>
                            {loading ? 'Logging in...' : 'Login'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
