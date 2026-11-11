'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import PageHeader from '@/components/layout/PageHeader';
import { loadDesktopState, saveDesktopState } from '@/lib/desktop-state';

export default function ChangePasswordPage() {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const [stateBusy, setStateBusy] = useState(false);

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!currentPassword || !newPassword || !confirmPassword) {
            toast.error('All fields are required');
            return;
        }
        if (newPassword.length < 8) {
            toast.error('New password must be at least 8 characters');
            return;
        }
        if (newPassword !== confirmPassword) {
            toast.error('New password and confirm password do not match');
            return;
        }

        setSaving(true);
        try {
            const res = await fetch('/api/auth/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
            });

            const data = await res.json();
            if (!res.ok) {
                toast.error(data?.error || 'Failed to change password');
                return;
            }

            toast.success('Password changed successfully');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch {
            toast.error('Failed to change password');
        } finally {
            setSaving(false);
        }
    };

    const onSaveState = async () => {
        setStateBusy(true);
        try {
            const result = await saveDesktopState();
            if ((result as { canceled?: boolean })?.canceled) {
                return;
            }

            toast.success('State saved successfully');
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to save state');
        } finally {
            setStateBusy(false);
        }
    };

    const onLoadState = async () => {
        const confirmed = window.confirm(
            'Load a saved state and replace the current local database? This will restart the app after restore.'
        );
        if (!confirmed) {
            return;
        }

        setStateBusy(true);
        try {
            const result = await loadDesktopState();
            if ((result as { canceled?: boolean })?.canceled) {
                return;
            }

            toast.success('State restored successfully');
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to load state');
        } finally {
            setStateBusy(false);
        }
    };

    return (
        <>
            <PageHeader title="Settings" subtitle="Change admin password, save state, and restore backups" />
            <div className="page-content">
                <div className="card" style={{ maxWidth: 560 }}>
                    <div className="card-header">
                        <h2 className="card-title">Change Password</h2>
                    </div>
                    <form onSubmit={onSubmit}>
                        <div className="form-group">
                            <label className="form-label">Current Password</label>
                            <input
                                type="password"
                                className="form-input"
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                autoComplete="current-password"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">New Password</label>
                            <input
                                type="password"
                                className="form-input"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                autoComplete="new-password"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Confirm Password</label>
                            <input
                                type="password"
                                className="form-input"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                autoComplete="new-password"
                                required
                            />
                        </div>
                        <div className="modal-actions" style={{ justifyContent: 'flex-end' }}>
                            <button type="submit" className="btn btn-primary" disabled={saving}>
                                {saving ? 'Updating...' : 'Change Password'}
                            </button>
                        </div>
                    </form>
                </div>

                <div className="card" style={{ maxWidth: 560, marginTop: 24 }}>
                    <div className="card-header">
                        <h2 className="card-title">Save / Load State</h2>
                    </div>
                    <div className="form-group">
                        <p className="form-label" style={{ marginBottom: 8 }}>
                            Save the current SQLite database to a backup file, or restore the app from a backup.
                        </p>
                        <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-secondary" onClick={onSaveState} disabled={stateBusy}>
                                {stateBusy ? 'Working...' : 'Save State'}
                            </button>
                            <button type="button" className="btn btn-primary" onClick={onLoadState} disabled={stateBusy}>
                                {stateBusy ? 'Working...' : 'Load State'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
