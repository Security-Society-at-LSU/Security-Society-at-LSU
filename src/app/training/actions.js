'use server';

import { revalidatePath } from 'next/cache';
import { trainingAccess } from './access';
import { statuses } from './status';

export async function reportProgress(previous, formData) {
  const id = formData.get('module');
  const status = formData.get('status');
  if (typeof id !== 'string' || !/^0[0-7]$/.test(id) || !Object.hasOwn(statuses, status)) {
    return { error: 'Choose a module and a valid status.' };
  }
  const { user, supabase, membership } = await trainingAccess();
  if (!membership) return { error: 'Training access required.' };
  const { error } = await supabase.from('training_progress').upsert({
    user_id: user.id, module_id: id, status,
  }, { onConflict: 'user_id,module_id' });
  if (error) return { error: 'Could not save progress. Try again.' };
  revalidatePath('/training', 'layout');
  return { saved: status };
}

export async function changeAccess(previous, formData) {
  const { membership, supabase } = await trainingAccess('/training/access');
  if (membership !== 'manager') return { error: 'Manager access required.' };
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const role = formData.get('role');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !['student', 'instructor', 'revoke'].includes(role)) {
    return { error: 'Enter a valid email and select a role.' };
  }
  const { data, error } = await supabase.rpc('set_training_access', {
    p_email: email, p_role: role,
  });
  if (error) return { error: 'Could not change access. Try again.' };
  if (!data) {
    return {
      error: role === 'revoke'
        ? `No editable training membership uses ${email}.`
        : `Access not changed for ${email}. Grant the account's current verified email instead (manager access cannot be changed here); if ${email} is already bound to another account, ask a database operator to resolve it.`,
    };
  }
  revalidatePath('/training', 'layout');
  return { message: role === 'revoke' ? `Revoked access for ${email}.` : `Saved ${email} as ${role}.` };
}
