package it.ginvault.edizioni.dominio;

import java.time.Instant;
import java.util.UUID;

/**
 * Evento di dominio: chi ha prenotato ha inserito la carta e chiede di pagare.
 * ScritturaOutbox lo trasforma nel comando RichiestaPagamento su
 * pagamenti.comandi (primo passo della SAGA), con chiave l'id della prenotazione.
 *
 * @param importoCentesimi il totale in centesimi: 90,00 euro -> 9000
 * @param metodoPagamento  il riferimento che il modulo di pagamento ha dato nel browser: per Edizioni una
 *                         stringa opaca, che va così com'è a Pagamenti (solo lui sa che è di Stripe)
 * @param descrizione      la riga che compare nello storico del provider dei pagamenti
 */
public record PagamentoRichiesto(UUID prenotazioneId, UUID edizioneId, String acquirente, long importoCentesimi,
                                 String valuta, String metodoPagamento, String descrizione,
                                 Instant occorsoIl) {
}
