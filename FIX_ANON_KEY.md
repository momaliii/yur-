# Fix VITE_SUPABASE_ANON_KEY - Quick Guide

## The Problem
Your `.env` file currently has `VITE_SUPABASE_ANON_KEY=sb_publishable_...` which is **NOT** the correct anon public key. This is why you're getting 401 Unauthorized errors.

## The Solution

### Step 1: Get the Correct Anon Key
1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project (project ref: `sktuvfvylxxbossjmasq`)
3. Navigate to **Project Settings** → **API**
4. Find the **"anon public"** key (it's labeled as "anon public" or "anon key")
5. Copy the entire key - it should be a long string starting with `eyJ...` (JWT format)

### Step 2: Update Your `.env` File
1. Open `/Users/mohamedali/Desktop/YUR finance/.env`
2. Replace the value of `VITE_SUPABASE_ANON_KEY` with the key you copied
3. It should look like: `VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` (your actual key)

### Step 3: Restart Your Dev Server
1. Stop your current dev server (Ctrl+C)
2. Run `npm run dev` again
3. This ensures Vite reloads the environment variables

### Step 4: Test
1. Navigate to `/demo` in your browser
2. The 401 error should be gone
3. The demo account should be created successfully

## Important Notes
- **DO NOT** use `sb_publishable_...` keys for `VITE_SUPABASE_ANON_KEY`
- The anon public key is safe to expose in frontend code (that's why it's called "public")
- The key format should be JWT-like (starts with `eyJ...`)
