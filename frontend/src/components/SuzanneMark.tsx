import { useId } from 'react';

// Logo de Suzanne : le S des titres sur un trait de surligneur. La lettre prend
// la couleur du texte ; le liseré est une découpe, juste sur tout fond. Même
// dessin que les icônes (tools/logo.mjs).
const LETTER = 'M261.1 397.3Q246.3 397.3 235.7 395Q225 392.6 217.8 390.2Q210.5 387.9 206 387.9Q201.5 387.9 198.3 389.5Q195.1 391 192.4 393Q189.7 394.9 186.8 396.5Q183.9 398 180.1 398Q172.3 398 168.1 393.6Q164 389.2 162 379.3L150.2 325.1Q148.8 317.9 151.8 312.6Q154.9 307.3 162.1 305.2Q169.4 303.2 175.1 305.8Q180.8 308.5 186.1 317.4Q195 332.8 205.7 342.4Q216.3 352.1 228.9 356.6Q241.5 361.1 255.9 361.1Q273.9 361.1 284.5 352.5Q295.1 343.9 295.2 330.1Q295.2 320.9 291 313.5Q286.8 306.1 274.9 299.4Q263.1 292.7 240.4 285.4Q204 274.5 183.2 260Q162.4 245.5 153.7 227.1Q145 208.7 145 186.5Q145 161.1 156.9 141.2Q168.8 121.4 190.7 110.1Q212.7 98.7 242.3 98.7Q259.1 98.7 270.6 101.8Q282.1 105 290.1 108.1Q298.1 111.2 304.1 111.2Q309.3 111.2 312.2 107.9Q315 104.6 318.2 101.3Q321.4 98 327.6 98Q335.1 98 339.6 103.2Q344.2 108.4 348.5 122.5L365.6 177.9Q368.4 187.1 365.3 193.4Q362.2 199.6 353.8 201.9Q346.2 203.9 340.6 200.9Q334.9 197.9 330.8 189.9Q321.6 171.3 308.8 159.3Q295.9 147.2 281.3 141.4Q266.6 135.6 251.6 135.6Q234.7 135.6 224.9 144.8Q215 153.9 215 167.7Q215 177.6 220.1 185.5Q225.1 193.5 237.8 200.7Q250.5 207.9 273.4 216Q308.2 227.2 327.8 241.5Q347.5 255.8 355.5 273.2Q363.6 290.7 363.6 311.7Q363.5 335.6 351.3 355Q339 374.4 316.1 385.9Q293.2 397.3 261.1 397.3Z';
const STROKE = 'M84 318L424 282Q436 281 434 293L425 358Q424 369 412 370L78 404Q66 405 68 393L74 330Q75 319 84 318Z';

export function SuzanneMark({ size = 24, className }: { size?: number; className?: string }) {
  const id = `suzanne-mark-${useId().replace(/:/g, '')}`;
  return (
    <svg className={className} width={size} height={size} viewBox="56 56 400 400" aria-hidden focusable="false">
      <mask id={id} maskUnits="userSpaceOnUse" x="56" y="56" width="400" height="400">
        <rect x="56" y="56" width="400" height="400" fill="#fff" />
        <path d={LETTER} fill="#000" stroke="#000" strokeWidth="20" strokeLinejoin="round" />
      </mask>
      <path d={STROKE} fill="var(--accent-fill)" mask={`url(#${id})`} />
      <path d={LETTER} fill="currentColor" />
    </svg>
  );
}
