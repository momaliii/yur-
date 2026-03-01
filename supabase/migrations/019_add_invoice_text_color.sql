-- Migration: Add invoice text color to user_profiles
-- Allows users to customize the text color on invoice headers

alter table public.user_profiles
  add column if not exists invoice_text_color text default '#ffffff';

-- Add comment for documentation
comment on column public.user_profiles.invoice_text_color is 'Text color for invoice header (hex format, e.g. #ffffff for white, #000000 for black)';
