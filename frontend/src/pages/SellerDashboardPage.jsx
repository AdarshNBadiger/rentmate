import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  IndianRupee,
  Package,
  Plus,
  Store,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { LoadingSpinner } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatDate, formatINR, statusBadgeClass } from '../utils/format';

const EMPTY_FORM = {
  name: '',
  brand: '',
  category_slug: 'electronics',
  description: '',
  price_daily: '',
  price_weekly: '',
  price_monthly: '',
  security_deposit: '',
  stock_count: 1,
  location: 'Bengaluru',
  is_available: true,
  images: [],
  imageUrlInput: '',
};

export default function SellerDashboardPage() {
  const { user, becomeSeller } = useAuth();
  const { categories, showToast } = useStore();

  const [activeTab, setActiveTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [stats, setStats] = useState({
    total_earnings: 0,
    active_rentals: 0,
    pending_requests: 0,
    completed_rentals: 0,
    total_bookings: 0,
  });
  const [loading, setLoading] = useState(true);

  // Add / Edit Product modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Customer -> Seller upgrade form
  const [upgradeForm, setUpgradeForm] = useState({
    business_name: '',
    city: user?.city || 'Bengaluru',
    phone: user?.phone || '',
    gov_id: '',
  });
  const [upgrading, setUpgrading] = useState(false);

  const isSellerOrAdmin = user?.role === 'seller' || user?.role === 'admin';

  const loadSellerData = async () => {
    if (!isSellerOrAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [pRes, bRes] = await Promise.all([
        api.get('/products/seller/mine'),
        api.get('/bookings/seller'),
      ]);
      setProducts(pRes.data.products || []);
      setBookings(bRes.data.bookings || []);
      if (bRes.data.stats) setStats(bRes.data.stats);
    } catch (err) {
      showToast(getApiError(err, 'Could not load seller data'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSellerData();
  }, [isSellerOrAdmin]);

  const handleUpgrade = async (e) => {
    e.preventDefault();
    setUpgrading(true);
    try {
      const data = await becomeSeller(upgradeForm);
      showToast(data.message);
    } catch (err) {
      showToast(getApiError(err, 'Could not activate seller account'), 'error');
    } finally {
      setUpgrading(false);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      category_slug: categories[0]?.slug || 'electronics',
      location: user?.city || 'Bengaluru',
    });
    setModalOpen(true);
  };

  const openEditModal = (prod) => {
    setEditingId(prod.id);
    setForm({
      name: prod.name,
      brand: prod.brand || '',
      category_slug: prod.category_slug,
      description: prod.description,
      price_daily: prod.price_daily,
      price_weekly: prod.price_weekly,
      price_monthly: prod.price_monthly,
      security_deposit: prod.security_deposit,
      stock_count: prod.stock_count || 1,
      location: prod.location || 'Bengaluru',
      is_available: prod.is_available,
      images: prod.images || [],
      imageUrlInput: '',
    });
    setModalOpen(true);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/products/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm((f) => ({ ...f, images: [...f.images, data.url] }));
      showToast(`Image uploaded (${data.storage})!`);
    } catch (err) {
      showToast(getApiError(err, 'Image upload failed'), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const url = form.imageUrlInput.trim();
    if (!url) return;
    setForm((f) => ({ ...f, images: [...f.images, url], imageUrlInput: '' }));
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name,
      brand: form.brand,
      category_slug: form.category_slug,
      description: form.description,
      price_daily: Number(form.price_daily),
      price_weekly: Number(form.price_weekly),
      price_monthly: Number(form.price_monthly),
      security_deposit: Number(form.security_deposit),
      stock_count: Number(form.stock_count) || 1,
      location: form.location,
      is_available: form.is_available,
      images: form.images,
    };

    try {
      if (editingId) {
        await api.put(`/products/${editingId}`, payload);
        showToast('Product updated successfully!');
      } else {
        await api.post('/products', payload);
        showToast('New rental product listed!');
      }
      setModalOpen(false);
      await loadSellerData();
    } catch (err) {
      showToast(getApiError(err, 'Could not save product'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (prod) => {
    try {
      await api.put(`/products/${prod.id}`, { is_available: !prod.is_available });
      showToast(`Marked as ${!prod.is_available ? 'Available' : 'Paused'}`);
      await loadSellerData();
    } catch (err) {
      showToast(getApiError(err, 'Update failed'), 'error');
    }
  };

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Delete "${prod.name}" permanently?`)) return;
    try {
      await api.delete(`/products/${prod.id}`);
      showToast('Product deleted.', 'info');
      await loadSellerData();
    } catch (err) {
      showToast(getApiError(err, 'Delete failed'), 'error');
    }
  };

  const handleUpdateBookingStatus = async (bookingId, status) => {
    try {
      await api.patch(`/bookings/${bookingId}/status`, { status });
      showToast(`Booking marked as ${status}.`);
      await loadSellerData();
    } catch (err) {
      showToast(getApiError(err, 'Could not update booking'), 'error');
    }
  };

  // Seller onboarding screen for customers
  if (!isSellerOrAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="rm-card p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-primaryPale text-brand-primary">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-textPrimary">
            Activate Your RentMate Seller Studio
          </h1>
          <p className="mt-1.5 text-sm text-textSecondary">
            List your gadgets, vehicles, furniture, or appliances and start earning recurring rental income safely.
          </p>
          <form onSubmit={handleUpgrade} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-textSecondary">Business / Store Name *</label>
              <input
                required
                value={upgradeForm.business_name}
                onChange={(e) => setUpgradeForm((f) => ({ ...f, business_name: e.target.value }))}
                placeholder="e.g. Urban Gear Rentals"
                className="rm-input mt-1"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-textSecondary">City *</label>
                <input
                  required
                  value={upgradeForm.city}
                  onChange={(e) => setUpgradeForm((f) => ({ ...f, city: e.target.value }))}
                  className="rm-input mt-1"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-textSecondary">Phone (Encrypted)</label>
                <input
                  value={upgradeForm.phone}
                  onChange={(e) => setUpgradeForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="rm-input mt-1"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-textSecondary">GSTIN / PAN (AES-256 Encrypted)</label>
              <input
                value={upgradeForm.gov_id}
                onChange={(e) => setUpgradeForm((f) => ({ ...f, gov_id: e.target.value }))}
                placeholder="Optional verification ID"
                className="rm-input mt-1"
              />
            </div>
            <button type="submit" disabled={upgrading} className="rm-btn-cta w-full py-3">
              {upgrading ? 'Activating...' : 'Become a Verified Seller'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primary p-6 text-white shadow">
        <div>
          <span className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-brand-primary">
            <Store className="h-3.5 w-3.5" /> RENTMATE SELLER STUDIO
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold">
            {user?.business_name || user?.name}
          </h1>
          <p className="text-xs text-brand-primaryPale">
            Manage rental listings, upload photos, approve bookings &amp; track earnings
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-extrabold text-textPrimary shadow hover:bg-brand-primaryLight transition"
        >
          <Plus className="h-4 w-4" />
          Add New Product
        </button>
      </div>

      {/* Earnings & KPI Strip */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rm-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-textSecondary">
            <span>Rental Earnings</span>
            <IndianRupee className="h-4 w-4 text-brand-accentDark" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-brand-accentDark">
            {formatINR(stats.total_earnings)}
          </p>
        </div>
        <div className="rm-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-textSecondary">
            <span>Listed Products</span>
            <Package className="h-4 w-4 text-brand-primary" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-textPrimary">{products.length}</p>
        </div>
        <div className="rm-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-textSecondary">
            <span>Active Rentals</span>
            <CheckCircle2 className="h-4 w-4 text-brand-primary" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-textPrimary">{stats.active_rentals}</p>
        </div>
        <div className="rm-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-textSecondary">
            <span>Total Bookings</span>
            <Calendar className="h-4 w-4 text-brand-primary" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-textPrimary">{stats.total_bookings}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
            activeTab === 'products'
              ? 'bg-brand-primary text-white shadow'
              : 'bg-white text-textSecondary border border-brand-border'
          }`}
        >
          My Rental Products ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
            activeTab === 'requests'
              ? 'bg-brand-primary text-white shadow'
              : 'bg-white text-textSecondary border border-brand-border'
          }`}
        >
          Rental Requests &amp; Orders ({bookings.length})
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading Seller Studio..." />
      ) : activeTab === 'products' ? (
        products.length === 0 ? (
          <div className="rm-card p-12 text-center">
            <p className="font-bold text-textPrimary">You haven&apos;t listed any products yet.</p>
            <button type="button" onClick={openCreateModal} className="rm-btn-primary mt-4">
              <Plus className="h-4 w-4" /> List Your First Product
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {products.map((p) => (
              <div key={p.id} className="rm-card flex gap-4 p-4">
                <img
                  src={p.images?.[0]}
                  alt={p.name}
                  className="h-28 w-28 shrink-0 rounded-lg object-cover bg-brand-surfaceHover"
                />
                <div className="flex flex-1 flex-col justify-between min-w-0">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-bold text-textPrimary">{p.name}</h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.is_available
                            ? 'bg-brand-accentPale text-brand-accentDark'
                            : 'bg-slate-200 text-textSecondary'
                        }`}
                      >
                        {p.is_available ? 'Available' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs text-textSecondary">
                      {p.category_name} • {p.location} • Stock: {p.stock_count}
                    </p>
                    <p className="mt-1.5 text-xs font-semibold text-textPrimary">
                      Day: <span className="text-brand-primary">{formatINR(p.price_daily)}</span> •
                      Wk: {formatINR(p.price_weekly)} • Mo: {formatINR(p.price_monthly)}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-border pt-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="inline-flex items-center gap-1 rounded bg-brand-surfaceHover px-2.5 py-1 text-xs font-semibold text-textSecondary hover:bg-brand-primaryPale hover:text-brand-primary"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(p)}
                      className="inline-flex items-center gap-1 rounded bg-brand-surfaceHover px-2.5 py-1 text-xs font-semibold text-textSecondary hover:bg-brand-primaryPale"
                    >
                      {p.is_available ? (
                        <ToggleRight className="h-4 w-4 text-brand-accentDark" />
                      ) : (
                        <ToggleLeft className="h-4 w-4 text-textMuted" />
                      )}
                      {p.is_available ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p)}
                      className="ml-auto inline-flex items-center gap-1 rounded bg-brand-errorPale px-2.5 py-1 text-xs font-semibold text-brand-error hover:bg-brand-errorPale"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="rm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Rental Earnings</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-textSecondary">
                      No rental bookings received yet.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-brand-surfaceHover">
                      <td className="px-4 py-3 font-mono font-bold text-brand-primary">
                        {b.booking_code}
                      </td>
                      <td className="px-4 py-3 font-semibold text-textPrimary max-w-[200px] truncate">
                        {b.product_name}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-textPrimary">{b.customer_name}</p>
                        <p className="text-[11px] text-textSecondary">{b.customer_email}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(b.start_date)} → {formatDate(b.end_date)} ({b.duration_days}d)
                      </td>
                      <td className="px-4 py-3 font-bold text-brand-accentDark">
                        {formatINR(b.rental_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                            b.status
                          )}`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={b.status}
                          onChange={(e) => handleUpdateBookingStatus(b.id, e.target.value)}
                          className="rounded border border-brand-borderDark bg-white px-2 py-1 text-xs font-semibold"
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="active">Active (Delivered)</option>
                          <option value="completed">Completed (Returned)</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-textPrimary/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <h2 className="text-lg font-extrabold text-textPrimary">
                {editingId ? 'Edit Rental Product' : 'Add New Rental Product'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-textSecondary">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-textSecondary">Product Title *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. DJI Mini 4 Pro Drone + Fly More Combo"
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Brand</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    placeholder="e.g. Apple, Sony, DJI"
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Category *</label>
                  <select
                    value={form.category_slug}
                    onChange={(e) => setForm((f) => ({ ...f, category_slug: e.target.value }))}
                    className="rm-input mt-1"
                  >
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-textSecondary">Daily Rate (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.price_daily}
                    onChange={(e) => setForm((f) => ({ ...f, price_daily: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Weekly Rate (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.price_weekly}
                    onChange={(e) => setForm((f) => ({ ...f, price_weekly: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Monthly Rate (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.price_monthly}
                    onChange={(e) => setForm((f) => ({ ...f, price_monthly: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Security Deposit (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.security_deposit}
                    onChange={(e) => setForm((f) => ({ ...f, security_deposit: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">City / Location *</label>
                  <input
                    required
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Stock Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={form.stock_count}
                    onChange={(e) => setForm((f) => ({ ...f, stock_count: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-textSecondary">Description *</label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Describe condition, included accessories, pickup/delivery details..."
                    className="rm-input mt-1"
                  />
                </div>

                {/* Product Image Upload (Cloudinary or Local) + URL */}
                <div className="sm:col-span-2 space-y-2 rounded-lg border border-brand-border bg-brand-surfaceHover p-3">
                  <label className="block text-xs font-bold text-textSecondary">
                    Product Images (Upload file or paste URL)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="rm-btn-secondary cursor-pointer py-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      {uploading ? 'Uploading...' : 'Upload Image File'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="url"
                      value={form.imageUrlInput}
                      onChange={(e) => setForm((f) => ({ ...f, imageUrlInput: e.target.value }))}
                      placeholder="Or paste https:// image URL..."
                      className="rm-input flex-1 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="rm-btn-primary py-1.5 text-xs"
                    >
                      Add URL
                    </button>
                  </div>
                  {form.images.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {form.images.map((url, idx) => (
                        <div key={idx} className="relative h-16 w-20 overflow-hidden rounded border">
                          <img src={url} alt="" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                images: f.images.filter((_, i) => i !== idx),
                              }))
                            }
                            className="absolute right-0.5 top-0.5 rounded-full bg-brand-error p-0.5 text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-brand-border pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rm-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rm-btn-cta">
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Rental Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
