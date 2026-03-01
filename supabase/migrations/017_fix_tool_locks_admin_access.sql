-- Migration: Fix tool locks admin access
-- Allows admins to read all tool locks

-- Drop existing policy
drop policy if exists tool_locks_owner_read on public.tool_locks;

-- Create policy that allows users to read their own locks AND admins to read all locks
create policy tool_locks_owner_read on public.tool_locks
  for select
  using (
    user_id = auth.uid() OR
    exists (
      select 1 from public.admin_users au
      where au.user_id = auth.uid()
    )
  );
