-- Migration: Add invoice branding fields to user_profiles
-- Allows users to customize their invoice appearance with brand name, logo, colors, and label

-- Add invoice branding columns to user_profiles
alter table public.user_profiles
  add column if not exists invoice_brand_name text,
  add column if not exists invoice_label text default 'INVOICE',
  add column if not exists invoice_primary_color text default '#6366f1',
  add column if not exists invoice_accent_color text default '#8b5cf6',
  add column if not exists invoice_logo_path text,
  add column if not exists invoice_footer_mode text default 'powered_by';

-- Add constraint for footer mode
alter table public.user_profiles
  drop constraint if exists user_profiles_invoice_footer_mode_check;

alter table public.user_profiles
  add constraint user_profiles_invoice_footer_mode_check
  check (invoice_footer_mode in ('powered_by', 'created_by_user', 'yur_only'));

-- Create index for faster lookups
create index if not exists idx_user_profiles_invoice_brand_name on public.user_profiles(invoice_brand_name);

-- Note: Storage bucket 'invoice-logos' should be created manually in Supabase Dashboard
-- with public read access and authenticated upload policies
