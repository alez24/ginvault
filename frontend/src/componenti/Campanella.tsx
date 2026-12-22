import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { etichettaCampanella, numeroSulBollino, type Notifica } from '../api/notifiche';
import { percorsoEdizioneSoci } from '../api/soci';
import { etichettaDi, PAGINE } from '../navigazione';
import { useAvvisiSeCi } from '../sessione/Avvisi';
import { useSessione } from '../sessione/Sessione';
import { data, ora } from '../utilita/numeri';

/** Quanti avvisi mostra la tendina: gli altri sono nell'area soci. */
const NELLA_TENDINA = 5;

/**
 * La campanella in alto, da socio o da cliente: il bollino dice quanti avvisi
 * non sono ancora letti (arrivano in diretta dal WebSocket di Notifiche); un
 * clic apre gli ultimi, con il collegamento all'edizione. Si chiude con Esc,
 * con un clic fuori o cambiando pagina.
 */
export function Campanella() {
  const avvisi = useAvvisiSeCi();
  const { utente } = useSessione();
  const [aperta, setAperta] = useState(false);
  const contenitore = useRef<HTMLDivElement>(null);
  const pulsante = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    setAperta(false);
  }, [pathname]);

  useEffect(() => {
    if (!aperta) {
      return;
    }
    const fuori = (evento: MouseEvent) => {
      if (!contenitore.current?.contains(evento.target as Node)) {
        setAperta(false);
      }
    };
    const esc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setAperta(false);
        pulsante.current?.focus();
      }
    };
    document.addEventListener('mousedown', fuori);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fuori);
      document.removeEventListener('keydown', esc);
    };
  }, [aperta]);

  if (!avvisi) {
    return null;
  }
  const ultime = avvisi.notifiche.slice(0, NELLA_TENDINA);
  const bollino = numeroSulBollino(avvisi.nonLette);

  return (
    <div className="campanella" ref={contenitore}>
      <button
        ref={pulsante}
        type="button"
        className={bollino ? 'campanella__pulsante campanella__pulsante--nuovi' : 'campanella__pulsante'}
        aria-label={etichettaCampanella(avvisi.nonLette)}
        aria-expanded={aperta}
        aria-controls="campanella-tendina"
        onClick={() => setAperta((prima) => !prima)}
      >
        <svg className="campanella__disegno" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.9H4.4Z" />
          <path d="M10 20.6a2.1 2.1 0 0 0 4 0M12 3v1.6" />
        </svg>
        {bollino && (
          <span className="campanella__bollino" aria-hidden="true">
            {bollino}
          </span>
        )}
      </button>

      {aperta && (
        <div id="campanella-tendina" className="campanella__tendina" role="region" aria-label="Gli ultimi avvisi">
          <div className="campanella__testa">
            <p className="campanella__titolo">Avvisi</p>
            {avvisi.nonLette > 0 && (
              <button type="button" className="pulsante-testo" onClick={avvisi.segnaTutteLette}>
                Segna tutti come letti
              </button>
            )}
          </div>
          {ultime.length === 0 ? (
            <p className="campanella__vuota">
              Nessun avviso per ora. Qui arrivano le conferme dei pagamenti e i cambi di tiratura delle tue edizioni.
            </p>
          ) : (
            <ul className="campanella__elenco">
              {ultime.map((notifica) => (
                <AvvisoInTendina
                  key={notifica.id}
                  notifica={notifica}
                  onLetta={() => avvisi.segnaLetta(notifica.id)}
                />
              ))}
            </ul>
          )}
          {avvisi.collegamento === 'scollegato' && (
            <p className="campanella__nota">Gli avvisi in diretta non arrivano: provo a ricollegarmi.</p>
          )}
          <Link className="campanella__tutti" to={PAGINE.soci.percorso}>
            Tutti gli avvisi, in {etichettaDi(PAGINE.soci, utente).toLowerCase()}
          </Link>
        </div>
      )}
    </div>
  );
}

/** Un avviso nella tendina: il titolo porta all'edizione e lo segna come letto. */
function AvvisoInTendina({ notifica: n, onLetta }: { notifica: Notifica; onLetta: () => void }) {
  const nuovo = !n.lettaIl;
  return (
    <li className={nuovo ? 'campanella__avviso campanella__avviso--nuovo' : 'campanella__avviso'}>
      {nuovo && <span className="nascosto">Da leggere: </span>}
      {n.edizioneId ? (
        <Link
          className="campanella__avviso-titolo"
          to={percorsoEdizioneSoci(n.edizioneId)}
          onClick={() => {
            if (nuovo) onLetta();
          }}
        >
          {n.titolo}
        </Link>
      ) : (
        <span className="campanella__avviso-titolo">{n.titolo}</span>
      )}
      <span className="campanella__avviso-testo">{n.testo}</span>
      <time className="campanella__avviso-quando" dateTime={n.creataIl}>
        {data(n.creataIl)}, {ora(n.creataIl)}
      </time>
    </li>
  );
}
