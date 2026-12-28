import 'server-only';
import { redirect } from 'next/navigation';
import { getAuthData } from '../../../utils/auth/getAuthData';

// Check the live roster on every page and mutation, not just in a layout.
export async function trainingAccess(path = '/training') {
  const auth = await getAuthData();
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(path)}`);
  const { data, error } = await auth.supabase.rpc('training_membership');
  if (error) throw new Error('Unable to check training access');
  if (!data && path !== '/training') redirect('/training');
  return { ...auth, membership: data, instructor: data === 'instructor' || data === 'manager' };
}

export async function getProgress({ supabase, user }) {
  const { data, error } = await supabase.from('training_progress')
    .select('module_id, status').eq('user_id', user.id);
  if (error) throw new Error('Unable to load training progress');
  return Object.fromEntries(data.map(({ module_id, status }) => [module_id, status]));
}
