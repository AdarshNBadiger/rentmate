import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';

const PAGES = {
  about: {
    title: 'About RentMate',
    subtitle: 'Rent More. Spend Less. Live Better.',
    body: [
      'RentMate is a modern full-stack rental marketplace built to make premium electronics, vehicles, furniture, home appliances, gaming rigs, sports gear, and study materials accessible without the heavy upfront cost of ownership.',
      'Whether you need a MacBook Pro M3 for a 2-month contract, a Royal Enfield Classic 350 for a weekend road trip, a Herman Miller Aeron chair for work-from-home, or a PlayStation 5 for a weekend hangout, RentMate connects you with verified owners at transparent daily, weekly, and monthly pricing.',
      'Every transaction is backed by smart multi-day tier savings, 100% refundable security deposits, Razorpay Test Mode verification, and AES-256-GCM data security.',
    ],
  },
  privacy: {
    title: 'Privacy Policy & Data Security',
    subtitle: 'How RentMate protects your personal information',
    body: [
      'Password Security: All user passwords are hashed using Argon2id (64 MiB memory cost, unique 128-bit salts). RentMate never stores or decrypts plaintext passwords.',
      'AES-256-GCM Encryption at Rest: Sensitive personal data including phone numbers, residential/delivery addresses, and government KYC IDs are encrypted using AES-256-GCM with unique 96-bit CSPRNG nonces and 128-bit GHASH authentication tags prior to database storage.',
      'Backend-Only Key Isolation: Cryptographic keys reside exclusively in backend environment variables and are never transmitted to frontend JavaScript bundles.',
      'Audit Logging: All authentication, booking, and administrative cryptographic operations are continuously logged in MongoDB security_logs.',
    ],
  },
  terms: {
    title: 'Terms of Service & Rental Policy',
    subtitle: 'Fair, transparent guidelines for renters and partners',
    body: [
      'Rental Pricing & Deposits: Rental charges are calculated automatically across daily, weekly, and monthly saver tiers. Security deposits are 100% refundable upon timely, undamaged return.',
      'Cancellation Policy: Cancellations made more than 48 hours before rental start receive a 100% refund. Cancellations 24–48 hours prior receive 75% rental refund + 100% deposit refund. Cancellations under 24 hours receive 50% rental refund + 100% deposit refund.',
      'Product Care: Renters agree to handle rented items responsibly and return all included accessories (chargers, helmets, controllers, cases) at the end of the booking period.',
    ],
  },
};

export default function InfoPage() {
  const { slug } = useParams();
  const { showToast } = useStore();
  const [contactSent, setContactSent] = useState(false);

  if (slug === 'contact') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="rm-card grid grid-cols-1 gap-8 p-7 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <h1 className="text-2xl font-extrabold text-textPrimary">Contact RentMate</h1>
            <p className="text-sm text-textSecondary">
              Need help with a booking, deposit refund, or seller onboarding? Our support team responds within 2 hours.
            </p>
            <div className="space-y-3 pt-2 text-sm text-textSecondary">
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-brand-primary" /> support@rentmate.in
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-brand-primary" /> 1800-202-RENT (24×7)
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                Prestige Tech Park, Outer Ring Road, Bengaluru 560103
              </p>
            </div>
          </div>

          <div className="md:col-span-7">
            {contactSent ? (
              <div className="rounded-xl border border-brand-border bg-brand-accentPale p-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-brand-accentDark" />
                <h2 className="mt-3 text-lg font-bold text-brand-accent">Message Received!</h2>
                <p className="mt-1 text-xs text-brand-accent">
                  Our RentMate support team will reach out to your email shortly.
                </p>
                <Link to="/" className="rm-btn-primary mt-4">
                  Back to Home
                </Link>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setContactSent(true);
                  showToast('Support message submitted!');
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Your Name</label>
                  <input required className="rm-input mt-1" placeholder="Full name" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">Email</label>
                  <input type="email" required className="rm-input mt-1" placeholder="you@example.com" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-textSecondary">How can we help?</label>
                  <textarea rows={4} required className="rm-input mt-1" placeholder="Describe your query or booking ID..." />
                </div>
                <button type="submit" className="rm-btn-primary">
                  Send Support Message
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  const page = PAGES[slug] || PAGES.about;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rm-card p-8 space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-primaryPale px-3 py-1 text-xs font-bold text-brand-primary">
          <ShieldCheck className="h-4 w-4" /> RentMate Official Information
        </div>
        <div>
          <h1 className="text-3xl font-extrabold text-textPrimary">{page.title}</h1>
          <p className="mt-1 text-sm font-medium text-brand-primary">{page.subtitle}</p>
        </div>
        <div className="space-y-4 text-sm leading-relaxed text-textSecondary">
          {page.body.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
        <div className="border-t border-brand-border pt-5">
          <Link to="/products" className="rm-btn-primary">
            Explore Rental Catalog
          </Link>
        </div>
      </div>
    </div>
  );
}
