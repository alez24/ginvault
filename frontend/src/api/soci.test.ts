import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Edizione } from './edizioni';
import {
  confermataDaPoco,
  estiva,
  fase,
  nomeEdizione,
  numeriBottiglie,
  passo,
  possibilita,
  soci,
  type Prenotazione,
  type RegoleDiVendita,
} from './soci';

const REGOLE: RegoleDiVendita = {
  giorniDiPrelazione: 7,
  bottigliePerSocio: 2,
  bottigliePerCliente: 6,
  prezzoSoci: 45,
  prezzoOnline: 52,
  minutiPerPagare: 15,
};

type PerPossibilita = Pick<Edizione, 'id' | 'stato' | 'quote' | 'prenotate'>;

function edizione(modifiche: Partial<PerPossibilita> = {}): PerPossibilita {
  return {
    id: 'e1',
    stato: 'IN_PRELAZIONE',
    quote: { SOCI: 300, BAR: 120, ONLINE: 120 },
    prenotate: { SOCI: 0, BAR: 0, ONLINE: 0 },
    ...modifiche,
  };
}

function prenotazione(modifiche: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: 'p1',
    edizione: {
      id: 'e1',
      botanicaDiStagione: 'lavanda',
      stagione: 'ESTATE',
      origineBotanica: 'Alta Val Varaita (Alpi Cozie)',
      tiratura: 540,
      creataIl: '2026-06-01T10:00:00Z',
    },
    canale: 'SOCI',
    bottiglie: 2,
    prezzoPerBottiglia: 45,
    totale: 90,
    stato: 'IN_ATTESA_PAGAMENTO',
    prenotataIl: '2026-06-02T09:00:00Z',
    scadeIl: '2026-06-02T09:15:00Z',
    pagamento: null,
    numeriBottiglia: [],
    annullamento: null,
    rimborso: null,
    ritiro: {
      occasione: 'masterclass d’agosto',
      tema: 'Il ginepro e la lavanda',
      descrizione: 'In distilleria.',
      inizio: '2026-08-22T18:00:00+02:00',
      fine: '2026-08-22T20:00:00+02:00',
      luogo: 'Distilleria GinVault',
      daPortare: 'Un documento',
    },
    ...modifiche,
  };
}

describe('a che punto è una prenotazione (fase)', () => {
  const prima = new Date('2026-06-02T09:10:00Z');
  const dopo = new Date('2026-06-02T09:15:00Z');

  it('da pagare finché non scade, poi tempo finito (la annulla Edizioni)', () => {
    expect(fase(prenotazione(), prima)).toBe('DA_PAGARE');
    expect(fase(prenotazione(), dopo)).toBe('TEMPO_FINITO');
  });

  it('in pagamento appena parte la richiesta, anche oltre la scadenza: decide la SAGA', () => {
    const pagamento = { richiestoIl: '2026-06-02T09:14:00Z', riferimento: null, carta: null, confermataIl: null };
    expect(fase(prenotazione({ pagamento }), prima)).toBe('IN_PAGAMENTO');
    expect(fase(prenotazione({ pagamento }), dopo)).toBe('IN_PAGAMENTO');
  });

  it('confermata e annullata restano tali', () => {
    expect(fase(prenotazione({ stato: 'CONFERMATA', numeriBottiglia: [112, 113] }), dopo)).toBe('CONFERMATA');
    expect(fase(prenotazione({ stato: 'ANNULLATA' }), prima)).toBe('ANNULLATA');
  });
});

describe('i tre passi della prenotazione (passo)', () => {
  const adesso = new Date('2026-06-02T09:10:00Z');
  const confermata = prenotazione({
    stato: 'CONFERMATA',
    numeriBottiglia: [112, 113],
    pagamento: {
      richiestoIl: '2026-06-02T09:04:00Z',
      riferimento: 'pi_1',
      carta: 'Visa •••• 4242',
      confermataIl: '2026-06-02T09:05:00Z',
    },
  });

  it('senza prenotazioni in corso si sceglie la quantità', () => {
    expect(passo([], adesso)).toBe('QUANTITA');
    expect(passo([prenotazione({ stato: 'ANNULLATA' })], adesso)).toBe('QUANTITA');
  });

  it('con una prenotazione da pagare (anche a tempo finito) si è al pagamento', () => {
    expect(passo([prenotazione()], adesso)).toBe('PAGAMENTO');
    expect(passo([prenotazione()], new Date('2026-06-02T09:16:00Z'))).toBe('PAGAMENTO');
  });

  it('con il pagamento partito, o appena riuscito, si è alla conferma', () => {
    const inCorso = prenotazione({
      pagamento: { richiestoIl: '2026-06-02T09:09:00Z', riferimento: null, carta: null, confermataIl: null },
    });
    expect(passo([inCorso], adesso)).toBe('CONFERMA');
    expect(passo([confermata], adesso)).toBe('CONFERMA');
    expect(confermataDaPoco([confermata], adesso)).toBe(confermata);
  });

  it('la ricevuta resta 15 minuti, o finché non la si chiude', () => {
    expect(passo([confermata], new Date('2026-06-02T09:20:00Z'))).toBe('CONFERMA');
    expect(passo([confermata], new Date('2026-06-02T09:21:00Z'))).toBe('QUANTITA');
    expect(passo([confermata], adesso, 'p1')).toBe('QUANTITA');
    expect(confermataDaPoco([confermata], adesso, 'p1')).toBeUndefined();
  });
});

describe('annullare prima di pagare', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('è una POST sull’annullamento della prenotazione', async () => {
    const finta = vi.fn(
      async (_percorso: string, _opzioni?: RequestInit) =>
        new Response(JSON.stringify(prenotazione({ stato: 'ANNULLATA' })), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', finta);
    vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=abc' });

    const annullata = await soci.annulla('p 1');

    expect(annullata.stato).toBe('ANNULLATA');
    expect(finta.mock.calls[0][0]).toBe('/api/edizioni/prenotazioni/p%201/annullamento');
    expect(finta.mock.calls[0][1]?.method).toBe('POST');
  });
});

describe('quante bottiglie si possono ancora prenotare (possibilita)', () => {
  it('in prelazione: quota dei soci, al massimo 2, a 45 €', () => {
    expect(possibilita(edizione(), REGOLE, [])).toEqual({
      canale: 'SOCI',
      prezzo: 45,
      massimo: 2,
      giaPrenotate: 0,
      libere: 300,
      ancora: 2,
      motivo: null,
    });
  });

  it('dopo la prelazione: quota online, al massimo 6, a 52 €', () => {
    const online = possibilita(edizione({ stato: 'IN_VENDITA' }), REGOLE, []);
    expect(online).toMatchObject({ canale: 'ONLINE', prezzo: 52, massimo: 6, ancora: 6 });
  });

  it('il limite conta le prenotazioni non annullate dello stesso canale e della stessa edizione', () => {
    const mie = [
      prenotazione({ id: 'a', bottiglie: 1, stato: 'CONFERMATA' }),
      prenotazione({ id: 'b', bottiglie: 2, stato: 'ANNULLATA' }),
      prenotazione({ id: 'c', bottiglie: 2, edizione: { ...prenotazione().edizione, id: 'altra' } }),
      prenotazione({ id: 'd', bottiglie: 3, canale: 'ONLINE' }),
    ];
    expect(possibilita(edizione(), REGOLE, mie)).toMatchObject({ giaPrenotate: 1, ancora: 1, motivo: null });
    expect(possibilita(edizione({ stato: 'IN_VENDITA' }), REGOLE, mie)).toMatchObject({ giaPrenotate: 3, ancora: 3 });
  });

  it('un cliente in prelazione aspetta la vendita online: PRELAZIONE', () => {
    expect(possibilita(edizione(), REGOLE, [], true)).toMatchObject({
      canale: 'ONLINE',
      prezzo: 52,
      massimo: 6,
      ancora: 0,
      motivo: 'PRELAZIONE',
    });
    // dopo la prelazione compra come tutti
    expect(possibilita(edizione({ stato: 'IN_VENDITA' }), REGOLE, [], true)).toMatchObject({ ancora: 6, motivo: null });
  });

  it('raggiunto il massimo: LIMITE', () => {
    const mie = [prenotazione({ bottiglie: 2, stato: 'CONFERMATA' })];
    expect(possibilita(edizione(), REGOLE, mie)).toMatchObject({ ancora: 0, motivo: 'LIMITE' });
  });

  it('non più delle bottiglie libere nella quota; a quota finita: ESAURITA', () => {
    const quasi = edizione({ prenotate: { SOCI: 299, BAR: 0, ONLINE: 0 } });
    expect(possibilita(quasi, REGOLE, [])).toMatchObject({ libere: 1, ancora: 1 });
    const finita = edizione({ stato: 'IN_VENDITA', prenotate: { SOCI: 300, BAR: 0, ONLINE: 120 } });
    expect(possibilita(finita, REGOLE, [])).toMatchObject({ libere: 0, ancora: 0, motivo: 'ESAURITA' });
  });
});

describe('parole dell’area soci', () => {
  it('i numeri delle bottiglie', () => {
    expect(numeriBottiglie([])).toBe('');
    expect(numeriBottiglie([112])).toBe('n. 112');
    expect(numeriBottiglie([112, 113])).toBe('n. 112 e 113');
    expect(numeriBottiglie([110, 111, 112])).toBe('n. 110, 111 e 112');
  });

  it('il nome dell’edizione dalla stagione dell’annuncio, la lavanda solo d’estate', () => {
    expect(nomeEdizione({ creataIl: '2026-06-01T10:00:00Z' })).toBe('Edizione d’estate 2026');
    expect(estiva('Edizione d’estate 2026')).toBe(true);
    expect(estiva(nomeEdizione({ creataIl: '2026-11-11T10:00:00Z' }))).toBe(false);
  });

  it('con la stagione scelta il nome segue la scelta, non il mese', () => {
    expect(nomeEdizione({ creataIl: '2026-12-14T10:00:00Z', stagione: 'ESTATE' })).toBe('Edizione d’estate 2026');
    expect(estiva(nomeEdizione({ creataIl: '2026-12-14T10:00:00Z', stagione: 'ESTATE' }))).toBe(true);
  });
});
