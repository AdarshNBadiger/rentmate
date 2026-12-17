import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, ShieldCheck, Store, User, UserPlus } from 'lucide-react';
import { getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'seller' ? 'seller' : 'customer';

  const { register } = useAuth();
  const { showToast } = useStore();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: initialRole,
    phone: '',
    city: 'Bengaluru',
    address: '',
    business_name: '',
    gov_id: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await register(form);
      showToast(`Welcome to RentMate, ${data.user.name}!`);
      navigate(data.user.role === 'seller' ? '/seller' : '/dashboard', { replace: true });
    } catch (err) {
      setError(getApiError(err, 'Registration failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="rm-card grid grid-cols-1 overflow-hidden md:grid-cols-12">
        {/* Left Banner */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-brand-primary to-brand-primaryDark p-8 text-white md:col-span-4">
          <div>
            <h1 className="text-2xl font-extrabold">Join RentMate Today</h1>
            <p className="mt-2 text-sm text-brand-primaryPale">
              Sign up as a Customer to rent premium gear or as a Seller to earn recurring monthly income.
            </p>
          </div>
          <div className="mt-8 space-y-2 rounded-lg bg-white/10 p-4 text-xs text-brand-primaryPale">
            <p className="flex items-center gap-1.5 font-bold text-brand-primary">
              <ShieldCheck className="h-4 w-4" /> Zero-Trust Privacy Built-In
            </p>
            <p>
              Your password is one-way hashed with <strong>Argon2id</strong>. Your phone, address,
              and ID number are encrypted at rest with <strong>AES-256-GCM</strong> before saving to MongoDB.
            </p>
          </div>
        </div>

        {/* Right Form */}
        <div className="p-7 md:col-span-8">
          <h2 className="text-xl font-extrabold text-textPrimary">Create Your Account</h2>

          {/* Role Toggle */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, role: 'customer' }))}
              className={`flex items-center justify-center gap-2 rounded-lg border-2 py-2.5 text-sm font-bold transition ${
                form.role === 'customer'
                  ? 'border-brand-primary bg-brand-primaryPale text-brand-primary'
                  : 'border-brand-border text-textSecondary hover:border-brand-borderDark'
              }`}
            >
              <User className="h-4 w-4" /> Rent Products (Customer)
            </button>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, role: 'seller' }))}
              className={`flex items-center justify-center gap-2 rounded-lg border-2 py-2.5 text-sm font-bold transition ${
                form.role === 'seller'
                  ? 'border-brand-primary bg-brand-primaryPale text-brand-primary'
                  : 'border-brand-border text-textSecondary hover:border-brand-borderDark'
              }`}
            >
              <Store className="h-4 w-4" /> List Products (Seller)
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-md border border-brand-border bg-brand-errorPale px-3.5 py-2.5 text-xs font-semibold text-brand-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-textSecondary">Full Name *</label>
              <input
                name="name"
                required
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Rahul Deshmukh"
                className="rm-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-textSecondary">Email Address *</label>
              <input
                name="email"
                type="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="you@example.com"
                className="rm-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-textSecondary">Password (min 6 chars) *</label>
              <input
                name="password"
                type="password"
                minLength={6}
                required
                value={form.password}
                onChange={handleChange}
                placeholder="Create a strong password"
                className="rm-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-textSecondary">
                Phone Number <span className="text-brand-accentDark font-normal">(AES-256 Encrypted)</span>
              </label>
              <input
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="+91 98765 43210"
                className="rm-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-textSecondary">City</label>
              <input
                name="city"
                value={form.city}
                onChange={handleChange}
                placeholder="Bengaluru"
                className="rm-input mt-1"
              />
            </div>

            {form.role === 'seller' ? (
              <div>
                <label className="block text-xs font-bold text-textSecondary">Store / Business Name *</label>
                <input
                  name="business_name"
                  required
                  value={form.business_name}
                  onChange={handleChange}
                  placeholder="e.g. Metro Tech Rentals"
                  className="rm-input mt-1"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-textSecondary">
                  KYC / ID Number <span className="text-brand-accentDark font-normal">(Encrypted)</span>
                </label>
                <input
                  name="gov_id"
                  value={form.gov_id}
                  onChange={handleChange}
                  placeholder="Optional (e.g. DL / PAN)"
                  className="rm-input mt-1"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-textSecondary">
                Address <span className="text-brand-accentDark font-normal">(AES-256-GCM Encrypted at Rest)</span>
              </label>
              <input
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="Full residential or pickup address"
                className="rm-input mt-1"
              />
            </div>

            <div className="sm:col-span-2 pt-1">
              <button type="submit" disabled={submitting} className="rm-btn-cta w-full py-3">
                <UserPlus className="h-4 w-4" />
                {submitting
                  ? 'Encrypting & Creating Account...'
                  : form.role === 'seller'
                  ? 'Register as RentMate Seller'
                  : 'Create Customer Account'}
              </button>
              <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-textSecondary">
                <Lock className="h-3 w-3 text-brand-accentDark" />
                Protected by Argon2id hashing &amp; AES-256-GCM database encryption
              </p>
            </div>
          </form>

          <p className="mt-5 text-center text-sm text-textSecondary">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-brand-primary hover:underline">
              Login here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
