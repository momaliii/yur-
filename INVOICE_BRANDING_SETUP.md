# Invoice Branding Setup Guide

This document explains how to set up the invoice branding feature, including the required Supabase Storage bucket.

## Overview

Users can now customize their invoice appearance with:
- **Brand Name**: Custom company/brand name shown on invoices
- **Invoice Label**: Custom label (e.g., "INVOICE", "فاتورة")
- **Primary Color**: Main brand color (hex format)
- **Accent Color**: Secondary brand color (hex format)
- **Logo**: Upload a logo image (PNG, JPG, WebP, max 2MB)
- **Footer**: Automatically shows "Created by <Brand> • Powered by YUR Finance"

## Storage Bucket Setup

### 1. Create the Storage Bucket

In your Supabase Dashboard:

1. Go to **Storage** → **Buckets**
2. Click **New bucket**
3. Name: `invoice-logos`
4. **Public bucket**: ✅ Enable (so logos can be accessed via public URLs)
5. Click **Create bucket**

### 2. Set Up Bucket Policies

After creating the bucket, configure policies to allow:
- **Authenticated users** to upload/update logos in their own folder (`{user_id}/logo.*`)
- **Public** to read logos (since bucket is public)

#### Option A: Via Dashboard (Recommended)

1. Go to **Storage** → **Policies** → `invoice-logos`
2. Add policy for **INSERT**:
   - Policy name: `Users can upload their own logos`
   - Allowed operation: `INSERT`
   - Policy definition:
     ```sql
     (bucket_id = 'invoice-logos'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)
     ```
   - This ensures users can only upload to their own folder (`{user_id}/`)

3. Add policy for **UPDATE**:
   - Policy name: `Users can update their own logos`
   - Allowed operation: `UPDATE`
   - Policy definition:
     ```sql
     (bucket_id = 'invoice-logos'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)
     ```

4. Add policy for **DELETE**:
   - Policy name: `Users can delete their own logos`
   - Allowed operation: `DELETE`
   - Policy definition:
     ```sql
     (bucket_id = 'invoice-logos'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)
     ```

5. **SELECT** policy is not needed if the bucket is public (public read is automatic)

#### Option B: Via SQL Migration

Alternatively, you can add policies via SQL:

```sql
-- Allow authenticated users to upload logos to their own folder
CREATE POLICY "Users can upload their own logos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'invoice-logos' AND
  (storage.foldername(name))[1] = (auth.uid())::text
);

-- Allow authenticated users to update their own logos
CREATE POLICY "Users can update their own logos"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'invoice-logos' AND
  (storage.foldername(name))[1] = (auth.uid())::text
);

-- Allow authenticated users to delete their own logos
CREATE POLICY "Users can delete their own logos"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'invoice-logos' AND
  (storage.foldername(name))[1] = (auth.uid())::text
);
```

## Database Migration

Run the migration file:
```
supabase/migrations/018_add_invoice_branding.sql
```

This adds the following columns to `user_profiles`:
- `invoice_brand_name` (text)
- `invoice_label` (text, default: 'INVOICE')
- `invoice_primary_color` (text, default: '#6366f1')
- `invoice_accent_color` (text, default: '#8b5cf6')
- `invoice_logo_path` (text, Storage path)
- `invoice_footer_mode` (text, default: 'powered_by')

## Usage

### For Users

1. Go to **Profile** page
2. Scroll to **Invoice Branding** section
3. Configure:
   - Brand name (defaults to user's name or email prefix)
   - Invoice label (defaults to "INVOICE")
   - Primary and accent colors (color pickers)
   - Logo upload (PNG, JPG, WebP, max 2MB)
4. Click **Save Branding**

### Branding Application

The branding is automatically applied to:
- **Invoice list page** (`/invoices`) - PDF exports
- **Public invoice share page** (`/invoice/:token`) - View and PDF exports
- **Invoice emails** - Sent via email to clients

### Footer Text

The footer automatically displays:
- **Default mode** (`powered_by`): "Created by <Brand Name> • Powered by YUR Finance"
- **User-only mode** (`created_by_user`): "Created by <Brand Name>"
- **YUR-only mode** (`yur_only`): "Created by YUR Finance"

## Logo Storage Path Format

Logos are stored at:
```
invoice-logos/{user_id}/logo.{ext}
```

Example:
```
invoice-logos/123e4567-e89b-12d3-a456-426614174000/logo.png
```

## Troubleshooting

### Logo upload fails

1. **Check bucket exists**: Ensure `invoice-logos` bucket is created
2. **Check bucket is public**: Public bucket allows read access without authentication
3. **Check policies**: Verify INSERT/UPDATE/DELETE policies are set correctly
4. **Check file size**: Max 2MB
5. **Check file type**: Only PNG, JPG, JPEG, WebP allowed

### Logo not showing in invoices

1. **Check logo path**: Verify `invoice_logo_path` is saved in `user_profiles`
2. **Check public URL**: Logo URLs are generated using `getPublicUrl()` - ensure bucket is public
3. **Check CORS**: If accessing from a different domain, ensure CORS is configured

### Branding not applying

1. **Check user profile**: Verify branding fields are saved in `user_profiles` table
2. **Check defaults**: If no branding is set, defaults are used (YUR Finance, indigo colors)
3. **Clear cache**: Try refreshing the page or clearing browser cache

## API Changes

### Edge Function: `invoice-public`

Now returns a `branding` object:
```json
{
  "invoice": { ... },
  "client": { ... },
  "branding": {
    "brandName": "User's Brand",
    "label": "INVOICE",
    "primaryColor": "#6366f1",
    "accentColor": "#8b5cf6",
    "logoUrl": "https://...",
    "footerMode": "powered_by"
  }
}
```

### Edge Function: `send-invoice-email`

Email template now includes:
- Brand name and logo in header
- Custom colors
- Footer text: "Created by <Brand> • Powered by YUR Finance"
