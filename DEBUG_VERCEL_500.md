# Vercel 500 FUNCTION_INVOCATION_FAILED — Debug & Fix for RentMate API

## Error Details
```
500 FUNCTION_INVOCATION_FAILED
Request ID: bom1::x5npt-1797541904141-9f220795c629
URL: https://rentmate-api-alpha.vercel.app/
```

## Root Cause

The `500 FUNCTION_INVOCATION_FAILED` error on Vercel is caused by **two problems**:

### Problem 1: Missing `vercel.json` at project root
Your project had no root-level `vercel.json`, so Vercel did not know how to route incoming requests to your FastAPI backend. Vercel treats the frontend `vercel.json` (rewrites only) separately from the backend API deployment. Without a root `vercel.json` pointing `@vercel/python` at `backend/app/main.py`, Vercel cannot execute your Python application serverlessly.

### Problem 2: Read-only filesystem + missing MongoDB Atlas URI
In `backend/.env`, `MONGODB_URI=mongodb://localhost:27017`. On Vercel's serverless platform:
- `localhost` refers to **Vercel's own container**, where no MongoDB server is running.
- The connection attempt fails, and the app falls back to embedded MongoDB (`mongomock-motor`).
- Embedded mode tries to write a JSON snapshot to `backend/data/rentmate_embedded_db.json`, but **Vercel's root filesystem is read-only**.
- The uncaught `OSError` (Read-only file system) during startup crashes the serverless function → `500 FUNCTION_INVOCATION_FAILED`.

## Fixes Applied

### 1. Created `vercel.json` at project root
Path: `/Users/adarsh.n.badiger/Downloads/rentmate-web/vercel.json`

```json
{
  "version": 2,
  "builds": [
    {
      "src": "backend/app/main.py",
      "use": "@vercel/python"
    }
  ],
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "backend/app/main.py"
    },
    {
      "src": "/health",
      "dest": "backend/app/main.py"
    },
    {
      "src": "/(.*)",
      "dest": "backend/app/main.py"
    }
  ],
  "framework": null
}
```

### 2. Updated `backend/app/core/config.py`
- Detects serverless environments (`VERCEL=1` or `AWS_EXECUTION_ENV`) automatically.
- Redirects `DATA_DIR` and `UPLOAD_DIR` to `/tmp` on serverless platforms (the only writable directory).
- Wraps directory creation in `try/except OSError` so read-only filesystems don't crash startup.

### 3. Updated `backend/app/core/database.py`
- Adds `os` import and `_IS_SERVERLESS` detection.
- On serverless, embedded DB snapshot path is `/tmp/rentmate_embedded_db.json` instead of `backend/data/rentmate_embedded_db.json`.
- `_load_snapshot` and `persist_if_embedded` automatically use the `/tmp` path on Vercel.

## Next Steps to Redeploy

### Step A: Push changes to your Git repository
```bash
cd /Users/adarsh.n.badiger/Downloads/rentmate-web
git add vercel.json backend/app/core/config.py backend/app/core/database.py
git commit -m "Fix Vercel 500 error: add vercel.json and /tmp serverless paths"
git push origin main   # or your production branch
```

### Step B: Configure environment variables in Vercel Dashboard
Go to **Vercel Project Settings → Environment Variables** and add:

| Variable | Value | Required? |
|---|---|---|
| `MONGODB_URI` | `mongodb+srv://<user>:<pass>@cluster0.xxx.mongodb.net/rentmate?retryWrites=true&w=majority` | **Yes** (use MongoDB Atlas, not localhost) |
| `MONGODB_DB_NAME` | `rentmate` | Yes |
| `JWT_SECRET_KEY` | Generate with `python -c "import secrets; print(secrets.token_hex(32))"` | Yes |
| `AES_MASTER_KEY` | Generate with `python -c "import secrets; print(secrets.token_hex(32))"` | Yes |
| `APP_ENV` | `production` | Yes |
| `FRONTEND_URL` | `https://your-frontend-domain.vercel.app` | Yes |
| `CLOUDINARY_CLOUD_NAME` | your Cloudinary cloud name | Optional |
| `CLOUDINARY_API_KEY` | your Cloudinary API key | Optional |
| `CLOUDINARY_API_SECRET` | your Cloudinary API secret | Optional |
| `RAZORPAY_KEY_ID` | `rzp_test_...` | Optional (uses built-in simulator if blank) |
| `RAZORPAY_KEY_SECRET` | your Razorpay test secret | Optional |

> **Critical:** `MONGODB_URI` must point to **MongoDB Atlas** (or another remote MongoDB), **not** `mongodb://localhost:27017`. Vercel serverless cannot reach your local MongoDB.

### Step C: Redeploy on Vercel
Trigger a new deployment from your Git provider (GitHub/GitLab/Bitbucket) or run:
```bash
vercel --prod
```

### Step D: Verify with health check
After deployment, visit:
```
https://rentmate-api-alpha.vercel.app/api/health
```
You should see a JSON response with `"status": "healthy"` and the database mode.

## How to Inspect Runtime Logs
Use the Vercel CLI with your Request ID:
```bash
vercel logs --request-id bom1::x5npt-1797541904141-9f220795c629
```
Or in your Vercel Dashboard → **Functions** → select the failed invocation → **Logs**.

## Files Changed
- `vercel.json` — **new file** (project root)
- `backend/app/core/config.py` — updated for serverless `/tmp` paths
- `backend/app/core/database.py` — updated for serverless `/tmp` embedded DB snapshot
