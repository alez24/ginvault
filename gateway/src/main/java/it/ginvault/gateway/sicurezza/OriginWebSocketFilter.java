package it.ginvault.gateway.sicurezza;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import reactor.core.publisher.Mono;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;

/**
 * Difesa dal "Cross-Site WebSocket Hijacking" sugli avvisi di Notifiche.
 *
 * Il WebSocket del browser si autentica con il cookie di sessione del gateway,
 * e i cookie partono anche se l'handshake lo apre una pagina di un ALTRO sito:
 * senza controlli, quella pagina riceverebbe gli avvisi dell'utente. Il CSRF
 * token non aiuta (un WebSocket del browser non può mettere header), e
 * SameSite=Lax non basta (un sito "fratello" sullo stesso dominio è same-site).
 *
 * L'header Origin invece il browser lo mette sempre e una pagina non può
 * cambiarlo. Quindi, per ogni richiesta di upgrade WebSocket:
 *  - Origin tra quelle ammesse (ginvault.websocket.origini-ammesse) -> passa;
 *  - Origin diversa -> 403, prima che il gateway firmi il JWT o chiami Notifiche;
 *  - Origin assente -> passa: non è un browser (curl, i test), e senza il
 *    cookie di sessione non ottiene comunque un JWT.
 *
 * Gira prima di InoltroJwtFilter (ordine -1 contro 0). Le richieste che non
 * chiedono l'upgrade non si toccano: per quelle c'è già il CSRF token.
 */
@Component
class OriginWebSocketFilter implements GlobalFilter, Ordered {

    private static final Logger LOG = LoggerFactory.getLogger(OriginWebSocketFilter.class);

    private final Set<String> ammesse;

    OriginWebSocketFilter(@Value("${ginvault.websocket.origini-ammesse}") List<String> ammesse) {
        this.ammesse = ammesse.stream()
                .map(OriginWebSocketFilter::normalizza)
                .filter(origine -> !origine.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        HttpHeaders header = exchange.getRequest().getHeaders();
        if (!"websocket".equalsIgnoreCase(header.getUpgrade())) {
            return chain.filter(exchange);
        }
        String origine = header.getOrigin();
        if (origine == null || ammesse.contains(normalizza(origine))) {
            return chain.filter(exchange);
        }
        LOG.warn("WebSocket rifiutato: Origin {} non ammessa per {}", origine, exchange.getRequest().getPath());
        exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
        return exchange.getResponse().setComplete();
    }

    /** "HTTP://LocalHost/" -> "http://localhost": schema e host non distinguono le maiuscole. */
    private static String normalizza(String origine) {
        String pulita = origine.strip().toLowerCase(Locale.ROOT);
        return pulita.endsWith("/") ? pulita.substring(0, pulita.length() - 1) : pulita;
    }

    @Override
    public int getOrder() {
        return -1;
    }
}
