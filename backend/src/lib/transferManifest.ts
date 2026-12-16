import { createHash } from 'node:crypto';
import type { BackupPayload } from './backup.js';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const refs: Record<string, string> = {
  account_id: 'accounts', linked_account_id: 'accounts', to_account_id: 'accounts',
  category_id: 'categories', institution_id: 'institutions', tag_id: 'tags',
  transaction_id: 'transactions', refunds_transaction_id: 'transactions', refund_of_id: 'transactions',
  recurring_transaction_id: 'recurring', goal_id: 'goals',
};

// Un élément par occurrence, y compris les ordres et justificatifs identiques.
// Les identifiants locaux changent d'une base à l'autre. Les UID restent stables.
export function transferManifest(payload: BackupPayload) {
  const identities = new Map<string, string>();
  for (const kind of new Set(Object.values(refs))) {
    const rows = payload[kind];
    if (Array.isArray(rows)) for (const row of rows) identities.set(kind + row.id, row.uid);
  }
  function normalize(value: unknown, key = ''): unknown {
    if (value == null) return null;
    if (key === 'data_base64') return hash(String(value));
    if (typeof value === 'number' && refs[key]) return identities.get(refs[key] + value) ?? ['absent', value];
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) {
      const field = key === 'tag_ids' ? 'tag_id' : key === 'matched_transaction_ids' ? 'transaction_id' : '';
      const items = value.map(v => normalize(v, field));
      return field || key === 'tag_names' ? items.sort() : items;
    }
    if (typeof value !== 'object') return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map(k => [k, normalize(record[k], k)]));
  }

  const rows: string[] = [];
  for (const [kind, items] of Object.entries(payload)) {
    if (!Array.isArray(items) || kind === 'entities') continue;
    for (const { id, user_id, created_at, updated_at, ...data } of items) {
      rows.push(kind + ':' + hash(JSON.stringify(normalize(data))));
    }
  }
  rows.sort();
  return { rows, digest: hash(JSON.stringify([payload.user?.uid, payload.user?.name, rows])) };
}

export function containsManifest(destination: string[], expected: string[]) {
  // Les deux listes sont triées. Une fusion peut conserver des éléments supplémentaires.
  let index = 0;
  for (const row of destination) if (row === expected[index]) index++;
  return index === expected.length;
}
