package it.ginvault.pagamenti.api;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * La configurazione del modulo di pagamento per il front-end. Dal gateway:
 * GET /api/pagamenti/configurazione, con il login (come tutto Pagamenti).
 *
 *   {"provider": "stripe", "chiavePubblicabile": "pk_test_..."}
 *
 * La chiave PUBBLICABILE (pk_test_) serve al browser per mostrare lo Stripe
 * Payment Element e creare il ConfirmationToken: non permette di addebitare
 * niente, per questo può arrivare al front-end (la segreta, sk_test_, resta
 * qui). Viene da STRIPE_PUBLISHABLE_KEY e non sta in nessun file del
 * repository, come la segreta. Senza chiave: chiavePubblicabile è null e il
 * front-end dice che il pagamento con carta non è configurato. Una chiave
 * LIVE fa fallire l'avvio, come per la segreta: GinVault usa solo la
 * modalità test di Stripe.
 *
 * Edizioni non legge niente di tutto questo: riceve dal front-end solo il
 * riferimento opaco creato dal modulo.
 */
@RestController
public class ConfigurazioneController {

    private static final Logger LOG = LoggerFactory.getLogger(ConfigurazioneController.class);

    private final ConfigurazioneDelModulo configurazione;

    public ConfigurazioneController(@Value("${pagamenti.stripe.chiave-pubblicabile:}") String chiave) {
        String pubblicabile = chiave == null ? "" : chiave.strip();
        if (pubblicabile.isEmpty()) {
            LOG.warn("STRIPE_PUBLISHABLE_KEY non impostata: il front-end non può mostrare il modulo di pagamento");
            this.configurazione = new ConfigurazioneDelModulo("stripe", null);
            return;
        }
        if (pubblicabile.startsWith("pk_live_")) {
            throw new IllegalStateException("STRIPE_PUBLISHABLE_KEY è una chiave LIVE: GinVault usa solo la"
                    + " modalità test di Stripe (chiavi pk_test_...)");
        }
        if (!pubblicabile.startsWith("pk_test_")) {
            throw new IllegalStateException("STRIPE_PUBLISHABLE_KEY non è una chiave pubblicabile di test di Stripe:"
                    + " deve iniziare con pk_test_");
        }
        this.configurazione = new ConfigurazioneDelModulo("stripe", pubblicabile);
    }

    /**
     * Mai in cache (no-store): la risposta cambia quando si aggiunge o si
     * cambia la chiave e si riavvia il pod. Con una cache di 5 minuti il
     * browser ripeteva "manca la chiave" anche dopo averla configurata.
     */
    @GetMapping("/configurazione")
    public ResponseEntity<ConfigurazioneDelModulo> configurazione() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(configurazione);
    }

    /**
     * @param provider           chi fornisce il modulo nel browser: "stripe"
     * @param chiavePubblicabile pk_test_..., o null se Pagamenti non l'ha
     */
    public record ConfigurazioneDelModulo(String provider, String chiavePubblicabile) {
    }
}
