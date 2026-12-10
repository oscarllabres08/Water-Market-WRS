type SessionUser = { user_metadata?: Record<string, unknown> } | null;

/** Store owner and approved admin accounts can hide or restore customers. Riders cannot. */
export function canManageCustomerList(user: SessionUser, isStoreOwner: boolean) {
  if (isStoreOwner) return true;
  return String(user?.user_metadata?.signup_channel ?? '') === 'admin';
}
