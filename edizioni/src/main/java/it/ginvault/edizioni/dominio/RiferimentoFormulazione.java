package it.ginvault.edizioni.dominio;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * Value Object: il riferimento a una formulazione di Ricette (id + versione).
 *
 * È TUTTO quello che l'Edizione conserva della formulazione: niente copia
 * della ricetta, delle dosi o dello stato. La formulazione resta di Ricette;
 * Edizioni sa solo "quale" e "quale versione".
 *
 * Colonne formulazione_id e formulazione_versione: su questa coppia c'è il
 * vincolo unique della tabella edizione (vedi Edizione).
 */
@Embeddable
public record RiferimentoFormulazione(
        @Column(name = "formulazione_id", nullable = false, updatable = false)
        UUID id,
        @Column(name = "formulazione_versione", nullable = false, updatable = false)
        int versione) {

    public RiferimentoFormulazione {
        if (id == null) {
            throw new EdizioneNonValida("Serve l'id della formulazione");
        }
        if (versione < 1) {
            throw new EdizioneNonValida("La versione della formulazione parte da 1");
        }
    }

    /**
     * L'id dell'edizione che nasce da questa formulazione e versione:
     * DETERMINISTICO (UUID di tipo 3, dal nome), non casuale.
     *
     * Serve a rendere idempotente la creazione. Se Ricette segna la
     * formulazione USATA ma la risposta si perde (timeout) o il salvataggio di
     * Edizioni fallisce, quando Marco riprova l'edizione ha lo STESSO id: per
     * Ricette è la stessa edizione (l'utilizzo si ripete senza conflitto) e
     * qui si completa il salvataggio. Con un id casuale la formulazione
     * resterebbe usata da un'edizione mai esistita, da sistemare a mano.
     * È il "rendi idempotente l'operazione da ripetere" delle slide sul
     * circuit breaker (Handling timeout cancellations).
     *
     * Una formulazione dà al più un'edizione per versione: lo garantisce già il
     * vincolo unique su (formulazione_id, formulazione_versione).
     */
    public UUID idDellEdizione() {
        return UUID.nameUUIDFromBytes(("ginvault:edizione:" + id + ":" + versione)
                .getBytes(StandardCharsets.UTF_8));
    }
}
