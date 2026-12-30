import { z, type ZodError } from 'zod';

// Erreurs de validation en français, avec le nom du champ tel qu'on le voit à
// l'écran. Les messages écrits à la main dans les schémas passent tels quels.

const FIELDS: Record<string, string> = {
  name: 'Nom', label: 'Libellé', description: 'Description', amount: 'Montant', to_amount: 'Montant reçu',
  amount_min: 'Montant minimum', amount_max: 'Montant maximum', amount_limit: 'Plafond', target_amount: 'Montant visé',
  current_amount: 'Montant déjà épargné', interest_amount: 'Intérêts et assurance', threshold: 'Seuil', balance: 'Solde',
  initial_balance: 'Solde initial', initial_balance_date: 'Date du solde initial', date: 'Date', from: 'Date de début',
  to: 'Date de fin', start_date: 'Date de début', end_date: 'Date de fin', start_month: 'Mois de départ', month: 'Mois',
  deadline: 'Échéance', due: 'Échéance', fiscal_start_date: "Date d'ouverture fiscale", day_of_month: 'Jour du mois',
  month_of_year: 'Mois', interval: 'Intervalle', period_months: 'Période', frequency: 'Fréquence', type: 'Type', kind: 'Type',
  currency: 'Devise', color: 'Couleur', icon: 'Icône', note: 'Note', pattern: 'Mot du libellé', account_id: 'Compte',
  account: 'Compte', to_account_id: 'Compte de destination', source_account_id: 'Compte source',
  destination_account_id: 'Compte de destination', linked_account_id: 'Prêt lié', payer: 'Compte prélevé',
  category_id: 'Catégorie', category: 'Catégorie', interest_category_id: 'Catégorie des frais', tag_id: 'Tag', tag: 'Tag',
  institution_id: 'Établissement', quantity: 'Quantité', unit_price: 'Cours', fee: 'Frais', annual_fee_rate: 'Frais annuels',
  symbol: 'Symbole', side: 'Sens', reserve: 'Marge de sécurité', cutoff: 'Dernier jour des achats', debit: 'Jour du prélèvement',
  expected: 'Montant à récupérer', percent: 'Part (%)', first: 'Première personne', second: 'Deuxième personne', min: 'Minimum',
  max: 'Maximum', priority: 'Priorité', principal: 'Capital', interest: 'Intérêts', insurance: 'Assurance',
  schedule: "Tableau d'amortissement", csv: 'Fichier CSV', content: 'Fichier', filename: 'Nom du fichier', payload: 'Sauvegarde',
  salary: 'Salaire', scenario: 'Scénario', splits: 'Ventilation', tag_ids: 'Tags', base_url: "Adresse de l'API",
  api_key: 'Clé', model: 'Modèle', history: 'Historique',
};

function fieldOf(issue: z.core.$ZodIssue): string | null {
  const names = issue.path.filter((p): p is string => typeof p === 'string');
  for (let i = names.length - 1; i >= 0; i -= 1) if (FIELDS[names[i]!]) return FIELDS[names[i]!]!;
  return null;
}

const nb = (n: number | bigint) => new Intl.NumberFormat('fr-FR').format(n);

function describe(issue: z.core.$ZodRawIssue): string {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.input == null) return 'à renseigner';
      return issue.expected === 'number' || issue.expected === 'int' ? 'nombre attendu' : 'valeur incorrecte';
    case 'too_small':
      if (issue.origin === 'string') return issue.minimum === 1 ? 'à renseigner' : `${nb(issue.minimum)} caractères minimum`;
      if (issue.origin === 'array') return `au moins ${nb(issue.minimum)}`;
      return issue.inclusive ? `${nb(issue.minimum)} minimum` : `doit être supérieur à ${nb(issue.minimum)}`;
    case 'too_big':
      return issue.origin === 'string' ? `${nb(issue.maximum)} caractères maximum` : `${nb(issue.maximum)} maximum`;
    case 'invalid_format':
      return 'format incorrect';
    case 'invalid_value':
    case 'invalid_union':
      return 'choix inconnu';
    case 'custom':
      return 'valeur refusée';
    default:
      return 'valeur incorrecte';
  }
}

// Messages par défaut en français pour tous les schémas ; un message écrit dans
// un schéma garde la priorité.
z.config({ customError: describe });

/** Phrase courte à afficher : « Montant : nombre attendu. » */
export function validationMessage(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'Vérifie les champs du formulaire.';
  const text = issue.message;
  // Une règle métier (« Un transfert ne peut pas être ventilé ») se suffit.
  if (issue.code === 'custom' && /^[A-ZÀ-Ý]/.test(text) && text.includes(' ') && text.length > 20) return /[.!?]$/.test(text) ? text : `${text}.`;
  const field = fieldOf(issue);
  const sentence = field ? `${field} : ${text.charAt(0).toLowerCase()}${text.slice(1)}` : `Saisie à vérifier : ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}
