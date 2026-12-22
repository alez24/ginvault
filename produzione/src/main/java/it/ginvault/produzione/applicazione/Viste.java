package it.ginvault.produzione.applicazione;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import it.ginvault.produzione.dominio.ConsegnaNelPiano;
import it.ginvault.produzione.dominio.EsitoIntegrazione;
import it.ginvault.produzione.dominio.IntegrazioneNelPiano;
import it.ginvault.produzione.dominio.LottoProposto;
import it.ginvault.produzione.dominio.Origini;
import it.ginvault.produzione.dominio.PianoDiProduzione;

/**
 * Quello che l'API restituisce (JSON). Si costruisce dagli aggregati, che non
 * escono mai dal servizio.
 */
public final class Viste {

    private static final ZoneId ROMA = ZoneId.of("Europe/Rome");

    private Viste() {
    }

    /**
     * Un piano di produzione. Per l'edizione d'estate, dopo la consegna di Elena:
     * kgPrevisti 12, kgDisponibili 10.8, kgMancanti 1.2, tiraturaPrevista 600,
     * bottiglieProducibili 540.
     */
    public record PianoVista(UUID id, UUID edizioneId, FormulazioneVista formulazione, String botanica, String stagione,
                             BigDecimal grammiPerBottiglia, String origineRichiesta, BigDecimal kgPrevisti,
                             BigDecimal kgDisponibili, BigDecimal kgMancanti, int tiraturaPrevista,
                             int bottiglieProducibili, List<ConsegnaVista> consegne,
                             List<IntegrazioneVista> integrazioni, Instant creatoIl, Instant aggiornatoIl) {

        static PianoVista di(PianoDiProduzione piano) {
            return new PianoVista(piano.id(), piano.edizioneId(),
                    new FormulazioneVista(piano.formulazioneId(), piano.formulazioneVersione()), piano.botanica(),
                    piano.stagione(), piano.grammiPerBottiglia(), piano.origineRichiesta(), piano.kgPrevisti(), piano.kgDisponibili(),
                    piano.kgMancanti(), piano.tiraturaPrevista(), piano.bottiglieProducibili(),
                    piano.consegne().stream().map(ConsegnaVista::di).toList(),
                    piano.integrazioni().stream().map(IntegrazioneVista::di).toList(), piano.creatoIl(),
                    piano.aggiornatoIl());
        }
    }

    public record FormulazioneVista(UUID id, int versione) {
    }

    /** Una consegna applicata al piano, con i kg utilizzabili e il motivo. */
    public record ConsegnaVista(UUID ordineId, UUID lottoId, String origine, BigDecimal kgOrdinati,
                                BigDecimal kgArrivati, BigDecimal kgUtilizzabili, String esitoQualita, String motivo,
                                LocalDate consegnataIl) {

        static ConsegnaVista di(ConsegnaNelPiano consegna) {
            return new ConsegnaVista(consegna.ordineId(), consegna.lottoId(), consegna.origine(),
                    consegna.kgOrdinati(), consegna.kgArrivati(), consegna.kgUtilizzabili(), consegna.esitoQualita(),
                    consegna.motivo(), consegna.consegnataIl());
        }
    }

    /**
     * GET /tracciabilita/{edizioneId}, per l'area soci: da dove viene la
     * botanica di stagione delle bottiglie. Ogni lotto arrivato per l'edizione,
     * con origine ed esito del controllo qualità; nella bottiglia è finito solo
     * quello con usato = true (kg utilizzabili, o integrato dal magazzino).
     * Niente fornitori né ordini: sono dati degli acquisti, non dei soci.
     */
    public record TracciabilitaVista(UUID edizioneId, FormulazioneVista formulazione, String botanica,
                                     String stagione, String origineRichiesta, List<LottoTracciato> lotti) {

        static TracciabilitaVista di(PianoDiProduzione piano) {
            List<LottoTracciato> lotti = new ArrayList<>();
            for (ConsegnaNelPiano consegna : piano.consegne()) {
                lotti.add(new LottoTracciato(consegna.lottoId(), consegna.origine(), consegna.kgArrivati(),
                        consegna.esitoQualita(), consegna.kgUtilizzabili().signum() > 0, "CONSEGNA",
                        consegna.consegnataIl()));
            }
            for (IntegrazioneNelPiano integrazione : piano.integrazioni()) {
                // dal magazzino si riserva solo un lotto conforme (Giacenze.Disponibilita)
                lotti.add(new LottoTracciato(integrazione.lottoId(), integrazione.origine(), integrazione.kg(),
                        "CONFORME", true, "INTEGRAZIONE",
                        integrazione.integrataIl().atZone(ROMA).toLocalDate()));
            }
            return new TracciabilitaVista(piano.edizioneId(),
                    new FormulazioneVista(piano.formulazioneId(), piano.formulazioneVersione()), piano.botanica(),
                    piano.stagione(), piano.origineRichiesta(), List.copyOf(lotti));
        }
    }

    /**
     * Un lotto della botanica: kg arrivati (o integrati), esito del controllo
     * qualità (null per una consegna registrata prima di dicembre 2026 con
     * un'altra origine), se è finito nelle bottiglie, da dove (CONSEGNA o
     * INTEGRAZIONE) e quando.
     */
    public record LottoTracciato(UUID lottoId, String origine, BigDecimal kg, String esitoQualita, boolean usato,
                                 String provenienza, LocalDate il) {
    }

    /** Un lotto del magazzino integrato nel piano, con i kg riservati. */
    public record IntegrazioneVista(UUID lottoId, String origine, BigDecimal kg, String motivo, Instant integrataIl) {

        static IntegrazioneVista di(IntegrazioneNelPiano integrazione) {
            return new IntegrazioneVista(integrazione.lottoId(), integrazione.origine(), integrazione.kg(),
                    integrazione.motivo(), integrazione.integrataIl());
        }
    }

    /** Il risultato di POST /piani/{id}/integrazioni: cosa è successo e il piano aggiornato. */
    public record EsitoIntegrazioneVista(EsitoIntegrazione esito, PianoVista piano) {
    }

    /**
     * GET /piani/{id}/lotti: i lotti utilizzabili della botanica del piano in
     * magazzino. stessaOrigine dice in anticipo quali il piano può accettare.
     * Mancano i lotti arrivati con le consegne del piano: sono già contati, e
     * il piano li rifiuterebbe (LOTTO_DELLA_CONSEGNA).
     */
    public record LottiDelPianoVista(UUID pianoId, String botanica, String origineRichiesta, BigDecimal kgMancanti,
                                     List<LottoDelPianoVista> lotti) {

        static LottiDelPianoVista di(PianoVista piano, List<LottoProposto> lotti) {
            Set<UUID> consegnati = piano.consegne().stream().map(ConsegnaVista::lottoId).collect(Collectors.toSet());
            return new LottiDelPianoVista(piano.id(), piano.botanica(), piano.origineRichiesta(), piano.kgMancanti(),
                    lotti.stream()
                            .filter(lotto -> !consegnati.contains(lotto.lottoId()))
                            .map(lotto -> LottoDelPianoVista.di(lotto, piano.origineRichiesta()))
                            .toList());
        }
    }

    public record LottoDelPianoVista(UUID lottoId, String origine, BigDecimal kg, BigDecimal kgDisponibili,
                                     LocalDate scadenza, String fornitore, boolean stessaOrigine) {

        static LottoDelPianoVista di(LottoProposto lotto, String origineRichiesta) {
            return new LottoDelPianoVista(lotto.lottoId(), lotto.origine(), lotto.kg(), lotto.kgDisponibili(),
                    lotto.scadenza(), lotto.fornitore(), Origini.stessa(lotto.origine(), origineRichiesta));
        }
    }
}
