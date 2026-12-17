import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import api, { getApiError } from '../api/client';
import { useStore } from '../context/StoreContext';

export default function ForgotPasswordPage() {
  const { showToast } = useStore();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [devToken, setDevToken] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequestToken = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      if (data.dev_reset_token) {
        setDevToken(data.dev_reset_token);
        setResetToken(data.dev_reset_token);
      }
      showToast(data.message);
      setStep(2);
    } catch (err) {
      setError(getApiError(err, 'Could not generate reset token.'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/reset-password', {
        email,
        reset_token: resetToken,
        new_password: newPassword,
      });
      showToast(data.message);
      navigate('/login');
    } catch (err) {
      setError(getApiError(err, 'Invalid or expired reset token.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rm-card p-7">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-primaryPale text-brand-primary">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-textPrimary">
          {step === 1 ? 'Forgot Your Password?' : 'Reset Your Password'}
        </h1>
        <p className="mt-1 text-xs text-textSecondary">
          {step === 1
            ? 'Enter your registered email to receive a one-time SHA-256 verified reset token.'
            : 'Enter your reset token and choose a new password (hashed with Argon2id).'}
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-brand-border bg-brand-errorPale p-3 text-xs font-semibold text-brand-error">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleRequestToken} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-textSecondary">Registered Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@rentmate.in"
                className="rm-input mt-1"
              />
            </div>
            <button type="submit" disabled={loading} className="rm-btn-primary w-full py-2.5">
              <Mail className="h-4 w-4" />
              {loading ? 'Generating Token...' : 'Send Reset Token'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="mt-5 space-y-4">
            {devToken && (
              <div className="rounded-lg border border-brand-border bg-brand-accentPale p-3 text-xs text-brand-accent">
                <p className="flex items-center gap-1 font-bold">
                  <ShieldCheck className="h-4 w-4" /> Development Preview Token (auto-filled):
                </p>
                <code className="mt-1 block break-all rounded bg-white px-2 py-1 font-mono text-[11px]">
                  {devToken}
                </code>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-textSecondary">Reset Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="rm-input mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-textSecondary">New Password</label>
              <input
                type="password"
                minLength={6}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="rm-input mt-1"
              />
            </div>
            <button type="submit" disabled={loading} className="rm-btn-cta w-full py-2.5">
              <CheckCircle2 className="h-4 w-4" />
              {loading ? 'Updating Password...' : 'Confirm Password Reset'}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-textSecondary">
          Remembered your password?{' '}
          <Link to="/login" className="font-bold text-brand-primary hover:underline">
            Back to Login
          </Link>
        </p>
      </div>
    </div>
  );
}
