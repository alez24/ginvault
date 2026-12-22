package it.ginvault.produzione.applicazione;

/**
 * Un CLIENTE chiede la tracciabilità di un'edizione di cui non ha una
 * prenotazione confermata (-> 403).
 */
public class TracciabilitaRiservata extends RuntimeException {

    public TracciabilitaRiservata() {
        super("La tracciabilità di un'edizione la vede chi ne ha comprato una bottiglia: qui non hai una"
                + " prenotazione confermata.");
    }
}
