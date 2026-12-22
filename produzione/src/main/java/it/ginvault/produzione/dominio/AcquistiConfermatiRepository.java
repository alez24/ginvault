package it.ginvault.produzione.dominio;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AcquistiConfermatiRepository extends JpaRepository<AcquistoConfermato, UUID> {

    boolean existsByEdizioneIdAndAcquirente(UUID edizioneId, String acquirente);
}
