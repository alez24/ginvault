import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { loadStripe } from '@stripe/stripe-js/pure';
import type {
  Appearance,
  Stripe,
  StripeElements,
  StripeElementsOptionsMode,
  StripePaymentElement,
  StripePaymentElementOptions,
} from '@stripe/stripe-js';

import { ErroreApi } from '../api/http';
import { CARTE_DI_PROVA, pagamenti } from '../api/pagamenti';

/*
 * Il modulo della carta: lo Stripe Payment Element, solo carte, senza Link né
 * wallet. Il numero della carta si scrive dentro un iframe di Stripe e non
 * passa mai da GinVault. Alla conferma il modulo crea un ConfirmationToken
 * (ctoken_...): è l'unica cosa che il front-end manda a Edizioni, come
 * riferimento opaco. Il PaymentIntent lo crea e lo conferma Pagamenti, con la
 * chiave segreta (la SAGA non cambia).
 *
 * Stripe.js si carica solo qui (il pacchetto "pure"), non su tutte le pagine.
 * La Content-Security-Policy di nginx lascia passare i domini della guida
 * ufficiale di Stripe: js.stripe.com (script e iframe), hooks.stripe.com
 * (iframe), api.stripe.com (richieste).
 */

/**
 * I colori e i bordi del sito, nel modulo di Stripe. Le variabili di colore
 * di Stripe vogliono valori esadecimali (non var() né rgba()): sono quelli di
 * stile.css. Il font del sito non si carica dentro l'iframe di Stripe (dovrebbe
 * scaricarlo una pagina di js.stripe.com da questo server): resta un font di
 * sistema simile, con la stessa grandezza.
 */
export const ASPETTO: Appearance = {
  theme: 'stripe',
  labels: 'above',
  variables: {
    colorPrimary: '#2f4a3a', // abete
    colorBackground: '#ffffff',
    colorText: '#24332a', // inchiostro
    colorTextSecondary: '#56685c', // testo-2
    colorDanger: '#7a5b26', // ottone scuro, come gli avvisi di problema del sito
    fontFamily: "'Inter Tight', 'Segoe UI', system-ui, sans-serif",
    fontSizeBase: '16px',
    spacingUnit: '4px',
    borderRadius: '4px',
  },
  rules: {
    '.Input': { border: '1px solid #7f9086', boxShadow: 'none' },
    '.Input:focus': { border: '1px solid #2f4a3a', boxShadow: '0 0 0 3px rgba(47, 74, 58, 0.18)' },
    '.Label': { fontWeight: '500' },
  },
};

/** Elements in modalità "deferred": l'importo della prenotazione, in euro, e solo carte. */
export function opzioniElements(importoCentesimi: number): StripeElementsOptionsMode {
  return {
    mode: 'payment',
    amount: importoCentesimi,
    currency: 'eur',
    allowedPaymentMethodTypes: ['card'],
    locale: 'it',
    appearance: ASPETTO,
  };
}

/** Niente Link, Apple Pay o Google Pay: solo il modulo della carta. */
export const OPZIONI_MODULO: StripePaymentElementOptions = {
  layout: 'tabs',
  wallets: { applePay: 'never', googlePay: 'never', link: 'never' },
};

/** Lo stato del modulo: si carica, è pronto, oppure non si può pagare (e perché). */
export type StatoModulo =
  | { fase: 'carico' }
  | { fase: 'pronto' }
  | { fase: 'non-configurato' }
  | { fase: 'errore'; messaggio: string };

/** Un problema della carta prima di mandarla (numero incompleto, scadenza nel passato...). */
export class ErroreCarta extends Error {
  constructor(messaggio: string) {
    super(messaggio);
    this.name = 'ErroreCarta';
  }
}

/** Stripe.js una volta sola per chiave: tornando sulla pagina non si ricarica. */
const caricati = new Map<string, Promise<Stripe | null>>();

function stripeCon(chiave: string): Promise<Stripe | null> {
  let caricato = caricati.get(chiave);
  if (!caricato) {
    caricato = loadStripe(chiave, { locale: 'it' });
    caricati.set(chiave, caricato);
    caricato.catch(() => caricati.delete(chiave));
  }
  return caricato;
}

const NON_CARICATO =
  'Il modulo di pagamento non si è caricato. Controlla la connessione e ricarica la pagina: la prenotazione resta tua fino alla scadenza.';

const CHIAVE_RIFIUTATA =
  'Stripe non accetta la richiesta del modulo: di solito la chiave pubblicabile (STRIPE_PUBLISHABLE_KEY) è sbagliata o incompleta. La prenotazione resta tua fino alla scadenza.';

/** Stripe.js c'è, ma il modulo non parte: una richiesta rifiutata (es. chiave sbagliata) non è un problema di rete. */
export function messaggioModulo(tipo: string | undefined): string {
  return tipo === 'invalid_request_error' || tipo === 'authentication_error' ? CHIAVE_RIFIUTATA : NON_CARICATO;
}

/**
 * Perché il modulo non c'è: la configurazione non è arrivata da Pagamenti
 * (con lo stato HTTP), oppure Stripe.js non si è caricato. La chiave mancante
 * non passa di qui: è la fase 'non-configurato'.
 */
export function messaggioErrore(errore: unknown): string {
  if (!(errore instanceof ErroreApi)) {
    return NON_CARICATO;
  }
  const stato = errore.stato ? ` (HTTP ${errore.stato})` : '';
  return `Non riesco a leggere la configurazione del pagamento${stato}: ${errore.dettaglio ?? `${errore.titolo}.`} La prenotazione resta tua fino alla scadenza.`;
}

/**
 * Monta il modulo della carta nel contenitore e dà la funzione che, alla
 * conferma, controlla la carta e crea il ConfirmationToken.
 */
export function useModuloCarta(contenitore: RefObject<HTMLDivElement | null>, importoCentesimi: number) {
  const [stato, setStato] = useState<StatoModulo>({ fase: 'carico' });
  const stripe = useRef<Stripe | null>(null);
  const elements = useRef<StripeElements | null>(null);

  useEffect(() => {
    let attivo = true;
    let modulo: StripePaymentElement | null = null;
    setStato({ fase: 'carico' });
    pagamenti
      .configurazione()
      .then(async (configurazione) => {
        if (!configurazione.chiavePubblicabile) {
          if (attivo) setStato({ fase: 'non-configurato' });
          return;
        }
        const caricato = await stripeCon(configurazione.chiavePubblicabile);
        if (!attivo || !contenitore.current) {
          return;
        }
        if (!caricato) {
          setStato({ fase: 'errore', messaggio: NON_CARICATO });
          return;
        }
        stripe.current = caricato;
        elements.current = caricato.elements(opzioniElements(importoCentesimi));
        modulo = elements.current.create('payment', OPZIONI_MODULO);
        modulo.on('ready', () => attivo && setStato({ fase: 'pronto' }));
        modulo.on(
          'loaderror',
          ({ error }) => attivo && setStato({ fase: 'errore', messaggio: messaggioModulo(error.type) }),
        );
        modulo.mount(contenitore.current);
      })
      .catch((errore: unknown) => attivo && setStato({ fase: 'errore', messaggio: messaggioErrore(errore) }));
    return () => {
      attivo = false;
      modulo?.destroy();
      elements.current = null;
    };
  }, [contenitore, importoCentesimi]);

  /** Il riferimento della carta da mandare a Edizioni (ctoken_...). Vale una volta sola. */
  const creaRiferimento = useCallback(async (): Promise<string> => {
    if (!stripe.current || !elements.current) {
      throw new ErroreCarta('Il modulo di pagamento non è ancora pronto.');
    }
    const controllo = await elements.current.submit();
    if (controllo.error) {
      throw new ErroreCarta(controllo.error.message ?? 'Controlla i dati della carta.');
    }
    const risultato = await stripe.current.createConfirmationToken({ elements: elements.current });
    if (risultato.error || !risultato.confirmationToken) {
      throw new ErroreCarta(risultato.error?.message ?? 'La carta non è stata accettata dal modulo di pagamento.');
    }
    return risultato.confirmationToken.id;
  }, []);

  return { stato, creaRiferimento };
}

/** Il riquadro discreto con le carte di prova di Stripe: nessun addebito vero. */
export function ModalitaTest() {
  return (
    <aside className="modalita-test" aria-labelledby="modalita-test-titolo">
      <p className="modalita-test__titolo" id="modalita-test-titolo">
        Modalità test: nessun addebito vero
      </p>
      <dl className="modalita-test__carte">
        {CARTE_DI_PROVA.map((carta) => (
          <div key={carta.numero}>
            <dt>{carta.numero}</dt>
            <dd>{carta.esito}</dd>
          </div>
        ))}
      </dl>
      <p className="modalita-test__nota">Scadenza: una data futura qualsiasi. CVC: tre cifre qualsiasi.</p>
    </aside>
  );
}
