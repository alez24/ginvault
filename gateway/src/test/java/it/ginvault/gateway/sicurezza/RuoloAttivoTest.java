package it.ginvault.gateway.sicurezza;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class RuoloAttivoTest {

    @Test
    void finchéNonSceglieValeIlPrimoInOrdine() {
        assertThat(RuoloAttivo.tra(List.of("ADMIN", "SOCIO", "DISTILLATORE"), null)).isEqualTo("DISTILLATORE");
        assertThat(RuoloAttivo.tra(List.of("RESP_ACQUISTI", "SOCIO"), null)).isEqualTo("RESP_ACQUISTI");
        assertThat(RuoloAttivo.tra(List.of("ADMIN", "SOCIO"), null)).isEqualTo("SOCIO");
        assertThat(RuoloAttivo.tra(List.of("CLIENTE"), null)).isEqualTo("CLIENTE");
    }

    @Test
    void ilRuoloSceltoValeSeÈAssegnato() {
        assertThat(RuoloAttivo.tra(List.of("DISTILLATORE", "SOCIO"), "SOCIO")).isEqualTo("SOCIO");
    }

    @Test
    void unRuoloNonPiùAssegnatoTornaAQuelloDiPartenza() {
        // tolto dagli elenchi RUOLI_* tra due login, o un valore estraneo in sessione
        assertThat(RuoloAttivo.tra(List.of("DISTILLATORE", "SOCIO"), "ADMIN")).isEqualTo("DISTILLATORE");
        assertThat(RuoloAttivo.tra(List.of("SOCIO"), 42)).isEqualTo("SOCIO");
    }
}
