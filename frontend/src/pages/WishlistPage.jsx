import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { useStore } from '../context/StoreContext';

export default function WishlistPage() {
  const { wishlist, fetchWishlist } = useStore();

  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-textPrimary">
            My Wishlist ({wishlist.count})
          </h1>
          <p className="text-xs text-textSecondary">Saved items you plan to rent next</p>
        </div>
        <Link to="/products" className="rm-btn-secondary text-xs">
          Explore More
        </Link>
      </div>

      {wishlist.products.length === 0 ? (
        <div className="rm-card p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-errorPale text-brand-error">
            <Heart className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-textPrimary">Your Wishlist is Empty</h2>
          <p className="mt-1 text-sm text-textSecondary">
            Tap the heart icon on any product card to save it here.
          </p>
          <Link to="/products" className="rm-btn-primary mt-5">
            Discover Rentals
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {wishlist.products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
