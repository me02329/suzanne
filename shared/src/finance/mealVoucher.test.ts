import { describe, expect, it } from 'vitest';
import { accountFeatures, accountTypeGroup, buildPyramid, mealVoucherStatus } from '../index.js';

describe('titres-restaurant', () => {
  it('plafond du jour : 25 € moins les achats du jour, dans la limite du solde', () => {
    const moves = [{ date: '2026-12-31', amount: -9.5 }, { date: '2026-12-30', amount: -20 }];
    expect(mealVoucherStatus(100, moves, '2026-12-31')).toMatchObject({ spentToday: 9.5, leftToday: 15.5 });
    expect(mealVoucherStatus(8, [], '2026-12-31')).toMatchObject({ spentToday: 0, leftToday: 8 });
    expect(mealVoucherStatus(100, [{ date: '2026-12-31', amount: -30 }], '2026-12-31').leftToday).toBe(0);
  });
  it('de mars à décembre, tout le solde vaut jusqu’à fin février suivante', () => {
    expect(mealVoucherStatus(120, [], '2026-12-31').lots).toEqual([{ amount: 120, until: '2027-02-28' }]);
    expect(mealVoucherStatus(120, [], '2027-03-01').lots).toEqual([{ amount: 120, until: '2028-02-29' }]);
  });
  it('en janvier et février, les achats usent d’abord les titres de l’an passé', () => {
    // 100 € au 31/12, +160 € rechargés, 40 € dépensés : 60 € de 2026 restent à utiliser.
    const moves = [{ date: '2027-01-05', amount: 160 }, { date: '2027-01-08', amount: -40 }, { date: '2026-12-20', amount: -15 }];
    expect(mealVoucherStatus(220, moves, '2027-01-20').lots).toEqual([
      { amount: 60, until: '2027-02-28' },
      { amount: 160, until: '2028-02-29' },
    ]);
    // Anciens titres épuisés : plus rien n'expire cet hiver.
    expect(mealVoucherStatus(140, [{ date: '2027-01-05', amount: 160 }, { date: '2027-01-08', amount: -120 }], '2027-01-20').lots)
      .toEqual([{ amount: 140, until: '2028-02-29' }]);
  });
  it('une recharge datée de demain ne compte pas encore ; un solde vide ne donne rien', () => {
    expect(mealVoucherStatus(210, [{ date: '2027-01-21', amount: 160 }], '2027-01-20').lots).toEqual([{ amount: 50, until: '2027-02-28' }]);
    expect(mealVoucherStatus(0, [], '2027-01-20')).toEqual({ spentToday: 0, leftToday: 0, lots: [] });
  });
  it('ni liquidité, ni placement', () => {
    expect(accountTypeGroup('meal_voucher')).toBe('other');
    expect(accountFeatures('meal_voucher')).toMatchObject({ vouchers: true, holdings: false, liability: false });
    const [item] = buildPyramid([{ id: 1, name: 'Carte', type: 'meal_voucher', balance: 80 }], null).layers.flatMap((l) => l.items);
    expect(item).toMatchObject({ layer: 'secure', bucket: 'cash', amount: 80 });
  });
});
