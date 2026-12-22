/*
 * La home per ruolo: cosa aspetta chi entra, da socio, cliente, distillatore,
 * responsabile acquisti o amministratore. Non ripete il menu: ogni voce porta
 * a una cosa precisa (quella prenotazione, quella formulazione, quell'ordine).
 * Funzioni pure, provate in perTe.test.ts; i dati li carica la home.
 */
import type { Edizione } from '../api/edizioni';
import type { Lotto, Ordine } from '../api/magazzino';
import type { Piano } from '../api/produzione';
import type { Formulazione } from '../api/ricette';
import {
  fase,
  nomeEdizione,
  numeriBottiglie,
  percorsoEdizioneSoci,
  possibilita,
  type Prenotazione,
  type RegoleDiVendita,
} from '../api/soci';
import { PAGINE } from '../navigazione';
import { bottiglie, data, euro, giorni, giorniTra, giornoConNome, kg, numero, oggi, ora } from './numeri';

/** Una cosa da fare (da-fare) o da sapere (notizia), con il collegamento a dove si fa. */
export interface Cosa {
  chiave: string;
  tono: 'da-fare' | 'notizia';
  titolo: string;
  testo: string;
  collegamento?: { a: string; testo: string };
}

/** Al massimo tante voci: la home è un riassunto, il resto è nelle pagine. */
export const VOCI_MASSIME = 4;

// ---- socio e cliente ------------------------------------------------------------

export interface DatiSocio {
  edizioni: Edizione[];
  prenotazioni: Prenotazione[];
  regole: RegoleDiVendita;
}

/**
 * Da socio o da cliente: la prenotazione da pagare (prima di tutto), le
 * edizioni che si possono ancora prenotare e il prossimo ritiro.
 */
export function perChiCompra(dati: DatiSocio, cliente: boolean, adesso: Date): Cosa[] {
  const cose: Cosa[] = [];
  for (const p of dati.prenotazioni.filter((p) => p.stato === 'IN_ATTESA_PAGAMENTO')) {
    const aPunto = fase(p, adesso);
    if (aPunto === 'DA_PAGARE') {
      cose.push({
        chiave: `paga-${p.id}`,
        tono: 'da-fare',
        titolo: `Da pagare entro le ${ora(p.scadeIl)}`,
        testo: `${bottiglie(p.bottiglie)} dell’${nomeEdizione(p.edizione).replace(/^Edizione/, 'edizione')}: ${euro(p.totale)}. Poi le bottiglie tornano disponibili.`,
        collegamento: { a: percorsoEdizioneSoci(p.edizione.id), testo: 'Paga la prenotazione' },
      });
    } else if (aPunto === 'IN_PAGAMENTO') {
      cose.push({
        chiave: `pagamento-${p.id}`,
        tono: 'notizia',
        titolo: 'Pagamento in corso',
        testo: `${euro(p.totale)} per ${bottiglie(p.bottiglie)}: l’esito arriva tra pochi secondi, anche negli avvisi.`,
        collegamento: { a: percorsoEdizioneSoci(p.edizione.id), testo: 'Segui il pagamento' },
      });
    }
  }

  const libere = dati.edizioni
    .map((edizione) => ({ edizione, puoi: possibilita(edizione, dati.regole, dati.prenotazioni, cliente) }))
    .filter(({ puoi }) => puoi.ancora > 0);
  for (const { edizione, puoi } of libere) {
    const quando =
      edizione.stato === 'IN_PRELAZIONE' && edizione.prelazioneFinoAl
        ? `In prelazione fino al ${data(edizione.prelazioneFinoAl)}`
        : 'In vendita online';
    cose.push({
      chiave: `prenota-${edizione.id}`,
      tono: 'da-fare',
      titolo: nomeEdizione(edizione),
      testo: `${quando}: puoi prenotarne ${puoi.ancora === 1 ? 'ancora una' : `fino a ${numero(puoi.ancora)}`}, a ${euro(puoi.prezzo)} l’una.`,
      collegamento: { a: percorsoEdizioneSoci(edizione.id), testo: 'Prenota' },
    });
  }

  const ritiro = dati.prenotazioni
    .filter((p) => p.stato === 'CONFERMATA' && Date.parse(p.ritiro.inizio) > adesso.getTime())
    .sort((a, b) => Date.parse(a.ritiro.inizio) - Date.parse(b.ritiro.inizio))[0];
  if (ritiro) {
    cose.push({
      chiave: `ritiro-${ritiro.id}`,
      tono: 'notizia',
      titolo: 'Il prossimo ritiro',
      testo: `${ritiro.numeriBottiglia.length === 1 ? 'Bottiglia' : 'Bottiglie'} ${numeriBottiglie(ritiro.numeriBottiglia)} dell’${nomeEdizione(ritiro.edizione).replace(/^Edizione/, 'edizione')}: alla ${ritiro.ritiro.occasione}, ${giornoConNome(ritiro.ritiro.inizio)} alle ${ora(ritiro.ritiro.inizio)}.`,
      collegamento: { a: percorsoEdizioneSoci(ritiro.edizione.id), testo: 'Apri l’edizione' },
    });
  }
  return cose.slice(0, VOCI_MASSIME);
}

/**
 * In fondo, gli avvisi da leggere. A parte perché arrivano in diretta, senza
 * ricaricare il resto; prendono il posto dell'ultima voce se sono già tante.
 */
export function conAvvisi(cose: Cosa[], nonLette: number, ultimoTitolo?: string): Cosa[] {
  if (nonLette <= 0) {
    return cose;
  }
  return [
    ...cose.slice(0, VOCI_MASSIME - 1),
    {
      chiave: 'avvisi',
      tono: 'notizia',
      titolo: nonLette === 1 ? 'Un avviso da leggere' : `${numero(nonLette)} avvisi da leggere`,
      testo: ultimoTitolo ? `${ultimoTitolo}.` : 'Conferme dei pagamenti e cambi di tiratura delle tue edizioni.',
      collegamento: { a: PAGINE.soci.percorso, testo: 'Leggi gli avvisi' },
    },
  ];
}

// ---- distillatore ---------------------------------------------------------------

export interface DatiDistillatore {
  formulazioni: Formulazione[];
  edizioni: Edizione[];
  piani: Piano[];
}

/**
 * Da distillatore: le prove da assaggiare, le formulazioni scelte che
 * aspettano la loro edizione, i piani con la botanica che manca e le
 * edizioni in prelazione.
 */
export function perIlDistillatore(dati: DatiDistillatore): Cosa[] {
  const formulazione = (id: string) => `${PAGINE.formulazioni.percorso}/${encodeURIComponent(id)}`;
  const cose: Cosa[] = [];
  for (const f of dati.formulazioni.filter((f) => f.stato === 'IN_PROVA')) {
    const inAssaggio = f.prove.filter((p) => p.esito === 'IN_ASSAGGIO').length;
    if (inAssaggio > 0) {
      cose.push({
        chiave: `assaggio-${f.id}`,
        tono: 'da-fare',
        titolo: f.nome,
        testo: `${inAssaggio === 1 ? 'Una prova' : `${numero(inAssaggio)} prove`} in assaggio: il panel deve sceglierne una.`,
        collegamento: { a: formulazione(f.id), testo: 'Apri le prove' },
      });
    }
  }
  for (const f of dati.formulazioni.filter((f) => f.stato === 'SCELTA' && !f.edizioneId)) {
    cose.push({
      chiave: `annuncia-${f.id}`,
      tono: 'da-fare',
      titolo: f.nome,
      testo: `Il panel ha scelto la versione ${f.versioneScelta}: si può annunciare l’edizione.`,
      collegamento: { a: formulazione(f.id), testo: 'Annuncia l’edizione' },
    });
  }
  for (const piano of dati.piani.filter((p) => p.kgMancanti > 0)) {
    cose.push({
      chiave: `piano-${piano.id}`,
      tono: 'da-fare',
      titolo: `Mancano ${kg(piano.kgMancanti)} di ${piano.botanica}`,
      testo: `${nomeEdizione({ creataIl: piano.creatoIl, stagione: piano.stagione })}: si producono ${bottiglie(piano.bottiglieProducibili)} invece di ${numero(piano.tiraturaPrevista)}. Si può integrare dal magazzino.`,
      collegamento: { a: `${PAGINE.piani.percorso}/${encodeURIComponent(piano.id)}`, testo: 'Apri il piano' },
    });
  }
  for (const edizione of dati.edizioni.filter((e) => e.stato === 'IN_PRELAZIONE')) {
    const prenotate = edizione.prenotate.SOCI + edizione.prenotate.BAR + edizione.prenotate.ONLINE;
    cose.push({
      chiave: `edizione-${edizione.id}`,
      tono: 'notizia',
      titolo: nomeEdizione(edizione),
      testo: `In prelazione${edizione.prelazioneFinoAl ? ` fino al ${data(edizione.prelazioneFinoAl)}` : ''}: ${bottiglie(prenotate)} prenotate su ${numero(edizione.tiratura)}.`,
      collegamento: { a: `${PAGINE.edizioni.percorso}/${encodeURIComponent(edizione.id)}`, testo: 'Apri l’edizione' },
    });
  }
  return cose.slice(0, VOCI_MASSIME);
}

// ---- responsabile acquisti ------------------------------------------------------

export interface DatiAcquisti {
  ordini: Ordine[];
  lotti: Lotto[];
}

/** Da responsabile acquisti: gli ordini da ricevere (prima quelli in ritardo) e i lotti scartati. */
export function perGliAcquisti(dati: DatiAcquisti, adesso: Date): Cosa[] {
  const oggiIl = oggi(adesso);
  const cose: Cosa[] = dati.ordini
    .filter((o) => o.stato === 'APERTO')
    .sort((a, b) => a.consegnaAttesa.localeCompare(b.consegnaAttesa))
    .map((o) => {
      const ritardo = giorniTra(o.consegnaAttesa, oggiIl);
      return {
        chiave: `ordine-${o.id}`,
        tono: 'da-fare' as const,
        titolo:
          ritardo > 0
            ? `Consegna in ritardo di ${giorni(ritardo)}`
            : ritardo === 0
              ? 'Consegna attesa oggi'
              : `Consegna attesa il ${data(o.consegnaAttesa)}`,
        testo: `${kg(o.kgOrdinati)} di ${o.botanica} da ${o.fornitore.nome}.`,
        collegamento: { a: `${PAGINE.acquisti.percorso}/ordini/${encodeURIComponent(o.id)}`, testo: 'Registra la consegna' },
      };
    });
  for (const lotto of dati.lotti.filter((l) => !l.utilizzabile && l.kgDisponibili > 0)) {
    cose.push({
      chiave: `lotto-${lotto.id}`,
      tono: 'notizia',
      titolo: `Lotto di ${lotto.botanica} da non usare`,
      testo: `${kg(lotto.kgDisponibili)} da ${lotto.origine}, ${lotto.esitoQualita === 'NON_CONFORME' ? 'non conforme al controllo qualità' : 'scaduto'}.`,
      collegamento: { a: `${PAGINE.acquisti.percorso}/lotti/${encodeURIComponent(lotto.id)}`, testo: 'Apri il lotto' },
    });
  }
  return cose.slice(0, VOCI_MASSIME);
}

// ---- amministratore -------------------------------------------------------------

/** Da amministratore: GinVault non ha pagine di gestione, i ruoli si danno nella configurazione del gateway. */
export function perLAmministratore(): Cosa[] {
  return [
    {
      chiave: 'ruoli',
      tono: 'notizia',
      titolo: 'I ruoli degli utenti',
      testo:
        'Si danno nella configurazione del gateway, con l’account Google o GitHub di ognuno: la procedura è nel README del progetto. Con «Agisci come» provi GinVault con ogni ruolo che hai.',
      collegamento: { a: PAGINE.profilo.percorso, testo: 'I tuoi ruoli' },
    },
  ];
}
