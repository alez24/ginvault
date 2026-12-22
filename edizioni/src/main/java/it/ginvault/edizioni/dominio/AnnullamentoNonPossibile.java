package it.ginvault.edizioni.dominio;

/**
 * Una prenotazione che chi l'ha fatta non può più annullare. Diventa un 409
 * con il motivo (per il front-end) e la spiegazione (per la persona).
 */
public class AnnullamentoNonPossibile extends RuntimeException {

    public enum Motivo {
        /**
         * Il pagamento è già partito: l'esito di Pagamenti è in arrivo e decide
         * lui (confermata o annullata). Così un addebito non resta mai senza bottiglie.
         */
        PAGAMENTO_IN_CORSO,
        /** La prenotazione è già confermata (pagata) o annullata. */
        PRENOTAZIONE_CHIUSA
    }

    private final Motivo motivo;

    public AnnullamentoNonPossibile(Motivo motivo, String messaggio) {
        super(messaggio);
        this.motivo = motivo;
    }

    public Motivo motivo() {
        return motivo;
    }
}
