import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, ShieldCheck, ShoppingCart, Trash2, Zap } from 'lucide-react';
import api, { getApiError } from '../api/client';
import RazorpayModal from '../components/RazorpayModal';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { formatINR, getTodayISO } from '../utils/format';

export default function CartPage() {
  const { user } = useAuth();
  const { cart, fetchCart, updateCartItem, removeFromCart, showToast } = useStore();
  const navigate = useNavigate();

  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [notes, setNotes] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [razorpayOrder, setRazorpayOrder] = useState(null);
  const [pendingBookingIds, setPendingBookingIds] = useState([]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  useEffect(() => {
    if (user?.address && !deliveryAddress) setDeliveryAddress(user.address);
  }, [user, deliveryAddress]);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!deliveryAddress.trim() || deliveryAddress.trim().length < 5) {
      showToast('Please enter your delivery address before checkout.', 'error');
      return;
    }
    setCheckingOut(true);
    try {
      const { data: bookingRes } = await api.post('/bookings/from-cart', {
        delivery_address: deliveryAddress.trim(),
        notes: notes.trim(),
      });
      const ids = bookingRes.bookings.map((b) => b.id);
      const { data: orderRes } = await api.post('/payments/create-order', {
        booking_ids: ids,
      });
      setPendingBookingIds(ids);
      setRazorpayOrder(orderRes);
    } catch (err) {
      showToast(getApiError(err, 'Checkout failed. Please check dates and availability.'), 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  if (!cart.items || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rm-card p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-primaryPale text-brand-primary">
            <ShoppingCart className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-textPrimary">Your Rental Cart is Empty</h1>
          <p className="mt-1.5 text-sm text-textSecondary">
            Explore laptops, bikes, PlayStation 5, furniture, and more at affordable daily &amp; monthly plans.
          </p>
          <Link to="/products" className="rm-btn-primary mt-6">
            Browse Rentals
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <h1 className="mb-5 text-2xl font-extrabold text-textPrimary">
        My Rental Cart ({cart.item_count} {cart.item_count === 1 ? 'Item' : 'Items'})
      </h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Cart Items */}
        <div className="space-y-4 lg:col-span-8">
          {cart.items.map((item) => (
            <div key={item.product_id} className="rm-card flex flex-col gap-4 p-4 sm:flex-row">
              <Link to={`/products/${item.product_id}`} className="shrink-0">
                <img
                  src={item.product?.images?.[0]}
                  alt={item.product?.name}
                  className="h-32 w-full rounded-lg object-cover bg-brand-surfaceHover sm:w-36"
                />
              </Link>

              <div className="flex flex-1 flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/products/${item.product_id}`}
                      className="text-base font-bold text-textPrimary hover:text-brand-primary"
                    >
                      {item.product?.name}
                    </Link>
                    <p className="text-xs text-textSecondary">
                      {item.product?.category_name} • {item.product?.location} • Plan:{' '}
                      <strong className="text-brand-primary">{item.tier_label}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.product_id)}
                    className="rounded-md p-1.5 text-textMuted hover:bg-brand-errorPale hover:text-brand-error transition"
                    title="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Editable Dates & Qty */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="text-[11px] font-semibold text-textSecondary">Start Date</label>
                    <input
                      type="date"
                      min={getTodayISO(0)}
                      value={item.start_date}
                      onChange={(e) => {
                        const newStart = e.target.value;
                        const newEnd = item.end_date < newStart ? newStart : item.end_date;
                        updateCartItem(item.product_id, newStart, newEnd, item.quantity);
                      }}
                      className="rm-input py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-textSecondary">End Date</label>
                    <input
                      type="date"
                      min={item.start_date}
                      value={item.end_date}
                      onChange={(e) =>
                        updateCartItem(item.product_id, item.start_date, e.target.value, item.quantity)
                      }
                      className="rm-input py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-textSecondary">Qty</label>
                    <input
                      type="number"
                      min={1}
                      max={item.product?.stock_count || 5}
                      value={item.quantity}
                      onChange={(e) =>
                        updateCartItem(
                          item.product_id,
                          item.start_date,
                          item.end_date,
                          Math.max(1, Number(e.target.value))
                        )
                      }
                      className="rm-input py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border pt-2 text-xs">
                  <span className="flex items-center gap-1 text-textSecondary">
                    <Calendar className="h-3.5 w-3.5 text-brand-primary" />
                    {item.duration_days} day(s) rental: <strong>{formatINR(item.rental_amount)}</strong> +
                    Deposit: <strong>{formatINR(item.security_deposit)}</strong>
                  </span>
                  <span className="text-base font-extrabold text-textPrimary">
                    {formatINR(item.total_amount)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Price Summary & Checkout Form */}
        <aside className="lg:col-span-4">
          <form onSubmit={handleCheckout} className="rm-card sticky top-28 space-y-4 p-5">
            <h2 className="border-b border-brand-border pb-3 text-sm font-extrabold uppercase tracking-wider text-textSecondary">
              Price Details
            </h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-textSecondary">
                <span>Rental Charges ({cart.item_count} items)</span>
                <span className="font-semibold text-textPrimary">{formatINR(cart.rental_subtotal)}</span>
              </div>
              {cart.savings_total > 0 && (
                <div className="flex justify-between font-semibold text-brand-accentDark">
                  <span>Multi-Day Plan Savings</span>
                  <span>- {formatINR(cart.savings_total)}</span>
                </div>
              )}
              <div className="flex justify-between text-textSecondary">
                <span>Refundable Security Deposit</span>
                <span className="font-semibold text-textPrimary">{formatINR(cart.deposit_total)}</span>
              </div>
              <div className="flex justify-between text-textSecondary">
                <span>Doorstep Delivery &amp; Setup</span>
                <span className="font-bold text-brand-accentDark">FREE</span>
              </div>
              <div className="flex justify-between border-t border-brand-border pt-3 text-lg font-extrabold text-textPrimary">
                <span>Total Payable</span>
                <span className="text-brand-primary">{formatINR(cart.grand_total)}</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-brand-border pt-3">
              <label className="block text-xs font-bold text-textSecondary">
                Delivery Address (AES-256-GCM Encrypted)
              </label>
              <textarea
                rows={2}
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House / Flat, Street, Landmark, City, PIN..."
                className="rm-input"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional delivery instructions..."
                className="rm-input"
              />
            </div>

            <button type="submit" disabled={checkingOut} className="rm-btn-cta w-full py-3 text-base">
              <Zap className="h-5 w-5" />
              {checkingOut ? 'Preparing Order...' : 'Confirm & Pay Now'}
            </button>

            <div className="flex items-center gap-2 text-xs text-textSecondary">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-accentDark" />
              Safe Razorpay Test Mode Checkout. Deposits are 100% refundable.
            </div>
          </form>
        </aside>
      </div>

      <RazorpayModal
        open={Boolean(razorpayOrder)}
        onClose={() => setRazorpayOrder(null)}
        orderData={razorpayOrder}
        bookingIds={pendingBookingIds}
        clearCart={true}
        onSuccess={async () => {
          setRazorpayOrder(null);
          await fetchCart();
          showToast('All bookings confirmed! Check your dashboard.');
          navigate('/dashboard?tab=bookings');
        }}
      />
    </div>
  );
}
