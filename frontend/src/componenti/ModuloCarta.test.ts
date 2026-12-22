import { afterEach, describe, expect, it, vi } from 'vitest';

import { ErroreApi } from '../api/http';
import { CARTE_DI_PROVA, leggiConfigurazione, pagamenti } from '../api/pagamenti';
import { ASPETTO, messaggioErrore, messaggioModulo, OPZIONI_MODULO, opzioniElements } from './ModuloCarta';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('il modulo della carta (Stripe Payment Element)', () => {
  it('solo carte, in euro, con l’importo della prenotazione', () => {
    const opzioni = opzioniElements(9000);

    expect(opzioni).toMatchObject({ mode: 'payment', amount: 9000, currency: 'eur', locale: 'it' });
    expect(opzioni.allowedPaymentMethodTypes).toEqual(['card']);
  });

  it('senza Link e senza wallet', () => {
    expect(OPZIONI_MODULO.wallets).toEqual({ applePay: 'never', googlePay: 'never', link: 'never' });
  });

  it('con i colori del sito, in esadecimale come li vuole Stripe', () => {
    const colori = Object.entries(ASPETTO.variables ?? {}).filter(([nome]) => nome.startsWith('color'));

    expect(colori.length).toBeGreaterThan(0);
    for (const [, valore] of colori) {
      expect(valore).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(ASPETTO.variables?.colorPrimary).toBe('#2f4a3a');
    expect(ASPETTO.variables?.fontFamily).toContain('Inter Tight');
  });

  it('il riquadro della modalità test ha la carta che riesce e quella rifiutata', () => {
    expect(CARTE_DI_PROVA.map((carta) => carta.numero)).toEqual(['4242 4242 4242 4242', '4000 0000 0000 0002']);
  });

  it('la chiave pubblicabile arriva da Pagamenti, con una GET', async () => {
    const finta = vi.fn(
      async (_percorso: string, _opzioni?: RequestInit) =>
        new Response(JSON.stringify({ provider: 'stripe', chiavePubblicabile: 'pk_test_123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', finta);
    vi.stubGlobal('document', { cookie: '' });

    const configurazione = await pagamenti.configurazione();

    expect(configurazione.chiavePubblicabile).toBe('pk_test_123');
    expect(finta.mock.calls[0][0]).toBe('/api/pagamenti/configurazione');
    expect(finta.mock.calls[0][1]?.method).toBe('GET');
    // Mai dalla cache: dopo aver aggiunto la chiave la pagina ripeteva "manca la chiave"
    expect(finta.mock.calls[0][1]?.cache).toBe('no-store');
  });

  it('una chiave rifiutata da Stripe non sembra un problema di connessione', () => {
    expect(messaggioModulo('invalid_request_error')).toContain('STRIPE_PUBLISHABLE_KEY');
    expect(messaggioModulo('api_connection_error')).toContain('Controlla la connessione');
  });

  it('solo un null esplicito vuol dire "manca la chiave"', () => {
    expect(leggiConfigurazione({ provider: 'stripe', chiavePubblicabile: null }).chiavePubblicabile).toBeNull();
    for (const altro of ['<html></html>', undefined, {}, { chiavePubblicabile: '' }]) {
      expect(() => leggiConfigurazione(altro)).toThrow(ErroreApi);
    }
  });

  it('una richiesta fallita non si confonde con la chiave mancante né con Stripe non caricato', async () => {
    vi.stubGlobal('document', { cookie: '' });
    for (const stato of [401, 403, 404, 503]) {
      vi.stubGlobal('fetch', async () => new Response(null, { status: stato }));
      const errore = await pagamenti.configurazione().catch((e: unknown) => e);
      expect(messaggioErrore(errore)).toContain(`configurazione del pagamento (HTTP ${stato})`);
    }
    expect(messaggioErrore(new Error('Failed to load Stripe.js'))).toContain('non si è caricato');
  });
});
