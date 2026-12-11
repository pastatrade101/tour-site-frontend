import { derived, writable } from 'svelte/store';

/** The signed-in admin as /auth/me describes them: their role as it is now, not as it was when they signed in. */
export type SessionUser = {
  sub: string;
  email: string;
  name?: string;
  role: string;
  role_name?: string;
  permissions?: string[];
};

/**
 * Whether someone may use what a permission covers. The CMS goes by this to
 * leave out menu links, pages and buttons; the API checks the same keys.
 */
export const allows = (user: SessionUser | null, permission?: string): boolean => {
  if (!permission) return true;
  if (!user) return false;
  // A server from before permissions were sent: show everything, as it did.
  if (user.role === 'super_admin' || !user.permissions) return true;
  return user.permissions.includes(permission);
};

/** Set by the admin layout once the session has been checked. */
export const adminSession = writable<SessionUser | null>(null);

/** `$can('tours.create')` in a component. The type is given because a function that returns a function reads as an unsubscriber. */
export const can = derived<typeof adminSession, (permission?: string) => boolean>(adminSession, ($user) => (permission?: string) => allows($user, permission));

export const roleLabel = (user: Pick<SessionUser, 'role' | 'role_name'> | null) => user?.role_name || (user?.role ?? '').replace(/_/g, ' ');
