/* Pagamenti: la configurazione del modulo di pagamento nel browser. */
import { api, ErroreApi } from './http';

/**
 * GET /api/pagamenti/configurazione. La chiave PUBBLICABILE di Stripe
 * (pk_test_), in modalità test: serve solo a mostrare il modulo della carta
 * e a creare il riferimento (ConfirmationToken) da mandare a Edizioni. Non
 * permette di addebitare niente: la chiave segreta resta in Pagamenti.
 * null: Pagamenti non ha la chiave (STRIPE_PUBLISHABLE_KEY nel .env).
 */
export interface ConfigurazioneModulo {
  provider: 'stripe';
  chiavePubblicabile: string | null;
}

/**
 * Controlla che la risposta sia davvero la configurazione. Solo un null
 * esplicito vuol dire "Pagamenti non ha la chiave"; qualsiasi altra cosa (es.
 * una pagina HTML con stato 200) è una richiesta fallita.
 */
export function leggiConfigurazione(dati: unknown): ConfigurazioneModulo {
  const chiave =
    typeof dati === 'object' && dati !== null ? (dati as Partial<ConfigurazioneModulo>).chiavePubblicabile : undefined;
  if (chiave === null || (typeof chiave === 'string' && chiave !== '')) {
    return { provider: 'stripe', chiavePubblicabile: chiave };
  }
  throw new ErroreApi(200, 'Risposta non valida', 'La configurazione del pagamento non è quella attesa.');
}

export const pagamenti = {
  /** Sempre dal server: una risposta in cache direbbe "manca la chiave" anche dopo averla configurata. */
  configurazione: async () =>
    leggiConfigurazione(await api('GET', '/api/pagamenti/configurazione', undefined, 'no-store')),
};

/** Le carte di prova di Stripe che il riquadro "Modalità test" suggerisce. */
export const CARTE_DI_PROVA = [
  { numero: '4242 4242 4242 4242', esito: 'pagamento riuscito' },
  { numero: '4000 0000 0000 0002', esito: 'carta rifiutata dalla banca' },
] as const;
