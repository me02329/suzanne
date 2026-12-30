import { describe, expect, it } from 'vitest';
import { splitCsvCells, splitCsvRecords } from './csv.js';

describe('splitCsvRecords', () => {
  it('laisse les lignes simples identiques au caractère près', () => {
    const lines = ['date;montant;libelle', '01/12/2026;-12,50;"CB  CARREFOUR"', '02/12/2026;-3;  café ; '];
    expect(splitCsvRecords(lines.join('\r\n') + '\r\n\r\n').records).toEqual(lines);
  });
  it('réunit une cellule qui contient un retour à la ligne', () => {
    const { records, delimiter } = splitCsvRecords('date;montant;libelle\n01/12/2026;-20;"Achat\nen deux lignes"\n02/12/2026;-5;Pain');
    expect(records).toHaveLength(3);
    expect(splitCsvCells(records[1]!, delimiter)).toEqual(['01/12/2026', '-20', 'Achat\nen deux lignes']);
  });
  it('un guillemet isolé n’avale pas les lignes suivantes', () => {
    const csv = 'date;montant;libelle\n01/12/2026;-20;"Achat\n02/12/2026;-5;Pain\n03/12/2026;-6;"Lait"\n04/12/2026;-7;12" vinyle';
    expect(splitCsvRecords(csv).records).toEqual(csv.split('\n'));
  });
});
