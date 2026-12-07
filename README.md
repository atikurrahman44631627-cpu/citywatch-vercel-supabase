# CityWatch Cloud — Smart Urban Issue Reporting System (Vercel + Supabase)

A cloud-ready, serverless **CityWatch** web application built with **HTML/CSS/Vanilla JS**, **Vercel Node.js Serverless APIs**, and **Supabase (PostgreSQL + Storage)**.

> This is a completely independent project designed for GitHub + Vercel + Supabase deployment.

---

## Architecture

- **Frontend (`/public`)**: Static HTML5, CSS3, and Vanilla JavaScript pages (`index.html`, `login.html`, `signup.html`, `citizen.html`, `authority.html`, `admin.html`)
- **Backend (`/api`)**: 6 Vercel Serverless Functions (`auth.js`, `issues.js`, `votes.js`, `announcements.js`, `users.js`, `health.js`)
- **Shared Helpers (`/lib`)**: Supabase client, HMAC-SHA256 HTTP-only cookie session auth, Supabase Storage image uploader
- **Database & Storage (`/supabase/schema.sql`)**: PostgreSQL schema (`users`, `issues`, `votes`, `announcements`), Storage bucket (`citywatch-images`), and seed data

---

## Step-by-Step Setup & Live Deployment Guide

### Step 1: Set Up Supabase (Backend Database + Image Storage)
1. Go to [https://supabase.com](https://supabase.com) and create a free account + **New Project** (e.g., `citywatch-db`).
2. Inside your Supabase project, open **SQL Editor** -> **New Query**.
3. Copy the entire contents of `supabase/schema.sql`, paste it into the SQL Editor, and click **Run**.
   - This creates all 4 tables (`users`, `issues`, `votes`, `announcements`), the `citywatch-images` storage bucket, and demo accounts.
4. Go to **Project Settings** -> **API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — *Keep this secret; only use it in `.env` and Vercel Environment Variables.*

### Step 2: Upload to a Brand New GitHub Repository
1. Create a **new empty repository** on GitHub (e.g., `citywatch-cloud`).
2. Run inside this project folder:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: CityWatch Vercel + Supabase"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<new-repo-name>.git
   git push -u origin main
   ```

### Step 3A: Deploy Live on Netlify (Recommended)
1. Go to [https://app.netlify.com](https://app.netlify.com) and sign in with GitHub.
2. Click **Add new site** -> **Import an existing project** and select your GitHub repository.
   - Netlify automatically detects `netlify.toml` (`publish = "public"`, `functions = "netlify/functions"`).
3. Under **Environment variables**, add these 3 variables:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
   - `AUTH_SECRET` = any long random string (e.g., `citywatch_super_secret_key_2026_dhaka`)
4. Click **Deploy site**! You will get your live `.netlify.app` link.

### Step 3B: Or Deploy Live on Vercel
1. Go to [https://vercel.com](https://vercel.com) and sign in with GitHub.
2. Click **Add New...** -> **Project** and import your new GitHub repository.
3. Expand **Environment Variables** and add these 3 variables:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
   - `AUTH_SECRET` = any long random string (e.g., `citywatch_super_secret_key_2026_dhaka`)
4. Click **Deploy**! Within ~30 seconds you will get your live link (e.g., `https://citywatch-cloud.vercel.app`).

---

## Local Development

1. Copy `.env.example` to `.env` and fill in your `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `AUTH_SECRET`.
2. Install dependencies and start the local server:
   ```bash
   npm install
   npm start
   ```
3. Open `http://localhost:3000`.

---

## Default Demo Accounts (Seeded by `supabase/schema.sql`)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@citywatch.com` | `admin123` |
| **Authority** | `authority@citywatch.com` | `authority123` |
| **Citizen** | `citizen@citywatch.com` | `citizen123` |
