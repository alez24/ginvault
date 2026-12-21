package it.ginvault.pagamenti.dominio;

import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Value Object: quello che Edizioni chiede di addebitare per una prenotazione
 * (il comando RichiestaPagamento su pagamenti.comandi, docs/eventi.md).
 *
 * @param acquirente       il "sub" di chi ha prenotato (es. "github:1234567"), solo per lo storico
 * @param importoCentesimi l'importo in centesimi: 90,00 euro -> 9000
 * @param valuta           codice ISO in minuscolo: "eur"
 * @param metodo           il metodo di pagamento, nel linguaggio di GinVault (non gli id di Stripe:
 *                         la traduzione la fa l'adapter PagamentiStripe)
 * @param descrizione      la riga che compare nello storico del provider (la dashboard di Stripe)
 */
public record RichiestaDiPagamento(UUID prenotazioneId, UUID edizioneId, String acquirente, long importoCentesimi,
                                   String valuta, MetodoDiPagamento metodo, String descrizione) {

    private static final Pattern VALUTA = Pattern.compile("[a-z]{3}");

    public RichiestaDiPagamento {
        if (prenotazioneId == null || edizioneId == null) {
            throw new IllegalArgumentException("Servono la prenotazione e l'edizione");
        }
        if (acquirente == null || acquirente.isBlank() || acquirente.length() > 100) {
            throw new IllegalArgumentException("Acquirente non valido: " + acquirente);
        }
        if (importoCentesimi <= 0) {
            throw new IllegalArgumentException("L'importo deve essere maggiore di zero: " + importoCentesimi);
        }
        valuta = valuta == null ? null : valuta.toLowerCase(Locale.ROOT);
        if (valuta == null || !VALUTA.matcher(valuta).matches()) {
            throw new IllegalArgumentException("Valuta non valida: " + valuta);
        }
        if (metodo == null) {
            throw new IllegalArgumentException("Serve il metodo di pagamento");
        }
        if (descrizione != null && descrizione.length() > 200) {
            descrizione = descrizione.substring(0, 200);
        }
    }
}
