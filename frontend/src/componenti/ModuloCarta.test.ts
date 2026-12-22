import { afterEach, describe, expect, it, vi } from 'vitest';

import { CARTE_DI_PROVA, pagamenti } from '../api/pagamenti';
import { ASPETTO, OPZIONI_MODULO, opzioniElements } from './ModuloCarta';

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
  });
});
