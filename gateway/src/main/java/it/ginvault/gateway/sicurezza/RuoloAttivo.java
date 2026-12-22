package it.ginvault.gateway.sicurezza;

import java.util.List;

/**
 * Il ruolo ATTIVO: chi ha più ruoli agisce con uno alla volta ("Agisci come…"
 * nell'header del front-end), come una persona che in distilleria cambia
 * cappello: Elena prima registra la consegna da responsabile acquisti, poi
 * guarda il piano da distillatrice.
 *
 *  - La scelta sta nella SESSIONE del gateway (attributo {@link #ATTRIBUTO}):
 *    il browser non la può falsificare, e con il logout sparisce.
 *  - Si può scegliere solo un ruolo assegnato (elenchi RUOLI_* del .env):
 *    POST /auth/ruolo-attivo con un altro ruolo risponde 403.
 *  - Il JWT per i servizi porta SOLO il ruolo attivo: un distillatore che agisce
 *    da socio non può creare un'edizione, perché Edizioni vede solo SOCIO.
 *  - Finché l'utente non sceglie vale il primo dei suoi ruoli in {@link #ORDINE}.
 *
 * Le regole del gateway stesso (/gateway/** solo ADMIN) guardano invece i ruoli
 * assegnati: sono pagine di servizio, non azioni sui dati.
 */
public final class RuoloAttivo {

    /** Nome dell'attributo di sessione con il ruolo scelto. */
    public static final String ATTRIBUTO = "ginvault.ruoloAttivo";

    /** Il ruolo di partenza: il primo, in quest'ordine, tra quelli dell'utente. */
    static final List<String> ORDINE = List.of("DISTILLATORE", "RESP_ACQUISTI", "SOCIO", "ADMIN", "CLIENTE");

    private RuoloAttivo() {
    }

    /**
     * Il ruolo attivo tra quelli assegnati: quello scelto, se è ancora assegnato
     * (gli elenchi possono cambiare tra due login), altrimenti quello di partenza.
     */
    public static String tra(List<String> assegnati, Object scelto) {
        if (scelto instanceof String ruolo && assegnati.contains(ruolo)) {
            return ruolo;
        }
        return ORDINE.stream()
                .filter(assegnati::contains)
                .findFirst()
                .orElse(assegnati.isEmpty() ? "CLIENTE" : assegnati.get(0));
    }
}
