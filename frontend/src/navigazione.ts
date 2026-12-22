/*
 * Le pagine di GinVault e chi può aprirle. È l'unico punto in cui si decide:
 * lo usano sia il menu (Intestazione) sia le route protette (Protetta).
 * Conta il ruolo ATTIVO ("Agisci come…"), come nel JWT che il gateway manda ai
 * servizi: un distillatore che agisce da socio vede l'area soci, non le edizioni.
 *
 * Attenzione: questo nasconde solo ciò che l'utente non può usare. La sicurezza
 * vera è nei servizi (@PreAuthorize sui ruoli del JWT): una chiamata fatta "a
 * mano" senza il ruolo giusto riceve comunque 403.
 */
import type { Ruolo, Utente } from './sessione/tipi';

export interface Pagina {
  percorso: string;
  etichetta: string;
  /** Un'etichetta diversa per un ruolo attivo: l'area soci, per un cliente, è «Le tue bottiglie». */
  etichettaPer?: Partial<Record<Ruolo, string>>;
  /**
   * undefined = pubblica; [] = qualsiasi utente che ha fatto l'accesso;
   * altrimenti basta UNO dei ruoli elencati.
   */
  ruoli?: Ruolo[];
}

export const PAGINE = {
  home: { percorso: '/', etichetta: 'La distilleria' },
  formulazioni: { percorso: '/distilleria/formulazioni', etichetta: 'Formulazioni', ruoli: ['DISTILLATORE'] },
  edizioni: { percorso: '/distilleria/edizioni', etichetta: 'Edizioni', ruoli: ['DISTILLATORE'] },
  piani: { percorso: '/distilleria/piani', etichetta: 'Produzione', ruoli: ['DISTILLATORE'] },
  acquisti: { percorso: '/acquisti', etichetta: 'Acquisti', ruoli: ['RESP_ACQUISTI'] },
  // Anche il cliente: prenota online, paga e, con una prenotazione confermata, vede la tracciabilità
  soci: { percorso: '/soci', etichetta: 'Area soci', etichettaPer: { CLIENTE: 'Le tue bottiglie' }, ruoli: ['SOCIO', 'CLIENTE'] },
  profilo: { percorso: '/profilo', etichetta: 'Il mio profilo', ruoli: [] },
} satisfies Record<string, Pagina>;

/** Ordine delle voci nel menu. */
const MENU: Pagina[] = [
  PAGINE.home,
  PAGINE.formulazioni,
  PAGINE.edizioni,
  PAGINE.piani,
  PAGINE.acquisti,
  PAGINE.soci,
  PAGINE.profilo,
];

export function accessibile(utente: Utente | null, pagina: Pagina): boolean {
  if (pagina.ruoli === undefined) {
    return true;
  }
  if (utente === null) {
    return false;
  }
  return pagina.ruoli.length === 0 || pagina.ruoli.some((ruolo) => ruolo === utente.ruoloAttivo);
}

/** Un ruolo assegnato all'utente con cui aprirebbe la pagina ("Agisci come…"), se c'è. */
export function ruoloPerAprire(utente: Utente, pagina: Pagina): Ruolo | undefined {
  return pagina.ruoli?.find((ruolo) => utente.ruoli.includes(ruolo));
}

/** La prima pagina del menu riservata a un ruolo: dove si va dopo averlo scelto. */
export function paginaDelRuolo(ruolo: string): Pagina {
  return MENU.find((pagina) => pagina.ruoli?.some((richiesto) => richiesto === ruolo)) ?? PAGINE.home;
}

/** La pagina del menu che contiene un percorso (/distilleria/edizioni/42 -> Edizioni). */
export function paginaDi(percorso: string): Pagina {
  return (
    MENU.filter((pagina) => pagina.percorso !== '/')
      .filter((pagina) => percorso === pagina.percorso || percorso.startsWith(pagina.percorso + '/'))
      .sort((a, b) => b.percorso.length - a.percorso.length)[0] ?? PAGINE.home
  );
}

/** Come si chiama la pagina per chi la apre: dipende dal ruolo attivo. */
export function etichettaDi(pagina: Pagina, utente: Utente | null): string {
  const ruolo = utente?.ruoloAttivo as Ruolo | undefined;
  return (ruolo && pagina.etichettaPer?.[ruolo]) || pagina.etichetta;
}

/** L'utente sta agendo da cliente: niente prelazione, tracciabilità solo di quello che ha comprato. */
export function daCliente(utente: Utente | null): boolean {
  return utente?.ruoloAttivo === 'CLIENTE';
}

/** Le voci del menu per questo utente (null = non ha fatto l'accesso). */
export function vociDelMenu(utente: Utente | null): Pagina[] {
  return MENU.filter((pagina) => accessibile(utente, pagina));
}

/** Come presentare i ruoli: nome e cosa permettono (docs/piano.md, sezione Security). */
export const RUOLI: Record<Ruolo, { nome: string; descrizione: string }> = {
  SOCIO: {
    nome: 'Socio del club',
    descrizione: 'Prenota durante la prelazione (al massimo 2 bottiglie) e segue la tracciabilità delle sue bottiglie.',
  },
  CLIENTE: {
    nome: 'Cliente',
    descrizione:
      'Prenota la quota online dopo la prelazione (al massimo 6 bottiglie) e segue la tracciabilità delle bottiglie che ha comprato.',
  },
  DISTILLATORE: {
    nome: 'Distillatore',
    descrizione: 'Registra formulazioni e prove d’assaggio, annuncia le edizioni e ne ricalcola la tiratura.',
  },
  RESP_ACQUISTI: {
    nome: 'Responsabile acquisti',
    descrizione: 'Ordina le botaniche ai fornitori, registra le consegne e segue lotti e fornitori.',
  },
  ADMIN: {
    nome: 'Amministratore',
    descrizione: 'Gestisce utenti e ruoli.',
  },
};

export function nomeDelRuolo(ruolo: string): string {
  return ruolo in RUOLI ? RUOLI[ruolo as Ruolo].nome : ruolo;
}

/** Elenco leggibile dei ruoli richiesti da una pagina: "Distillatore" o "Socio del club o Cliente". */
export function ruoliRichiesti(pagina: Pagina): string {
  return (pagina.ruoli ?? []).map(nomeDelRuolo).join(' o ');
}
