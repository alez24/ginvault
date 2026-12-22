import { useInView, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';

import { CANALI, edizioni, type Canale, type Edizione } from '../../api/edizioni';
import { ErroreApi } from '../../api/http';
import { NOMI_ESITI, produzione, type Tracciabilita as DatiTracciabilita } from '../../api/produzione';
import {
  confermataDaPoco,
  fase,
  passo,
  nomeEdizione,
  numeriBottiglie,
  possibilita,
  soci,
  type Passo,
  type Possibilita,
  type Prenotazione,
  type RegoleDiVendita,
  type Ritiro as DatiRitiro,
} from '../../api/soci';
import { Avviso } from '../../componenti/Avviso';
import { Bottiglia, Cartellino } from '../../componenti/Bottiglia';
import { BOTTIGLIE_PER_DISEGNO, QuoteInBottiglie } from '../../componenti/Bottiglie';
import { ErroreOperazione } from '../../componenti/ErroreOperazione';
import { ErroreCarta, ModalitaTest, useModuloCarta } from '../../componenti/ModuloCarta';
import { Divisore } from '../../componenti/Montagne';
import { Rametto } from '../../componenti/illustrazioni/Illustrazioni';
import { DisegnoBottiglia, DisegnoLotto, DisegnoRicetta, sentiero } from '../../componenti/illustrazioni/Tappe';
import { Appare } from '../../componenti/Movimento';
import { classeStagione, DisegnoStagione, EtichettaStagione } from '../../componenti/Stagione';
import { daCliente, etichettaDi, PAGINE } from '../../navigazione';
import { useAvvisi } from '../../sessione/Avvisi';
import { useSessione } from '../../sessione/Sessione';
import {
  bottiglie,
  data,
  euro,
  giornoConNome,
  ilGiorno,
  maiuscola,
  numero,
  ora,
  orario,
  partiDelGiorno,
  traQuanto,
} from '../../utilita/numeri';
import { useAdesso } from '../../utilita/useAdesso';
import { useCaricamento } from '../../utilita/useCaricamento';

interface DatiEdizione {
  edizione: Edizione;
  /** Le mie prenotazioni di questa edizione, dalla più recente. */
  mie: Prenotazione[];
  regole: RegoleDiVendita;
  /**
   * Lotti ed esito qualità, da Produzione; null se non risponde, se l'edizione
   * non ha ancora un piano o se un cliente non ne ha comprato una bottiglia.
   */
  lotti: DatiTracciabilita | null;
}

/** La tracciabilità è un di più: senza Produzione la pagina si vede lo stesso. */
const tracciabilita = (id: string) => produzione.tracciabilita(id).catch(() => null);

async function caricaEdizione(id: string, cliente: boolean): Promise<DatiEdizione> {
  const [edizione, prenotazioni, regole, lotti] = await Promise.all([
    edizioni.trova(id),
    soci.prenotazioni(),
    soci.regole(),
    // Un cliente la chiede solo con una prenotazione confermata (sotto): Produzione gli risponderebbe 403
    cliente ? Promise.resolve(null) : tracciabilita(id),
  ]);
  const mie = prenotazioni.filter((p) => p.edizione.id === id);
  const comprata = mie.some((p) => p.stato === 'CONFERMATA');
  return { edizione, mie, regole, lotti: cliente && comprata ? await tracciabilita(id) : lotti };
}

/**
 * Un'edizione vista da un socio (storia di Giulia): prenota, paga con una
 * carta di prova, aspetta l'esito della SAGA e trova le sue bottiglie
 * numerate; poi il ritiro, la tracciabilità e la tiratura, con l'avviso se il
 * raccolto l'ha ridotta.
 */
export function EdizioneSoci() {
  const { id = '' } = useParams();
  const { utente } = useSessione();
  const cliente = daCliente(utente);
  const area = etichettaDi(PAGINE.soci, utente);
  const { risultato, ricarica, imposta } = useCaricamento(() => caricaEdizione(id, cliente), `${id}-${cliente}`);
  const { alNuovoAvviso } = useAvvisi();
  const adesso = useAdesso(5_000);

  // Rilegge senza far sparire la pagina: dopo una POST e a ogni avviso in
  // diretta di questa edizione
  const aggiorna = useCallback(
    () => void caricaEdizione(id, cliente).then(imposta, () => undefined),
    [id, cliente, imposta],
  );
  useEffect(
    () =>
      alNuovoAvviso((notifica) => {
        if (notifica.edizioneId === id) aggiorna();
      }),
    [alNuovoAvviso, aggiorna, id],
  );

  // Mentre si aspetta l'esito del pagamento (o l'annullamento dopo la scadenza)
  // rilegge anche da sola, se l'avviso non arriva: ogni 2 secondi nel primo
  // minuto, poi ogni 10 (Pagamenti fermo). Un giro finisce prima del successivo.
  const inAttesa =
    risultato.stato === 'pronto'
      ? risultato.dati.mie.find((p) => ['IN_PAGAMENTO', 'TEMPO_FINITO'].includes(fase(p, adesso)))
      : undefined;
  const idInAttesa = inAttesa?.id;
  const daQuando = inAttesa ? (inAttesa.pagamento?.richiestoIl ?? inAttesa.scadeIl) : undefined;
  useEffect(() => {
    if (!idInAttesa || !daQuando) return;
    let finito = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giro = () => {
      const passati = Date.now() - Date.parse(daQuando);
      timer = setTimeout(() => {
        caricaEdizione(id, cliente)
          .then((dati) => {
            if (!finito) imposta(dati);
          })
          .catch(() => undefined)
          .finally(() => {
            if (!finito) giro();
          });
      }, passati < 60_000 ? 2_000 : 10_000);
    };
    giro();
    return () => {
      finito = true;
      clearTimeout(timer);
    };
  }, [id, cliente, idInAttesa, daQuando, imposta]);

  if (risultato.stato === 'caricamento') {
    return <p className="contenitore attesa">Carico l’edizione…</p>;
  }
  if (risultato.stato === 'errore') {
    const nonTrovata = risultato.errore.stato === 404;
    return (
      <section className="contenitore soci-mancante" aria-labelledby="edizione-titolo">
        <title>{`Edizione · ${area} · GinVault`}</title>
        <Link className="ritorno" to={PAGINE.soci.percorso}>
          {area}
        </Link>
        <h1 id="edizione-titolo">{nonTrovata ? 'Edizione non trovata' : 'L’edizione non si apre'}</h1>
        {nonTrovata ? (
          <p className="attacco">
            L’indirizzo non corrisponde a nessuna edizione del club. Le tue edizioni sono in «{area}».
          </p>
        ) : (
          <ErroreOperazione errore={risultato.errore} onRiprova={ricarica} />
        )}
      </section>
    );
  }

  const { edizione, mie, regole } = risultato.dati;
  const nome = nomeEdizione(edizione);
  const confermate = mie.filter((p) => p.stato === 'CONFERMATA');
  const numeri = confermate.flatMap((p) => p.numeriBottiglia).sort((a, b) => a - b);

  /** Una prenotazione nuova o pagata: la si mette al posto suo, poi si rilegge tutto. */
  const conPrenotazione = (prenotazione: Prenotazione) => {
    imposta({ ...risultato.dati, mie: [prenotazione, ...mie.filter((p) => p.id !== prenotazione.id)] });
    aggiorna();
  };

  return (
    <article className={`soci ${classeStagione(edizione.stagione)}`} aria-labelledby="edizione-titolo">
      <title>{`${nome} · ${area} · GinVault`}</title>
      <Vetrina
        edizione={edizione}
        nome={nome}
        numeri={numeri}
        attiva={mie.some((p) => p.stato === 'IN_ATTESA_PAGAMENTO')}
        area={area}
      />

      <Divisore da="avorio" a="neve" variante={1} />
      {/* Con il ritiro, su schermo largo: il ritiro a sinistra, la propria prenotazione a destra */}
      <section
        className={confermate.length > 0 ? 'azione-soci azione-soci--con-ritiro' : 'azione-soci'}
        aria-label="La tua prenotazione"
      >
        <div className="contenitore azione-soci__griglia">
          <div className="azione-soci__colonna">
            <LaTuaPrenotazione
              edizione={edizione}
              mie={mie}
              regole={regole}
              adesso={adesso}
              cliente={cliente}
              onPrenotazione={conPrenotazione}
            />
          </div>
          {confermate.length > 0 && <Ritiro ritiro={confermate[0].ritiro} numeri={numeri} />}
        </div>
      </section>
      {/* Un cliente la vede quando ha una bottiglia dell'edizione: Produzione lo controlla (403 altrimenti) */}
      {(!cliente || confermate.length > 0) && (
        <>
          <Divisore da="neve" a="avorio" variante={2} />
          <Tracciabilita
            edizione={edizione}
            lotti={risultato.dati.lotti}
            numeri={numeri}
            confermataIl={confermate[confermate.length - 1]?.pagamento?.confermataIl ?? null}
            ritiro={confermate[0]?.ritiro ?? null}
          />
          <Divisore da="avorio" a="neve" variante={0} />
        </>
      )}
      <Tiratura edizione={edizione} />
    </article>
  );
}

// ---- in alto: l'edizione e le mie bottiglie -----------------------------------

function Vetrina({
  edizione,
  nome,
  numeri,
  attiva,
  area,
}: {
  edizione: Edizione;
  nome: string;
  numeri: number[];
  attiva: boolean;
  /** «Area soci», o «Le tue bottiglie» per un cliente: il ritorno. */
  area: string;
}) {
  const [avvisoChiuso, setAvvisoChiuso] = useState(false);
  const annunciata = edizione.tiraturaAnnunciata ?? edizione.tiratura;
  const ridotta = edizione.tiratura < annunciata;
  const botanica = edizione.botanicaDiStagione;
  return (
    <header className="vetrina">
      {/* Il disegno della stagione, grande e chiaro, sul fondo della vetrina */}
      {edizione.stagione && <DisegnoStagione stagione={edizione.stagione} className="vetrina__stagione" />}
      <div className="contenitore vetrina__griglia">
        <div className="vetrina__testo">
          <div className="vetrina__sopra">
            <Link className="ritorno" to={PAGINE.soci.percorso}>
              {area}
            </Link>
            <EtichettaStagione stagione={edizione.stagione} />
          </div>
          {ridotta && numeri.length > 0 && !avvisoChiuso && (
            <Avviso
              tipo="attenzione"
              titolo={`La tiratura è scesa da ${numero(annunciata)} a ${numero(edizione.tiratura)}, le tue bottiglie restano tue`}
              onChiudi={() => setAvvisoChiuso(true)}
            >
              <p>
                {edizione.botanicaAnnunciataKg !== null &&
                  `Il raccolto di ${botanica} ha dato ${numero(edizione.botanicaDisponibileKg)} kg invece di ${numero(edizione.botanicaAnnunciataKg)}. `}
                Le bottiglie in meno escono {daDove(calati(edizione))}: la quota dei soci non cambia.
              </p>
            </Avviso>
          )}
          <h1 id="edizione-titolo">{nome}</h1>
          <p className="attacco">
            Ginepro e {botanica}: {numero(edizione.grammiPerBottiglia)} grammi di {botanica} in ogni bottiglia.
            {edizione.origineBotanica && ` ${maiuscola(botanica)} da: ${edizione.origineBotanica}.`}
          </p>
          <dl className="vetrina__dati">
            <div>
              <dt>Le tue bottiglie</dt>
              <dd>
                {numeri.length > 0
                  ? `${numeriBottiglie(numeri)} di ${numero(edizione.tiratura)}`
                  : attiva
                    ? 'Il numero arriva con il pagamento'
                    : 'Non ne hai ancora prenotate'}
              </dd>
            </div>
            <div>
              <dt>Vendita</dt>
              <dd>{faseDiVendita(edizione)}</dd>
            </div>
          </dl>
        </div>
        <Coppia numeri={numeri} tiratura={edizione.tiratura} />
      </div>
    </header>
  );
}

function faseDiVendita(edizione: Edizione): string {
  switch (edizione.stato) {
    case 'IN_PRELAZIONE':
      return edizione.prelazioneFinoAl ? `Prelazione dei soci fino al ${data(edizione.prelazioneFinoAl)}` : 'Prelazione dei soci';
    case 'IN_VENDITA':
      return 'In vendita online';
    case 'ESAURITA':
      return 'Esaurita';
  }
}

/** I canali che hanno perso bottiglie nel ricalcolo. */
function calati(edizione: Edizione): Canale[] {
  const annunciate = edizione.quoteAnnunciate ?? edizione.quote;
  return CANALI.filter((canale) => edizione.quote[canale] < annunciate[canale]).reverse();
}

const DA_DOVE: Record<Canale, string> = { ONLINE: 'dalla vendita online', BAR: 'dai bar', SOCI: 'dai soci' };

/** "dalla vendita online", "dalla vendita online e dai bar". */
function daDove(canali: Canale[]): string {
  return canali.map((canale) => DA_DOVE[canale]).join(' e ') || 'dalla vendita online';
}

/**
 * Le bottiglie del socio, ognuna con il cartellino del suo numero. Senza
 * bottiglie confermate, una bottiglia sola senza cartellino.
 */
function Coppia({ numeri, tiratura }: { numeri: number[]; tiratura: number }) {
  const bottiglieDisegnate = numeri.length > 0 ? numeri.slice(0, 2) : [null];
  return (
    <Appare className="vetrina__figura">
      <figure className={`coppia coppia--${bottiglieDisegnate.length}`}>
        <span className="coppia__alone" aria-hidden="true" />
        {bottiglieDisegnate.map((n, indice) => (
          <div key={n ?? indice} className="coppia__bottiglia">
            <Bottiglia subito={indice === 0} decorativa={indice > 0} sizes="(min-width: 48rem) 9rem, 5rem" />
            {n !== null && (
              <Cartellino
                className={indice === 1 ? 'cartellino--destra' : undefined}
                edizione={`n. ${n}`}
                sotto={`di ${numero(tiratura)}`}
              />
            )}
          </div>
        ))}
      </figure>
    </Appare>
  );
}

// ---- prenotare e pagare ---------------------------------------------------------------

interface PropsPrenotazione {
  edizione: Edizione;
  mie: Prenotazione[];
  regole: RegoleDiVendita;
  adesso: Date;
  /** Agisce da cliente: in prelazione aspetta la vendita online. */
  cliente: boolean;
  onPrenotazione: (prenotazione: Prenotazione) => void;
}

/**
 * La prenotazione in tre passi: quante bottiglie (1), il pagamento con la
 * carta (2), la conferma con i numeri, la ricevuta e il ritiro (3). Sopra,
 * se l'ultima è appena stata annullata, il perché.
 */
function LaTuaPrenotazione({ edizione, mie, regole, adesso, cliente, onPrenotazione }: PropsPrenotazione) {
  const [ricevutaChiusa, setRicevutaChiusa] = useState<string | null>(null);
  const attiva = mie.find((p) => p.stato === 'IN_ATTESA_PAGAMENTO');
  const ultima = mie[0];
  const puoi = possibilita(edizione, regole, mie, cliente);
  const corrente = passo(mie, adesso, ricevutaChiusa);
  const ricevuta = confermataDaPoco(mie, adesso, ricevutaChiusa);
  // I passi si vedono quando si prenota davvero: non per chi non può prenotare
  const conPassi = attiva !== undefined || ricevuta !== undefined || puoi.ancora > 0;

  return (
    <>
      {ultima && !attiva && ultima.stato === 'ANNULLATA' && <EsitoUltima prenotazione={ultima} adesso={adesso} />}
      {conPassi && <Passi corrente={corrente} />}
      {attiva && fase(attiva, adesso) === 'DA_PAGARE' && (
        <ModuloPagamento prenotazione={attiva} adesso={adesso} onPagamento={onPrenotazione} />
      )}
      {attiva && fase(attiva, adesso) === 'IN_PAGAMENTO' && <PagamentoInCorso prenotazione={attiva} />}
      {attiva && fase(attiva, adesso) === 'TEMPO_FINITO' && (
        <div className="scheda azione-soci__scheda" role="status">
          <h2>Il tempo per pagare è finito</h2>
          <p>
            La prenotazione si annulla tra pochi secondi e le {bottiglie(attiva.bottiglie)} tornano disponibili. Dopo puoi
            prenotare di nuovo, se ce ne sono ancora.
          </p>
        </div>
      )}
      {!attiva && ricevuta && (
        <Ricevuta prenotazione={ricevuta} tiratura={edizione.tiratura} onChiudi={() => setRicevutaChiusa(ricevuta.id)} />
      )}
      {!attiva && !ricevuta && puoi.ancora > 0 && (
        <ModuloPrenotazione edizione={edizione} puoi={puoi} regole={regole} onPrenotata={onPrenotazione} />
      )}
      {!attiva && !ricevuta && puoi.ancora === 0 && <NonPrenotabile edizione={edizione} puoi={puoi} />}
    </>
  );
}

const PASSI: { chiave: Passo; nome: string }[] = [
  { chiave: 'QUANTITA', nome: 'Quantità' },
  { chiave: 'PAGAMENTO', nome: 'Pagamento' },
  { chiave: 'CONFERMA', nome: 'Conferma' },
];

/** I tre passi, con quello corrente in evidenza e quelli fatti spuntati. */
function Passi({ corrente }: { corrente: Passo }) {
  const indice = PASSI.findIndex((p) => p.chiave === corrente);
  return (
    <ol className="passi-prenotazione" aria-label="I passi della prenotazione">
      {PASSI.map((p, i) => (
        <li
          key={p.chiave}
          className={`passi__passo${i < indice ? ' passi__passo--fatto' : ''}${i === indice ? ' passi__passo--corrente' : ''}`}
          aria-current={i === indice ? 'step' : undefined}
        >
          <span className="passi__numero" aria-hidden="true">
            {i < indice ? '✓' : i + 1}
          </span>
          <span>
            <span className="nascosto">{`Passo ${i + 1}${i < indice ? ', fatto' : ''}: `}</span>
            {p.nome}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Il passo 3, a pagamento riuscito: i numeri delle bottiglie, la ricevuta e
 * il ritiro. Resta finché non la si chiude (o per 15 minuti): poi i numeri
 * sono in alto e il ritiro qui accanto.
 */
function Ricevuta({ prenotazione: p, tiratura, onChiudi }: { prenotazione: Prenotazione; tiratura: number; onChiudi: () => void }) {
  const ritiro = p.ritiro;
  return (
    <section className="scheda azione-soci__scheda ricevuta" aria-labelledby="ricevuta-titolo" role="status">
      <h2 id="ricevuta-titolo">Pagamento riuscito: le bottiglie sono tue</h2>
      <p className="ricevuta__numeri">
        {p.numeriBottiglia.length === 1 ? 'La tua bottiglia è la' : 'Le tue bottiglie sono la'}{' '}
        {p.numeriBottiglia.map((n, i) => (
          <span key={n}>
            {i > 0 && (i === p.numeriBottiglia.length - 1 ? ' e la ' : ', la ')}
            <strong className="ricevuta__numero">n. {n}</strong>
          </span>
        ))}{' '}
        di {numero(tiratura)}.
      </p>
      <h3 className="ricevuta__titoletto">Ricevuta</h3>
      <dl className="dati ricevuta__dati">
        <dt>Bottiglie</dt>
        <dd>
          {numero(p.bottiglie)} × {euro(p.prezzoPerBottiglia)}
        </dd>
        <dt>Totale pagato</dt>
        <dd>{euro(p.totale)}</dd>
        {p.pagamento?.carta && (
          <>
            <dt>Carta</dt>
            <dd>{p.pagamento.carta}</dd>
          </>
        )}
        {p.pagamento?.confermataIl && (
          <>
            <dt>Data</dt>
            <dd>
              {data(p.pagamento.confermataIl)}, alle {ora(p.pagamento.confermataIl)}
            </dd>
          </>
        )}
        {p.pagamento?.riferimento && (
          <>
            <dt>Riferimento</dt>
            <dd className="ricevuta__riferimento">{p.pagamento.riferimento}</dd>
          </>
        )}
      </dl>
      <h3 className="ricevuta__titoletto">Ritiro</h3>
      <dl className="dati ricevuta__dati">
        <dt>Quando</dt>
        <dd>
          Alla {ritiro.occasione}, {giornoConNome(ritiro.inizio)}, {orario(ritiro.inizio, ritiro.fine)}
        </dd>
        <dt>Dove</dt>
        <dd>{ritiro.luogo}</dd>
        <dt>Da portare</dt>
        <dd>{ritiro.daPortare}</dd>
      </dl>
      <div className="modulo__azioni">
        <button type="button" className="pulsante pulsante--contorno" onClick={onChiudi}>
          Chiudi la ricevuta
        </button>
      </div>
    </section>
  );
}

const RECENTE_MS = 15 * 60_000;

/** L'ultima prenotazione, se è appena stata annullata: il perché. */
function EsitoUltima({ prenotazione: p, adesso }: { prenotazione: Prenotazione; adesso: Date }) {
  const [chiuso, setChiuso] = useState(false);
  if (chiuso) {
    return null;
  }
  // Solo subito dopo: più tardi gli annullamenti restano negli avvisi del club
  const finitaIl = p.annullamento?.annullataIl;
  if (!finitaIl || adesso.getTime() - Date.parse(finitaIl) > RECENTE_MS) {
    return null;
  }
  if (p.stato === 'ANNULLATA' && p.annullamento) {
    const causa = p.annullamento.causa;
    return (
      <Avviso
        tipo="attenzione"
        titolo={
          causa === 'SCADUTA' ? 'Prenotazione scaduta' : causa === 'RINUNCIA' ? 'Prenotazione annullata' : 'Pagamento non riuscito'
        }
        onChiudi={() => setChiuso(true)}
      >
        <p>
          {p.annullamento.spiegazione ??
            (causa === 'SCADUTA'
              ? 'Il tempo per pagare è finito: le bottiglie sono tornate disponibili.'
              : causa === 'RINUNCIA'
                ? 'Hai annullato la prenotazione: le bottiglie sono tornate disponibili.'
                : 'La carta è stata rifiutata: le bottiglie sono tornate disponibili.')}
        </p>
        {p.rimborso && (
          <p>
            {p.rimborso.eseguitoIl
              ? `Il pagamento era arrivato tardi: ti abbiamo restituito ${euro(p.totale)} ${ilGiorno(p.rimborso.eseguitoIl)}.`
              : `Il pagamento è arrivato dopo la scadenza: ti restituiamo ${euro(p.totale)}.`}
          </p>
        )}
      </Avviso>
    );
  }
  return null;
}

function ModuloPrenotazione({
  edizione,
  puoi,
  regole,
  onPrenotata,
}: {
  edizione: Edizione;
  puoi: Possibilita;
  regole: RegoleDiVendita;
  onPrenotata: (prenotazione: Prenotazione) => void;
}) {
  const [quante, setQuante] = useState(puoi.ancora);
  /** Chi compra conferma di avere almeno 18 anni, in prelazione come online: lo controlla anche Edizioni. */
  const [maggiorenne, setMaggiorenne] = useState(false);
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<ErroreApi | null>(null);
  const scelta = Math.min(quante, puoi.ancora);
  const scelte = Array.from({ length: puoi.ancora }, (_, indice) => indice + 1);

  const invia = (evento: FormEvent) => {
    evento.preventDefault();
    setInCorso(true);
    setErrore(null);
    soci.prenota(edizione.id, scelta, maggiorenne).then(onPrenotata, (e: unknown) => {
      setErrore(e instanceof ErroreApi ? e : new ErroreApi(0, 'Errore imprevisto', String(e)));
      setInCorso(false);
    });
  };

  return (
    <form className="modulo scheda azione-soci__scheda" onSubmit={invia} aria-labelledby="prenota-titolo">
      <h2 id="prenota-titolo">Prenota le tue bottiglie</h2>
      <p>
        {edizione.stato === 'IN_PRELAZIONE'
          ? `Sei in prelazione: puoi prenotarne fino a ${bottiglie(puoi.massimo)}, a ${euro(puoi.prezzo)} l’una.`
          : `La vendita online è aperta: puoi prenotarne fino a ${bottiglie(puoi.massimo)}, a ${euro(puoi.prezzo)} l’una.`}
        {puoi.giaPrenotate > 0 && ` Ne hai già ${numero(puoi.giaPrenotate)}.`}
      </p>
      <fieldset>
        <legend>Quante bottiglie</legend>
        <div className="scelte scelte--in-fila">
          {scelte.map((n) => (
            <label key={n} className="scelta">
              <input type="radio" name="quante" value={n} checked={scelta === n} onChange={() => setQuante(n)} />
              <span>
                <span className="scelta__nome">{bottiglie(n)}</span>
                <span className="scelta__aiuto">{euro(n * puoi.prezzo)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="campo__aiuto">
        Dopo hai {numero(regole.minutiPerPagare)} minuti per pagare: intanto le bottiglie sono tenute per te. Il numero di
        ogni bottiglia arriva con il pagamento.
      </p>
      <label className="conferma-eta">
        <input
          type="checkbox"
          checked={maggiorenne}
          onChange={(evento) => setMaggiorenne(evento.target.checked)}
          aria-describedby="conferma-eta-nota"
        />
        <span>
          Confermo di avere almeno 18 anni.
          <span className="conferma-eta__nota" id="conferma-eta-nota">
            Il gin non si vende ai minori: senza questa conferma la prenotazione non parte.
          </span>
        </span>
      </label>
      {errore && <ErroreOperazione errore={errore} onChiudi={() => setErrore(null)} />}
      <div className="modulo__azioni">
        <button type="submit" className="pulsante" disabled={inCorso || !maggiorenne}>
          {inCorso ? 'Prenoto…' : `Prenota ${bottiglie(scelta)}`}
        </button>
      </div>
    </form>
  );
}

/**
 * Il pagamento con la carta inserita nel modulo di Stripe. Un doppio clic non
 * addebita due volte: il pulsante si blocca al primo clic (anche prima che
 * React ridisegni), Edizioni accetta una sola richiesta di pagamento per
 * prenotazione (409 PAGAMENTO_GIA_RICHIESTO) e Pagamenti chiama Stripe con
 * una chiave di idempotenza legata alla prenotazione.
 *
 * Da qui si può anche annullare, finché il pagamento non è partito: le
 * bottiglie tornano disponibili. Se intanto il pagamento è partito (un altro
 * clic, un'altra scheda), Edizioni risponde 409 PAGAMENTO_IN_CORSO e si segue
 * il pagamento: decide l'esito.
 */
function ModuloPagamento({
  prenotazione: p,
  adesso,
  onPagamento,
}: {
  prenotazione: Prenotazione;
  adesso: Date;
  onPagamento: (prenotazione: Prenotazione) => void;
}) {
  const contenitore = useRef<HTMLDivElement>(null);
  const { stato, creaRiferimento } = useModuloCarta(contenitore, Math.round(p.totale * 100));
  const inviato = useRef(false);
  const [inCorso, setInCorso] = useState(false);
  const [annullo, setAnnullo] = useState<'no' | 'chiedo' | 'in-corso'>('no');
  const [errore, setErrore] = useState<ErroreApi | null>(null);

  const annulla = async () => {
    if (inviato.current) {
      return;
    }
    inviato.current = true;
    setAnnullo('in-corso');
    setErrore(null);
    try {
      onPagamento(await soci.annulla(p.id));
    } catch (e: unknown) {
      if (e instanceof ErroreApi && e.problema?.motivo === 'PAGAMENTO_IN_CORSO') {
        // Il pagamento era già partito: si segue quello
        onPagamento(await soci.prenotazione(p.id).catch(() => p));
        return;
      }
      setErrore(e instanceof ErroreApi ? e : new ErroreApi(0, 'Errore imprevisto', String(e)));
      inviato.current = false;
      setAnnullo('no');
    }
  };

  const invia = async (evento: FormEvent) => {
    evento.preventDefault();
    if (inviato.current) {
      return;
    }
    inviato.current = true;
    setInCorso(true);
    setErrore(null);
    try {
      const riferimento = await creaRiferimento();
      onPagamento(await soci.paga(p.id, riferimento));
    } catch (e: unknown) {
      if (e instanceof ErroreApi && e.problema?.motivo === 'PAGAMENTO_GIA_RICHIESTO') {
        // Il primo invio era arrivato: si segue quello
        onPagamento(await soci.prenotazione(p.id).catch(() => p));
        return;
      }
      setErrore(
        e instanceof ErroreApi
          ? e
          : e instanceof ErroreCarta
            ? new ErroreApi(0, 'Controlla la carta', e.message)
            : new ErroreApi(0, 'Errore imprevisto', String(e)),
      );
      inviato.current = false;
      setInCorso(false);
    }
  };

  return (
    <form className="modulo scheda azione-soci__scheda" onSubmit={invia} aria-labelledby="paga-titolo">
      <h2 id="paga-titolo">Paga la prenotazione</h2>
      <p>
        {maiuscola(bottiglie(p.bottiglie))} a {euro(p.prezzoPerBottiglia)}: {euro(p.totale)}. Da pagare entro le{' '}
        {ora(p.scadeIl)}, {traQuanto(p.scadeIl, adesso)}.
      </p>
      <fieldset className="modulo-carta" aria-busy={stato.fase === 'carico'}>
        <legend>Carta</legend>
        {stato.fase === 'carico' && <p className="campo__aiuto">Carico il modulo di pagamento…</p>}
        {stato.fase === 'non-configurato' && (
          <Avviso tipo="attenzione" titolo="Pagamento con carta non configurato">
            <p>
              Manca la chiave pubblicabile di Stripe (STRIPE_PUBLISHABLE_KEY): la prenotazione resta tua fino alle{' '}
              {ora(p.scadeIl)}, ma per ora non si può pagare.
            </p>
          </Avviso>
        )}
        {stato.fase === 'errore' && <p className="campo__aiuto">{stato.messaggio}</p>}
        <div ref={contenitore} className="modulo-carta__campi" />
      </fieldset>
      <ModalitaTest />
      <p className="campo__aiuto">
        Se la carta chiede la verifica 3D Secure della banca il pagamento non parte: GinVault non la gestisce. Usa
        un’altra carta.
      </p>
      {errore && <ErroreOperazione errore={errore} onChiudi={() => setErrore(null)} />}
      {annullo === 'no' ? (
        <div className="modulo__azioni">
          <button type="submit" className="pulsante" disabled={inCorso || stato.fase !== 'pronto'}>
            {inCorso ? 'Invio il pagamento…' : `Paga ${euro(p.totale)}`}
          </button>
          <button type="button" className="pulsante pulsante--contorno" disabled={inCorso} onClick={() => setAnnullo('chiedo')}>
            Annulla la prenotazione
          </button>
        </div>
      ) : (
        <div className="conferma-annullo" role="group" aria-labelledby="annullo-domanda">
          <p id="annullo-domanda">
            Annullare la prenotazione? {p.bottiglie === 1 ? 'La bottiglia torna disponibile' : `Le ${p.bottiglie} bottiglie tornano disponibili`}{' '}
            per gli altri; dopo puoi prenotare di nuovo, se ce ne sono ancora.
          </p>
          <div className="modulo__azioni">
            <button type="button" className="pulsante" disabled={annullo === 'in-corso'} onClick={() => void annulla()}>
              {annullo === 'in-corso' ? 'Annullo…' : 'Sì, annulla'}
            </button>
            <button
              type="button"
              className="pulsante pulsante--contorno"
              disabled={annullo === 'in-corso'}
              onClick={() => setAnnullo('no')}
            >
              No, torno al pagamento
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

/** Il pagamento è partito (202): l'esito lo porta la SAGA, qui e negli avvisi. */
function PagamentoInCorso({ prenotazione: p }: { prenotazione: Prenotazione }) {
  return (
    <div className="scheda azione-soci__scheda pagamento-in-corso" role="status">
      <h2>Pagamento in corso</h2>
      <p>
        {euro(p.totale)} con la carta che hai inserito. Stripe di solito risponde in pochi secondi: l’esito compare qui
        e negli avvisi, anche se chiudi la pagina. Con il pagamento partito la prenotazione non si annulla più.
      </p>
    </div>
  );
}

function NonPrenotabile({ edizione, puoi }: { edizione: Edizione; puoi: Possibilita }) {
  let testo: string;
  if (puoi.motivo === 'PRELAZIONE') {
    const fino = edizione.prelazioneFinoAl ? `Fino al ${data(edizione.prelazioneFinoAl)}` : 'Per ora';
    testo = `${fino} l’edizione è in prelazione: la prenotano solo i soci del club. Poi si apre la vendita online, a ${euro(puoi.prezzo)} la bottiglia.`;
  } else if (puoi.motivo === 'LIMITE') {
    testo = `Hai già prenotato ${bottiglie(puoi.giaPrenotate)}: è il massimo per persona ${
      edizione.stato === 'IN_PRELAZIONE' ? 'in prelazione' : 'nella vendita online'
    }.`;
  } else if (edizione.stato === 'IN_PRELAZIONE') {
    testo = 'Le bottiglie della quota dei soci sono tutte prenotate. Alla fine della prelazione si apre la vendita online.';
  } else {
    testo = 'Le bottiglie in vendita sono tutte prenotate. Se una prenotazione non viene pagata, tornano disponibili.';
  }
  return <p className="azione-soci__nota">{testo}</p>;
}

// ---- il ritiro, la tracciabilità, la tiratura ------------------------------------------

/** Il ritiro delle bottiglie: un foglio di calendario e i dettagli dell'appuntamento. */
function Ritiro({ ritiro, numeri }: { ritiro: DatiRitiro; numeri: number[] }) {
  const giorno = partiDelGiorno(ritiro.inizio);
  return (
    <section className="ritiro" aria-labelledby="ritiro-titolo">
      <div className="ritiro__griglia">
        <Appare className="ritiro__foglio">
          {/* Le stesse informazioni sono scritte per esteso qui accanto */}
          <p className="foglio" aria-hidden="true">
            <span className="foglio__settimana">{giorno.settimana}</span>
            <span className="foglio__giorno">{giorno.giorno}</span>
            <span className="foglio__mese">{giorno.mese}</span>
            <span className="foglio__ora">ore {ora(ritiro.inizio)}</span>
          </p>
        </Appare>
        <Appare className="ritiro__testo" ritardo={0.1}>
          <h2 id="ritiro-titolo">Ritiro alla {ritiro.occasione}</h2>
          <p className="ritiro__tema">{ritiro.tema}</p>
          <p>{ritiro.descrizione}</p>
          <dl className="dati ritiro__dati">
            <dt>Quando</dt>
            <dd>
              {maiuscola(giornoConNome(ritiro.inizio))}, {orario(ritiro.inizio, ritiro.fine)}
            </dd>
            <dt>Dove</dt>
            <dd>{ritiro.luogo}</dd>
            {numeri.length > 0 && (
              <>
                <dt>Ritiri</dt>
                <dd>Le bottiglie {numeriBottiglie(numeri)}</dd>
              </>
            )}
            <dt>Da portare</dt>
            <dd>{ritiro.daPortare}</dd>
          </dl>
        </Appare>
      </div>
    </section>
  );
}

interface Tappa {
  chiave: string;
  /** Il disegno sul sentiero. */
  disegno: 'ricetta' | 'botanica' | 'lotti' | 'bottiglia';
  titolo: string;
  quando?: string;
  testo: string;
  dati: { etichetta: string; valore: string }[];
}

/** "lotto 3f2a9c1e": le prime cifre dell'id, come sull'etichetta del sacco in magazzino. */
const lotto = (lottoId: string) => `lotto ${lottoId.slice(0, 8)}`;

/** Le bottiglie di chi guarda, se ne ha: l'ultima tappa del sentiero. */
interface LeMieBottiglie {
  numeri: number[];
  confermataIl: string | null;
  ritiro: DatiRitiro | null;
}

/**
 * Le tappe: la ricetta scelta dal panel e la botanica di stagione (da
 * Edizioni), poi i lotti con origine ed esito del controllo qualità (da
 * Produzione, se risponde), e alla fine le bottiglie di chi guarda.
 */
function tappeDellEdizione(edizione: Edizione, lotti: DatiTracciabilita | null, mie?: LeMieBottiglie): Tappa[] {
  const botanica = edizione.botanicaDiStagione;
  const annunciati = edizione.botanicaAnnunciataKg ?? edizione.botanicaDisponibileKg;
  const annunciata = edizione.tiraturaAnnunciata ?? edizione.tiratura;
  const meno = edizione.botanicaDisponibileKg < annunciati;
  return [
    {
      chiave: 'ricetta',
      disegno: 'ricetta',
      titolo: 'La ricetta',
      quando: edizione.creataIl,
      testo: `Il distillatore ha annunciato l’edizione con la versione ${edizione.formulazione.versione} della ricetta, quella scelta dal panel d’assaggio. Per ${numero(annunciata)} bottiglie servivano ${numero(annunciati)} kg di ${botanica}.`,
      dati: [
        { etichetta: 'Formulazione', valore: `n. ${edizione.formulazione.id.slice(0, 8)}` },
        { etichetta: 'Versione della ricetta', valore: String(edizione.formulazione.versione) },
        { etichetta: `${maiuscola(botanica)} per bottiglia`, valore: `${numero(edizione.grammiPerBottiglia)} g` },
      ],
    },
    {
      chiave: 'botanica',
      disegno: 'botanica',
      titolo: `La ${botanica}`,
      testo: meno
        ? `Il raccolto ha dato meno del previsto: ${numero(edizione.botanicaDisponibileKg)} kg invece di ${numero(annunciati)}, abbastanza per ${bottiglie(edizione.tiratura)}.`
        : `Ci sono tutti i ${numero(edizione.botanicaDisponibileKg)} kg previsti: abbastanza per ${bottiglie(edizione.tiratura)}.`,
      dati: [
        ...(edizione.origineBotanica ? [{ etichetta: 'Provenienza', valore: edizione.origineBotanica }] : []),
        { etichetta: 'Disponibili', valore: `${numero(edizione.botanicaDisponibileKg)} kg su ${numero(annunciati)} previsti` },
      ],
    },
    ...(lotti && lotti.lotti.length > 0 ? [tappaDeiLotti(lotti)] : []),
    ...(mie && mie.numeri.length > 0 ? [tappaDelleBottiglie(edizione, mie)] : []),
  ];
}

/** L'arrivo: i numeri delle bottiglie di chi guarda e dove ritirarle. */
function tappaDelleBottiglie(edizione: Edizione, mie: LeMieBottiglie): Tappa {
  const una = mie.numeri.length === 1;
  return {
    chiave: 'bottiglia',
    disegno: 'bottiglia',
    titolo: una ? 'La tua bottiglia' : 'Le tue bottiglie',
    quando: mie.confermataIl ?? undefined,
    testo:
      `${una ? 'È la bottiglia' : 'Sono le bottiglie'} ${numeriBottiglie(mie.numeri)} di ${numero(edizione.tiratura)}, ` +
      `con il numero scritto sull’etichetta.` +
      (mie.ritiro ? ` ${una ? 'La ritiri' : 'Le ritiri'} alla ${mie.ritiro.occasione}.` : ''),
    dati: [
      { etichetta: una ? 'Numero' : 'Numeri', valore: numeriBottiglie(mie.numeri) },
      ...(mie.ritiro ? [{ etichetta: 'Ritiro', valore: `${giornoConNome(mie.ritiro.inizio)}, ${mie.ritiro.luogo}` }] : []),
    ],
  };
}

/** Ogni lotto arrivato per l'edizione: origine, kg, esito del controllo qualità, se è nelle bottiglie. */
function tappaDeiLotti(tracciabilita: DatiTracciabilita): Tappa {
  const usati = tracciabilita.lotti.filter((l) => l.usato);
  const scartati = tracciabilita.lotti.length - usati.length;
  const primo = tracciabilita.lotti.map((l) => l.il).sort()[0];
  return {
    chiave: 'lotti',
    disegno: 'lotti',
    titolo: usati.length === 1 ? 'Il lotto' : 'I lotti',
    quando: primo,
    testo:
      `Nella tua bottiglia c’è la ${tracciabilita.botanica} di ${usati.length === 1 ? 'un lotto' : `${numero(usati.length)} lotti`}, ` +
      `${usati.length === 1 ? `da ${tracciabilita.origineRichiesta} e conforme` : `tutti da ${tracciabilita.origineRichiesta} e conformi`} al controllo qualità del magazzino.` +
      (scartati > 0
        ? ` ${scartati === 1 ? 'Un lotto è stato scartato' : `${numero(scartati)} lotti sono stati scartati`}: non entra nell’edizione.`
        : ''),
    dati: tracciabilita.lotti.map((l) => ({
      etichetta: maiuscola(lotto(l.lottoId)),
      valore:
        `${l.origine} · ${numero(l.kg)} kg · ` +
        (l.esitoQualita ? NOMI_ESITI[l.esitoQualita] : 'esito non registrato') +
        (l.provenienza === 'INTEGRAZIONE' ? ' · dal magazzino' : '') +
        (l.usato ? '' : ' · non usato'),
    })),
  };
}

/** Il disegno di una tappa, nel tondo sul sentiero. */
function DisegnoTappa({ tappa, edizione, lotti }: { tappa: Tappa; edizione: Edizione; lotti: DatiTracciabilita | null }) {
  switch (tappa.disegno) {
    case 'ricetta':
      return <DisegnoRicetta />;
    case 'botanica':
      return <Rametto botanica={edizione.botanicaDiStagione} className="tappa-disegno tappa-disegno--rametto" />;
    case 'lotti':
      return <DisegnoLotto conforme={lotti?.lotti.every((l) => l.esitoQualita !== 'NON_CONFORME') ?? true} />;
    case 'bottiglia':
      return <DisegnoBottiglia />;
  }
}

/**
 * Dalla ricetta alla bottiglia: le tappe una dopo l'altra lungo un sentiero
 * che sale e scende, ognuna con il suo disegno. Sul telefono il sentiero
 * scende in verticale.
 */
function Tracciabilita({
  edizione,
  lotti,
  numeri,
  confermataIl,
  ritiro,
}: { edizione: Edizione; lotti: DatiTracciabilita | null } & LeMieBottiglie) {
  const tappe = tappeDellEdizione(edizione, lotti, { numeri, confermataIl, ritiro });
  return (
    <section className="tracciabilita" aria-labelledby="tracciabilita-titolo">
      <div className="contenitore">
        <Appare className="tracciabilita__testa">
          <h2 id="tracciabilita-titolo">Dalla ricetta alla tua bottiglia</h2>
          <p className="attacco">
            Ogni passaggio, come lo ha registrato la distilleria: la ricetta, la {edizione.botanicaDiStagione} di stagione
            {lotti && lotti.lotti.length > 0 ? ' e i lotti che l’hanno portata, con l’esito del controllo qualità.' : '.'}
          </p>
        </Appare>
        <div className="sentiero">
          <svg className="sentiero__traccia" viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path d={sentiero(tappe.length)} />
          </svg>
          <ol className={`tappe tappe--${tappe.length}`}>
            {tappe.map((tappa, indice) => (
              <li key={tappa.chiave} className={`tappa tappa--${tappa.disegno}`}>
                <Appare className="tappa__corpo" ritardo={indice * 0.12}>
                  <div className="tappa__tondo">
                    <DisegnoTappa tappa={tappa} edizione={edizione} lotti={lotti} />
                  </div>
                  <p className="tappa__quando">
                    <span className="tappa__numero">Tappa {indice + 1}</span>
                    {tappa.quando && <time dateTime={tappa.quando}>{data(tappa.quando)}</time>}
                  </p>
                  <div className="scheda tappa__scheda">
                    <h3>{tappa.titolo}</h3>
                    <p>{tappa.testo}</p>
                    <dl className="tappa__dati">
                      {tappa.dati.map((dato) => (
                        <div key={dato.etichetta}>
                          <dt>{dato.etichetta}</dt>
                          <dd>{dato.valore}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </Appare>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** La tiratura annunciata e quella vera: le bottiglie in meno si svuotano quando arrivano sullo schermo. */
function Tiratura({ edizione }: { edizione: Edizione }) {
  const annunciata = edizione.tiraturaAnnunciata ?? edizione.tiratura;
  const differenza = annunciata - edizione.tiratura;
  return (
    <section className="tiratura-soci" aria-labelledby="tiratura-titolo">
      <div className="contenitore tiratura-soci__griglia">
        <Appare className="tiratura-soci__testo">
          <h2 id="tiratura-titolo">
            {differenza > 0
              ? `Da ${numero(annunciata)} a ${numero(edizione.tiratura)} bottiglie`
              : `${numero(edizione.tiratura)} bottiglie`}
          </h2>
          <p className="attacco">
            {numero(edizione.botanicaDisponibileKg)} kg di {edizione.botanicaDiStagione} a{' '}
            {numero(edizione.grammiPerBottiglia)} grammi per bottiglia fanno {numero(edizione.tiratura)} bottiglie
            {differenza > 0 ? `, invece delle ${numero(annunciata)} annunciate.` : '.'}
          </p>
          {differenza > 0 && (
            <p>
              Le {numero(differenza)} bottiglie in meno escono {daDove(calati(edizione))}. La quota dei soci non cala
              mai: chi ha prenotato tiene le sue bottiglie.
            </p>
          )}
        </Appare>
        <div className="scheda tiratura-soci__quote">
          <QuoteCheCalano prima={edizione.quoteAnnunciate ?? edizione.quote} dopo={edizione.quote} />
          <p className="nota">Ogni bottiglia disegnata ne vale {BOTTIGLIE_PER_DISEGNO}.</p>
        </div>
      </div>
    </section>
  );
}

/**
 * Le quote partono da quelle annunciate e calano quando arrivano sullo schermo:
 * le bottiglie tolte si svuotano una per una. Con meno movimento si vede subito il dopo.
 */
function QuoteCheCalano({ prima, dopo }: { prima: Record<Canale, number>; dopo: Record<Canale, number> }) {
  const riquadro = useRef<HTMLDivElement>(null);
  const inVista = useInView(riquadro, { once: true, amount: 0.6 });
  const fermo = useReducedMotion();
  return (
    <div ref={riquadro}>
      {inVista || fermo ? (
        <QuoteInBottiglie key="dopo" quote={dopo} prima={prima} />
      ) : (
        <QuoteInBottiglie key="prima" quote={prima} />
      )}
    </div>
  );
}
