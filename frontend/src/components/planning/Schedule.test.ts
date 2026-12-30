import { describe, expect, it } from 'vitest';
import { parseSchedule } from './Schedule';

describe('parseSchedule', () => {
  it('lit un tableau de banque avec en-tête, dates et décimales françaises', () => {
    expect(parseSchedule('Date;Capital;Intérêts;Assurance\n05/02/2027;1 650,00;120,50;30\n2027-03-05;652;118,5;30')).toEqual([
      { date: '2027-02-05', principal: 1650, interest: 120.5, insurance: 30 },
      { date: '2027-03-05', principal: 652, interest: 118.5, insurance: 30 },
    ]);
  });

  it('accepte des lignes collées depuis un tableur, sans assurance', () => {
    expect(parseSchedule('5/2/2027\t650\t120')).toEqual([{ date: '2027-02-05', principal: 650, interest: 120, insurance: 0 }]);
  });

  it('refuse le tableau entier si une ligne est illisible', () => {
    expect(parseSchedule('05/02/2027;650;120\nligne cassée;1;2')).toBeNull();
    expect(parseSchedule('05/02/2027;abc;120')).toBeNull();
    expect(parseSchedule('')).toBeNull();
  });
});
