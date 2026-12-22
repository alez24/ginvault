package it.ginvault.edizioni.dominio;

/** Perché una prenotazione è stata annullata (e le sue bottiglie sono tornate libere). */
public enum CausaAnnullamento {
    /** Pagamenti ha risposto PagamentoFallito: carta rifiutata, verifica richiesta, richiesta non valida. */
    PAGAMENTO_RIFIUTATO,
    /** Il tempo per pagare è finito prima che arrivasse un pagamento riuscito. */
    SCADUTA,
    /**
     * Chi ha prenotato l'ha annullata prima di pagare (POST .../annullamento).
     * Nuovo a dicembre 2026: sui database di prima il vincolo della colonna si
     * aggiorna con migrazioni/causa-annullamento.sql.
     */
    RINUNCIA
}
