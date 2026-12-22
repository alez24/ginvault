package it.ginvault.pagamenti.sicurezza;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import it.ginvault.pagamenti.api.ConfigurazioneController;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * GET /configurazione: la chiave PUBBLICABILE per il modulo di pagamento nel
 * browser, solo con il login. Una chiave live o una segreta al suo posto
 * fanno fallire l'avvio.
 */
@WebMvcTest(value = ConfigurazioneController.class,
        // Con il nome della variabile d'ambiente: prova anche il collegamento in application.yml
        properties = "STRIPE_PUBLISHABLE_KEY=pk_test_finta_per_i_test")
@Import(SecurityConfig.class)
class ConfigurazioneControllerTest {

    private static final GatewayDiProva GATEWAY = new GatewayDiProva();

    @DynamicPropertySource
    static void puntaAllaJwksDiProva(DynamicPropertyRegistry registro) {
        registro.add("JWKS_URI", GATEWAY::jwksUri);
    }

    @AfterAll
    static void ferma() {
        GATEWAY.ferma();
    }

    @Autowired
    private MockMvc mvc;

    @Test
    void chiHaFattoIlLoginRiceveLaChiavePubblicabile() throws Exception {
        for (String ruolo : new String[] {"SOCIO", "CLIENTE"}) {
            mvc.perform(get("/configurazione").header(HttpHeaders.AUTHORIZATION, "Bearer " + GATEWAY.token(ruolo)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.provider").value("stripe"))
                    .andExpect(jsonPath("$.chiavePubblicabile").value("pk_test_finta_per_i_test"))
                    .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
        }
    }

    @Test
    void senzaLoginRisponde401() throws Exception {
        mvc.perform(get("/configurazione")).andExpect(status().isUnauthorized());
    }

    @Test
    void senzaChiaveIlModuloNonCeMaPagamentiParte() {
        assertThat(new ConfigurazioneController("").configurazione().getBody())
                .isEqualTo(new ConfigurazioneController.ConfigurazioneDelModulo("stripe", null));
        assertThat(new ConfigurazioneController("  pk_test_abc  ").configurazione().getBody().chiavePubblicabile())
                .isEqualTo("pk_test_abc");
    }

    /**
     * Chi apre la pagina prima che la chiave sia configurata non deve tenersi
     * la risposta senza chiave: dopo il riavvio di Pagamenti la richiede.
     */
    @Test
    void laRispostaSenzaChiaveNonRestaNellaCacheDelBrowser() {
        assertThat(new ConfigurazioneController("").configurazione().getHeaders().getCacheControl())
                .isEqualTo("no-store");
    }

    @Test
    void unaChiaveLiveOSegretaFaFallireLAvvioSenzaScriverla() {
        assertThatThrownBy(() -> new ConfigurazioneController("pk_live_" + "x".repeat(20)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("LIVE")
                .hasMessageNotContaining("xxxx");
        assertThatThrownBy(() -> new ConfigurazioneController("sk_test_" + "x".repeat(20)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("pk_test_")
                .hasMessageNotContaining("xxxx");
    }
}
