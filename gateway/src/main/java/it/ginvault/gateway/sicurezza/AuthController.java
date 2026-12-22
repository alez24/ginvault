package it.ginvault.gateway.sicurezza;

import java.util.Locale;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * GET /auth/me: chi sono, che ruoli ho e con quale sto agendo (letto dalla
 * sessione del gateway). Serve al front-end per sapere se l'utente è loggato e
 * cosa mostrargli. Il JWT invece non viene mai restituito al browser (pattern BFF).
 *
 * POST /auth/ruolo-attivo {"ruolo": "SOCIO"}: "Agisci come…" (vedi RuoloAttivo).
 * È una POST sotto /auth/**: senza l'header X-XSRF-TOKEN risponde 403 (CSRF).
 */
@RestController
class AuthController {

    /** Corpo di POST /auth/ruolo-attivo. */
    record SceltaDelRuolo(String ruolo) {
    }

    @GetMapping("/auth/me")
    Mono<UtenteGinVault> me(OAuth2AuthenticationToken autenticazione, ServerWebExchange scambio) {
        return UtenteGinVault.dallaSessione(scambio, autenticazione);
    }

    @PostMapping("/auth/ruolo-attivo")
    Mono<ResponseEntity<Object>> scegliRuolo(OAuth2AuthenticationToken autenticazione,
                                             @RequestBody SceltaDelRuolo scelta, ServerWebExchange scambio) {
        UtenteGinVault utente = UtenteGinVault.da(autenticazione);
        String ruolo = scelta.ruolo() == null ? "" : scelta.ruolo().strip().toUpperCase(Locale.ROOT);
        if (!utente.ruoli().contains(ruolo)) {
            ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN,
                    "Il ruolo " + (ruolo.isEmpty() ? "indicato" : ruolo) + " non è tra i tuoi ("
                            + String.join(", ", utente.ruoli()) + "): lo assegna un amministratore.");
            problema.setTitle("Ruolo non assegnato");
            return Mono.just(ResponseEntity.status(HttpStatus.FORBIDDEN).body(problema));
        }
        return scambio.getSession().map(sessione -> {
            sessione.getAttributes().put(RuoloAttivo.ATTRIBUTO, ruolo);
            return ResponseEntity.ok(utente.conRuoloAttivo(ruolo));
        });
    }
}
