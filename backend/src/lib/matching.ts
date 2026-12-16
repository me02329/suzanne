import { merchantKey } from './anomalies.js';

// Le montant, le compte et la fenêtre de dates ont déjà été vérifiés.
// Un mot générique seul ne suffit pas pour départager deux achats.
export function samePayee(a: string | null, b: string | null) {
  const tokens = (s: string | null) =>
    merchantKey(s)
      .split(' ')
      .filter(
        (w) =>
          w.length >= 3 &&
          ![
            'BANQUE',
            'PRET',
            'CREDIT',
            'ASSURANCE',
            'ABONNEMENT',
            'VIREMENT',
            'MENSUALITE',
            'PRELEVEMENT',
            'FRAIS',
            'PAIEMENT',
            'ACHAT',
            'VOTRE',
            'COMPTE',
          ].includes(w),
      );
  const left = tokens(a);
  const right = tokens(b);
  return left.some((w) => right.includes(w));
}
