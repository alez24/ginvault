/*
 * Produzione: i piani di produzione delle edizioni (dal gateway:
 * /api/produzione/piani). Un piano nasce con l'edizione e cambia con le
 * consegne; l'unica azione a mano è di Marco: integrare un lotto del magazzino.
 */
import { edizioneDellaStagione, type Stagione } from '../utilita/numeri';
import { api } from './http';

/** Una consegna applicata al piano: i kg utilizzabili sono zero se il lotto non va bene, con il motivo. */
export interface ConsegnaNelPiano {
  ordineId: string;
  lottoId: string;
  origine: string;
  kgOrdinati: number;
  kgArrivati: number;
  kgUtilizzabili: number;
  /** CONFORME o NON_CONFORME; null per le consegne di prima di dicembre 2026 con un'altra origine. */
  esitoQualita: EsitoQualita | null;
  motivo: string;
  consegnataIl: string;
}

export type EsitoQualita = 'CONFORME' | 'NON_CONFORME';

/** Un lotto della botanica di un'edizione, come lo vede un socio (LottoTracciato di Produzione). */
export interface LottoTracciato {
  lottoId: string;
  origine: string;
  kg: number;
  esitoQualita: EsitoQualita | null;
  /** Se la sua botanica è finita nelle bottiglie. */
  usato: boolean;
  provenienza: 'CONSEGNA' | 'INTEGRAZIONE';
  /** Giorno della consegna o dell'integrazione (AAAA-MM-GG). */
  il: string;
}

/** GET /api/produzione/tracciabilita/{edizioneId}: la vede anche il SOCIO. */
export interface Tracciabilita {
  edizioneId: string;
  formulazione: { id: string; versione: number };
  botanica: string;
  stagione: Stagione;
  origineRichiesta: string;
  lotti: LottoTracciato[];
}

export const NOMI_ESITI: Record<EsitoQualita, string> = {
  CONFORME: 'conforme al controllo qualità',
  NON_CONFORME: 'non conforme al controllo qualità',
};

export interface IntegrazioneNelPiano {
  lottoId: string;
  origine: string;
  kg: number;
  motivo: string;
  integrataIl: string;
}

/** Dopo la consegna di Elena: 12 kg previsti, 10,8 disponibili, 1,2 mancanti, 540 bottiglie producibili. */
export interface Piano {
  id: string;
  edizioneId: string;
  formulazione: { id: string; versione: number };
  botanica: string;
  /** La stagione dell'edizione, da EdizioneCreata. */
  stagione: Stagione;
  grammiPerBottiglia: number;
  origineRichiesta: string;
  kgPrevisti: number;
  kgDisponibili: number;
  kgMancanti: number;
  tiraturaPrevista: number;
  bottiglieProducibili: number;
  consegne: ConsegnaNelPiano[];
  integrazioni: IntegrazioneNelPiano[];
  creatoIl: string;
  aggiornatoIl: string;
}

/** Un lotto del magazzino che il piano potrebbe integrare. stessaOrigine dice in anticipo se va bene. */
export interface LottoDelPiano {
  lottoId: string;
  origine: string;
  kg: number;
  kgDisponibili: number;
  scadenza: string;
  fornitore: string;
  stessaOrigine: boolean;
}

export interface LottiDelPiano {
  pianoId: string;
  botanica: string;
  origineRichiesta: string;
  kgMancanti: number;
  lotti: LottoDelPiano[];
}

export type EsitoIntegrazione = 'RESA_RICALCOLATA' | 'RESA_INVARIATA' | 'GIA_INTEGRATO';

export interface RisultatoIntegrazione {
  esito: EsitoIntegrazione;
  piano: Piano;
}

/** I motivi del 409 "Integrazione rifiutata" (IntegrazioneRifiutata.Motivo), più il rifiuto del magazzino. */
export type MotivoRifiuto =
  | 'LOTTO_NON_DISPONIBILE'
  | 'ALTRA_BOTANICA'
  | 'ORIGINE_DIVERSA'
  | 'LOTTO_GIA_INTEGRATO'
  | 'LOTTO_DELLA_CONSEGNA'
  | 'KG_NON_VALIDI'
  | 'PIANO_COMPLETO'
  | 'KG_ECCESSIVI'
  | 'RISERVA_RIFIUTATA';

/**
 * Il nome dell'edizione di un piano, dalla stagione: "Edizione d’estate 2026".
 * Serve dove l'edizione non si può leggere (chi fa gli acquisti non ha accesso a Edizioni).
 */
export function edizioneDelPiano(piano: Pick<Piano, 'creatoIl'> & { stagione?: Stagione | null }): string {
  return edizioneDellaStagione(piano.creatoIl, piano.stagione);
}

const BASE = '/api/produzione/piani';
const id = (valore: string) => encodeURIComponent(valore);

export const produzione = {
  piani: () => api<Piano[]>('GET', BASE),
  /** Il piano di un'edizione: un elenco con un elemento, o vuoto se il piano non è ancora nato. */
  pianiDellEdizione: (edizioneId: string) => api<Piano[]>('GET', `${BASE}?edizione=${id(edizioneId)}`),
  piano: (pianoId: string) => api<Piano>('GET', `${BASE}/${id(pianoId)}`),
  lotti: (pianoId: string) => api<LottiDelPiano>('GET', `${BASE}/${id(pianoId)}/lotti`),
  /** Per l'area soci: lotti, origine ed esito qualità di un'edizione (404 se non ha ancora un piano). */
  tracciabilita: (edizioneId: string) =>
    api<Tracciabilita>('GET', `/api/produzione/tracciabilita/${id(edizioneId)}`),
  integra: (pianoId: string, lottoId: string, kg: number) =>
    api<RisultatoIntegrazione>('POST', `${BASE}/${id(pianoId)}/integrazioni`, { lottoId, kg }),
};
