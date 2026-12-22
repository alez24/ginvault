import { describe, expect, it } from 'vitest';

import type { Edizione } from '../api/edizioni';
import type { Lotto, Ordine } from '../api/magazzino';
import type { Piano } from '../api/produzione';
import type { Formulazione } from '../api/ricette';
import type { Prenotazione, RegoleDiVendita } from '../api/soci';
import {
  conAvvisi,
  perChiCompra,
  perGliAcquisti,
  perIlDistillatore,
  perLAmministratore,
  VOCI_MASSIME,
  type Cosa,
} from './perTe';

const ADESSO = new Date('2026-12-22T12:00:00+01:00');
const REGOLE: RegoleDiVendita = {
  giorniDiPrelazione: 7,
  bottigliePerSocio: 2,
  bottigliePerCliente: 6,
  prezzoSoci: 45,
  prezzoOnline: 52,
  minutiPerPagare: 15,
};

function edizione(modifiche: Partial<Edizione> = {}): Edizione {
  return {
    id: 'e1',
    formulazione: { id: 'f1', versione: 1 },
    botanicaDiStagione: 'lavanda',
    stagione: 'ESTATE',
    grammiPerBottiglia: 20,
    botanicaDisponibileKg: 12,
    origineBotanica: 'Alta Val Varaita (Alpi Cozie)',
    tiratura: 600,
    quote: { SOCI: 300, BAR: 150, ONLINE: 150 },
    prenotate: { SOCI: 111, BAR: 0, ONLINE: 0 },
    creataIl: '2026-12-22T09:00:00Z',
    stato: 'IN_PRELAZIONE',
    prelazioneFinoAl: '2026-12-29T09:00:00Z',
    tiraturaAnnunciata: 600,
    botanicaAnnunciataKg: 12,
    quoteAnnunciate: { SOCI: 300, BAR: 150, ONLINE: 150 },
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
      tiratura: 600,
      creataIl: '2026-12-22T09:00:00Z',
    },
    canale: 'SOCI',
    bottiglie: 2,
    prezzoPerBottiglia: 45,
    totale: 90,
    stato: 'IN_ATTESA_PAGAMENTO',
    prenotataIl: '2026-12-22T10:57:00Z',
    scadeIl: '2026-12-22T11:12:00Z',
    pagamento: null,
    numeriBottiglia: [],
    annullamento: null,
    rimborso: null,
    ritiro: {
      occasione: 'masterclass d’agosto',
      tema: 'La lavanda in purezza',
      descrizione: 'In distilleria.',
      inizio: '2027-08-21T18:00:00+02:00',
      fine: '2027-08-21T20:30:00+02:00',
      luogo: 'Distilleria GinVault',
      daPortare: 'Un documento',
    },
    ...modifiche,
  };
}

const chiavi = (cose: Cosa[]) => cose.map((c) => c.chiave);

describe('da socio e da cliente', () => {
  it('la prenotazione da pagare viene prima di tutto, con l’ora e il totale', () => {
    // Una bottiglia prenotata su due: può prenderne ancora una
    const cose = perChiCompra(
      { edizioni: [edizione()], prenotazioni: [prenotazione({ bottiglie: 1, totale: 45 })], regole: REGOLE },
      false,
      ADESSO,
    );
    expect(chiavi(cose)).toEqual(['paga-p1', 'prenota-e1']);
    expect(cose[0]?.titolo).toBe('Da pagare entro le 12:12');
    expect(cose[0]?.testo).toContain('dell’edizione d’estate 2026');
    expect(cose[0]?.collegamento?.a).toBe('/soci/edizioni/e1');
    expect(cose[1]?.testo).toContain('ancora una');
  });

  it('una prenotazione scaduta non è più da pagare', () => {
    const cose = perChiCompra(
      { edizioni: [], prenotazioni: [prenotazione({ scadeIl: '2026-12-22T10:00:00Z' })], regole: REGOLE },
      false,
      ADESSO,
    );
    expect(chiavi(cose)).not.toContain('paga-p1');
  });

  it('chi ha già le sue bottiglie vede il ritiro, non un invito a prenotare', () => {
    const cose = perChiCompra(
      {
        edizioni: [edizione()],
        prenotazioni: [prenotazione({ stato: 'CONFERMATA', numeriBottiglia: [112, 113] })],
        regole: REGOLE,
      },
      false,
      ADESSO,
    );
    expect(chiavi(cose)).toEqual(['ritiro-p1']);
    expect(cose[0]?.testo).toContain('n. 112 e 113');
  });

  it('un ritiro già passato non compare', () => {
    const passato = prenotazione({ stato: 'CONFERMATA', numeriBottiglia: [41] });
    passato.ritiro = { ...passato.ritiro, inizio: '2026-04-18T19:30:00+02:00' };
    expect(perChiCompra({ edizioni: [], prenotazioni: [passato], regole: REGOLE }, false, ADESSO)).toEqual([]);
  });

  it('il cliente non vede le edizioni in prelazione, ma quelle in vendita sì', () => {
    const dati = { edizioni: [edizione(), edizione({ id: 'e2', stato: 'IN_VENDITA' })], prenotazioni: [], regole: REGOLE };
    expect(chiavi(perChiCompra(dati, true, ADESSO))).toEqual(['prenota-e2']);
    expect(chiavi(perChiCompra(dati, false, ADESSO))).toEqual(['prenota-e1', 'prenota-e2']);
  });

  it('gli avvisi stanno in fondo e non superano il massimo di voci', () => {
    const tante = Array.from({ length: VOCI_MASSIME }, (_, i): Cosa => ({ chiave: `c${i}`, tono: 'da-fare', titolo: '', testo: '' }));
    const cose = conAvvisi(tante, 2, 'La tiratura scende a 540 bottiglie');
    expect(cose).toHaveLength(VOCI_MASSIME);
    expect(cose.at(-1)).toMatchObject({ titolo: '2 avvisi da leggere', testo: 'La tiratura scende a 540 bottiglie.' });
    expect(conAvvisi([], 1)[0]?.titolo).toBe('Un avviso da leggere');
    expect(conAvvisi(tante, 0)).toBe(tante);
  });
});

describe('da distillatore', () => {
  const formulazione = (modifiche: Partial<Formulazione>): Formulazione => ({
    id: 'f1',
    nome: 'Gin alla lavanda 2026',
    botanicaDiStagione: 'lavanda',
    stato: 'IN_PROVA',
    versioneScelta: null,
    edizioneId: null,
    prove: [],
    ...modifiche,
  });
  const piano = (modifiche: Partial<Piano>): Piano => ({
    id: 'pi1',
    edizioneId: 'e1',
    formulazione: { id: 'f1', versione: 1 },
    botanica: 'lavanda',
    stagione: 'ESTATE',
    grammiPerBottiglia: 20,
    origineRichiesta: 'Alta Val Varaita (Alpi Cozie)',
    kgPrevisti: 12,
    kgDisponibili: 10.8,
    kgMancanti: 1.2,
    tiraturaPrevista: 600,
    bottiglieProducibili: 540,
    consegne: [],
    integrazioni: [],
    creatoIl: '2026-12-22T09:00:00Z',
    aggiornatoIl: '2026-12-22T09:00:00Z',
    ...modifiche,
  });

  it('le prove in assaggio, la formulazione da annunciare, la botanica che manca, la prelazione', () => {
    const cose = perIlDistillatore({
      formulazioni: [
        formulazione({ prove: [{ versione: 1, esito: 'IN_ASSAGGIO', registrataIl: '2026-12-21T15:00:00Z', dosi: [] }] }),
        formulazione({ id: 'f2', stato: 'SCELTA', versioneScelta: 2 }),
      ],
      piani: [piano({})],
      edizioni: [edizione()],
    });
    expect(chiavi(cose)).toEqual(['assaggio-f1', 'annuncia-f2', 'piano-pi1', 'edizione-e1']);
    expect(cose[2]?.titolo).toContain('1,2 kg');
    expect(cose[2]?.testo).toContain('540');
  });

  it('niente per le formulazioni già usate, i piani completi e le edizioni in vendita', () => {
    expect(
      perIlDistillatore({
        formulazioni: [formulazione({ stato: 'USATA', edizioneId: 'e1' }), formulazione({ id: 'f3' })],
        piani: [piano({ kgMancanti: 0 })],
        edizioni: [edizione({ stato: 'IN_VENDITA' })],
      }),
    ).toEqual([]);
  });
});

describe('da responsabile acquisti', () => {
  const ordine = (id: string, consegnaAttesa: string, modifiche: Partial<Ordine> = {}): Ordine => ({
    id,
    fornitore: { id: 'v1', nome: 'Raccoglitori dell’Alta Val Varaita' },
    botanica: 'lavanda',
    kgOrdinati: 12,
    consegnaAttesa,
    edizioneId: 'e1',
    stato: 'APERTO',
    consegna: null,
    creatoIl: '2026-12-01T09:00:00Z',
    ...modifiche,
  });

  it('gli ordini aperti, prima quelli in ritardo', () => {
    const ordini = [
      ordine('domani', '2026-12-28'),
      ordine('oggi', '2026-12-22'),
      ordine('ritardo', '2026-12-19'),
      ordine('fatto', '2026-12-01', { stato: 'CONSEGNATO' }),
    ];
    const cose = perGliAcquisti({ ordini, lotti: [] }, ADESSO);
    expect(chiavi(cose)).toEqual(['ordine-ritardo', 'ordine-oggi', 'ordine-domani']);
    expect(cose[0]?.titolo).toBe('Consegna in ritardo di 3 giorni');
    expect(cose[1]?.titolo).toBe('Consegna attesa oggi');
  });

  it('i lotti da non usare, finché ce n’è in magazzino', () => {
    const lotto: Lotto = {
      id: 'l1',
      botanica: 'ginepro',
      origine: 'Langhe',
      kg: 25,
      kgDisponibili: 25,
      scadenza: '2027-06-30',
      esitoQualita: 'NON_CONFORME',
      utilizzabile: false,
      fornitore: { id: 'v1', nome: 'Erboristi' },
      ordineId: null,
      ricevutoIl: '2026-11-03T09:00:00Z',
    };
    const cose = perGliAcquisti({ ordini: [], lotti: [lotto, { ...lotto, id: 'l2', kgDisponibili: 0 }] }, ADESSO);
    expect(chiavi(cose)).toEqual(['lotto-l1']);
    expect(cose[0]?.testo).toContain('non conforme');
  });
});

it('da amministratore: dove si danno i ruoli', () => {
  expect(perLAmministratore()[0]?.collegamento?.a).toBe('/profilo');
});
