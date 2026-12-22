/*
 * I disegni delle tappe della tracciabilità, al tratto come le botaniche: la
 * ricetta (l'alambicco), il lotto (il sacco con il controllo qualità) e la
 * bottiglia con il suo cartellino. Decorativi: il testo della tappa dice già
 * tutto (aria-hidden). Colori in stile-soci.css (.tappa-disegno).
 */

/** L'alambicco di rame: la ricetta diventa gin. */
export function DisegnoRicetta({ className = '' }: { className?: string }) {
  return (
    <svg className={`tappa-disegno ${className}`} viewBox="0 0 80 80" aria-hidden="true" focusable="false">
      <path className="tappa-disegno__rame" d="M17 60C12 49 16 38 29 36H35C48 38 52 49 47 60Z" />
      <path className="tappa-disegno__rame" d="M26 36C26 28 38 28 38 36" />
      <path className="tappa-disegno__tratto" d="M32 29V24M37 31C46 21 58 21 64 33V44" />
      <path className="tappa-disegno__pieno" d="M58 44H71V64H58Z" />
      <path className="tappa-disegno__tratto" d="M60 49H69M60 54H69M60 59H69M64 64V70" />
      <path className="tappa-disegno__tratto" d="M12 64H52M18 60L16 70M46 60L48 70" />
      <path className="tappa-disegno__accento" d="M27 70C25 67 28 66 28 64C30 66 31 68 29 70ZM35 70C33 66 37 65 36 62C39 65 40 68 37 70Z" />
      <path className="tappa-disegno__tratto" d="M22 48C28 51 36 51 42 48" />
    </svg>
  );
}

/** Il sacco del lotto, legato, con il bollino del controllo qualità. */
export function DisegnoLotto({ conforme = true, className = '' }: { conforme?: boolean; className?: string }) {
  return (
    <svg className={`tappa-disegno ${className}`} viewBox="0 0 80 80" aria-hidden="true" focusable="false">
      <path className="tappa-disegno__pieno" d="M23 30C14 44 14 62 24 70H52C62 62 62 44 53 30Z" />
      <path className="tappa-disegno__tratto" d="M26 30C30 25 46 25 50 30M28 26H48" />
      <path className="tappa-disegno__tratto" d="M31 25C28 18 33 15 35 20M45 25C48 18 43 15 41 20" />
      <path className="tappa-disegno__tratto" d="M25 48C34 51 43 51 51 48M24 58C34 61 43 61 52 58" />
      <circle className={conforme ? 'tappa-disegno__bollino' : 'tappa-disegno__bollino tappa-disegno__bollino--no'} cx="58" cy="60" r="10" />
      {conforme ? (
        <path className="tappa-disegno__segno" d="M53 60L56.5 63.5L63.5 56.5" />
      ) : (
        <path className="tappa-disegno__segno" d="M54.5 56.5L61.5 63.5M61.5 56.5L54.5 63.5" />
      )}
    </svg>
  );
}

/** La bottiglia con il tappo, l'etichetta e il cartellino del numero. */
export function DisegnoBottiglia({ className = '' }: { className?: string }) {
  return (
    <svg className={`tappa-disegno ${className}`} viewBox="0 0 80 80" aria-hidden="true" focusable="false">
      <path className="tappa-disegno__rame" d="M33 5H45V11H33Z" />
      <path
        className="tappa-disegno__vetro"
        d="M34 11H44V22C44 26 53 28 53 36V68C53 70.5 51.5 72 49 72H29C26.5 72 25 70.5 25 68V36C25 28 34 26 34 22Z"
      />
      <path className="tappa-disegno__pieno" d="M28.5 41H49.5V58H28.5Z" />
      <path className="tappa-disegno__tratto" d="M32 47H46M34 52H44" />
      <path className="tappa-disegno__tratto" d="M44 24C53 24 58 28 60 33" />
      <path className="tappa-disegno__accento" d="M57 33L72 35.5L70.5 45L55.5 42.5Z" />
      <path className="tappa-disegno__tratto" d="M60 39.5L67 40.6" />
    </svg>
  );
}

/**
 * Il sentiero dietro le tappe (viewBox 1000 × 80): passa per il centro di
 * ogni tondo e tra un tondo e l'altro sale o scende, come in montagna.
 */
export function sentiero(tappe: number): string {
  const passo = 1000 / tappe;
  const centro = (i: number) => passo * (i + 0.5);
  const tratti = [`M0 40L${centro(0)} 40`];
  for (let i = 0; i < tappe - 1; i++) {
    const y = i % 2 ? 72 : 8;
    tratti.push(`C${centro(i) + passo * 0.35} ${y} ${centro(i + 1) - passo * 0.35} ${y} ${centro(i + 1)} 40`);
  }
  tratti.push('L1000 40');
  return tratti.join('');
}
