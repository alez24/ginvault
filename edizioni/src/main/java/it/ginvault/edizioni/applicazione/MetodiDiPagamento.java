package it.ginvault.edizioni.applicazione;

import java.util.List;

/**
 * Le carte di prova che si possono scegliere dal menu
 * (application.yml, edizioni.vendita.metodi-di-pagamento): CARTA_DI_PROVA
 * riesce, CARTA_DI_PROVA_RIFIUTATA è rifiutata. Un altro metodo -> 400, prima
 * di mandare qualunque comando a Pagamenti.
 *
 * Sono i nomi di Pagamenti (RichiestaPagamento v2), non quelli di Stripe:
 * Stripe è un Conformist solo dentro Pagamenti, Edizioni non lo vede.
 */
public record MetodiDiPagamento(List<String> accettati) {

    public MetodiDiPagamento {
        if (accettati == null || accettati.isEmpty()) {
            throw new IllegalArgumentException("Serve almeno un metodo di pagamento");
        }
        accettati = accettati.stream().map(String::trim).toList();
    }

    public boolean accetta(String metodo) {
        return metodo != null && accettati.contains(metodo);
    }
}
