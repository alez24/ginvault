package it.ginvault.pagamenti.dominio;

/**
 * I metodi di pagamento di GinVault, nel NOSTRO linguaggio: sono i valori del
 * campo "metodo" di RichiestaPagamento v2 (docs/eventi.md).
 *
 * Stripe è un fornitore a cui ci conformiamo (Conformist), ma il suo modello
 * resta dentro Pagamenti: come si chiamano queste carte in Stripe
 * (pm_card_visa, pm_card_chargeDeclined) lo sa solo l'adapter
 * infrastruttura/stripe/PagamentiStripe. Edizioni, il front-end e gli eventi
 * non vedono mai un id di Stripe.
 *
 * GinVault usa Stripe in modalità test: le carte sono di prova, nessun
 * addebito vero.
 */
public enum MetodoDiPagamento {

    /** Una carta di prova che va a buon fine. */
    CARTA_DI_PROVA,

    /** Una carta di prova che la banca rifiuta: serve a mostrare la compensazione della SAGA. */
    CARTA_DI_PROVA_RIFIUTATA
}
