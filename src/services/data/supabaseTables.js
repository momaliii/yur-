import { supabase } from '../supabase/client';

function requireSession(session) {
  if (!session?.user?.id) throw new Error('Not authenticated');
  return session.user.id;
}

function withUserId(row, userId) {
  // DB uses user_id column (snake_case)
  return { ...row, user_id: userId };
}

async function listAll(table) {
  const { data, error } = await supabase.from(table).select('*');
  if (error) throw error;
  return data || [];
}

async function insertRow(table, row, userId) {
  const { data, error } = await supabase.from(table).insert(withUserId(row, userId)).select('*').single();
  if (error) throw error;
  return data;
}

async function updateRow(table, id, changes) {
  const { data, error } = await supabase.from(table).update(changes).eq('id', id).select('*').single();
  if (error) throw error;
  return data;
}

async function deleteRow(table, id) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw error;
}

export function createSupabaseAdapter({ getSession }) {
  return {
    // Generic
    async list(table) {
      return await listAll(table);
    },
    async add(table, row) {
      const userId = requireSession(await getSession());
      return await insertRow(table, row, userId);
    },
    async update(table, id, changes) {
      return await updateRow(table, id, changes);
    },
    async remove(table, id) {
      return await deleteRow(table, id);
    },
  };
}

