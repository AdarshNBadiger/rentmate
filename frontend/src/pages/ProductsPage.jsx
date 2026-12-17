import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import api from '../api/client';
import ProductCard from '../components/ProductCard';
import { LoadingSpinner } from '../components/ProtectedRoute';
import { useStore } from '../context/StoreContext';

export default function ProductsPage() {
  const { categories } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [location, setLocation] = useState(searchParams.get('location') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('max_price') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const [dealsOnly, setDealsOnly] = useState(searchParams.get('deals') === 'true');
  const [availableOnly, setAvailableOnly] = useState(false);

  // Sync when URL query params change (e.g. clicking navbar category or searching)
  useEffect(() => {
    setSearch(searchParams.get('search') || '');
    setCategory(searchParams.get('category') || 'all');
    setDealsOnly(searchParams.get('deals') === 'true');
    setSort(searchParams.get('sort') || 'featured');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const params = { sort, limit: 80 };
        if (search.trim()) params.search = search.trim();
        if (category && category !== 'all') params.category = category;
        if (location.trim()) params.location = location.trim();
        if (maxPrice) params.max_price = Number(maxPrice);
        if (dealsOnly) params.deals = true;
        if (availableOnly) params.available_only = true;

        const { data } = await api.get('/products', { params });
        if (active) setProducts(data.products || []);
      } catch (err) {
        if (active) setError(err.userMessage || 'Could not load products.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [search, category, location, maxPrice, sort, dealsOnly, availableOnly]);

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setLocation('');
    setMaxPrice('');
    setSort('featured');
    setDealsOnly(false);
    setAvailableOnly(false);
    setSearchParams({});
  };

  const activeCategoryObj = categories.find((c) => c.slug === category);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Flipkart-style Filter Sidebar */}
        <aside className="lg:col-span-3">
          <div className="rm-card sticky top-28 space-y-5 p-5">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <div className="flex items-center gap-2 font-bold text-textPrimary">
                <Filter className="h-4 w-4 text-brand-primary" />
                Filters
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>

            {/* Keyword filter */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                Search Catalog
              </label>
              <div className="relative mt-1.5">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-textMuted" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Keyword or brand..."
                  className="rm-input pl-9"
                />
              </div>
            </div>

            {/* Category filter */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                Category
              </label>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setSearchParams({});
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition ${
                    category === 'all'
                      ? 'bg-brand-primaryPale font-bold text-brand-primary'
                      : 'text-textSecondary hover:bg-brand-surfaceHover'
                  }`}
                >
                  <span>All Categories</span>
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => {
                      setCategory(cat.slug);
                      setSearchParams({ category: cat.slug });
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition ${
                      category === cat.slug
                        ? 'bg-brand-primaryPale font-bold text-brand-primary'
                        : 'text-textSecondary hover:bg-brand-surfaceHover'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span className="text-xs text-textMuted">{cat.product_count}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Max Daily Price */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                Max Daily Rate (₹)
              </label>
              <input
                type="number"
                min="0"
                step="50"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="e.g. 1000"
                className="rm-input mt-1.5"
              />
            </div>

            {/* City */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                City / Location
              </label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="rm-input mt-1.5"
              >
                <option value="">All Cities</option>
                <option value="Bengaluru">Bengaluru</option>
                <option value="Mumbai">Mumbai</option>
                <option value="Delhi">Delhi</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Pune">Pune</option>
              </select>
            </div>

            {/* Checkboxes */}
            <div className="space-y-2 border-t border-brand-border pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-textSecondary">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-brand-borderDark text-brand-primary focus:ring-brand-primary"
                />
                Available Now Only
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-textSecondary">
                <input
                  type="checkbox"
                  checked={dealsOnly}
                  onChange={(e) => setDealsOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-brand-borderDark text-brand-primary focus:ring-brand-primary"
                />
                Best Deals &amp; Offers Only
              </label>
            </div>
          </div>
        </aside>

        {/* Right Product Grid */}
        <main className="lg:col-span-9">
          {/* Header & Sort Bar */}
          <div className="rm-card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h1 className="text-lg font-extrabold text-textPrimary">
                {activeCategoryObj
                  ? activeCategoryObj.name
                  : dealsOnly
                  ? 'Best Rental Deals & Special Offers'
                  : search
                  ? `Search Results for "${search}"`
                  : 'All Rental Products'}
              </h1>
              <p className="text-xs text-textSecondary">
                Showing {products.length} verified rental {products.length === 1 ? 'item' : 'items'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-textMuted" />
              <span className="text-xs font-semibold text-textSecondary">Sort By:</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="rounded-md border border-brand-borderDark bg-white px-3 py-1.5 text-xs font-semibold text-textPrimary focus:border-brand-primary focus:outline-none"
              >
                <option value="featured">Featured &amp; Popular</option>
                <option value="price_asc">Daily Rate: Low to High</option>
                <option value="price_desc">Daily Rate: High to Low</option>
                <option value="rating">Customer Rating</option>
                <option value="discount">Highest Discount</option>
                <option value="newest">Recently Added</option>
              </select>
            </div>
          </div>

          {loading ? (
            <LoadingSpinner label="Searching RentMate inventory..." />
          ) : error ? (
            <div className="rm-card p-8 text-center text-brand-error">{error}</div>
          ) : products.length === 0 ? (
            <div className="rm-card p-12 text-center">
              <h3 className="text-lg font-bold text-textPrimary">No matching rentals found</h3>
              <p className="mt-1 text-sm text-textSecondary">
                Try clearing some filters or searching for another product.
              </p>
              <button type="button" onClick={resetFilters} className="rm-btn-primary mt-4">
                Show All Rentals
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
