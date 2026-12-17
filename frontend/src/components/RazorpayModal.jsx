import React, { useState } from 'react';
import { CheckCircle2, CreditCard, Lock, ShieldCheck, Smartphone, Wallet, X } from 'lucide-react';
import api, { getApiError } from '../api/client';
import { formatINR } from '../utils/format';

export default function RazorpayModal({
  open,
  onClose,
  orderData,
  bookingIds,
  clearCart = false,
  onSuccess,
}) {
  const [method, setMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  if (!open || !orderData) return null;

  const handlePayNow = async () => {
    setProcessing(true);
    setError('');

    try {
      // If real Razorpay SDK keys were configured & checkout.js is loaded, invoke Razorpay popup
      if (orderData.gateway_mode === 'razorpay_sdk_test' && window.Razorpay) {
        const options = {
          key: orderData.key_id,
          amount: orderData.amount_paise,
          currency: orderData.currency,
          name: 'RentMate',
          description: `Rental Booking (${orderData.booking_codes.join(', ')})`,
          order_id: orderData.order_id,
          handler: async (response) => {
            try {
              const { data } = await api.post('/payments/verify', {
                booking_ids: bookingIds,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                payment_method: method,
                clear_cart: clearCart,
              });
              onSuccess(data);
            } catch (err) {
              setError(getApiError(err, 'Payment verification failed.'));
              setProcessing(false);
            }
          },
          theme: { color: '#2874F0' },
        };
        const rzp = new window.Razorpay(options);
        rzp.open();
        setProcessing(false);
        return;
      }

      // Built-in Razorpay Test Mode Simulator (HMAC-SHA256 verified on backend)
      await new Promise((r) => setTimeout(r, 700));
      const sim = orderData.simulator_checkout;
      const { data } = await api.post('/payments/verify', {
        booking_ids: bookingIds,
        razorpay_order_id: orderData.order_id,
        razorpay_payment_id: sim.payment_id,
        razorpay_signature: sim.signature,
        payment_method: `${method} (Razorpay Test)`,
        clear_cart: clearCart,
      });
      onSuccess(data);
    } catch (err) {
      setError(getApiError(err, 'Payment failed. Please retry.'));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-textPrimary/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl animate-fade-in">
        {/* Razorpay-inspired Blue Header */}
        <div className="flex items-center justify-between bg-brand-primary px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-brand-primary font-extrabold text-xl">
              R
            </div>
            <div>
              <h3 className="text-base font-bold leading-tight">RentMate Checkout</h3>
              <p className="text-xs text-brand-primaryPale">
                Razorpay Test Mode • Order {orderData.order_id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            className="rounded-full p-1 hover:bg-white/15"
            aria-label="Close payment modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Amount Breakdown */}
        <div className="border-b border-brand-border bg-brand-surfaceHover px-5 py-3.5">
          <div className="flex items-center justify-between text-xs text-textSecondary">
            <span>Rental Charges</span>
            <span>{formatINR(orderData.rental_amount)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-textSecondary">
            <span>Refundable Security Deposit</span>
            <span>{formatINR(orderData.security_deposit)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-brand-border pt-2 text-base font-extrabold text-textPrimary">
            <span>Total Payable</span>
            <span className="text-brand-primary">{formatINR(orderData.amount)}</span>
          </div>
        </div>

        {/* Payment Methods */}
        <div className="p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-textSecondary">
            Select Test Payment Method
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { id: 'UPI', label: 'UPI / QR', icon: Smartphone },
              { id: 'Card', label: 'Card', icon: CreditCard },
              { id: 'Wallet', label: 'Wallet', icon: Wallet },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-3 text-xs font-semibold transition ${
                    method === m.id
                      ? 'border-brand-primary bg-brand-primaryPale text-brand-primary'
                      : 'border-brand-border text-textSecondary hover:border-brand-borderDark'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {method === 'UPI' && (
            <div className="mt-4">
              <label className="block text-xs font-semibold text-textSecondary">
                Test UPI ID
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="rm-input mt-1"
              />
            </div>
          )}

          {method === 'Card' && (
            <div className="mt-4 rounded-lg border border-brand-border bg-brand-primaryPale/70 p-3 text-xs text-textSecondary">
              Test Card Pre-filled: <strong>4111 •••• •••• 1111</strong> (Exp 12/29 • CVV 123)
            </div>
          )}

          {method === 'Wallet' && (
            <div className="mt-4 rounded-lg border border-brand-border bg-brand-primaryPale/70 p-3 text-xs text-textSecondary">
              RentMate Express Wallet (Test Mode) — Instant zero-fee verification.
            </div>
          )}

          {error && (
            <div className="mt-3 rounded-md bg-brand-errorPale px-3 py-2 text-xs font-medium text-brand-error border border-brand-border">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handlePayNow}
            disabled={processing}
            className="rm-btn-cta mt-5 w-full py-3 text-base"
          >
            {processing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Verifying HMAC Signature...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-5 w-5" />
                Pay {formatINR(orderData.amount)} Securely
              </>
            )}
          </button>

          <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-textSecondary">
            <Lock className="h-3.5 w-3.5 text-brand-accentDark" />
            <span>HMAC-SHA256 Verified • 100% Refundable Security Deposit</span>
            <ShieldCheck className="h-3.5 w-3.5 text-brand-primary" />
          </div>
        </div>
      </div>
    </div>
  );
}
