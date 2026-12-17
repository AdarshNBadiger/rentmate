import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Heart, MapPin, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';

export default function ProductCard({ product }) {
  const { isAuthenticated } = useAuth();
  const { isInWishlist, toggleWishlist } = useStore();
  const navigate = useNavigate();

  const wishlisted = isInWishlist(product.id);

  const handleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/products/${product.id}` } });
      return;
    }
    try {
      await toggleWishlist(product.id);
    } catch {
      // handled via toast
    }
  };

  return (
    <Link
      to={`/products/${product.id}`}
      className="group rm-card flex flex-col overflow-hidden hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300"
    >
      {/* Image Container */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-brand-surfaceHover">
        <img
          src={product.images?.[0]}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />

        {/* Discount Badge */}
        {product.discount_percent > 0 && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-brand-accent px-2 py-0.5 text-[11px] font-extrabold text-white shadow-md">
            {product.discount_percent}% OFF
          </span>
        )}

        {/* Availability overlay */}
        {!product.is_available && (
          <div className="absolute inset-0 flex items-center justify-center bg-textPrimary/55">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-textPrimary">
              Currently Rented Out
            </span>
          </div>
        )}

        {/* Wishlist Button */}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label="Toggle wishlist"
          className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-md backdrop-blur transition hover:scale-110 ${
            wishlisted ? 'text-brand-error' : 'text-textMuted hover:text-brand-error'
          }`}
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-rose-500' : ''}`} />
        </button>

        {/* Category Pill */}
        <span className="absolute bottom-2 left-2.5 rounded bg-textPrimary/75 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          {product.category_name}
        </span>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-textSecondary">
          <span className="flex items-center gap-1 truncate">
            <MapPin className="h-3 w-3 text-brand-primary shrink-0" />
            {product.location}
          </span>
          {product.seller_verified && (
            <span className="flex items-center gap-0.5 text-brand-primary font-semibold shrink-0">
              <BadgeCheck className="h-3.5 w-3.5" />
              Assured
            </span>
          )}
        </div>

        <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold text-textPrimary group-hover:text-brand-primary transition">
          {product.name}
        </h3>

        {/* Rating */}
        <div className="mt-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-0.5 rounded bg-brand-accent px-1.5 py-0.5 text-xs font-bold text-white">
            {Number(product.rating || 4.8).toFixed(1)}
            <Star className="h-3 w-3 fill-white" />
          </span>
          <span className="text-xs text-textSecondary">
            ({product.review_count || 0} {product.review_count === 1 ? 'review' : 'reviews'})
          </span>
        </div>

        {/* Pricing */}
        <div className="mt-auto pt-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-extrabold text-textPrimary">
              {formatINR(product.price_daily)}
              <span className="text-xs font-medium text-textSecondary">/day</span>
            </span>
            {product.original_daily > product.price_daily && (
              <span className="text-xs text-textMuted line-through">
                {formatINR(product.original_daily)}
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between border-t border-brand-border pt-2 text-[11px] text-textSecondary">
            <span>
              Wk: <strong className="text-textSecondary">{formatINR(product.price_weekly)}</strong>
            </span>
            <span>
              Mo: <strong className="text-brand-primary">{formatINR(product.price_monthly)}</strong>
            </span>
          </div>
          <p className="mt-1 text-[11px] text-textMuted">
            Refundable Deposit: {formatINR(product.security_deposit)}
          </p>
        </div>
      </div>
    </Link>
  );
}
