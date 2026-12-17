import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  User,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { categories, cart, wishlist, showToast } = useStore();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchRef = useRef(null);
  const accountRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggest(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/products', { params: { search: trimmed, limit: 6 } });
        setSuggestions(data.products || []);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setShowSuggest(false);
    navigate(`/products${query.trim() ? `?search=${encodeURIComponent(query.trim())}` : ''}`);
  };

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileMenuOpen(false);
    await logout();
    showToast('Logged out safely.', 'info');
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 shadow-nav">
      {/* Main Flipkart-style Blue Bar */}
      <div className="bg-brand-primary text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:gap-5 sm:px-6">
          {/* Logo */}
          <Link to="/" className="group flex shrink-0 items-center gap-2.5 py-1.5 leading-none">
            <img
              src="/logo.png"
              alt="RentMate Logo"
              className="h-12 w-auto object-contain transition-transform duration-200 group-hover:scale-105 filter drop-shadow-md"
            />
          </Link>

          {/* Search Bar */}
          <div ref={searchRef} className="relative flex-1 max-w-2xl">
            <form onSubmit={handleSearchSubmit} className="flex items-center">
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSuggest(true);
                }}
                onFocus={() => setShowSuggest(true)}
                placeholder="Search laptops, PS5, Royal Enfield, cameras, furniture..."
                className="w-full rounded-l-md bg-white px-4 py-2 text-sm text-textPrimary placeholder-brand-textMuted focus:outline-none"
                aria-label="Search rental products"
              />
              <button
                type="submit"
                className="flex items-center justify-center rounded-r-md bg-white px-3.5 py-2 text-brand-primary hover:bg-brand-primaryPale transition"
                aria-label="Submit search"
              >
                <Search className="h-5 w-5" />
              </button>
            </form>

            {/* Instant Suggestions */}
            {showSuggest && query.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-full mt-1 overflow-hidden rounded-lg border border-brand-border bg-white text-textPrimary shadow-xl z-50">
                {suggestions.length === 0 ? (
                  <div className="px-4 py-3 text-sm text-textSecondary">
                    Press Enter to search for &ldquo;{query}&rdquo;
                  </div>
                ) : (
                  <ul className="divide-y divide-brand-border">
                    {suggestions.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSuggest(false);
                            setQuery('');
                            navigate(`/products/${item.id}`);
                          }}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-brand-primaryPale/70 transition"
                        >
                          <img
                            src={item.images?.[0]}
                            alt={item.name}
                            className="h-10 w-10 rounded object-cover bg-brand-surfaceHover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-textPrimary">{item.name}</p>
                            <p className="text-xs text-textSecondary">
                              in <span className="text-brand-primary font-medium">{item.category_name}</span> •{' '}
                              {item.location}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-bold text-brand-primary">
                            {formatINR(item.price_daily)}/day
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Desktop Action Items */}
          <div className="hidden items-center gap-4 lg:flex shrink-0">
            {/* Become a Seller / Seller Studio */}
            {user?.role === 'seller' ? (
              <Link
                to="/seller"
                className="flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20 transition"
              >
                <Store className="h-4 w-4 text-brand-primary" />
                Seller Studio
              </Link>
            ) : user?.role === 'admin' ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/admin"
                  className="flex items-center gap-1.5 rounded-md bg-brand-primary px-3 py-1.5 text-sm font-extrabold text-textPrimary hover:bg-brand-primaryLight transition shadow-sm"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Admin Panel
                </Link>
                <Link
                  to="/admin/security"
                  className="flex items-center gap-1.5 rounded-md bg-white/15 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/25 transition"
                >
                  <ShieldCheck className="h-4 w-4 text-brand-accentDark" />
                  Security Lab
                </Link>
              </div>
            ) : (
              <Link
                to={isAuthenticated ? '/seller' : '/register?role=seller'}
                className="flex items-center gap-1.5 text-sm font-semibold text-white hover:text-brand-primary transition"
              >
                <Store className="h-4 w-4" />
                Become a Seller
              </Link>
            )}

            {/* Account Dropdown */}
            <div ref={accountRef} className="relative">
              {isAuthenticated ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountOpen((o) => !o)}
                    className="flex items-center gap-1.5 rounded-md bg-white px-3.5 py-1.5 text-sm font-bold text-brand-primary shadow-sm hover:bg-brand-primaryPale transition"
                  >
                    <User className="h-4 w-4" />
                    <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  {accountOpen && (
                    <div className="absolute right-0 top-full mt-2 w-60 overflow-hidden rounded-lg border border-brand-border bg-white text-textPrimary shadow-xl z-50 animate-fade-in">
                      <div className="border-b border-brand-border bg-brand-surfaceHover px-4 py-3">
                        <p className="truncate text-sm font-bold text-textPrimary">{user.name}</p>
                        <p className="truncate text-xs text-textSecondary">{user.email}</p>
                        <span className="mt-1 inline-block rounded-full bg-brand-primaryPale px-2 py-0.5 text-[11px] font-semibold uppercase text-brand-primary">
                          {user.role}
                        </span>
                      </div>
                      <div className="py-1.5">
                        <Link
                          to="/dashboard"
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-brand-primaryPale hover:text-brand-primary"
                        >
                          <LayoutDashboard className="h-4 w-4" />
                          Customer Dashboard
                        </Link>
                        {(user.role === 'seller' || user.role === 'admin') && (
                          <Link
                            to="/seller"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-brand-primaryPale hover:text-brand-primary"
                          >
                            <Store className="h-4 w-4" />
                            Seller Dashboard
                          </Link>
                        )}
                        {user.role === 'admin' && (
                          <>
                            <Link
                              to="/admin"
                              onClick={() => setAccountOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-brand-primaryPale hover:text-brand-primary"
                            >
                              <Package className="h-4 w-4" />
                              Admin Console
                            </Link>
                            <Link
                              to="/admin/security"
                              onClick={() => setAccountOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2 text-sm font-semibold text-brand-accentDark hover:bg-brand-accentPale"
                            >
                              <ShieldCheck className="h-4 w-4" />
                              AES-256 Security Lab
                            </Link>
                          </>
                        )}
                        <Link
                          to="/wishlist"
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-brand-primaryPale hover:text-brand-primary"
                        >
                          <Heart className="h-4 w-4" />
                          My Wishlist ({wishlist.count})
                        </Link>
                      </div>
                      <div className="border-t border-brand-border py-1.5">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2.5 px-4 py-2 text-sm font-medium text-brand-error hover:bg-brand-errorPale"
                        >
                          <LogOut className="h-4 w-4" />
                          Logout
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <Link
                  to="/login"
                  className="rounded-md bg-white px-5 py-1.5 text-sm font-bold text-brand-primary shadow-sm hover:bg-brand-primaryPale transition"
                >
                  Login
                </Link>
              )}
            </div>

            {/* Wishlist Icon */}
            <Link
              to="/wishlist"
              className="relative flex items-center gap-1.5 text-sm font-semibold hover:text-brand-primary transition"
              title="Wishlist"
            >
              <Heart className="h-5 w-5" />
              <span>Wishlist</span>
              {wishlist.count > 0 && (
                <span className="absolute -top-2 left-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] font-extrabold text-textPrimary">
                  {wishlist.count}
                </span>
              )}
            </Link>

            {/* Cart Icon */}
            <Link
              to="/cart"
              className="relative flex items-center gap-1.5 text-sm font-semibold hover:text-brand-primary transition"
              title="Rental Cart"
            >
              <ShoppingCart className="h-5 w-5" />
              <span>Cart</span>
              {cart.item_count > 0 && (
                <span className="absolute -top-2 left-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] font-extrabold text-white">
                  {cart.item_count}
                </span>
              )}
            </Link>
          </div>

          {/* Mobile Quick Cart + Hamburger */}
          <div className="flex items-center gap-3 lg:hidden">
            <Link to="/cart" className="relative p-1" aria-label="Cart">
              <ShoppingCart className="h-6 w-6" />
              {cart.item_count > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] font-bold">
                  {cart.item_count}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-md p-1.5 hover:bg-white/10"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Category Ribbon (Flipkart-style secondary white bar) */}
      <nav className="border-b border-brand-border bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto no-scrollbar px-4 py-2 sm:px-6">
          <Link
            to="/products"
            className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-textSecondary hover:bg-brand-primaryPale hover:text-brand-primary transition sm:text-sm"
          >
            All Rentals
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              to={`/products?category=${cat.slug}`}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-textSecondary hover:bg-brand-primaryPale hover:text-brand-primary transition sm:text-sm"
            >
              {cat.name}
            </Link>
          ))}
          <Link
            to="/products?deals=true"
            className="ml-auto shrink-0 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100 transition sm:text-sm"
          >
            Top Deals %
          </Link>
        </div>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-b border-brand-border bg-white px-4 py-4 shadow-lg lg:hidden animate-fade-in">
          <div className="flex flex-col gap-2">
            {isAuthenticated ? (
              <>
                <div className="rounded-md bg-brand-primaryPale px-3 py-2">
                  <p className="text-sm font-bold text-textPrimary">{user.name}</p>
                  <p className="text-xs text-textSecondary">{user.email} ({user.role})</p>
                </div>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md px-3 py-2 text-sm font-medium text-textSecondary hover:bg-brand-surfaceHover"
                >
                  Customer Dashboard
                </Link>
                {(user.role === 'seller' || user.role === 'admin') && (
                  <Link
                    to="/seller"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-md px-3 py-2 text-sm font-medium text-textSecondary hover:bg-brand-surfaceHover"
                  >
                    Seller Dashboard
                  </Link>
                )}
                {user.role === 'admin' && (
                  <>
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-md px-3 py-2 text-sm font-medium text-textSecondary hover:bg-brand-surfaceHover"
                    >
                      Admin Dashboard
                    </Link>
                    <Link
                      to="/admin/security"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-md px-3 py-2 text-sm font-semibold text-brand-accentDark hover:bg-brand-accentPale"
                    >
                      AES-256 Security Dashboard
                    </Link>
                  </>
                )}
                <Link
                  to="/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md px-3 py-2 text-sm font-medium text-textSecondary hover:bg-brand-surfaceHover"
                >
                  Wishlist ({wishlist.count})
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md px-3 py-2 text-left text-sm font-semibold text-brand-error hover:bg-brand-errorPale"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rm-btn-primary flex-1"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rm-btn-secondary flex-1"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
