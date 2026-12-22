import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';

import { ErroreApi } from '../api/http';
import logoPng from '../assets/logo.png';
import logoWebp from '../assets/logo.webp';
import { accessibile, etichettaDi, nomeDelRuolo, paginaDelRuolo, paginaDi, vociDelMenu } from '../navigazione';
import { useSessione } from '../sessione/Sessione';
import { Avviso } from './Avviso';
import { Campanella } from './Campanella';

/** Il logo, il menu (diverso per ruolo), il nome dell'utente, "Agisci come…" ed "Esci". */
export function Intestazione() {
  const { stato, utente, esci, agisciCome } = useSessione();
  const [menuAperto, setMenuAperto] = useState(false);
  const [erroreUscita, setErroreUscita] = useState<ErroreApi | null>(null);
  const [cambioInCorso, setCambioInCorso] = useState(false);
  const { pathname } = useLocation();
  const naviga = useNavigate();

  // Sul telefono il menu si richiude quando si cambia pagina
  useEffect(() => {
    setMenuAperto(false);
  }, [pathname]);

  /** Cambia il ruolo attivo; se la pagina aperta non è per il nuovo ruolo, apre quella del ruolo. */
  async function cambiaRuolo(ruolo: string) {
    setErroreUscita(null);
    setCambioInCorso(true);
    try {
      await agisciCome(ruolo);
      const nuovo = utente ? { ...utente, ruoloAttivo: ruolo } : null;
      if (!accessibile(nuovo, paginaDi(pathname))) {
        naviga(paginaDelRuolo(ruolo).percorso);
      }
    } catch (errore) {
      setErroreUscita(errore instanceof ErroreApi ? errore : new ErroreApi(0, 'Cambio di ruolo non riuscito'));
    } finally {
      setCambioInCorso(false);
    }
  }

  async function gestisciUscita() {
    setErroreUscita(null);
    try {
      await esci();
      naviga('/');
    } catch (errore) {
      setErroreUscita(errore instanceof ErroreApi ? errore : new ErroreApi(0, 'Uscita non riuscita'));
    }
  }

  return (
    <header className="intestazione">
      <div className="contenitore intestazione__barra">
        <Link to="/" className="marchio">
          {/* 184 px: il doppio di come appare sul computer, per gli schermi retina */}
          <picture>
            <source srcSet={logoWebp} type="image/webp" />
            <img src={logoPng} alt="GinVault" width={184} height={129} />
          </picture>
        </Link>

        <Campanella />

        <button
          type="button"
          className="intestazione__interruttore"
          aria-expanded={menuAperto}
          aria-controls="menu-principale"
          onClick={() => setMenuAperto((aperto) => !aperto)}
        >
          {menuAperto ? 'Chiudi' : 'Menu'}
        </button>

        <nav id="menu-principale" className={menuAperto ? 'menu menu--aperto' : 'menu'} aria-label="Menu principale">
          <ul className="menu__voci">
            {vociDelMenu(utente).map((pagina) => (
              <li key={pagina.percorso}>
                <NavLink to={pagina.percorso} end={pagina.percorso === '/'}>
                  {etichettaDi(pagina, utente)}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="menu__utente">
            {utente && (
              <>
                <span className="menu__nome">{utente.nome ?? 'Il tuo account'}</span>
                {utente.ruoli.length > 1 && (
                  <label className="menu__ruolo">
                    <span className="menu__ruolo-etichetta">Agisci come</span>
                    <select
                      value={utente.ruoloAttivo}
                      disabled={cambioInCorso}
                      onChange={(evento) => void cambiaRuolo(evento.target.value)}
                    >
                      {utente.ruoli.map((ruolo) => (
                        <option key={ruolo} value={ruolo}>
                          {nomeDelRuolo(ruolo)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" className="pulsante-testo" onClick={gestisciUscita}>
                  Esci
                </button>
              </>
            )}
            {stato.tipo === 'anonimo' && <NavLink to="/accedi">Accedi</NavLink>}
          </div>
        </nav>
      </div>

      {erroreUscita && (
        <div className="contenitore">
          <Avviso tipo="problema" titolo={erroreUscita.titolo} onChiudi={() => setErroreUscita(null)}>
            {erroreUscita.dettaglio}
          </Avviso>
        </div>
      )}
    </header>
  );
}
