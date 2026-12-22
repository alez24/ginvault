package it.ginvault.produzione.dominio;

import java.time.Instant;
import java.time.ZoneId;
import java.util.Set;

/**
 * La stagione di un'edizione, come la scrive Edizioni in EdizioneCreata:
 * Produzione non la sceglie, la tiene per dare il nome al piano.
 */
final class Stagioni {

    private static final Set<String> NOTE = Set.of("PRIMAVERA", "ESTATE", "AUTUNNO", "INVERNO");
    private static final ZoneId ROMA = ZoneId.of("Europe/Rome");

    private Stagioni() {
    }

    /**
     * La stagione ricevuta; senza (eventi di prima di dicembre 2026) quella
     * meteorologica del momento, a Roma, come Stagione.di in Edizioni.
     *
     * @throws PianoNonValido una stagione che non c'è (es. "MONSONE")
     */
    static String verifica(String stagione, Instant adesso) {
        if (stagione == null || stagione.isBlank()) {
            return di(adesso);
        }
        String pulita = stagione.strip().toUpperCase();
        if (!NOTE.contains(pulita)) {
            throw new PianoNonValido("Stagione sconosciuta: " + stagione);
        }
        return pulita;
    }

    static String di(Instant momento) {
        return switch (momento.atZone(ROMA).getMonthValue()) {
            case 12, 1, 2 -> "INVERNO";
            case 3, 4, 5 -> "PRIMAVERA";
            case 6, 7, 8 -> "ESTATE";
            default -> "AUTUNNO";
        };
    }
}
