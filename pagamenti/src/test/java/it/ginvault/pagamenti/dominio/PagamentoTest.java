package it.ginvault.pagamenti.dominio;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/**
 * Le regole del pagamento, senza Spring né database. Giulia prenota 2
 * bottiglie a 45,00 euro: 9000 centesimi.
 */
class PagamentoTest {

    private static final Instant ADESSO = Instant.parse("2026-11-11T10:00:00Z");
    private static final UUID PRENOTAZIONE = UUID.fromString("a0000000-0000-4000-8000-000000000001");
    private static final UUID EDIZIONE = UUID.fromString("e0000000-0000-4000-8000-000000000001");

    private static RichiestaDiPagamento richiesta(MetodoDiPagamento metodo) {
        return new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1234567", 9000, "eur", metodo,
                "GinVault: 2 bottiglie dell'edizione d'estate");
    }

    // ---------------------------------------------------------------- la richiesta

    @Test
    void laRichiestaAccettaUnaCartaDiProvaEPortaLaValutaInMinuscolo() {
        RichiestaDiPagamento richiesta = new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1234567", 9000,
                "EUR", MetodoDiPagamento.CARTA_DI_PROVA_RIFIUTATA, null);

        assertThat(richiesta.valuta()).isEqualTo("eur");
        assertThat(richiesta.metodo()).isEqualTo(MetodoDiPagamento.CARTA_DI_PROVA_RIFIUTATA);
    }

    @Test
    void laRichiestaRifiutaImportiNulliValuteEMetodiStrani() {
        assertThatThrownBy(() -> new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 0, "eur",
                MetodoDiPagamento.CARTA_DI_PROVA, null)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("importo");
        assertThatThrownBy(() -> new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 9000, "euro",
                MetodoDiPagamento.CARTA_DI_PROVA, null)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Valuta");
        assertThatThrownBy(() -> new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 9000, "eur",
                null, null)).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("metodo");
        assertThatThrownBy(() -> new RichiestaDiPagamento(null, EDIZIONE, "github:1", 9000, "eur",
                MetodoDiPagamento.CARTA_DI_PROVA, null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void unaDescrizioneTroppoLungaSiAccorcia() {
        RichiestaDiPagamento richiesta = new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 9000, "eur",
                MetodoDiPagamento.CARTA_DI_PROVA, "x".repeat(500));

        assertThat(richiesta.descrizione()).hasSize(200);
    }

    // ---------------------------------------------------------------- l'addebito

    @Test
    void unAddebitoRiuscitoRaccontaPagamentoRiuscito() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA),
                new EsitoAddebito.Riuscito("pi_giulia"), ADESSO);

        assertThat(pagamento.stato()).isEqualTo(StatoPagamento.RIUSCITO);
        assertThat(pagamento.riferimentoStripe()).isEqualTo("pi_giulia");
        assertThat(pagamento.importoCentesimi()).isEqualTo(9000);
        // Nel database il metodo di GinVault, non l'id di Stripe
        assertThat(pagamento.metodo()).isEqualTo("CARTA_DI_PROVA");
        assertThat(pagamento.eventi()).containsExactly(new PagamentoRiuscito(pagamento.id(), PRENOTAZIONE, EDIZIONE,
                "github:1234567", 9000, "eur", "pi_giulia", null, ADESSO));
    }

    @Test
    void unaCartaInseritaNelModuloRicordaLaCartaPerLaRicevutaMaNonIlToken() {
        RichiestaDiPagamento richiesta = new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1234567", 9000,
                "eur", MetodoDiPagamento.CARTA_INSERITA, "GinVault: 2 bottiglie", "ctoken_1QxGiulia");

        Pagamento pagamento = Pagamento.registra(richiesta, new EsitoAddebito.Riuscito("pi_giulia", "Visa •••• 4242"),
                ADESSO);

        assertThat(pagamento.metodo()).isEqualTo("CARTA_INSERITA");
        assertThat(pagamento.esito()).isEqualTo(new EsitoAddebito.Riuscito("pi_giulia", "Visa •••• 4242"));
        assertThat(pagamento.eventi()).containsExactly(new PagamentoRiuscito(pagamento.id(), PRENOTAZIONE, EDIZIONE,
                "github:1234567", 9000, "eur", "pi_giulia", "Visa •••• 4242", ADESSO));
        // Nei log il token non compare
        assertThat(richiesta.toString()).doesNotContain("ctoken").contains("con token");
    }

    @Test
    void ilTokenDiConfermaCeSoloConLaCartaInseritaEHaUnaFormaSicura() {
        assertThatThrownBy(() -> new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 9000, "eur",
                MetodoDiPagamento.CARTA_INSERITA, null, null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 9000, "eur",
                MetodoDiPagamento.CARTA_INSERITA, null, "ctoken_1/../v1/refunds"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new RichiestaDiPagamento(PRENOTAZIONE, EDIZIONE, "github:1", 9000, "eur",
                MetodoDiPagamento.CARTA_DI_PROVA, null, "ctoken_1QxGiulia"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void unaCartaRifiutataRaccontaPagamentoFallito() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA_RIFIUTATA),
                new EsitoAddebito.Rifiutato(MotivoRifiuto.CARTA_RIFIUTATA, "generic_decline",
                        "La banca ha rifiutato la carta.", "pi_rifiutato"), ADESSO);

        assertThat(pagamento.stato()).isEqualTo(StatoPagamento.RIFIUTATO);
        assertThat(pagamento.motivoRifiuto()).isEqualTo(MotivoRifiuto.CARTA_RIFIUTATA);
        assertThat(pagamento.riferimentoStripe()).isEqualTo("pi_rifiutato");
        assertThat(pagamento.eventi()).containsExactly(new PagamentoFallito(pagamento.id(), PRENOTAZIONE, EDIZIONE,
                "github:1234567", MotivoRifiuto.CARTA_RIFIUTATA, "generic_decline",
                "La banca ha rifiutato la carta.", ADESSO));
    }

    @Test
    void unAddebitoRiuscitoHaSempreIlSuoPaymentIntent() {
        assertThatThrownBy(() -> Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA), new EsitoAddebito.Riuscito(" "),
                ADESSO)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void lEsitoSalvatoSiRaccontaDiNuovoUgualeSenzaStripe() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA_RIFIUTATA),
                new EsitoAddebito.Rifiutato(MotivoRifiuto.CARTA_RIFIUTATA, "generic_decline", "Rifiutata.", null),
                ADESSO);
        pagamento.eventiPubblicati();

        pagamento.ripetiEsito(ADESSO.plusSeconds(60));

        assertThat(pagamento.esito()).isEqualTo(new EsitoAddebito.Rifiutato(MotivoRifiuto.CARTA_RIFIUTATA,
                "generic_decline", "Rifiutata.", null));
        assertThat(pagamento.eventi()).singleElement().isInstanceOf(PagamentoFallito.class);
    }

    // ---------------------------------------------------------------- il rimborso

    @Test
    void unAddebitoRiuscitoSiRimborsaUnaVolta() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA),
                new EsitoAddebito.Riuscito("pi_giulia"), ADESSO);
        pagamento.eventiPubblicati();

        pagamento.rimborsato("re_giulia", "pagamento arrivato dopo la scadenza", ADESSO.plusSeconds(900));

        assertThat(pagamento.stato()).isEqualTo(StatoPagamento.RIMBORSATO);
        assertThat(pagamento.rimborsoStripe()).isEqualTo("re_giulia");
        assertThat(pagamento.rimborsatoIl()).isEqualTo(ADESSO.plusSeconds(900));
        assertThat(pagamento.eventi()).containsExactly(new RimborsoEseguito(pagamento.id(), PRENOTAZIONE, EDIZIONE,
                "github:1234567", 9000, "eur", "re_giulia", "pagamento arrivato dopo la scadenza",
                ADESSO.plusSeconds(900)));
    }

    @Test
    void ilSecondoRimborsoNonCambiaNienteERaccontaIlPrimo() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA),
                new EsitoAddebito.Riuscito("pi_giulia"), ADESSO);
        pagamento.rimborsato("re_primo", "scaduta", ADESSO.plusSeconds(900));
        pagamento.eventiPubblicati();

        pagamento.rimborsato("re_secondo", "un altro motivo", ADESSO.plusSeconds(1000));

        assertThat(pagamento.rimborsoStripe()).isEqualTo("re_primo");
        assertThat(pagamento.motivoRimborso()).isEqualTo("scaduta");
        assertThat(pagamento.rimborsatoIl()).isEqualTo(ADESSO.plusSeconds(900));
        assertThat(pagamento.eventi()).singleElement()
                .isInstanceOfSatisfying(RimborsoEseguito.class,
                        evento -> assertThat(evento.riferimentoStripe()).isEqualTo("re_primo"));
    }

    @Test
    void unPagamentoRifiutatoNonSiRimborsa() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA_RIFIUTATA),
                new EsitoAddebito.Rifiutato(MotivoRifiuto.CARTA_RIFIUTATA, "generic_decline", "Rifiutata.", null),
                ADESSO);

        assertThatThrownBy(pagamento::controllaRimborsabile).isInstanceOf(RimborsoNonPossibile.class)
                .hasMessageContaining("rifiutato");
        assertThatThrownBy(() -> pagamento.rimborsato("re_x", null, ADESSO))
                .isInstanceOf(RimborsoNonPossibile.class);
        assertThat(pagamento.stato()).isEqualTo(StatoPagamento.RIFIUTATO);
    }

    @Test
    void dopoIlRimborsoLAddebitoRestaRiuscito() {
        Pagamento pagamento = Pagamento.registra(richiesta(MetodoDiPagamento.CARTA_DI_PROVA),
                new EsitoAddebito.Riuscito("pi_giulia"), ADESSO);
        pagamento.rimborsato("re_giulia", null, ADESSO);
        pagamento.eventiPubblicati();

        pagamento.ripetiEsito(ADESSO);

        assertThat(pagamento.esito()).isEqualTo(new EsitoAddebito.Riuscito("pi_giulia"));
        assertThat(pagamento.eventi()).singleElement().isInstanceOf(PagamentoRiuscito.class);
    }
}
