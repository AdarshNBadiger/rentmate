import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export default function Footer() {
  const { categories } = useStore();

  return (
    <footer className="mt-14 bg-brand-secondary text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="RentMate Logo"
                className="h-10 w-auto object-contain transition-transform duration-200 hover:scale-105 filter drop-shadow-md"
              />
              <span className="text-xl font-extrabold italic text-white">
                Rent<span className="text-white">Mate</span>
              </span>
            </div>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-white">
              Rent More. Spend Less. Live Better.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              India&apos;s trusted full-stack rental marketplace for electronics, vehicles, furniture,
              appliances, gaming rigs, sports gear, and study bundles — backed by refundable deposits
              and bank-grade AES-256-GCM encryption.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/70">
              <ShieldCheck className="h-4 w-4" />
              AES-256-GCM &amp; Argon2id Secured
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">
              Rental Categories
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {categories.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    to={`/products?category=${cat.slug}`}
                    className="hover:text-white hover:underline transition"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Policies */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">
              Company &amp; Policies
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/info/about" className="hover:text-white hover:underline transition">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/info/contact" className="hover:text-white hover:underline transition">
                  Contact Support
                </Link>
              </li>
              <li>
                <Link to="/info/privacy" className="hover:text-white hover:underline transition">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/info/terms" className="hover:text-white hover:underline transition">
                  Terms &amp; Rental Policy
                </Link>
              </li>
              <li>
                <Link to="/register?role=seller" className="hover:text-white hover:underline transition">
                  Become a Verified Seller
                </Link>
              </li>
              <li>
                <Link to="/admin" className="text-white hover:underline font-semibold transition">
                  Admin Control Panel
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Info */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">
              Registered Office &amp; Help
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-white/70">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                <span>Manglore Institute of Technology & Engineering </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-white" />
                <span>support@savage.in</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-white" />
                <span>1800-202-RENT (Toll Free)</span>
              </li>
              <li className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-white/70" />
                <span>Razorpay Test Mode Verified Checkout</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/70 sm:flex-row">
          <p>© {new Date().getFullYear()} Team Savage. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/info/privacy" className="hover:text-white">Privacy</Link>
            <Link to="/info/terms" className="hover:text-white">Terms</Link>
            <Link to="/info/contact" className="hover:text-white">Help Center</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
