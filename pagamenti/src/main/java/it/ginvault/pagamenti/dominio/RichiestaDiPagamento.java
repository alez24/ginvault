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
 * @param tokenDiConferma  solo con CARTA_INSERITA: il token che il modulo di pagamento ha creato nel
 *                         browser (per Stripe un ConfirmationToken, ctoken_...). Opaco, usabile una volta
 */
public record RichiestaDiPagamento(UUID prenotazioneId, UUID edizioneId, String acquirente, long importoCentesimi,
                                   String valuta, MetodoDiPagamento metodo, String descrizione,
                                   String tokenDiConferma) {

    /** Lettere, cifre e trattino basso: un token di conferma non ha altro, e non finisce mai in un URL. */
    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_]{1,255}");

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
        if (metodo == MetodoDiPagamento.CARTA_INSERITA) {
            if (tokenDiConferma == null || !TOKEN.matcher(tokenDiConferma).matches()) {
                throw new IllegalArgumentException("Una carta inserita nel modulo arriva con il suo token di conferma");
            }
        } else if (tokenDiConferma != null) {
            throw new IllegalArgumentException("Solo una carta inserita nel modulo ha un token di conferma");
        }
        if (descrizione != null && descrizione.length() > 200) {
            descrizione = descrizione.substring(0, 200);
        }
    }

    /** Le carte di prova di RichiestaPagamento v1 e v2: niente token. */
    public RichiestaDiPagamento(UUID prenotazioneId, UUID edizioneId, String acquirente, long importoCentesimi,
                                String valuta, MetodoDiPagamento metodo, String descrizione) {
        this(prenotazioneId, edizioneId, acquirente, importoCentesimi, valuta, metodo, descrizione, null);
    }

    /** Senza il token: nei log basta sapere che c'era. */
    @Override
    public String toString() {
        return "RichiestaDiPagamento[prenotazione=" + prenotazioneId + ", " + importoCentesimi + " " + valuta + ", "
                + metodo + (tokenDiConferma == null ? "" : " con token") + "]";
    }
}
