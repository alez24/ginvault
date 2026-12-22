/*
 * Il colore e il disegno di ogni stagione: un'edizione d'estate ha la lavanda
 * e il sole, una d'inverno il cielo freddo, la neve e il pino.
 *
 * - classeStagione() dà la classe (stagione--estate...) che imposta
 *   --stagione (la tinta, per aloni e fasce) e --stagione-scura (il colore del
 *   testo e del tratto, almeno 5:1 sulla neve): vedi stile.css;
 * - DisegnoStagione è il disegno al tratto, decorativo (aria-hidden);
 * - EtichettaStagione è il cartellino con il disegno piccolo e il nome.
 */
import { NOMI_STAGIONI, type Stagione } from '../utilita/numeri';

/** stagione--estate, oppure stagione--nessuna per i dati di prima del campo. */
export function classeStagione(stagione: Stagione | null | undefined): string {
  return `stagione--${stagione ? stagione.toLowerCase() : 'nessuna'}`;
}

const arrotonda = (n: number) => Math.round(n * 10) / 10;

/** Un fiocco di neve a sei bracci, ognuno con due rametti. */
function fiocco(cx: number, cy: number, r: number): string {
  const tratti: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const fine = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    tratti.push(`M${cx} ${cy}L${arrotonda(fine.x)} ${arrotonda(fine.y)}`);
    const base = { x: cx + r * 0.58 * Math.cos(a), y: cy + r * 0.58 * Math.sin(a) };
    for (const lato of [-1, 1]) {
      const b = a + lato * (Math.PI / 4);
      const punta = { x: base.x + r * 0.32 * Math.cos(b), y: base.y + r * 0.32 * Math.sin(b) };
      tratti.push(`M${arrotonda(base.x)} ${arrotonda(base.y)}L${arrotonda(punta.x)} ${arrotonda(punta.y)}`);
    }
  }
  return tratti.join('');
}

/** I raggi del sole: otto trattini attorno al disco. */
function raggi(cx: number, cy: number, da: number, a: number): string {
  return Array.from({ length: 8 }, (_, i) => {
    const ang = (Math.PI / 4) * i + Math.PI / 8;
    const p = (r: number) => `${arrotonda(cx + r * Math.cos(ang))} ${arrotonda(cy + r * Math.sin(ang))}`;
    return `M${p(da)}L${p(a)}`;
  }).join('');
}

/** Cinque petali tondi attorno al centro: i fiori di primavera. */
function petali(cx: number, cy: number, d: number): { cx: number; cy: number }[] {
  return Array.from({ length: 5 }, (_, i) => {
    const ang = ((Math.PI * 2) / 5) * i - Math.PI / 2;
    return { cx: arrotonda(cx + d * Math.cos(ang)), cy: arrotonda(cy + d * Math.sin(ang)) };
  });
}

/** Una spiga di lavanda: lo stelo e i fiori a coppie, sempre più piccoli verso la punta. */
function spiga(x: number, piede: number, punta: number): { stelo: string; fiori: { cx: number; cy: number; r: number }[] } {
  const fiori = Array.from({ length: 6 }, (_, i) => {
    const y = punta + i * 6;
    return [
      { cx: x - 2.6, cy: y + 1.5, r: 2.2 + i * 0.25 },
      { cx: x + 2.6, cy: y, r: 2.2 + i * 0.25 },
    ];
  }).flat();
  return { stelo: `M${x} ${piede}C${x - 1} ${(piede + punta) / 2} ${x + 1} ${punta + 30} ${x} ${punta}`, fiori };
}

/** Una foglia a mandorla con la nervatura, ruotata e spostata. */
function Foglia({ x, y, angolo, lunga }: { x: number; y: number; angolo: number; lunga: number }) {
  const l = lunga;
  const contorno = `M0 0C${l * 0.3} ${-l * 0.28} ${l * 0.75} ${-l * 0.28} ${l} 0C${l * 0.75} ${l * 0.28} ${l * 0.3} ${l * 0.28} 0 0Z`;
  const nervature = [0.3, 0.52, 0.74]
    .map((t) => `M${l * t} 0L${l * (t + 0.14)} ${-l * 0.14}M${l * t} 0L${l * (t + 0.14)} ${l * 0.14}`)
    .join('');
  return (
    <g transform={`translate(${x} ${y}) rotate(${angolo})`}>
      <path className="stagione-disegno__pieno" d={contorno} />
      <path className="stagione-disegno__tratto" d={`M${-l * 0.12} 0L${l * 0.92} 0${nervature}`} />
    </g>
  );
}

const SPIGHE = [spiga(70, 112, 52), spiga(84, 112, 62), spiga(56, 112, 66)];

/** Il disegno della stagione al tratto: gemme e fiori, sole e lavanda, foglie, neve e pino. */
export function DisegnoStagione({ stagione, className = '' }: { stagione: Stagione; className?: string }) {
  return (
    <svg
      className={`stagione-disegno stagione-disegno--${stagione.toLowerCase()} ${className}`}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
    >
      {stagione === 'PRIMAVERA' && (
        <>
          <path className="stagione-disegno__tratto" d="M14 110C34 92 52 70 66 44C74 30 86 20 104 14" />
          <path className="stagione-disegno__tratto" d="M44 78C36 70 32 60 34 50M58 58C66 56 74 58 82 64" />
          {[
            { x: 34, y: 48, r: 6 },
            { x: 84, y: 66, r: 5 },
            { x: 98, y: 18, r: 6.5 },
          ].map((f) => (
            <g key={`${f.x}`}>
              {petali(f.x, f.y, f.r * 0.85).map((p, i) => (
                <circle key={i} className="stagione-disegno__pieno" cx={p.cx} cy={p.cy} r={f.r * 0.62} />
              ))}
              <circle className="stagione-disegno__cuore" cx={f.x} cy={f.y} r={f.r * 0.32} />
            </g>
          ))}
          <ellipse className="stagione-disegno__pieno" cx="62" cy="40" rx="3" ry="5" transform="rotate(30 62 40)" />
          <ellipse className="stagione-disegno__pieno" cx="24" cy="98" rx="3" ry="5" transform="rotate(-40 24 98)" />
        </>
      )}
      {stagione === 'ESTATE' && (
        <>
          <circle className="stagione-disegno__pieno" cx="88" cy="30" r="13" />
          <path className="stagione-disegno__tratto" d={raggi(88, 30, 18, 25)} />
          {SPIGHE.map((s, i) => (
            <g key={i}>
              <path className="stagione-disegno__tratto" d={s.stelo} />
              {s.fiori.map((f, j) => (
                <circle key={j} className="stagione-disegno__fiore" cx={f.cx} cy={f.cy} r={f.r} />
              ))}
            </g>
          ))}
          <path className="stagione-disegno__tratto" d="M20 112C40 108 90 108 108 112" />
        </>
      )}
      {stagione === 'AUTUNNO' && (
        <>
          <Foglia x={18} y={36} angolo={-18} lunga={46} />
          <Foglia x={52} y={70} angolo={28} lunga={40} />
          <Foglia x={30} y={98} angolo={-6} lunga={30} />
          <path className="stagione-disegno__tratto stagione-disegno__vento" d="M70 26C82 20 96 24 104 32M78 44C88 40 98 42 106 48" />
        </>
      )}
      {stagione === 'INVERNO' && (
        <>
          <path className="stagione-disegno__tratto" d={fiocco(34, 30, 18)} />
          <path className="stagione-disegno__tratto" d={fiocco(96, 22, 9)} />
          <path
            className="stagione-disegno__pieno"
            d="M80 46L64 70H72L58 90H68L52 110H108L92 90H102L88 70H96Z"
          />
          <path className="stagione-disegno__tratto" d="M80 110V116M14 116H112" />
          <circle className="stagione-disegno__cuore" cx="22" cy="72" r="2" />
          <circle className="stagione-disegno__cuore" cx="40" cy="92" r="1.6" />
          <circle className="stagione-disegno__cuore" cx="12" cy="100" r="1.4" />
        </>
      )}
    </svg>
  );
}

/** Il cartellino della stagione: il disegno piccolo e il nome ("Estate"). */
export function EtichettaStagione({ stagione, className = '' }: { stagione: Stagione | null | undefined; className?: string }) {
  if (!stagione) {
    return null;
  }
  return (
    <span className={`etichetta-stagione ${classeStagione(stagione)} ${className}`}>
      <DisegnoStagione stagione={stagione} className="etichetta-stagione__disegno" />
      {NOMI_STAGIONI[stagione]}
    </span>
  );
}
