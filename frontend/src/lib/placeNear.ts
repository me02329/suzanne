const MARGIN = 12; // distance minimale au bord de l'écran
const GAP = 10; // distance à la carte ou à la ligne d'origine
const WIDTH = 360;
const MIN_BESIDE = 280; // plus étroite que ça, elle ne tient pas à côté de la carte
const HEIGHT = 400;
const LIFT = 24; // la bulle commence un peu au-dessus (ou au-dessous) du clic

interface Box { left: number; right: number; top: number; bottom: number }
/** Point cliqué, élément cliqué (ligne, part) et carte qui le contient, à l'écran. */
export interface Anchor { x: number; y: number; item: Box; card: Box }
export interface Placement { left: number; width: number; maxHeight: number; top?: number; bottom?: number }

/**
 * Place une bulle à côté de la carte d'où elle vient, à la hauteur du clic et
 * sans la recouvrir : à droite, sinon à gauche. Sans place sur les côtés
 * (téléphone), juste au-dessous ou au-dessus de la ligne cliquée, qui reste
 * visible. Toujours entière dans l'écran ; ancrée par le bas dans la moitié
 * basse : elle grandit vers le haut quand la liste arrive.
 */
export function placeNear({ x, y, item, card }: Anchor, screenWidth: number, screenHeight: number): Placement {
  const roomRight = screenWidth - MARGIN - (card.right + GAP);
  const roomLeft = card.left - GAP - MARGIN;
  const toRight = roomRight >= Math.min(WIDTH, Math.max(MIN_BESIDE, roomLeft));
  const room = toRight ? roomRight : roomLeft;
  const beside = room >= MIN_BESIDE;
  const width = Math.min(WIDTH, beside ? room : screenWidth - 2 * MARGIN);
  const left = !beside
    ? Math.max(MARGIN, Math.min(x - width / 2, screenWidth - width - MARGIN))
    : toRight ? card.right + GAP : card.left - GAP - width;
  const below = y <= screenHeight / 2;
  // Distance au bord haut (bulle au-dessous) ou au bord bas (bulle au-dessus).
  let edge = below ? y - LIFT : screenHeight - y - LIFT;
  if (!beside) edge = below ? item.bottom + GAP : screenHeight - item.top + GAP;
  // Élément presque aussi haut que l'écran : on garde au moins de quoi lire.
  edge = Math.max(MARGIN, Math.min(edge, screenHeight - MARGIN - Math.min(160, screenHeight / 2)));
  return { left, width, maxHeight: Math.min(HEIGHT, screenHeight - MARGIN - edge), ...(below ? { top: edge } : { bottom: edge }) };
}
