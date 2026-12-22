package it.ginvault.produzione.dominio;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import org.springframework.data.domain.Persistable;

/**
 * Una prenotazione confermata in Edizioni (evento PrenotazioneConfermata):
 * chi l'ha pagata ha una bottiglia dell'edizione, e ne vede la tracciabilità
 * anche da CLIENTE. Produzione tiene solo quello che le serve: chi, quale
 * edizione, quando. Numeri di bottiglia e importi restano in Edizioni.
 *
 * La chiave è l'id della prenotazione: lo stesso evento arrivato due volte
 * non crea due righe.
 */
@Entity
@Table(name = "acquisto_confermato",
        indexes = @Index(name = "acquisto_confermato_edizione_acquirente", columnList = "edizione_id, acquirente"))
public class AcquistoConfermato implements Persistable<UUID> {

    @Id
    @Column(name = "prenotazione_id")
    private UUID prenotazioneId;

    @Column(name = "edizione_id", nullable = false, updatable = false)
    private UUID edizioneId;

    /** Il "sub" del JWT di chi ha comprato, per esempio google:2002. */
    @Column(name = "acquirente", nullable = false, length = 200, updatable = false)
    private String acquirente;

    @Column(name = "confermato_il", nullable = false, updatable = false)
    private Instant confermatoIl;

    protected AcquistoConfermato() {
        // per JPA
    }

    public AcquistoConfermato(UUID prenotazioneId, UUID edizioneId, String acquirente, Instant confermatoIl) {
        this.prenotazioneId = prenotazioneId;
        this.edizioneId = edizioneId;
        this.acquirente = acquirente;
        this.confermatoIl = confermatoIl;
    }

    @Override
    public UUID getId() {
        return prenotazioneId;
    }

    /** Sempre nuova: chi salva controlla prima che non ci sia (existsById). */
    @Override
    public boolean isNew() {
        return true;
    }

    public UUID edizioneId() {
        return edizioneId;
    }

    public String acquirente() {
        return acquirente;
    }

    public Instant confermatoIl() {
        return confermatoIl;
    }
}
