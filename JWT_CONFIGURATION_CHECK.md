# JWT Configuration Verification Guide

## Understanding Supabase JWT Secrets

Supabase **automatically manages** the JWT secret for you. When you create a Supabase project, it generates a JWT secret that's used to sign and verify all authentication tokens. You don't need to manually configure it.

However, there are a few things to verify to ensure everything is working correctly:

## Step 1: Verify Supabase Project Settings

### Check Your Project Configuration

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project
3. Go to **Project Settings** → **API**
4. Verify these values match your `.env` file:
   - **Project URL** → Should match `VITE_SUPABASE_URL`
   - **anon public** key → Should match `VITE_SUPABASE_ANON_KEY`
   - **service_role** key → Should be set as a secret in Edge Functions (never expose in frontend)

### Check JWT Settings (if available)

1. Go to **Project Settings** → **Auth** → **JWT Settings** (if this section exists)
2. Verify:
   - **JWT expiry** is set appropriately (default is usually 1 hour)
   - **JWT secret** is present (this is auto-generated, you can't change it)

## Step 2: Verify Edge Function Secrets

The JWT secret itself is managed by Supabase, but your Edge Functions need access to Supabase credentials:

1. Go to **Project Settings** → **Edge Functions** → **Secrets**
2. Verify these secrets are set:
   - `SUPABASE_URL` = Your project URL
   - `SUPABASE_ANON_KEY` = Your anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = Your service_role key

**To set/update secrets:**
```bash
# Using Supabase CLI
supabase secrets set SUPABASE_URL=your-project-url
supabase secrets set SUPABASE_ANON_KEY=your-anon-key
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Or via Dashboard:
- Go to **Edge Functions** → **Secrets** → **Add new secret**

## Step 3: Verify Function Configuration

Check that your admin functions have `verify_jwt = true`:

1. Check `supabase/config.toml`:
   ```toml
   [functions.admin-stats]
   verify_jwt = true
   ```

2. Check individual function configs:
   - `supabase/functions/admin-stats/config.toml` should have `verify_jwt = true`
   - Same for all other admin functions

## Step 4: Test Token Generation

### In Browser Console

1. Open your app in the browser
2. Open Developer Console (F12)
3. Sign in to your app
4. Run this in the console:
   ```javascript
   // Get current session
   const { data: { session } } = await supabase.auth.getSession();
   console.log('Session:', session);
   if (session) {
     console.log('Token expires at:', new Date(session.expires_at * 1000));
     const now = Math.floor(Date.now() / 1000);
     const expiresIn = session.expires_at - now;
     console.log('Token expires in:', expiresIn, 'seconds');
     console.log('Token is valid:', expiresIn > 0);
   }
   ```

### Verify Token Structure

The JWT token should have three parts separated by dots:
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNjk4NzY1NDMyLCJzdWIiOiIxMjM0NTY3OC05MGFiLWNkZWYtMTIzNC01Njc4OTBhYmNkZWYifQ.signature
```

## Step 5: Check for Common Issues

### Issue 1: Token Expired
**Symptoms:** 401 Unauthorized errors
**Solution:** The code now auto-refreshes tokens, but verify:
- Token expiry time is reasonable (not too short)
- Auto-refresh is working in `Admin.jsx`

### Issue 2: Wrong Project
**Symptoms:** Tokens work locally but fail in production
**Solution:** 
- Verify `VITE_SUPABASE_URL` matches your production project
- Check that you're using the correct project's keys

### Issue 3: Functions Not Redeployed
**Symptoms:** Config changes not taking effect
**Solution:**
```bash
# Redeploy all functions
supabase functions deploy

# Or individually
supabase functions deploy admin-stats
supabase functions deploy admin-users
# ... etc
```

### Issue 4: Mismatched Secrets
**Symptoms:** Functions can't verify tokens
**Solution:**
- Verify Edge Function secrets match your project
- Re-set secrets if needed:
  ```bash
  supabase secrets set SUPABASE_URL=https://your-project.supabase.co
  supabase secrets set SUPABASE_ANON_KEY=your-anon-key
  supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
  ```

## Step 6: Verify Admin User Setup

Even with valid JWTs, you need to be in the `admin_users` table:

1. Go to **Table Editor** → `admin_users`
2. Verify your user ID is listed:
   ```sql
   SELECT * FROM admin_users;
   ```

3. To add yourself as admin:
   ```sql
   -- First, get your user ID from auth.users
   SELECT id, email FROM auth.users WHERE email = 'your-email@example.com';
   
   -- Then insert into admin_users
   INSERT INTO admin_users (user_id)
   VALUES ('your-user-id-here');
   ```

## Step 7: Test the Full Flow

1. **Sign in** to your app
2. **Navigate** to `/admin` (or your admin route)
3. **Check browser console** for any errors
4. **Check Network tab** for the `admin-stats` request:
   - Should return 200 (not 401)
   - Response should contain stats data

## Quick Diagnostic Script

**⚠️ IMPORTANT:** The `supabase` client is not available globally in the console. Use one of the methods below that work without it.

### 🚀 Quick Start (Copy-Paste This!)

This script extracts the session from localStorage (no supabase client needed):

```javascript
// Copy and paste this entire block into your browser console
(async function() {
  console.log('🔍 Searching for Supabase session...\n');
  
  // Check multiple possible storage keys
  const possibleKeys = [
    'supabase.auth.token',
    'sb-sktuvfvylxxbossjmasq-auth-token', // Project-specific key format
    ...Object.keys(localStorage).filter(k => k.includes('supabase') || k.includes('auth'))
  ];
  
  let stored = null;
  let storageKey = null;
  
  for (const key of possibleKeys) {
    const value = localStorage.getItem(key);
    if (value && value.includes('access_token')) {
      stored = value;
      storageKey = key;
      console.log(`✅ Found session in: ${key}`);
      break;
    }
  }
  
  if (!stored) {
    console.error('❌ No session found in localStorage.');
    console.log('\n💡 Debugging info:');
    console.log('   All localStorage keys:', Object.keys(localStorage));
    console.log('\n   Supabase-related keys:');
    Object.keys(localStorage).forEach(k => {
      if (k.includes('supabase') || k.includes('auth')) {
        console.log(`   - ${k}:`, localStorage.getItem(k)?.substring(0, 50) + '...');
      }
    });
    console.log('\n⚠️  Please make sure you are signed in to the app.');
    console.log('   Try refreshing the page or signing in again.');
    return;
  }
  
  // Parse session
  let session;
  try {
    const parsed = JSON.parse(stored);
    session = parsed.currentSession || parsed.session || parsed;
    
    // Handle nested structure
    if (session && typeof session === 'object' && !session.access_token) {
      // Try to find access_token in nested objects
      const findToken = (obj) => {
        if (obj?.access_token) return obj;
        for (const key in obj) {
          if (typeof obj[key] === 'object' && obj[key] !== null) {
            const found = findToken(obj[key]);
            if (found) return found;
          }
        }
        return null;
      };
      session = findToken(parsed) || session;
    }
  } catch (e) {
    console.error('❌ Failed to parse session:', e);
    console.log('Raw value:', stored.substring(0, 200));
    return;
  }
  
  if (!session?.access_token) {
    console.error('❌ Session found but no access_token. Structure:');
    console.log(JSON.stringify(session, null, 2).substring(0, 500));
    return;
  }
  
  console.log('✅ Session found and parsed');
  console.log('User ID:', session.user?.id);
  console.log('User Email:', session.user?.email);
  console.log('Token expires:', new Date(session.expires_at * 1000));
  
  const expiresIn = session.expires_at - Math.floor(Date.now() / 1000);
  console.log(`Expires in: ${expiresIn}s (${Math.floor(expiresIn/60)}min)`);
  
  if (expiresIn < 0) {
    console.error('❌ Token expired! Refresh page or sign in again.');
  } else if (expiresIn < 60) {
    console.warn('⚠️ Token expires soon');
  } else {
    console.log('✅ Token is valid');
  }
  
  // Get URL and key from Network tab
  console.log('\n📋 Next: Get values from Network tab → failed admin-stats request:');
  console.log('   1. Click the failed request');
  console.log('   2. Headers → Request URL (extract base URL)');
  console.log('   3. Headers → apikey (copy value)');
  console.log('   4. Run: testAdminStats("your-anon-key")');
  
  window.testAdminStats = async (anonKey) => {
    if (!anonKey || anonKey === 'your-anon-key') {
      console.error('❌ Please provide your anon key from Network tab');
      return;
    }
    
    const url = 'https://sktuvfvylxxbossjmasq.supabase.co/functions/v1/admin-stats';
    console.log('📡 Testing:', url);
    
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        apikey: anonKey,
      },
    });
    
    console.log('📥 Status:', res.status, res.statusText);
    const text = await res.text();
    
    if (res.ok) {
      try {
        const data = JSON.parse(text);
        console.log('✅ SUCCESS!', data);
      } catch {
        console.log('✅ SUCCESS!', text);
      }
    } else {
      console.error('❌ FAILED:', text);
      if (res.status === 401) {
        console.error('\n💡 401 Unauthorized. Check:');
        console.error('   1. Token expired? (see expires_in above)');
        console.error('   2. Functions redeployed?');
        console.error('   3. User in admin_users table?');
        console.error('   4. Correct anon key?');
      }
    }
  };
  
  console.log('\n✅ Ready! Run: testAdminStats("your-anon-key-from-network-tab")');
})();
```

---

### 🔄 Alternative: If No Session Found

If the script says "No session found", you can still test using the Network tab:

1. **Open Network tab** in DevTools
2. **Find the failed `admin-stats` request** (status 401)
3. **Click it** → **Headers** tab
4. **Copy these values:**
   - **Request URL** → Extract base URL (e.g., `https://xxx.supabase.co`)
   - **Request Headers → Authorization** → Copy the token (remove "Bearer " prefix)
   - **Request Headers → apikey** → Copy the anon key

Then run:

```javascript
// Replace with values from Network tab
const SUPABASE_URL = 'https://sktuvfvylxxbossjmasq.supabase.co';
const TOKEN = 'your-token-from-authorization-header'; // Remove "Bearer " prefix
const ANON_KEY = 'your-anon-key-from-headers';

// Test
const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-stats`, {
  headers: {
    Authorization: `Bearer ${TOKEN}`,
    apikey: ANON_KEY,
  },
});

console.log('Status:', res.status);
const text = await res.text();
console.log(res.ok ? '✅ SUCCESS!' : '❌ FAILED:', text);
```

---

### Detailed Options

Run one of these in your browser console while on the admin page:

### Option 1: Extract Session from localStorage (Works Everywhere!)

```javascript
// This works without needing the supabase client!
async function testJWT() {
  // 1. Get session from localStorage (Supabase stores it there)
  const storageKey = 'supabase.auth.token';
  const stored = localStorage.getItem(storageKey);
  
  if (!stored) {
    console.error('❌ No session found in localStorage. Please sign in first.');
    return;
  }
  
  let session;
  try {
    const parsed = JSON.parse(stored);
    // Supabase stores it as { currentSession: {...}, expiresAt: ... }
    session = parsed.currentSession || parsed;
  } catch (e) {
    console.error('❌ Failed to parse session from localStorage:', e);
    return;
  }
  
  if (!session || !session.access_token) {
    console.error('❌ Invalid session format. Please sign in again.');
    return;
  }
  
  console.log('✅ Session found in localStorage');
  console.log('User ID:', session.user?.id);
  console.log('User Email:', session.user?.email);
  console.log('Token expires:', new Date(session.expires_at * 1000));
  
  // 2. Check token validity
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = session.expires_at - now;
  console.log(`Token expires in: ${expiresIn} seconds (${Math.floor(expiresIn / 60)} minutes)`);
  
  if (expiresIn < 0) {
    console.error('❌ Token is expired!');
    console.log('💡 Try refreshing the page or signing in again.');
  } else if (expiresIn < 60) {
    console.warn('⚠️ Token expires soon, should refresh');
  } else {
    console.log('✅ Token is valid');
  }
  
  // 3. Get Supabase URL from Network tab or use the one from failed request
  // Check Network tab → failed admin-stats request → Request URL
  const SUPABASE_URL = 'https://sktuvfvylxxbossjmasq.supabase.co'; // ⬅️ Replace with your URL
  
  // 4. Get anon key from Network tab
  console.log('\n📋 Next steps:');
  console.log('   1. Open Network tab');
  console.log('   2. Find the failed admin-stats request');
  console.log('   3. Click it → Headers → Request Headers');
  console.log('   4. Copy the "apikey" value');
  console.log('   5. Run: testAdminStats("your-anon-key-here")');
  
  // 5. Test function
  window.testAdminStats = async function(anonKey) {
    if (!anonKey || anonKey === 'your-anon-key-here') {
      console.error('❌ Please provide your anon key from Network tab');
      return;
    }
    
    try {
      const url = `${SUPABASE_URL}/functions/v1/admin-stats`;
      console.log('📡 Calling:', url);
      
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: anonKey,
        },
      });
      
      const responseText = await res.text();
      console.log('📥 Response status:', res.status, res.statusText);
      
      if (res.ok) {
        try {
          const data = JSON.parse(responseText);
          console.log('✅ SUCCESS! admin-stats request successful:', data);
        } catch {
          console.log('✅ SUCCESS! Response:', responseText);
        }
      } else {
        console.error('❌ admin-stats request failed');
        console.error('Response:', responseText);
        
        if (res.status === 401) {
          console.error('\n💡 401 Unauthorized error. Possible causes:');
          console.error('   1. Token is expired (check expires_in above)');
          console.error('   2. Functions not redeployed with verify_jwt=true');
          console.error('   3. User not in admin_users table');
          console.error('   4. Wrong Supabase project URL');
          console.error('   5. Wrong anon key');
        }
      }
    } catch (e) {
      console.error('❌ Error calling admin-stats:', e);
    }
  };
  
  return { session, SUPABASE_URL };
}

// Run the test
const testResult = await testJWT();
console.log('\n💡 After getting your anon key from Network tab, run:');
console.log('   testAdminStats("your-anon-key-here")');
```

### Option 2: Extract Everything from Network Tab (No Code Needed!)

1. Open **Network tab** in DevTools
2. Look for the failed `admin-stats` request (status 401)
3. Click on it → **Headers** tab
4. Copy these values:
   - **Request URL** → Contains your Supabase URL (e.g., `https://xxx.supabase.co/functions/v1/admin-stats`)
   - **Request Headers → Authorization** → Contains your JWT token (starts with `Bearer `)
   - **Request Headers → apikey** → Your anon key

Then run this simple test:

```javascript
// Replace these with values from Network tab
const SUPABASE_URL = 'https://sktuvfvylxxbossjmasq.supabase.co'; // Extract from Request URL
const ANON_KEY = 'your-anon-key-from-headers'; // From apikey header
const TOKEN = 'your-token-from-authorization-header'; // From Authorization header (remove "Bearer " prefix)

// Test admin-stats
const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-stats`, {
  headers: {
    Authorization: `Bearer ${TOKEN}`,
    apikey: ANON_KEY,
  },
});

console.log('Status:', res.status);
const text = await res.text();
console.log('Response:', text);

if (res.status === 401) {
  console.error('\n💡 401 Unauthorized. Check:');
  console.error('   1. Token might be expired');
  console.error('   2. Functions need redeployment');
  console.error('   3. User not in admin_users table');
}
```

## Summary Checklist

- [ ] Supabase project URL and keys match `.env` file
- [ ] Edge Function secrets are set correctly
- [ ] All admin functions have `verify_jwt = true` in config
- [ ] Functions have been redeployed after config changes
- [ ] Your user is in the `admin_users` table
- [ ] Token is not expired (check browser console)
- [ ] Using the correct Supabase project (not mixing dev/prod)

If all these are checked and you still get "Invalid JWT" errors, the issue is likely:
1. Functions need to be redeployed
2. Token refresh logic needs to run (try refreshing the page)
3. There's a mismatch between local and production Supabase projects
