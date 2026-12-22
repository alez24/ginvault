package it.ginvault.produzione.applicazione;

import java.time.Instant;
import java.util.UUID;

import it.ginvault.produzione.dominio.AcquistiConfermatiRepository;
import it.ginvault.produzione.dominio.AcquistoConfermato;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Chi ha comprato una bottiglia di quale edizione, per la tracciabilità vista
 * da un CLIENTE. Lo alimenta PrenotazioneConfermata, da edizioni.eventi
 * (ElaborazioneEventi): come per il piano, la transazione è quella del
 * consumer, e la riga nasce nello stesso commit dell'eventId elaborato.
 */
@Service
public class ServizioAcquisti {

    private final AcquistiConfermatiRepository acquisti;

    public ServizioAcquisti(AcquistiConfermatiRepository acquisti) {
        this.acquisti = acquisti;
    }

    /** @return false se la prenotazione era già registrata */
    @Transactional
    public boolean registra(UUID prenotazioneId, UUID edizioneId, String acquirente, Instant confermataIl) {
        if (acquisti.existsById(prenotazioneId)) {
            return false;
        }
        acquisti.save(new AcquistoConfermato(prenotazioneId, edizioneId, acquirente, confermataIl));
        return true;
    }

    /** @throws TracciabilitaRiservata se la persona non ha una prenotazione confermata dell'edizione (-> 403) */
    @Transactional(readOnly = true)
    public void verificaAcquisto(UUID edizioneId, String acquirente) {
        if (!acquisti.existsByEdizioneIdAndAcquirente(edizioneId, acquirente)) {
            throw new TracciabilitaRiservata();
        }
    }
}
