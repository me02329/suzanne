import { describe, expect, it } from 'vitest';
import { containsManifest, transferManifest } from './transferManifest.js';

const profile = (id: number) => ({
  user: { uid: 'profil', name: 'Test' },
  accounts: [{ id, uid: 'courant', initial_balance: 20 }],
  transactions: [{ id, uid: 'achat', lines: [{ account_id: id, amount: -42 }] }],
  attachments: [{ transaction_id: id, filename: 'ticket.pdf', data_base64: 'QUFB' }],
  holdings: [{ uid: 'titre', account_id: id, orders: [{ quantity: 1, unit_price: 22 }] }],
});

describe('Vérification du transfert', () => {
  it('traduit les clés locales et autorise des éléments en plus à destination', () => {
    const source = transferManifest(profile(1));
    const other = profile(9);
    expect(transferManifest(other)).toEqual(source);
    other.accounts.push({ id: 8, uid: 'livret', initial_balance: 200 });
    expect(containsManifest(transferManifest(other).rows, source.rows)).toBe(true);
    other.transactions[0].lines[0].account_id = 8;
    expect(containsManifest(transferManifest(other).rows, source.rows)).toBe(false);
  });

  it('détecte les ordres modifiés et les justificatifs manquants ou remplacés', () => {
    const source = transferManifest(profile(1));
    const other = profile(1);
    other.holdings[0].orders[0].unit_price++;
    expect(containsManifest(transferManifest(other).rows, source.rows)).toBe(false);
    const files = profile(1);
    files.attachments.push({ ...files.attachments[0] });
    expect(containsManifest(source.rows, transferManifest(files).rows)).toBe(false);
    files.attachments.pop();
    files.attachments[0].data_base64 = 'QkJC';
    expect(containsManifest(source.rows, transferManifest(files).rows)).toBe(false);
  });
});
