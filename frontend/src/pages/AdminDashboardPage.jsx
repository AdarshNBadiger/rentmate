import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  BarChart3,
  Calendar,
  CreditCard,
  Database,
  Edit3,
  Eye,
  FolderKanban,
  IndianRupee,
  Lock,
  Menu,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { LoadingSpinner } from '../components/ProtectedRoute';
import { SecurityDashboardPanel } from './SecurityDashboardPage';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatDate, formatDateTime, formatINR, statusBadgeClass } from '../utils/format';

const EMPTY_PRODUCT_FORM = {
  name: '',
  brand: '',
  category_slug: 'electronics',
  description: '',
  price_daily: '',
  price_weekly: '',
  price_monthly: '',
  security_deposit: '',
  stock_count: 2,
  location: 'Bengaluru',
  is_available: true,
  is_trending: false,
  is_best_deal: false,
  images: [],
  imageUrlInput: '',
};

export default function AdminDashboardPage() {
  const { user: currentAdmin } = useAuth();
  const { categories, fetchCategories, showToast } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get('section') || 'overview';

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Core data across all 9 MongoDB collections
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState(null);
  const [reviews, setReviews] = useState([]);

  // MongoDB live inspector state
  const [dbInspector, setDbInspector] = useState(null);
  const [selectedCollection, setSelectedCollection] = useState('users');
  const [dbLoading, setDbLoading] = useState(false);

  // Search & Filter states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('all');
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('all');
  const [reviewSearch, setReviewSearch] = useState('');

  // Modals
  const [inspectUserModal, setInspectUserModal] = useState(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Category create & inline edit
  const [catForm, setCatForm] = useState({ name: '', subtitle: '', description: '', image: '' });
  const [editingCatId, setEditingCatId] = useState(null);
  const [savingCat, setSavingCat] = useState(false);

  const setSection = (sec) => {
    setSearchParams({ section: sec });
    setSidebarOpen(false);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ovRes, uRes, pRes, bRes, payRes, revRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/users'),
        api.get('/admin/products'),
        api.get('/admin/bookings'),
        api.get('/admin/payments'),
        api.get('/admin/reviews'),
      ]);
      setOverview(ovRes.data);
      setUsers(uRes.data.users || []);
      setProducts(pRes.data.products || []);
      setBookings(bRes.data.bookings || []);
      setPayments(payRes.data.payments || []);
      setPaymentSummary(payRes.data.summary || null);
      setReviews(revRes.data.reviews || []);
      await fetchCategories();
    } catch (err) {
      showToast(getApiError(err, 'Failed to load Admin Panel data'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadDbInspector = async (col = selectedCollection) => {
    setDbLoading(true);
    try {
      const { data } = await api.get('/admin/database-inspector', {
        params: { collection: col, limit: 30 },
      });
      setDbInspector(data);
    } catch (err) {
      showToast(getApiError(err, 'Could not inspect database'), 'error');
    } finally {
      setDbLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (activeSection === 'database') {
      loadDbInspector(selectedCollection);
    }
  }, [activeSection, selectedCollection]);

  // --- USER ACTIONS ---
  const handleUpdateUser = async (u, payload, msg) => {
    try {
      await api.patch(`/admin/users/${u.id}`, payload);
      showToast(msg || 'User updated.');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Action failed'), 'error');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Permanently delete user "${u.name}" (${u.email})?`)) return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      showToast('User deleted.', 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Delete failed'), 'error');
    }
  };

  // --- PRODUCT ACTIONS ---
  const openCreateProduct = () => {
    setEditingProductId(null);
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      category_slug: categories[0]?.slug || 'electronics',
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p) => {
    setEditingProductId(p.id);
    setProductForm({
      name: p.name,
      brand: p.brand || '',
      category_slug: p.category_slug,
      description: p.description,
      price_daily: p.price_daily,
      price_weekly: p.price_weekly,
      price_monthly: p.price_monthly,
      security_deposit: p.security_deposit,
      stock_count: p.stock_count || 1,
      location: p.location || 'Bengaluru',
      is_available: p.is_available,
      is_trending: Boolean(p.is_trending),
      is_best_deal: Boolean(p.is_best_deal),
      images: p.images || [],
      imageUrlInput: '',
    });
    setProductModalOpen(true);
  };

  const handleProductFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/products/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setProductForm((f) => ({ ...f, images: [...f.images, data.url] }));
      showToast(`Image uploaded (${data.storage})`);
    } catch (err) {
      showToast(getApiError(err, 'Upload failed'), 'error');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    const payload = {
      name: productForm.name,
      brand: productForm.brand,
      category_slug: productForm.category_slug,
      description: productForm.description,
      price_daily: Number(productForm.price_daily),
      price_weekly: Number(productForm.price_weekly),
      price_monthly: Number(productForm.price_monthly),
      security_deposit: Number(productForm.security_deposit),
      stock_count: Number(productForm.stock_count) || 1,
      location: productForm.location,
      is_available: productForm.is_available,
      is_trending: productForm.is_trending,
      is_best_deal: productForm.is_best_deal,
      images: productForm.images,
    };
    try {
      if (editingProductId) {
        await api.put(`/products/${editingProductId}`, payload);
        showToast('Product updated!');
      } else {
        await api.post('/products', payload);
        showToast('New product published to catalog!');
      }
      setProductModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Save failed'), 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductFlag = async (p, field) => {
    try {
      await api.put(`/products/${p.id}`, { [field]: !p[field] });
      showToast('Product updated.');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Update failed'), 'error');
    }
  };

  const handleDeleteProduct = async (p) => {
    if (!window.confirm(`Delete product "${p.name}" permanently?`)) return;
    try {
      await api.delete(`/products/${p.id}`);
      showToast('Product removed.', 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Delete failed'), 'error');
    }
  };

  // --- BOOKING ACTIONS ---
  const handleBookingStatus = async (bookingId, status) => {
    try {
      await api.patch(`/bookings/${bookingId}/status`, { status });
      showToast(`Booking status changed to ${status}`);
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Status update failed'), 'error');
    }
  };

  // --- CATEGORY ACTIONS ---
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      if (editingCatId) {
        await api.put(`/categories/${editingCatId}`, catForm);
        showToast('Category updated!');
      } else {
        await api.post('/categories', catForm);
        showToast('Category created!');
      }
      setCatForm({ name: '', subtitle: '', description: '', image: '' });
      setEditingCatId(null);
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Category save failed'), 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await api.delete(`/categories/${cat.id}`);
      showToast('Category deleted.', 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Delete failed'), 'error');
    }
  };

  // --- REVIEW MODERATION ---
  const handleDeleteReview = async (rev) => {
    if (!window.confirm(`Remove review "${rev.title}" by ${rev.user_name}?`)) return;
    try {
      await api.delete(`/admin/reviews/${rev.id}`);
      showToast('Review removed & rating updated.', 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err, 'Could not delete review'), 'error');
    }
  };

  // Filtered Lists
  const filteredUsers = users.filter((u) => {
    const matchRole =
      activeSection === 'sellers'
        ? u.role === 'seller'
        : userRoleFilter === 'all' || u.role === userRoleFilter;
    const q = userSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.city?.toLowerCase().includes(q) ||
      u.business_name?.toLowerCase().includes(q);
    return matchRole && matchQ;
  });

  const filteredProducts = products.filter((p) => {
    const matchCat = productCatFilter === 'all' || p.category_slug === productCatFilter;
    const q = productSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      p.name?.toLowerCase().includes(q) ||
      p.brand?.toLowerCase().includes(q) ||
      p.seller_name?.toLowerCase().includes(q) ||
      p.location?.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const filteredBookings = bookings.filter((b) => {
    const matchSt = bookingStatusFilter === 'all' || b.status === bookingStatusFilter;
    const q = bookingSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      b.booking_code?.toLowerCase().includes(q) ||
      b.product_name?.toLowerCase().includes(q) ||
      b.customer_name?.toLowerCase().includes(q) ||
      b.customer_email?.toLowerCase().includes(q);
    return matchSt && matchQ;
  });

  const filteredReviews = reviews.filter((r) => {
    const q = reviewSearch.trim().toLowerCase();
    return (
      !q ||
      r.product_name?.toLowerCase().includes(q) ||
      r.user_name?.toLowerCase().includes(q) ||
      r.title?.toLowerCase().includes(q) ||
      r.comment?.toLowerCase().includes(q)
    );
  });

  const navItems = [
    { id: 'overview', label: 'Dashboard Overview', icon: BarChart3, badge: null },
    { id: 'users', label: 'All Users & Roles', icon: Users, badge: users.length },
    { id: 'sellers', label: 'Seller Partners', icon: Store, badge: users.filter((u) => u.role === 'seller').length },
    { id: 'products', label: 'Products Catalog', icon: Package, badge: products.length },
    { id: 'orders', label: 'Rental Orders', icon: Calendar, badge: bookings.length },
    { id: 'payments', label: 'Payments & Revenue', icon: CreditCard, badge: payments.length },
    { id: 'categories', label: 'Categories', icon: FolderKanban, badge: categories.length },
    { id: 'reviews', label: 'Reviews Moderation', icon: MessageSquare, badge: reviews.length },
    { id: 'database', label: 'MongoDB Explorer', icon: Database, badge: '9' },
    { id: 'security', label: 'AES-256 Security Lab', icon: ShieldCheck, badge: 'GCM' },
  ];

  const activeNav = navItems.find((n) => n.id === activeSection) || navItems[0];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* Top Admin Control Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-brand-primary via-brand-primaryDark to-brand-primary px-5 py-4 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="rounded-lg bg-white/10 p-2 hover:bg-white/20 lg:hidden"
            aria-label="Toggle admin menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-brand-primary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-textPrimary">
                RENTMATE ADMIN PANEL
              </span>
              {overview?.stats?.database_mode && (
                <span className="rounded bg-brand-accent/20 px-2 py-0.5 text-[10px] font-bold text-brand-accentDark border border-brand-accent">
                  DB: {overview.stats.database_mode}
                </span>
              )}
            </div>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">{activeNav.label}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Data
          </button>
          <button
            type="button"
            onClick={openCreateProduct}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-primary px-3.5 py-2 text-xs font-extrabold text-textPrimary hover:bg-brand-primaryLight transition shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add Product
          </button>
          <Link
            to="/admin/security"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
          >
            <ShieldCheck className="h-4 w-4 text-brand-accentDark" /> Full Security Lab
          </Link>
        </div>
      </div>

      {/* Main Split: Left Sidebar + Right Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Navigation Sidebar */}
        <aside className={`lg:col-span-3 xl:col-span-2 ${sidebarOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="rm-card sticky top-28 overflow-hidden">
            <div className="border-b border-brand-border bg-brand-surfaceHover px-4 py-3">
              <p className="text-xs font-extrabold text-textPrimary truncate">{currentAdmin?.name}</p>
              <p className="text-[11px] text-textSecondary truncate">{currentAdmin?.email}</p>
            </div>
            <nav className="p-2 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-bold transition ${
                      active
                        ? 'bg-brand-primary text-white shadow-sm'
                        : 'text-textSecondary hover:bg-brand-primaryPale hover:text-brand-primary'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== null && (
                      <span
                        className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                          active ? 'bg-white/20 text-white' : 'bg-brand-surfaceHover text-textSecondary'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-brand-border bg-brand-surfaceHover p-3 text-[11px] text-textSecondary">
              <p className="flex items-center gap-1 font-bold text-brand-accentDark">
                <Lock className="h-3.5 w-3.5" /> Full Project RBAC Active
              </p>
              <p className="mt-0.5">Controls all 9 MongoDB collections &amp; AES-256-GCM crypto.</p>
            </div>
          </div>
        </aside>

        {/* Right Main Content */}
        <div className="lg:col-span-9 xl:col-span-10 min-w-0">
          {loading ? (
            <LoadingSpinner label="Loading RentMate Admin Panel..." />
          ) : (
            <>
              {/* 1. OVERVIEW */}
              {activeSection === 'overview' && overview && (
                <div className="space-y-6 animate-fade-in">
                  <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    <StatCard
                      label="Rental Revenue"
                      value={formatINR(overview.stats.total_revenue)}
                      sub={`Total GMV: ${formatINR(overview.stats.total_volume)} • Deposits: ${formatINR(overview.stats.deposits_held)}`}
                      icon={IndianRupee}
                      accent="text-brand-accentDark"
                    />
                    <StatCard
                      label="Rental Orders"
                      value={overview.stats.total_bookings}
                      sub={`${overview.stats.active_bookings} active/confirmed • ${overview.stats.total_payments} payments`}
                      icon={Calendar}
                      accent="text-brand-primary"
                    />
                    <StatCard
                      label="Platform Users"
                      value={overview.stats.total_users}
                      sub={`${overview.stats.total_customers} customers • ${overview.stats.total_sellers} sellers • ${overview.stats.total_admins} admin`}
                      icon={Users}
                      accent="text-indigo-600"
                    />
                    <StatCard
                      label="Catalog & Security"
                      value={overview.stats.total_products}
                      sub={`${overview.stats.total_categories} categories • ${overview.stats.total_reviews} reviews • ${overview.stats.total_security_logs} logs`}
                      icon={Package}
                      accent="text-brand-primary"
                    />
                  </div>

                  {/* Quick Management Shortcuts */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: 'Inspect MongoDB (9 Collections)', sec: 'database', icon: Database, color: 'bg-brand-primaryPale text-brand-primary border-brand-border' },
                      { label: 'AES-256-GCM Security Lab', sec: 'security', icon: ShieldCheck, color: 'bg-brand-accentPale text-brand-accentDark border-brand-border' },
                      { label: 'Payments & Revenue Ledger', sec: 'payments', icon: CreditCard, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
                      { label: 'Moderate Customer Reviews', sec: 'reviews', icon: MessageSquare, color: 'bg-amber-50 text-amber-800 border-amber-200' },
                    ].map((q) => {
                      const Icon = q.icon;
                      return (
                        <button
                          key={q.sec}
                          type="button"
                          onClick={() => setSection(q.sec)}
                          className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-xs font-bold transition hover:shadow-md ${q.color}`}
                        >
                          <Icon className="h-5 w-5 shrink-0" />
                          <span>{q.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Charts & Status Breakdown */}
                  <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                    <div className="rm-card p-5 xl:col-span-6">
                      <h2 className="text-base font-extrabold text-textPrimary">
                        Products Distribution by Category
                      </h2>
                      <div className="mt-4 space-y-3">
                        {overview.category_breakdown.map((c) => {
                          const pct = Math.min(
                            100,
                            Math.max(
                              8,
                              (c.product_count / Math.max(1, overview.stats.total_products)) * 100 * 3
                            )
                          );
                          return (
                            <div key={c.slug}>
                              <div className="flex justify-between text-xs font-semibold text-textSecondary">
                                <span>{c.name}</span>
                                <span className="font-bold text-brand-primary">{c.product_count} items</span>
                              </div>
                              <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-brand-surfaceHover">
                                <div
                                  className="h-full rounded-full bg-brand-primary transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rm-card p-5 xl:col-span-6">
                      <h2 className="text-base font-extrabold text-textPrimary">
                        Booking Status Breakdown
                      </h2>
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {Object.entries(overview.booking_status_breakdown || {}).map(([st, cnt]) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setBookingStatusFilter(st);
                              setSection('orders');
                            }}
                            className="rounded-lg border border-brand-border bg-brand-surfaceHover p-3 text-left hover:border-brand-primary transition"
                          >
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                                st
                              )}`}
                            >
                              {st}
                            </span>
                            <p className="mt-2 text-2xl font-extrabold text-textPrimary">{cnt}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Recent Orders */}
                  <div className="rm-card p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-base font-extrabold text-textPrimary">Recent Rental Orders</h2>
                      <button
                        type="button"
                        onClick={() => setSection('orders')}
                        className="text-xs font-bold text-brand-primary hover:underline"
                      >
                        Manage All Orders →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
                          <tr>
                            <th className="px-3 py-2.5">Code</th>
                            <th className="px-3 py-2.5">Product</th>
                            <th className="px-3 py-2.5">Customer</th>
                            <th className="px-3 py-2.5">Window</th>
                            <th className="px-3 py-2.5">Total</th>
                            <th className="px-3 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-border">
                          {overview.recent_bookings.map((b) => (
                            <tr key={b.id} className="hover:bg-brand-surfaceHover">
                              <td className="px-3 py-2.5 font-mono font-bold text-brand-primary">{b.booking_code}</td>
                              <td className="px-3 py-2.5 font-semibold max-w-[200px] truncate">{b.product_name}</td>
                              <td className="px-3 py-2.5 text-textSecondary">{b.customer_name}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                {formatDate(b.start_date)} → {formatDate(b.end_date)}
                              </td>
                              <td className="px-3 py-2.5 font-bold">{formatINR(b.total_amount)}</td>
                              <td className="px-3 py-2.5">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(b.status)}`}>
                                  {b.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 2 & 3. USERS & SELLERS */}
              {(activeSection === 'users' || activeSection === 'sellers') && (
                <div className="space-y-4 animate-fade-in">
                  <div className="rm-card flex flex-wrap items-center gap-3 p-4">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-textMuted" />
                      <input
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by name, email, city, or store..."
                        className="rm-input pl-9 py-2 text-xs"
                      />
                    </div>
                    {activeSection === 'users' && (
                      <select
                        value={userRoleFilter}
                        onChange={(e) => setUserRoleFilter(e.target.value)}
                        className="rounded-md border border-brand-borderDark bg-white px-3 py-2 text-xs font-semibold"
                      >
                        <option value="all">All Roles ({users.length})</option>
                        <option value="customer">Customers</option>
                        <option value="seller">Sellers</option>
                        <option value="admin">Admins</option>
                      </select>
                    )}
                  </div>

                  <div className="rm-card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
                          <tr>
                            <th className="px-4 py-3">User &amp; Email</th>
                            <th className="px-4 py-3">Role</th>
                            <th className="px-4 py-3">City / Store</th>
                            <th className="px-4 py-3">Decrypted Phone</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-border">
                          {filteredUsers.map((u) => {
                            const isSelf = u.id === currentAdmin?.id;
                            return (
                              <tr key={u.id} className="hover:bg-brand-surfaceHover">
                                <td className="px-4 py-3">
                                  <p className="font-bold text-textPrimary">{u.name}</p>
                                  <p className="text-[11px] text-textSecondary">{u.email}</p>
                                </td>
                                <td className="px-4 py-3">
                                  <select
                                    disabled={isSelf}
                                    value={u.role}
                                    onChange={(e) =>
                                      handleUpdateUser(u, { role: e.target.value }, `Role changed to ${e.target.value}`)
                                    }
                                    className="rounded border border-brand-borderDark bg-white px-2 py-1 text-xs font-bold uppercase disabled:opacity-60"
                                  >
                                    <option value="customer">Customer</option>
                                    <option value="seller">Seller</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-medium text-textPrimary">{u.business_name || u.city || '—'}</p>
                                  {u.pii_encrypted && (
                                    <span className="text-[10px] font-semibold text-brand-accentDark">
                                      AES-256-GCM Protected
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 font-mono text-textSecondary">{u.phone || '—'}</td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      u.is_active
                                        ? 'bg-brand-accentPale text-brand-accent'
                                        : 'bg-brand-errorPale text-brand-error'
                                    }`}
                                  >
                                    {u.is_active ? 'Active' : 'Suspended'}
                                  </span>
                                  {u.role === 'seller' && u.is_verified_seller && (
                                    <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-brand-primaryPale px-2 py-0.5 text-[10px] font-bold text-brand-primary">
                                      <BadgeCheck className="h-3 w-3" /> Verified
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap space-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setInspectUserModal(u)}
                                    className="inline-flex items-center gap-1 rounded bg-brand-surfaceHover px-2 py-1 font-bold text-textSecondary hover:bg-brand-primaryPale hover:text-brand-primary"
                                    title="View authorized decrypted profile"
                                  >
                                    <Eye className="h-3.5 w-3.5" /> PII
                                  </button>
                                  {u.role === 'seller' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateUser(
                                          u,
                                          { is_verified_seller: !u.is_verified_seller },
                                          'Seller verification updated.'
                                        )
                                      }
                                      className="rounded bg-brand-primaryPale px-2 py-1 font-bold text-brand-primary hover:bg-brand-primaryPale"
                                    >
                                      {u.is_verified_seller ? 'Unverify' : 'Verify'}
                                    </button>
                                  )}
                                  {!isSelf && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateUser(
                                            u,
                                            { is_active: !u.is_active },
                                            `${u.name} ${!u.is_active ? 'activated' : 'suspended'}.`
                                          )
                                        }
                                        className={`rounded px-2 py-1 font-bold ${
                                          u.is_active
                                            ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                            : 'bg-brand-accentPale text-brand-accentDark hover:bg-brand-accentPale'
                                        }`}
                                      >
                                        {u.is_active ? 'Suspend' : 'Activate'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteUser(u)}
                                        className="rounded p-1 text-brand-error hover:bg-brand-errorPale"
                                        title="Delete user"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. PRODUCTS CATALOG */}
              {activeSection === 'products' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="rm-card flex flex-wrap items-center gap-3 p-4">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-textMuted" />
                      <input
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Search products by name, brand, seller, city..."
                        className="rm-input pl-9 py-2 text-xs"
                      />
                    </div>
                    <select
                      value={productCatFilter}
                      onChange={(e) => setProductCatFilter(e.target.value)}
                      className="rounded-md border border-brand-borderDark bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={openCreateProduct} className="rm-btn-primary py-2 text-xs">
                      <Plus className="h-4 w-4" /> Add Product
                    </button>
                  </div>

                  <div className="rm-card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
                          <tr>
                            <th className="px-4 py-3">Product</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Rates (D / W / M)</th>
                            <th className="px-4 py-3">Homepage Flags</th>
                            <th className="px-4 py-3">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-border">
                          {filteredProducts.map((p) => (
                            <tr key={p.id} className="hover:bg-brand-surfaceHover">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  <img src={p.images?.[0]} alt="" className="h-10 w-10 rounded object-cover bg-brand-surfaceHover shrink-0" />
                                  <div className="min-w-0">
                                    <Link
                                      to={`/products/${p.id}`}
                                      className="font-bold text-textPrimary hover:text-brand-primary block truncate max-w-[230px]"
                                    >
                                      {p.name}
                                    </Link>
                                    <p className="text-[11px] text-textSecondary">
                                      {p.seller_name} • {p.location} • Stock: {p.stock_count}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-medium">{p.category_name}</td>
                              <td className="px-4 py-3 whitespace-nowrap font-semibold">
                                {formatINR(p.price_daily)} / {formatINR(p.price_weekly)} / {formatINR(p.price_monthly)}
                              </td>
                              <td className="px-4 py-3 space-x-1 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleToggleProductFlag(p, 'is_trending')}
                                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                    p.is_trending ? 'bg-brand-primary text-white' : 'bg-brand-surfaceHover text-textSecondary'
                                  }`}
                                >
                                  Trending
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleProductFlag(p, 'is_recommended')}
                                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                    p.is_recommended ? 'bg-indigo-600 text-white' : 'bg-brand-surfaceHover text-textSecondary'
                                  }`}
                                >
                                  Rec
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleProductFlag(p, 'is_best_deal')}
                                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                    p.is_best_deal ? 'bg-brand-accent text-white' : 'bg-brand-surfaceHover text-textSecondary'
                                  }`}
                                >
                                  Deal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleProductFlag(p, 'is_available')}
                                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                    p.is_available ? 'bg-brand-primaryPale text-brand-primary' : 'bg-brand-errorPale text-brand-error'
                                  }`}
                                >
                                  {p.is_available ? 'Active' : 'Paused'}
                                </button>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap space-x-1">
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(p)}
                                  className="rounded p-1.5 text-brand-primary hover:bg-brand-primaryPale"
                                  title="Edit product"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p)}
                                  className="rounded p-1.5 text-brand-error hover:bg-brand-errorPale"
                                  title="Delete product"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. RENTAL ORDERS */}
              {activeSection === 'orders' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="rm-card flex flex-wrap items-center gap-3 p-4">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-textMuted" />
                      <input
                        value={bookingSearch}
                        onChange={(e) => setBookingSearch(e.target.value)}
                        placeholder="Search by booking code, product, or customer..."
                        className="rm-input pl-9 py-2 text-xs"
                      />
                    </div>
                    <select
                      value={bookingStatusFilter}
                      onChange={(e) => setBookingStatusFilter(e.target.value)}
                      className="rounded-md border border-brand-borderDark bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="all">All Statuses</option>
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div className="rm-card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
                          <tr>
                            <th className="px-4 py-3">Code</th>
                            <th className="px-4 py-3">Product</th>
                            <th className="px-4 py-3">Customer &amp; Delivery Address</th>
                            <th className="px-4 py-3">Rental Window</th>
                            <th className="px-4 py-3">Total (Rent+Dep)</th>
                            <th className="px-4 py-3">Update Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-border">
                          {filteredBookings.map((b) => (
                            <tr key={b.id} className="hover:bg-brand-surfaceHover">
                              <td className="px-4 py-3 font-mono font-bold text-brand-primary">{b.booking_code}</td>
                              <td className="px-4 py-3 font-semibold max-w-[190px] truncate">{b.product_name}</td>
                              <td className="px-4 py-3">
                                <p className="font-bold text-textPrimary">{b.customer_name}</p>
                                <p className="text-[11px] text-textSecondary">{b.customer_email}</p>
                                {b.delivery_address && (
                                  <p className="text-[10px] text-brand-accentDark truncate max-w-[200px]" title={b.delivery_address}>
                                    Decrypted Addr: {b.delivery_address}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {formatDate(b.start_date)} → {formatDate(b.end_date)} ({b.duration_days}d)
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <p className="font-bold text-textPrimary">{formatINR(b.total_amount)}</p>
                                <p className="text-[10px] text-textSecondary">
                                  {formatINR(b.rental_amount)} + {formatINR(b.security_deposit)} dep
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <select
                                  value={b.status}
                                  onChange={(e) => handleBookingStatus(b.id, e.target.value)}
                                  className="rounded border border-brand-borderDark bg-white px-2 py-1 text-xs font-semibold"
                                >
                                  <option value="pending">Pending</option>
                                  <option value="confirmed">Confirmed</option>
                                  <option value="active">Active</option>
                                  <option value="completed">Completed</option>
                                  <option value="cancelled">Cancelled</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 6. PAYMENTS & REVENUE LEDGER */}
              {activeSection === 'payments' && (
                <div className="space-y-4 animate-fade-in">
                  {paymentSummary && (
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                      <StatCard label="Transactions" value={paymentSummary.total_transactions} sub="Razorpay Test Mode" icon={CreditCard} accent="text-brand-primary" />
                      <StatCard label="Gross Volume (GMV)" value={formatINR(paymentSummary.total_volume)} sub="Rent + Deposits" icon={IndianRupee} accent="text-textPrimary" />
                      <StatCard label="Net Rental Revenue" value={formatINR(paymentSummary.total_rental_revenue)} sub="Earned Rental Fees" icon={IndianRupee} accent="text-brand-accentDark" />
                      <StatCard label="Security Deposits" value={formatINR(paymentSummary.total_deposits_collected)} sub="100% Refundable Pool" icon={ShieldCheck} accent="text-indigo-600" />
                    </div>
                  )}

                  <div className="rm-card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
                          <tr>
                            <th className="px-4 py-3">Payment ID</th>
                            <th className="px-4 py-3">Order ID</th>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Bookings</th>
                            <th className="px-4 py-3">Rental</th>
                            <th className="px-4 py-3">Deposit</th>
                            <th className="px-4 py-3">Total</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-border">
                          {payments.map((pay) => (
                            <tr key={pay.id} className="hover:bg-brand-surfaceHover">
                              <td className="px-4 py-3 font-mono font-bold text-brand-primary">{pay.razorpay_payment_id}</td>
                              <td className="px-4 py-3 font-mono text-textSecondary">{pay.razorpay_order_id}</td>
                              <td className="px-4 py-3 font-medium">{pay.user_email}</td>
                              <td className="px-4 py-3 font-mono">{(pay.booking_codes || []).join(', ')}</td>
                              <td className="px-4 py-3 font-semibold text-brand-accentDark">{formatINR(pay.rental_amount)}</td>
                              <td className="px-4 py-3">{formatINR(pay.security_deposit)}</td>
                              <td className="px-4 py-3 font-extrabold text-textPrimary">{formatINR(pay.amount)}</td>
                              <td className="px-4 py-3">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(pay.status)}`}>
                                  {pay.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-textSecondary whitespace-nowrap">{formatDateTime(pay.created_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 7. CATEGORIES */}
              {activeSection === 'categories' && (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 animate-fade-in">
                  <form onSubmit={handleSaveCategory} className="rm-card space-y-3 p-5 xl:col-span-4 h-fit">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-extrabold text-textPrimary">
                        {editingCatId ? 'Edit Category' : 'Add New Category'}
                      </h2>
                      {editingCatId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(null);
                            setCatForm({ name: '', subtitle: '', description: '', image: '' });
                          }}
                          className="text-xs font-semibold text-textSecondary hover:text-textPrimary"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-textSecondary">Category Name *</label>
                      <input
                        required
                        value={catForm.name}
                        onChange={(e) => setCatForm((c) => ({ ...c, name: e.target.value }))}
                        placeholder="e.g. Musical Instruments"
                        className="rm-input mt-1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-textSecondary">Subtitle</label>
                      <input
                        value={catForm.subtitle}
                        onChange={(e) => setCatForm((c) => ({ ...c, subtitle: e.target.value }))}
                        placeholder="Guitars, Keyboards, Amps"
                        className="rm-input mt-1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-textSecondary">Description</label>
                      <textarea
                        rows={2}
                        value={catForm.description}
                        onChange={(e) => setCatForm((c) => ({ ...c, description: e.target.value }))}
                        placeholder="Short category summary..."
                        className="rm-input mt-1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-textSecondary">Image URL</label>
                      <input
                        type="url"
                        value={catForm.image}
                        onChange={(e) => setCatForm((c) => ({ ...c, image: e.target.value }))}
                        placeholder="https://images.unsplash.com/..."
                        className="rm-input mt-1"
                      />
                    </div>
                    <button type="submit" disabled={savingCat} className="rm-btn-primary w-full">
                      <Plus className="h-4 w-4" />
                      {savingCat ? 'Saving...' : editingCatId ? 'Update Category' : 'Create Category'}
                    </button>
                  </form>

                  <div className="rm-card p-5 xl:col-span-8">
                    <h2 className="mb-3 text-base font-extrabold text-textPrimary">
                      All Categories ({categories.length})
                    </h2>
                    <div className="divide-y divide-brand-border">
                      {categories.map((cat) => (
                        <div key={cat.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img src={cat.image} alt={cat.name} className="h-12 w-12 rounded-lg object-cover shrink-0" />
                            <div className="min-w-0">
                              <p className="font-bold text-textPrimary text-sm">{cat.name}</p>
                              <p className="text-xs text-textSecondary truncate">
                                {cat.subtitle} • <strong>{cat.product_count} products</strong>
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setCatForm({
                                  name: cat.name,
                                  subtitle: cat.subtitle || '',
                                  description: cat.description || '',
                                  image: cat.image || '',
                                });
                              }}
                              className="rounded p-1.5 text-brand-primary hover:bg-brand-primaryPale"
                              title="Edit category"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              className="rounded p-1.5 text-brand-error hover:bg-brand-errorPale"
                              title="Delete category"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 8. CUSTOMER REVIEWS MODERATION */}
              {activeSection === 'reviews' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="rm-card p-4">
                    <div className="relative max-w-md">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-textMuted" />
                      <input
                        value={reviewSearch}
                        onChange={(e) => setReviewSearch(e.target.value)}
                        placeholder="Search reviews by product, user, or text..."
                        className="rm-input pl-9 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {filteredReviews.map((rev) => (
                      <div key={rev.id} className="rm-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-start">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-0.5 rounded bg-brand-accent px-1.5 py-0.5 text-xs font-bold text-white">
                              {rev.rating}.0 <Star className="h-3 w-3 fill-white" />
                            </span>
                            <span className="text-sm font-bold text-textPrimary">{rev.title}</span>
                            {rev.verified_rental && (
                              <span className="text-[11px] font-semibold text-brand-primary">✓ Verified Rental</span>
                            )}
                          </div>
                          <p className="text-xs text-textSecondary">{rev.comment}</p>
                          <p className="text-[11px] text-textSecondary">
                            By <strong>{rev.user_name}</strong> on{' '}
                            <Link to={`/products/${rev.product_id}`} className="text-brand-primary hover:underline font-medium">
                              {rev.product_name}
                            </Link>{' '}
                            • {formatDateTime(rev.created_at)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(rev)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-brand-border bg-brand-errorPale px-3 py-1.5 text-xs font-bold text-brand-error hover:bg-brand-errorPale"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 9. LIVE MONGODB COLLECTION EXPLORER */}
              {activeSection === 'database' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="rm-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-extrabold text-textPrimary">
                          <Database className="h-5 w-5 text-brand-primary" />
                          Live MongoDB Collection Explorer
                        </h2>
                        <p className="text-xs text-textSecondary">
                          Inspect all 9+ MongoDB collections live (shows Argon2id password hashes &amp; AES-256-GCM encrypted fields at rest).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadDbInspector(selectedCollection)}
                        className="rm-btn-secondary py-1.5 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Refresh Collection
                      </button>
                    </div>

                    {/* Collection Selector Pills */}
                    {dbInspector?.collection_counts && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {Object.entries(dbInspector.collection_counts).map(([colName, count]) => (
                          <button
                            key={colName}
                            type="button"
                            onClick={() => setSelectedCollection(colName)}
                            className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition ${
                              selectedCollection === colName
                                ? 'border-brand-primary bg-brand-primary text-white shadow-sm'
                                : 'border-brand-border bg-brand-surfaceHover text-textSecondary hover:border-brand-primary'
                            }`}
                          >
                            {colName} <span className="ml-1 opacity-75">({count})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* JSON Documents Output */}
                  <div className="rm-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-brand-border bg-textPrimary px-4 py-2.5 text-xs text-textSecondary">
                      <span className="font-mono font-bold">
                        db.{selectedCollection}.find({"{}"}) — {dbInspector?.documents?.length || 0} document(s)
                      </span>
                      <span className="rounded bg-brand-accent/20 px-2 py-0.5 text-[10px] font-bold text-brand-accentDark">
                        Engine: {dbInspector?.database_mode || 'mongodb'}
                      </span>
                    </div>
                    {dbLoading ? (
                      <LoadingSpinner label={`Querying db.${selectedCollection}...`} />
                    ) : (
                      <pre className="max-h-[540px] overflow-auto bg-[#0b1120] p-4 font-mono text-xs leading-relaxed text-brand-accentDark">
                        {JSON.stringify(dbInspector?.documents || [], null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              )}

              {/* 10. AES-256-GCM SECURITY LAB */}
              {activeSection === 'security' && <SecurityDashboardPanel />}
            </>
          )}
        </div>
      </div>

      {/* Authorized Decrypted User PII Modal */}
      {inspectUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-textPrimary/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-textPrimary">
                <ShieldCheck className="h-5 w-5 text-brand-accentDark" />
                Authorized Decrypted User Profile
              </h3>
              <button type="button" onClick={() => setInspectUserModal(null)} className="p-1 text-textSecondary">
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="rounded-lg bg-brand-surfaceHover p-2.5">
                <dt className="text-textSecondary">Full Name &amp; Role</dt>
                <dd className="font-bold text-textPrimary">
                  {inspectUserModal.name} ({inspectUserModal.role.toUpperCase()})
                </dd>
              </div>
              <div className="rounded-lg bg-brand-surfaceHover p-2.5">
                <dt className="text-textSecondary">Email</dt>
                <dd className="font-mono font-semibold text-textPrimary">{inspectUserModal.email}</dd>
              </div>
              <div className="rounded-lg border border-brand-border bg-brand-accentPale/70 p-2.5">
                <dt className="font-semibold text-brand-accentDark">Phone (AES-256-GCM Decrypted)</dt>
                <dd className="font-mono font-bold text-textPrimary">{inspectUserModal.phone || 'Not provided'}</dd>
              </div>
              <div className="rounded-lg border border-brand-border bg-brand-accentPale/70 p-2.5">
                <dt className="font-semibold text-brand-accentDark">Address (AES-256-GCM Decrypted)</dt>
                <dd className="font-semibold text-textPrimary">{inspectUserModal.address || 'Not provided'}</dd>
              </div>
              <div className="rounded-lg border border-brand-border bg-brand-accentPale/70 p-2.5">
                <dt className="font-semibold text-brand-accentDark">Government KYC ID (AES-256-GCM Decrypted)</dt>
                <dd className="font-mono font-bold text-textPrimary">{inspectUserModal.gov_id || 'Not provided'}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => setInspectUserModal(null)}
              className="rm-btn-primary mt-5 w-full"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Admin Add / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-textPrimary/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <h2 className="text-lg font-extrabold text-textPrimary">
                {editingProductId ? 'Edit Product (Admin)' : 'Add New Product to Marketplace'}
              </h2>
              <button type="button" onClick={() => setProductModalOpen(false)} className="p-1 text-textSecondary">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-textSecondary">Product Title *</label>
                  <input
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Brand</label>
                  <input
                    value={productForm.brand}
                    onChange={(e) => setProductForm((f) => ({ ...f, brand: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Category *</label>
                  <select
                    value={productForm.category_slug}
                    onChange={(e) => setProductForm((f) => ({ ...f, category_slug: e.target.value }))}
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
                    value={productForm.price_daily}
                    onChange={(e) => setProductForm((f) => ({ ...f, price_daily: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Weekly Rate (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={productForm.price_weekly}
                    onChange={(e) => setProductForm((f) => ({ ...f, price_weekly: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Monthly Rate (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={productForm.price_monthly}
                    onChange={(e) => setProductForm((f) => ({ ...f, price_monthly: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Security Deposit (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.security_deposit}
                    onChange={(e) => setProductForm((f) => ({ ...f, security_deposit: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">City *</label>
                  <input
                    required
                    value={productForm.location}
                    onChange={(e) => setProductForm((f) => ({ ...f, location: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Stock</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.stock_count}
                    onChange={(e) => setProductForm((f) => ({ ...f, stock_count: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-textSecondary">Description *</label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={productForm.description}
                    onChange={(e) => setProductForm((f) => ({ ...f, description: e.target.value }))}
                    className="rm-input mt-1"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-4 text-xs font-semibold text-textSecondary">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={productForm.is_trending}
                      onChange={(e) => setProductForm((f) => ({ ...f, is_trending: e.target.checked }))}
                    />
                    Feature in Trending
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={productForm.is_best_deal}
                      onChange={(e) => setProductForm((f) => ({ ...f, is_best_deal: e.target.checked }))}
                    />
                    Feature in Best Deals
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={productForm.is_available}
                      onChange={(e) => setProductForm((f) => ({ ...f, is_available: e.target.checked }))}
                    />
                    Available Now
                  </label>
                </div>

                {/* Image upload */}
                <div className="sm:col-span-2 space-y-2 rounded-lg border border-brand-border bg-brand-surfaceHover p-3">
                  <label className="block text-xs font-bold text-textSecondary">Product Images</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="rm-btn-secondary cursor-pointer py-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingImg ? 'Uploading...' : 'Upload Image'}
                      <input type="file" accept="image/*" onChange={handleProductFileUpload} className="hidden" />
                    </label>
                    <input
                      type="url"
                      value={productForm.imageUrlInput}
                      onChange={(e) => setProductForm((f) => ({ ...f, imageUrlInput: e.target.value }))}
                      placeholder="Or paste image URL..."
                      className="rm-input flex-1 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const url = productForm.imageUrlInput.trim();
                        if (url) {
                          setProductForm((f) => ({ ...f, images: [...f.images, url], imageUrlInput: '' }));
                        }
                      }}
                      className="rm-btn-primary py-1.5 text-xs"
                    >
                      Add URL
                    </button>
                  </div>
                  {productForm.images.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {productForm.images.map((url, i) => (
                        <div key={i} className="relative h-14 w-16 overflow-hidden rounded border">
                          <img src={url} alt="" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm((f) => ({ ...f, images: f.images.filter((_, idx) => idx !== i) }))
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

              <div className="flex justify-end gap-2 border-t border-brand-border pt-4">
                <button type="button" onClick={() => setProductModalOpen(false)} className="rm-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={savingProduct} className="rm-btn-cta">
                  {savingProduct ? 'Saving...' : editingProductId ? 'Save Changes' : 'Publish Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, icon: Icon, accent }) {
  return (
    <div className="rm-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-textSecondary">{label}</span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <p className="mt-2 text-2xl font-extrabold text-textPrimary">{value}</p>
      <p className="mt-0.5 text-[11px] text-textSecondary truncate" title={sub}>
        {sub}
      </p>
    </div>
  );
}
