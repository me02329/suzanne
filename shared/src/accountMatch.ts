// Retrouver un compte d'un jeu de données à l'autre (export ↔ profil) : même
// identité (uid) d'abord, sinon même nom et même devise. Partagé par le serveur
// (remplacement d'un profil) et l'écran qui annonce ce qui va se passer.

export interface MatchableAccount { uid?: string | null; name: string; currency?: string | null }

const nameKey = (a: MatchableAccount) =>
  `${a.name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()}|${(a.currency ?? 'EUR').toUpperCase()}`;

/** Pour chaque compte de `from`, son équivalent dans `to` (chacun pris une seule fois). */
export function matchAccounts<A extends MatchableAccount, B extends MatchableAccount>(from: A[], to: B[]): Map<A, B> {
  const found = new Map<A, B>();
  const used = new Set<B>();
  const pass = (same: (a: A, b: B) => boolean) => {
    for (const a of from) {
      if (found.has(a)) continue;
      const b = to.find((candidate) => !used.has(candidate) && same(a, candidate));
      if (b) { found.set(a, b); used.add(b); }
    }
  };
  pass((a, b) => Boolean(a.uid) && a.uid?.toLowerCase() === b.uid?.toLowerCase());
  pass((a, b) => nameKey(a) === nameKey(b));
  return found;
}
