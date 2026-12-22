import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import { ErroreApi } from '../api/http';
import { accessibile, nomeDelRuolo, ruoliRichiesti, ruoloPerAprire, type Pagina } from '../navigazione';
import { useSessione } from '../sessione/Sessione';
import { Avviso } from './Avviso';
import { TestataPagina } from './TestataPagina';

interface Props {
  pagina: Pagina;
  children: ReactNode;
}

/**
 * Route protetta: senza accesso porta a /accedi (ricordando la pagina), con
 * l'accesso ma senza il ruolo giusto spiega perché non si può entrare. Se il
 * ruolo giusto l'utente ce l'ha ma non sta agendo con quello, offre
 * "Agisci come…" (il ruolo attivo, vedi navigazione.ts).
 */
export function Protetta({ pagina, children }: Props) {
  const { stato, agisciCome } = useSessione();
  const posizione = useLocation();
  const [errore, setErrore] = useState<ErroreApi | null>(null);

  switch (stato.tipo) {
    case 'caricamento':
      return <p className="contenitore attesa">Un momento…</p>;
    case 'irraggiungibile':
      // L'avviso è già nel Layout
      return null;
    case 'anonimo':
      return <Navigate to="/accedi" replace state={{ da: posizione.pathname + posizione.search }} />;
    case 'autenticato': {
      const { utente } = stato;
      if (accessibile(utente, pagina)) {
        return children;
      }
      const ruolo = ruoloPerAprire(utente, pagina);
      return (
        <section className="pagina">
          <title>{`Pagina riservata · GinVault`}</title>
          <TestataPagina titolo={pagina.etichetta} attacco="Questa pagina è riservata." />
          <div className="contenitore pagina__corpo testo-corrente">
            {ruolo ? (
              <>
                <p>
                  Stai agendo come <strong>{nomeDelRuolo(utente.ruoloAttivo)}</strong>. Questa pagina è per chi
                  agisce come <strong>{ruoliRichiesti(pagina)}</strong>, un ruolo che hai.
                </p>
                <p>
                  <button
                    type="button"
                    className="pulsante"
                    onClick={() => {
                      setErrore(null);
                      agisciCome(ruolo).catch((motivo: unknown) =>
                        setErrore(motivo instanceof ErroreApi ? motivo : new ErroreApi(0, 'Cambio di ruolo non riuscito')),
                      );
                    }}
                  >
                    Agisci come {nomeDelRuolo(ruolo).toLowerCase()}
                  </button>
                </p>
                {errore && (
                  <Avviso tipo="problema" titolo={errore.titolo} onChiudi={() => setErrore(null)}>
                    {errore.dettaglio}
                  </Avviso>
                )}
              </>
            ) : (
              <>
                <p>
                  Questa pagina è per chi ha il ruolo <strong>{ruoliRichiesti(pagina)}</strong>. Il tuo account ha:{' '}
                  {utente.ruoli.map(nomeDelRuolo).join(', ') || 'nessun ruolo'}.
                </p>
                <p>
                  Se pensi che sia un errore, chiedi a un amministratore di aggiungerti. Intanto puoi tornare alla{' '}
                  <Link to="/">pagina della distilleria</Link>.
                </p>
              </>
            )}
          </div>
        </section>
      );
    }
  }
}
