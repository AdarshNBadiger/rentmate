import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { getApiError } from '../api/client';
import { useAuth } from './AuthContext';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [categories, setCategories] = useState([]);
  const [cart, setCart] = useState({
    items: [],
    item_count: 0,
    rental_subtotal: 0,
    deposit_total: 0,
    savings_total: 0,
    grand_total: 0,
  });
  const [wishlist, setWishlist] = useState({ product_ids: [], products: [], count: 0 });
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const { data } = await api.get('/categories');
      setCategories(data.categories || []);
    } catch {
      // ignore initial error
    }
  }, []);

  const fetchCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart({
        items: [],
        item_count: 0,
        rental_subtotal: 0,
        deposit_total: 0,
        savings_total: 0,
        grand_total: 0,
      });
      return;
    }
    try {
      const { data } = await api.get('/cart');
      setCart(data);
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  const fetchWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setWishlist({ product_ids: [], products: [], count: 0 });
      return;
    }
    try {
      const { data } = await api.get('/wishlist');
      setWishlist(data);
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    fetchCart();
    fetchWishlist();
  }, [fetchCart, fetchWishlist]);

  const addToCart = async (productId, startDate, endDate, quantity = 1) => {
    try {
      const { data } = await api.post('/cart/items', {
        product_id: productId,
        start_date: startDate,
        end_date: endDate,
        quantity,
      });
      setCart(data);
      showToast(data.message || 'Added to rental cart!');
      return data;
    } catch (err) {
      showToast(getApiError(err, 'Could not add to cart'), 'error');
      throw err;
    }
  };

  const updateCartItem = async (productId, startDate, endDate, quantity = 1) => {
    try {
      const { data } = await api.put(`/cart/items/${productId}`, {
        start_date: startDate,
        end_date: endDate,
        quantity,
      });
      setCart(data);
      showToast('Rental dates updated');
      return data;
    } catch (err) {
      showToast(getApiError(err, 'Could not update cart item'), 'error');
      throw err;
    }
  };

  const removeFromCart = async (productId) => {
    try {
      const { data } = await api.delete(`/cart/items/${productId}`);
      setCart(data);
      showToast('Item removed from cart', 'info');
      return data;
    } catch (err) {
      showToast(getApiError(err, 'Failed to remove item'), 'error');
      throw err;
    }
  };

  const toggleWishlist = async (productId) => {
    try {
      const { data } = await api.post(`/wishlist/toggle/${productId}`);
      setWishlist(data);
      showToast(data.message, data.action === 'added' ? 'success' : 'info');
      return data;
    } catch (err) {
      showToast(getApiError(err, 'Please log in to save to wishlist'), 'error');
      throw err;
    }
  };

  const isInWishlist = (productId) => wishlist.product_ids.includes(productId);

  return (
    <StoreContext.Provider
      value={{
        categories,
        cart,
        wishlist,
        toasts,
        showToast,
        dismissToast,
        fetchCategories,
        fetchCart,
        fetchWishlist,
        addToCart,
        updateCartItem,
        removeFromCart,
        toggleWishlist,
        isInWishlist,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
