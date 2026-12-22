package it.ginvault.produzione.api;

import java.util.Set;
import java.util.UUID;

import it.ginvault.produzione.applicazione.ServizioAcquisti;
import it.ginvault.produzione.applicazione.ServizioProduzione;
import it.ginvault.produzione.applicazione.Viste.TracciabilitaVista;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * La tracciabilità di un'edizione per l'area soci: formulazione, lotti della
 * botanica di stagione con origine ed esito del controllo qualità. A parte da
 * /piani perché la vede anche il SOCIO, che il piano (kg, integrazioni,
 * resa) non lo vede. 404 se l'edizione non ha (ancora) un piano.
 *
 * Un CLIENTE la vede solo per le edizioni di cui ha una prenotazione
 * confermata (ServizioAcquisti, dagli eventi PrenotazioneConfermata);
 * altrimenti 403 "Tracciabilità riservata".
 * Dal gateway: /api/produzione/tracciabilita/{edizioneId}
 */
@RestController
@RequestMapping("/tracciabilita")
@PreAuthorize("hasAnyRole('SOCIO', 'DISTILLATORE', 'RESP_ACQUISTI', 'ADMIN', 'CLIENTE')")
public class TracciabilitaController {

    /** Chi ha uno di questi ruoli la vede per ogni edizione. */
    private static final Set<String> SEMPRE = Set.of("ROLE_SOCIO", "ROLE_DISTILLATORE", "ROLE_RESP_ACQUISTI",
            "ROLE_ADMIN");

    private final ServizioProduzione servizio;
    private final ServizioAcquisti acquisti;

    public TracciabilitaController(ServizioProduzione servizio, ServizioAcquisti acquisti) {
        this.servizio = servizio;
        this.acquisti = acquisti;
    }

    @GetMapping("/{edizioneId}")
    public TracciabilitaVista diUnEdizione(@PathVariable UUID edizioneId, Authentication utente) {
        boolean sempre = utente.getAuthorities().stream().map(GrantedAuthority::getAuthority).anyMatch(SEMPRE::contains);
        if (!sempre) {
            // il "sub" del JWT, per esempio google:2002: lo stesso acquirente dell'evento
            acquisti.verificaAcquisto(edizioneId, utente.getName());
        }
        return servizio.tracciabilita(edizioneId);
    }
}
