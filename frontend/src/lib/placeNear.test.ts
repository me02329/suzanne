import { describe, expect, it } from 'vitest';
import { placeNear } from './placeNear';

const at = (x: number, y: number, left: number, right: number) => ({
  x, y, item: { left, right, top: y - 20, bottom: y + 20 }, card: { left, right, top: y - 200, bottom: y + 200 },
});

describe('placeNear', () => {
  it('à droite de la carte, sinon à gauche, à la hauteur du clic', () => {
    expect(placeNear(at(500, 300, 272, 800), 1440, 900)).toEqual({ left: 810, width: 360, top: 276, maxHeight: 400 });
    expect(placeNear(at(1300, 700, 860, 1400), 1440, 900)).toEqual({ left: 490, width: 360, bottom: 176, maxHeight: 400 });
  });

  it('se resserre un peu pour tenir à côté de la carte', () => {
    expect(placeNear(at(500, 300, 254, 640), 1009, 768)).toMatchObject({ left: 650, width: 347 });
  });

  it('téléphone : sous la ligne cliquée en haut de l’écran, au-dessus en bas', () => {
    expect(placeNear(at(40, 200, 16, 374), 390, 844)).toEqual({ left: 12, width: 360, top: 230, maxHeight: 400 });
    expect(placeNear(at(350, 800, 16, 374), 390, 844)).toEqual({ left: 18, width: 360, bottom: 74, maxHeight: 400 });
  });

  it('reste entière dans l’écran, où qu’on clique', () => {
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900]] as const) {
      for (const [l, r] of [[10, w - 10], [10, w / 2], [w / 2, w - 10]] as const) {
        for (let x = l; x <= r; x += 20) for (let y = 0; y <= h; y += 20) {
          const p = placeNear(at(x, y, l, r), w, h);
          expect(p.left).toBeGreaterThanOrEqual(12);
          expect(p.left + p.width).toBeLessThanOrEqual(w - 12);
          expect(p.maxHeight).toBeGreaterThanOrEqual(140);
          expect((p.top ?? p.bottom)! + p.maxHeight).toBeLessThanOrEqual(h - 12);
        }
      }
    }
  });
});
