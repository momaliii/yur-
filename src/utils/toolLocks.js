// Utility to check if a tool is locked for the current user
import { supabase } from '../services/supabase/client';

export async function isToolLocked(toolKey) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data } = await supabase
      .from('tool_locks')
      .select('locked_until, reason')
      .eq('user_id', user.id)
      .eq('tool_key', toolKey)
      .gt('locked_until', new Date().toISOString())
      .maybeSingle();

    return !!data;
  } catch (error) {
    console.error('Error checking tool lock:', error);
    return false;
  }
}

export async function getToolLockInfo(toolKey) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data } = await supabase
      .from('tool_locks')
      .select('locked_until, reason')
      .eq('user_id', user.id)
      .eq('tool_key', toolKey)
      .gt('locked_until', new Date().toISOString())
      .maybeSingle();

    return data;
  } catch (error) {
    console.error('Error getting tool lock info:', error);
    return null;
  }
}
