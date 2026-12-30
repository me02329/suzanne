import type { Prisma } from '@prisma/client';

// Ce qu'un profil reçoit à sa création, et comment reconnaître qu'il n'a rien
// d'autre. Une sauvegarde restaurée dans un tel profil REMPLACE ces valeurs :
// sinon le « Compte courant » à 0 € d'origine masquerait celui de la sauvegarde.

export function defaultCategories(user_id: number) {
  return [
    { user_id, name: 'Courses', type: 'expense' as const, color: '#22c55e', icon: 'shopping-cart' },
    { user_id, name: 'Logement', type: 'expense' as const, color: '#f97316', icon: 'home' },
    { user_id, name: 'Transport', type: 'expense' as const, color: '#06b6d4', icon: 'car' },
    { user_id, name: 'Loisirs', type: 'expense' as const, color: '#a855f7', icon: 'gamepad-2' },
    { user_id, name: 'Santé', type: 'expense' as const, color: '#ef4444', icon: 'heart-pulse' },
    { user_id, name: 'Salaire', type: 'income' as const, color: '#16a34a', icon: 'wallet' },
    { user_id, name: 'Remboursement', type: 'income' as const, color: '#0ea5e9', icon: 'refresh-cw' },
  ];
}

/** Profil vide : rien d'autre que ce qu'un profil reçoit à sa création. */
export async function isEmptyProfile(db: Prisma.TransactionClient, user_id: number): Promise<boolean> {
  const profile = await db.user.findUniqueOrThrow({
    where: { id: user_id }, include: { _count: true, accounts: true, categories: true },
  });
  if (Object.entries(profile._count).some(([key, count]) => !['accounts', 'categories'].includes(key) && count > 0)) return false;
  const [account] = profile.accounts;
  if (profile.accounts.length > 1 || (account && (account.name !== 'Compte courant' || account.type !== 'checking'
    || account.currency !== 'EUR' || account.initial_balance !== 0 || account.archived || account.professional
    || account.orders_affect_cash || account.fiscal_start_date || account.annual_fee_rate != null))) return false;
  const defaults = defaultCategories(user_id);
  return profile.categories.every((c) => !c.description && defaults.some((d) =>
    d.name === c.name && d.type === c.type && d.color === c.color && d.icon === c.icon));
}

/** Retire d'un profil vide les valeurs que la sauvegarde va fournir. */
export async function dropReplacedDefaults(db: Prisma.TransactionClient, user_id: number, payload: { accounts?: unknown[]; categories?: unknown[] }): Promise<void> {
  if (!payload.accounts?.length && !payload.categories?.length) return;
  if (!(await isEmptyProfile(db, user_id))) return;
  if (payload.categories?.length) await db.category.deleteMany({ where: { user_id } });
  if (payload.accounts?.length) await db.account.deleteMany({ where: { user_id } });
}
