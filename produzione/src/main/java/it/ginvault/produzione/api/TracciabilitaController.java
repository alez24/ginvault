package it.ginvault.produzione.api;

import java.util.UUID;

import it.ginvault.produzione.applicazione.ServizioProduzione;
import it.ginvault.produzione.applicazione.Viste.TracciabilitaVista;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * La tracciabilità di un'edizione per l'area soci: formulazione, lotti della
 * botanica di stagione con origine ed esito del controllo qualità. A parte da
 * /piani perché la vede anche il SOCIO, che il piano (kg, integrazioni,
 * resa) non lo vede. 404 se l'edizione non ha (ancora) un piano.
 * Dal gateway: /api/produzione/tracciabilita/{edizioneId}
 */
@RestController
@RequestMapping("/tracciabilita")
@PreAuthorize("hasAnyRole('SOCIO', 'DISTILLATORE', 'RESP_ACQUISTI', 'ADMIN')")
public class TracciabilitaController {

    private final ServizioProduzione servizio;

    public TracciabilitaController(ServizioProduzione servizio) {
        this.servizio = servizio;
    }

    @GetMapping("/{edizioneId}")
    public TracciabilitaVista diUnEdizione(@PathVariable UUID edizioneId) {
        return servizio.tracciabilita(edizioneId);
    }
}
