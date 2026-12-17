import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CreditCard,
  Heart,
  History,
  KeyRound,
  Lock,
  PackageCheck,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import ProductCard from '../components/ProductCard';
import { LoadingSpinner } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatDate, formatDateTime, formatINR, statusBadgeClass } from '../utils/format';

export default function CustomerDashboardPage() {
  const { user, updateProfile } = useAuth();
  const { wishlist, fetchWishlist, showToast } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'active';

  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  // Profile form
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    city: user?.city || '',
    phone: user?.phone || '',
    address: user?.address || '',
    gov_id: user?.gov_id || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password form
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });
  const [savingPw, setSavingPw] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [bRes, pRes] = await Promise.all([api.get('/bookings/mine'), api.get('/payments/mine')]);
      setBookings(bRes.data.bookings || []);
      setPayments(pRes.data.payments || []);
      await fetchWishlist();
    } catch (err) {
      showToast(getApiError(err, 'Could not load dashboard data'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        city: user.city || '',
        phone: user.phone || '',
        address: user.address || '',
        gov_id: user.gov_id || '',
      });
    }
  }, [user]);

  const handleCancelBooking = async (booking) => {
    if (
      !window.confirm(
        `Cancel booking ${booking.booking_code} for "${booking.product_name}"? Refund will be calculated per RentMate cancellation policy.`
      )
    ) {
      return;
    }
    setCancellingId(booking.id);
    try {
      const { data } = await api.post(`/bookings/${booking.id}/cancel`);
      showToast(data.message);
      await loadData();
    } catch (err) {
      showToast(getApiError(err, 'Unable to cancel booking'), 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const data = await updateProfile(profileForm);
      showToast(data.message || 'Profile saved securely!');
    } catch (err) {
      showToast(getApiError(err, 'Profile update failed'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      const { data } = await api.post('/auth/change-password', pwForm);
      showToast(data.message);
      setPwForm({ current_password: '', new_password: '' });
    } catch (err) {
      showToast(getApiError(err, 'Password update failed'), 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const activeBookings = bookings.filter((b) => ['confirmed', 'active', 'pending'].includes(b.status));
  const previousBookings = bookings.filter((b) => ['completed', 'cancelled'].includes(b.status));

  const tabs = [
    { id: 'active', label: `Active Rentals (${activeBookings.length})`, icon: PackageCheck },
    { id: 'bookings', label: `All Bookings (${bookings.length})`, icon: History },
    { id: 'wishlist', label: `Wishlist (${wishlist.count})`, icon: Heart },
    { id: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
    { id: 'profile', label: 'Profile & Security', icon: User },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primaryDark p-6 text-white shadow">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
            Customer Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-extrabold">Hello, {user?.name}</h1>
          <p className="mt-0.5 text-xs text-brand-primaryPale">
            Track your active rentals, manage bookings, view payments, and update encrypted profile details.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="rounded-lg bg-white/15 px-4 py-2 text-center backdrop-blur">
            <p className="text-xl font-extrabold">{activeBookings.length}</p>
            <p className="text-[11px] text-brand-primaryPale">Active Rentals</p>
          </div>
          <div className="rounded-lg bg-white/15 px-4 py-2 text-center backdrop-blur">
            <p className="text-xl font-extrabold">{wishlist.count}</p>
            <p className="text-[11px] text-brand-primaryPale">Saved Wishlist</p>
          </div>
          <div className="rounded-lg bg-white/15 px-4 py-2 text-center backdrop-blur">
            <p className="text-xl font-extrabold">
              {formatINR(payments.reduce((acc, p) => acc + Number(p.amount || 0), 0))}
            </p>
            <p className="text-[11px] text-brand-primaryPale">Total Paid</p>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="mb-5 flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSearchParams({ tab: t.id })}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
                active
                  ? 'bg-brand-primary text-white shadow'
                  : 'bg-white text-textSecondary border border-brand-border hover:border-brand-primary hover:text-brand-primary'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your account..." />
      ) : (
        <>
          {/* Active Rentals & All Bookings Tabs */}
          {(activeTab === 'active' || activeTab === 'bookings') && (
            <div className="space-y-4">
              {(activeTab === 'active' ? activeBookings : bookings).length === 0 ? (
                <div className="rm-card p-10 text-center">
                  <p className="text-base font-bold text-textPrimary">
                    {activeTab === 'active' ? 'No active rentals right now' : 'No rental bookings yet'}
                  </p>
                  <p className="mt-1 text-xs text-textSecondary">
                    Start renting laptops, bikes, furniture, or PS5 consoles today!
                  </p>
                  <Link to="/products" className="rm-btn-primary mt-4">
                    Explore Catalog
                  </Link>
                </div>
              ) : (
                (activeTab === 'active' ? activeBookings : bookings).map((b) => (
                  <div
                    key={b.id}
                    className="rm-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center"
                  >
                    <img
                      src={b.product_image}
                      alt={b.product_name}
                      className="h-24 w-full rounded-lg object-cover bg-brand-surfaceHover sm:w-28 shrink-0"
                    />
                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand-primary">
                          {b.booking_code}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusBadgeClass(
                            b.status
                          )}`}
                        >
                          {b.status}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${statusBadgeClass(
                            b.payment_status
                          )}`}
                        >
                          Payment: {b.payment_status}
                        </span>
                      </div>
                      <Link
                        to={`/products/${b.product_id}`}
                        className="block text-base font-bold text-textPrimary hover:text-brand-primary"
                      >
                        {b.product_name}
                      </Link>
                      <div className="flex flex-wrap gap-4 text-xs text-textSecondary">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-brand-primary" />
                          {formatDate(b.start_date)} → {formatDate(b.end_date)} ({b.duration_days}{' '}
                          days)
                        </span>
                        <span>Owner: {b.seller_name}</span>
                        {b.delivery_address && (
                          <span className="truncate max-w-xs">Deliver to: {b.delivery_address}</span>
                        )}
                      </div>
                      {b.refund_note && (
                        <p className="text-xs font-medium text-brand-error">{b.refund_note}</p>
                      )}
                    </div>

                    <div className="flex flex-col items-end justify-between gap-2 border-t border-brand-border pt-3 sm:border-t-0 sm:pt-0">
                      <div className="text-right">
                        <p className="text-lg font-extrabold text-textPrimary">
                          {formatINR(b.total_amount)}
                        </p>
                        <p className="text-[11px] text-textSecondary">
                          Rent {formatINR(b.rental_amount)} + Dep {formatINR(b.security_deposit)}
                        </p>
                      </div>
                      {['pending', 'confirmed'].includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b)}
                          disabled={cancellingId === b.id}
                          className="inline-flex items-center gap-1 rounded-md border border-brand-border bg-brand-errorPale px-3 py-1.5 text-xs font-bold text-brand-error hover:bg-brand-errorPale transition"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {cancellingId === b.id ? 'Cancelling...' : 'Cancel Booking'}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              {activeTab === 'active' && previousBookings.length > 0 && (
                <div className="pt-4">
                  <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-textSecondary">
                    Previous Rentals ({previousBookings.length})
                  </h3>
                  <div className="space-y-3">
                    {previousBookings.map((b) => (
                      <div key={b.id} className="rm-card flex items-center justify-between gap-4 p-4 opacity-90">
                        <div>
                          <span className="font-mono text-xs text-textSecondary">{b.booking_code}</span>
                          <p className="font-bold text-textPrimary">{b.product_name}</p>
                          <p className="text-xs text-textSecondary">
                            {formatDate(b.start_date)} – {formatDate(b.end_date)} • {formatINR(b.total_amount)}
                          </p>
                        </div>
                        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${statusBadgeClass(b.status)}`}>
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Wishlist Tab */}
          {activeTab === 'wishlist' && (
            <div>
              {wishlist.products.length === 0 ? (
                <div className="rm-card p-10 text-center text-sm text-textSecondary">
                  No items saved in your wishlist yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {wishlist.products.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Payment History Tab */}
          {activeTab === 'payments' && (
            <div className="rm-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-brand-surfaceHover text-xs font-bold uppercase text-textSecondary">
                    <tr>
                      <th className="px-4 py-3">Payment ID</th>
                      <th className="px-4 py-3">Booking Code(s)</th>
                      <th className="px-4 py-3">Rental</th>
                      <th className="px-4 py-3">Deposit</th>
                      <th className="px-4 py-3">Total Paid</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border text-xs">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-textSecondary">
                          No payment records yet.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id} className="hover:bg-brand-surfaceHover">
                          <td className="px-4 py-3 font-mono font-semibold text-brand-primary">
                            {p.razorpay_payment_id}
                          </td>
                          <td className="px-4 py-3 font-semibold text-textPrimary">
                            {(p.booking_codes || []).join(', ')}
                          </td>
                          <td className="px-4 py-3">{formatINR(p.rental_amount)}</td>
                          <td className="px-4 py-3">{formatINR(p.security_deposit)}</td>
                          <td className="px-4 py-3 font-bold text-textPrimary">
                            {formatINR(p.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                                p.status
                              )}`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-textSecondary">
                            {formatDateTime(p.created_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Profile & Security Tab */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form onSubmit={handleProfileSave} className="rm-card space-y-4 p-6 lg:col-span-7">
                <div className="flex items-center justify-between border-b border-brand-border pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-textPrimary">Account Details</h2>
                    <p className="text-xs text-textSecondary">
                      Sensitive PII fields are encrypted at rest with AES-256-GCM
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-accentPale px-2.5 py-1 text-xs font-bold text-brand-accentDark border border-brand-border">
                    <ShieldCheck className="h-3.5 w-3.5" /> Encrypted at Rest
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-textSecondary">Full Name</label>
                    <input
                      value={profileForm.name}
                      onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                      className="rm-input mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-textSecondary">Email (Read-Only)</label>
                    <input value={user?.email || ''} disabled className="rm-input mt-1 bg-brand-surfaceHover" />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-textSecondary">
                      <Lock className="h-3 w-3 text-brand-accentDark" /> Phone (AES-256-GCM)
                    </label>
                    <input
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                      className="rm-input mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-textSecondary">City</label>
                    <input
                      value={profileForm.city}
                      onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))}
                      className="rm-input mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-1 text-xs font-bold text-textSecondary">
                      <Lock className="h-3 w-3 text-brand-accentDark" /> Delivery Address (AES-256-GCM)
                    </label>
                    <textarea
                      rows={2}
                      value={profileForm.address}
                      onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                      className="rm-input mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-1 text-xs font-bold text-textSecondary">
                      <Lock className="h-3 w-3 text-brand-accentDark" /> Government KYC ID (AES-256-GCM)
                    </label>
                    <input
                      value={profileForm.gov_id}
                      onChange={(e) => setProfileForm((f) => ({ ...f, gov_id: e.target.value }))}
                      className="rm-input mt-1"
                    />
                  </div>
                </div>

                <button type="submit" disabled={savingProfile} className="rm-btn-primary">
                  {savingProfile ? 'Encrypting & Saving...' : 'Save Encrypted Profile'}
                </button>
              </form>

              <form onSubmit={handlePasswordChange} className="rm-card space-y-4 p-6 lg:col-span-5 h-fit">
                <div className="flex items-center gap-2 border-b border-brand-border pb-3">
                  <KeyRound className="h-5 w-5 text-brand-primary" />
                  <div>
                    <h2 className="text-lg font-extrabold text-textPrimary">Change Password</h2>
                    <p className="text-xs text-textSecondary">Secured with Argon2id one-way hashing</p>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Current Password</label>
                  <input
                    type="password"
                    required
                    value={pwForm.current_password}
                    onChange={(e) => setPwForm((f) => ({ ...f, current_password: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">New Password</label>
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={pwForm.new_password}
                    onChange={(e) => setPwForm((f) => ({ ...f, new_password: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <button type="submit" disabled={savingPw} className="rm-btn-secondary w-full">
                  {savingPw ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
