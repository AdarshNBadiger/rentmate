import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
  Truck,
} from 'lucide-react';
import api from '../api/client';
import ProductCard from '../components/ProductCard';
import { LoadingSpinner } from '../components/ProtectedRoute';

const HERO_SLIDES = [
  {
    badge: 'MEGA RENTAL FEST • UP TO 40% OFF',
    title: 'Rent Flagship Tech Without Breaking the Bank',
    subtitle: 'MacBook Pro M3, Sony Alpha A7 IV & iPhone 16 Pro Max starting at ₹649/day with 100% refundable deposits.',
    cta: 'Explore Electronics',
    link: '/products?category=electronics',
    gradient: 'from-black to-black',
    image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80',
  },
  {
    badge: 'WEEKEND READY • SELF-DRIVE MOBILITY',
    title: 'Ride Royal Enfield, Ather EVs & SUVs On Demand',
    subtitle: 'Sanitized bikes, scooters, and automatic SUVs with helmets & zero hidden charges.',
    cta: 'Browse Vehicles',
    link: '/products?category=vehicles',
    gradient: 'from-black to-black',
    image: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=900&q=80',
  },
  {
    badge: 'NEXT-GEN GAMING & WFH UPGRADES',
    title: 'PS5 Bundles, RTX Gaming Rigs & Herman Miller Chairs',
    subtitle: 'Switch plans weekly or monthly. Free setup, damage protection & instant cancellation policy.',
    cta: 'Shop Gaming & WFH',
    link: '/products?category=gaming',
    gradient: 'from-black to-black',
    image: 'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?auto=format&fit=crop&w=900&q=80',
  },
];

export default function HomePage() {
  const [sections, setSections] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await api.get('/products/homepage/sections');
        if (mounted) setSections(data);
      } catch (err) {
        if (mounted) setError(err.userMessage || 'Failed to load RentMate catalog.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  if (loading) return <LoadingSpinner label="Loading RentMate marketplace..." />;
  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rm-card p-8">
          <p className="text-base font-semibold text-brand-error">{error}</p>
          <button type="button" onClick={() => window.location.reload()} className="rm-btn-primary mt-4">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const slide = HERO_SLIDES[slideIdx];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-5 sm:px-6">
      {/* 1. Hero Carousel Banner – Black Theme */}
      <section className={`relative overflow-hidden rounded-xl bg-black text-white shadow-lg`}>
        <div className="grid grid-cols-1 items-center gap-6 px-6 py-8 md:grid-cols-12 md:px-10 md:py-10">
          <div className="space-y-4 md:col-span-7 animate-fade-in" key={slideIdx}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold tracking-wide text-white">
              <Sparkles className="h-3.5 w-3.5" />
              {slide.badge}
            </span>
            <h1 className="text-2xl font-extrabold leading-tight sm:text-4xl">
              {slide.title}
            </h1>
            <p className="max-w-xl text-sm text-white/80 sm:text-base">
              {slide.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={slide.link}
                className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-sm font-bold text-black shadow hover:bg-white/90 transition"
              >
                {slide.cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/products?deals=true"
                className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-transparent px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition"
              >
                View Best Deals
              </Link>
            </div>
          </div>

          <div className="hidden md:col-span-5 md:flex md:justify-end">
            <div className="relative h-56 w-80 overflow-hidden rounded-xl border-2 border-white/25 shadow-2xl">
              <img
                src={slide.image}
                alt={slide.title}
                className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
              />
              <div className="absolute bottom-2 left-2 right-2 rounded-lg bg-black/75 px-3 py-1.5 text-xs font-medium text-white backdrop-blur">
                Rent More. Spend Less. Live Better.
              </div>
            </div>
          </div>
        </div>

        {/* Carousel Controls */}
        <button
          type="button"
          onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
          aria-label="Previous slide"
          className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20 active:scale-95"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
          aria-label="Next slide"
          className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20 active:scale-95"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
        <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2.5">
          {HERO_SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlideIdx(i)}
              aria-label={`Slide ${i + 1}`}
              className={`h-2.5 rounded-full transition-all duration-300 ${
                i === slideIdx ? 'w-10 bg-white' : 'w-2.5 bg-white/30 hover:bg-white/50'
              }`}
            />
          ))}
        </div>
      </section>

      {/* Trust Features Strip – Monochrome */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { icon: ShieldCheck, title: 'AES-256-GCM Protected', desc: 'Bank-grade encrypted user data' },
          { icon: RefreshCw, title: '100% Refundable Deposit', desc: 'Instant refund on safe return' },
          { icon: Truck, title: 'Doorstep Delivery', desc: 'Fast pickup & free setup' },
          { icon: BadgeCheck, title: 'Verified Owners', desc: 'Quality-checked every rental' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="border border-neutral-800 bg-white rounded-lg flex items-center gap-3 p-3.5 transition hover:border-neutral-400 hover:shadow-md">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-black">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-black sm:text-sm">{item.title}</p>
                <p className="truncate text-[11px] text-neutral-600">{item.desc}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* 2. Popular Rental Categories */}
      <section className="rm-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-textPrimary sm:text-xl">
              Popular Rental Categories
            </h2>
            <p className="text-xs text-textSecondary">Pick a category to start saving up to 80% vs buying</p>
          </div>
          <Link to="/products" className="text-xs font-bold text-brand-blue hover:underline sm:text-sm">
            View All →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {(sections?.categories || []).map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => navigate(`/products?category=${cat.slug}`)}
              className="grid grid-cols-2 gap-2 py-2.5 px-3 rounded-md border bg-brand-bluePale text-brand-blue text-xs font-semibold hover:bg-brand-blue transition"
            >
              <span>{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}