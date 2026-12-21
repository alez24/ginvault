package it.ginvault.gateway.sicurezza;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.Test;
import reactor.core.publisher.Mono;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;

class OriginWebSocketFilterTest {

    private final OriginWebSocketFilter filtro =
            new OriginWebSocketFilter(List.of("http://localhost", " http://localhost:5173/ "));

    @Test
    void unWebSocketDaUnaPaginaDiGinVaultPassa() {
        assertThat(passa(upgrade("http://localhost"))).isTrue();
        assertThat(passa(upgrade("http://localhost:5173"))).isTrue();
    }

    @Test
    void schemaEHostNonDistinguonoLeMaiuscole() {
        assertThat(passa(upgrade("HTTP://LocalHost"))).isTrue();
    }

    @Test
    void unWebSocketDaUnAltroSitoERifiutatoCon403() {
        MockServerWebExchange exchange = upgrade("https://sito-malevolo.example");
        assertThat(passa(exchange)).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void unaPortaDiversaEUnAltraOrigine() {
        assertThat(passa(upgrade("http://localhost:9999"))).isFalse();
    }

    @Test
    void senzaOriginNonEUnBrowserEPassa() {
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest
                .get("/api/notifiche/avvisi").header("Upgrade", "websocket").build());
        assertThat(passa(exchange)).isTrue();
    }

    @Test
    void leRichiesteSenzaUpgradeNonSiControllano() {
        // Le chiamate REST hanno già il CSRF token: il filtro non le tocca
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest
                .get("/api/notifiche/notifiche").header("Origin", "https://sito-malevolo.example").build());
        assertThat(passa(exchange)).isTrue();
    }

    private static MockServerWebExchange upgrade(String origine) {
        return MockServerWebExchange.from(MockServerHttpRequest.get("/api/notifiche/avvisi")
                .header("Upgrade", "websocket")
                .header("Connection", "Upgrade")
                .header("Origin", origine)
                .build());
    }

    /** true se il filtro ha passato la richiesta al resto della catena. */
    private boolean passa(MockServerWebExchange exchange) {
        AtomicBoolean chiamata = new AtomicBoolean();
        GatewayFilterChain catena = e -> {
            chiamata.set(true);
            return Mono.empty();
        };
        filtro.filter(exchange, catena).block();
        return chiamata.get();
    }
}
