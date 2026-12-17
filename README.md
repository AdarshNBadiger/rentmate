# RentMate — Full-Stack Rental Marketplace

> **Rent More. Spend Less. Live Better.**

RentMate is a modern, Flipkart-inspired full-stack rental marketplace built with **React + Tailwind CSS**, **Python FastAPI**, **MongoDB**, **Razorpay Test Mode**, **Cloudinary**, and a dedicated **AES-256-GCM + Argon2id Security Architecture**.

---

## Features

### 1. Flipkart-Inspired Storefront & UI
- Modern Royal Blue (`#2874F0`), crisp White, and Light-Grey (`#F1F3F6`) responsive interface for mobile, tablet, and desktop.
- Sticky navigation bar with RentMate logo, instant search suggestions, category ribbon, wishlist badge, cart badge, and role-aware account menu.
- Interactive Hero Carousel Banner, Popular Rental Categories, Best Deals & Special Offers, Trending Rentals, Recommended Products, Recently Added Products, and Verified Customer Reviews.
- 7 seeded product categories with **21+ sample rental products**:
  - **Electronics** (Laptops, Mobiles, Cameras)
  - **Vehicles** (Bikes, Scooters, Cars)
  - **Furniture** (Beds, Tables, Chairs)
  - **Home Appliances** (Washing Machines, Refrigerators, TVs)
  - **Gaming** (PlayStation, Gaming PCs, VR)
  - **Sports Equipment**
  - **Books and Study Materials**

### 2. Smart Rental Booking & Razorpay Test Mode Checkout
- Interactive rental date selector (start date, end date, quantity) with automatic duration & optimal daily/weekly/monthly saver tier pricing.
- Real-time stock & overlapping date availability check against MongoDB bookings.
- Persistent MongoDB Cart & Wishlist.
- **Razorpay Test Mode** checkout (supports official Razorpay Test SDK keys when configured in `.env`, plus a built-in HMAC-SHA256 verified Test Simulator so checkout works immediately out of the box).
- Policy-aware booking cancellation (>48h: 100% refund; 24–48h: 75% rental + 100% deposit; <24h: 50% rental + 100% deposit).

### 3. Role-Based Dashboards
- **Customer Dashboard (`/dashboard`)**: Active rentals, booking history with policy-aware cancellation, wishlist management, payment history, encrypted profile editor, and password change.
- **Seller Dashboard (`/seller`)**: Instant seller registration/upgrade, add/edit/delete rental products, multi-image upload (Cloudinary or local `/uploads` fallback), availability toggle, rental request management, and earnings tracker.
- **Admin Dashboard (`/admin`)**: Marketplace KPIs, revenue stats, category distribution, manage customers & sellers (suspend/verify), manage products, manage orders, manage categories, and monitor security logs.

### 4. Security & Dedicated Admin AES-256-GCM Encryption Dashboard (`/admin/security`)
- **AES-256-GCM Authenticated Encryption**:
  - Backend-only 256-bit key loaded from environment variable `AES_MASTER_KEY` (never exposed to frontend JavaScript).
  - Unique 96-bit CSPRNG nonce (`os.urandom(12)`) generated per encryption operation.
  - 128-bit GHASH authentication tag verified on decryption — blocks any tampered ciphertext/nonce/tag.
  - Sensitive user PII (phone, residential/delivery address, government ID) encrypted at rest in MongoDB.
- **Argon2id Password Hashing**: Memory-hard one-way password hashing (64 MiB memory, 3 iterations, random salts). Plaintext passwords are never stored or decrypted.
- **JWT Authentication & RBAC**: Signed tokens with server-side logout revocation (`revoked_tokens`), HttpOnly cookies + Bearer support, CSRF headers, XSS/HTML sanitization, NoSQL `$`-operator sanitization, hardened security HTTP headers, and rate limiting.
- **Admin Security Dashboard (`/admin/security`)**: Interactive Encrypt/Decrypt workbench with Original Text Input, Encrypt Button, Encrypted Output (Ciphertext + Nonce + Auth Tag), Decrypt Button, Decrypted Output, Encryption Status, Tamper Detection Test, Algorithm Information, Vaulted MongoDB Records, and live `security_logs` viewer.

---

## MongoDB Collections

| Collection | Purpose |
|---|---|
| `users` | Accounts with Argon2id `password_hash` and AES-256-GCM encrypted PII |
| `products` | Rental inventory, daily/weekly/monthly rates, deposits, multi-images, specs |
| `categories` | All 7+ rental categories |
| `bookings` | Rental reservations, date windows, pricing, status, cancellation refunds |
| `carts` | Persistent per-user rental carts with chosen dates |
| `wishlists` | Per-user saved rental products |
| `payments` | Razorpay Test Mode order/payment records & HMAC verification status |
| `reviews` | Customer ratings & verified rental reviews |
| `security_logs` | Audit trail for auth, RBAC, crypto encrypt/decrypt, and blocked tamper events |

---

## Demo Accounts (Pre-Seeded)

| Role | Email | Password |
|---|---|---|
| **Admin (includes Security Lab)** | `admin@rentmate.in` | `Admin@123` |
| **Seller** | `seller@rentmate.in` | `Seller@123` |
| **Customer** | `customer@rentmate.in` | `Customer@123` |

*(You can also click the 1-click Demo Account buttons directly on the Login page!)*

---

## Installation & Running Locally

### Prerequisites
- **Python 3.10+** (verified on Python 3.14)
- **Node.js 18+** & **npm**
- **MongoDB** (MongoDB Atlas URI or local MongoDB Community Server).
  - *Note*: If no MongoDB server is running locally yet, RentMate automatically starts in a persistent file-backed MongoDB-compatible embedded engine (`backend/data/rentmate_embedded_db.json`) so everything works out of the box. Paste your MongoDB Atlas URI into `backend/.env` at any time to switch seamlessly to Atlas!

### 1. Backend Setup (FastAPI + MongoDB)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env to add MongoDB Atlas URI, Cloudinary keys, or Razorpay test keys (optional)
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```
The FastAPI backend & Swagger docs will be available at:
- API Base: `http://localhost:8000/api`
- Swagger UI: `http://localhost:8000/docs`

### 2. Frontend Setup (React + Vite + Tailwind CSS)
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser!

### 3. Quick One-Command Start (Windows PowerShell)
From the project root:
```powershell
powershell -ExecutionPolicy Bypass -File .\start-rentmate.ps1
```

---

## Connecting Cloud Services (Optional / Production)

Edit `backend/.env`:
1. **MongoDB Atlas**:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/rentmate?retryWrites=true&w=majority
   MONGODB_DB_NAME=rentmate
   ```
2. **Cloudinary (Product Image Uploads)**:
   ```env
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```
3. **Razorpay Test Mode**:
   ```env
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
   RAZORPAY_KEY_SECRET=your_razorpay_test_secret
   ```
4. **Production Security Keys**:
   Generate strong random keys before deploying:
   ```bash
   python -c "import secrets; print('AES_MASTER_KEY=' + secrets.token_hex(32)); print('JWT_SECRET_KEY=' + secrets.token_hex(32))"
   ```
