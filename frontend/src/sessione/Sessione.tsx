/*
 * Chi è l'utente, letto da GET /auth/me all'avvio e dopo login/logout.
 * Il front-end non conserva nulla: la sessione vera è nel gateway.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, ErroreApi } from '../api/http';
import { esci as logout } from './accesso';
import type { Utente } from './tipi';

export type StatoSessione =
  | { tipo: 'caricamento' }
  | { tipo: 'anonimo' }
  | { tipo: 'autenticato'; utente: Utente }
  /** Il gateway non risponde: non sappiamo se l'utente ha fatto l'accesso. */
  | { tipo: 'irraggiungibile'; errore: ErroreApi };

interface ValoreSessione {
  stato: StatoSessione;
  /** Comodo per i componenti: l'utente se ha fatto l'accesso, altrimenti null. */
  utente: Utente | null;
  ricarica: () => Promise<void>;
  /** "Agisci come…": cambia il ruolo attivo nella sessione del gateway (POST con CSRF). */
  agisciCome: (ruolo: string) => Promise<void>;
  esci: () => Promise<void>;
}

const ContestoSessione = createContext<ValoreSessione | null>(null);

/**
 * Il ruolo attivo è della SESSIONE del gateway, non della scheda: quando una
 * scheda lo cambia, le altre dello stesso browser rileggono /auth/me, e menu e
 * pagine si adeguano invece di ricevere 403 dai servizi.
 */
const CANALE_SESSIONE = 'ginvault.sessione';

function canaleSessione(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANALE_SESSIONE);
}

export function SessioneProvider({ children }: { children: ReactNode }) {
  const [stato, setStato] = useState<StatoSessione>({ tipo: 'caricamento' });

  const ricarica = useCallback(async () => {
    try {
      const utente = await api<Utente>('GET', '/auth/me');
      setStato({ tipo: 'autenticato', utente });
    } catch (errore) {
      if (errore instanceof ErroreApi && errore.stato === 401) {
        setStato({ tipo: 'anonimo' });
      } else {
        setStato({
          tipo: 'irraggiungibile',
          errore: errore instanceof ErroreApi ? errore : new ErroreApi(0, 'Servizio non raggiungibile'),
        });
      }
    }
  }, []);

  const agisciCome = useCallback(async (ruolo: string) => {
    const utente = await api<Utente>('POST', '/auth/ruolo-attivo', { ruolo });
    setStato({ tipo: 'autenticato', utente });
    const canale = canaleSessione();
    canale?.postMessage('ruolo-cambiato');
    canale?.close();
  }, []);

  const esci = useCallback(async () => {
    await logout();
    setStato({ tipo: 'anonimo' });
  }, []);

  useEffect(() => {
    void ricarica();
  }, [ricarica]);

  useEffect(() => {
    const canale = canaleSessione();
    if (canale === null) {
      return undefined;
    }
    canale.onmessage = () => void ricarica();
    return () => canale.close();
  }, [ricarica]);

  const valore = useMemo<ValoreSessione>(
    () => ({ stato, utente: stato.tipo === 'autenticato' ? stato.utente : null, ricarica, agisciCome, esci }),
    [stato, ricarica, agisciCome, esci],
  );

  return <ContestoSessione.Provider value={valore}>{children}</ContestoSessione.Provider>;
}

export function useSessione(): ValoreSessione {
  const valore = useContext(ContestoSessione);
  if (valore === null) {
    throw new Error('useSessione va usato dentro <SessioneProvider>');
  }
  return valore;
}
