/* Pagamenti: la configurazione del modulo di pagamento nel browser. */
import { api } from './http';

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

export const pagamenti = {
  configurazione: () => api<ConfigurazioneModulo>('GET', '/api/pagamenti/configurazione'),
};

/** Le carte di prova di Stripe che il riquadro "Modalità test" suggerisce. */
export const CARTE_DI_PROVA = [
  { numero: '4242 4242 4242 4242', esito: 'pagamento riuscito' },
  { numero: '4000 0000 0000 0002', esito: 'carta rifiutata dalla banca' },
] as const;
