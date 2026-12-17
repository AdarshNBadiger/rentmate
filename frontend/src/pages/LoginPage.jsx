import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, LogIn, ShieldCheck, Sparkles, Truck, CheckCircle2 } from 'lucide-react';
import { getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

export default function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const from = location.state?.from || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await login(email, password);
      showToast(`Welcome back, ${data.user.name.split(' ')[0]}!`);
      if (from) {
        navigate(from, { replace: true });
      } else if (data.user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (data.user.role === 'seller') {
        navigate('/seller', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(getApiError(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="rm-card grid grid-cols-1 overflow-hidden md:grid-cols-12 shadow-xl">
        {/* Left Branding Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-brand-primary via-brand-primaryDark to-brand-primaryDark p-8 text-white md:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primaryPale/80 px-3 py-1 text-xs font-bold text-brand-primary backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-primary" /> Verified Rental Platform
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight">Welcome Back</h1>
            <p className="mt-2 text-sm text-emerald-100/80 leading-relaxed">
              Access your rentals, wishlist, and bookings from anywhere.
            </p>
          </div>

          <div className="mt-8 space-y-3.5 border-t border-white/20 pt-6">
            <div className="flex items-center gap-2.5 text-xs text-brand-primaryPale font-medium">
              <CheckCircle2 className="h-4 w-4 text-brand-accent shrink-0" />
              <span>Free Doorstep Delivery & Setup</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-brand-primaryPale font-medium">
              <CheckCircle2 className="h-4 w-4 text-brand-accent shrink-0" />
              <span>100% Refundable Security Deposit</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-brand-primaryPale font-medium">
              <CheckCircle2 className="h-4 w-4 text-brand-accent shrink-0" />
              <span>Instant Upgrade or Cancellation</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-8 md:col-span-7">
          <h2 className="text-2xl font-extrabold text-textPrimary">Sign In to Your Account</h2>
          <p className="mt-1 text-xs font-medium text-textSecondary">
            Rent More. Spend Less. Live Better.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-brand-border bg-brand-errorPale px-4 py-3 text-xs font-semibold text-brand-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-textSecondary">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="rm-input mt-1.5"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-textSecondary">Password</label>
                <Link
                  to="/forgot-password"
                  className="flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
                >
                  <KeyRound className="h-3 w-3" /> Forgot Password?
                </Link>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="rm-input mt-1.5"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="rm-btn-cta w-full py-3 text-sm font-bold shadow-md hover:shadow-lg transition"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? 'Signing In...' : 'Login to RentMate'}
            </button>
          </form>

          <div className="mt-8 border-t border-brand-border pt-5 text-center text-sm text-textSecondary">
            Don't have an account?{' '}
            <Link to="/register" className="font-bold text-brand-primary hover:underline">
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
