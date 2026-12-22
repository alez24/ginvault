package it.ginvault.edizioni.dominio;

import java.time.Instant;
import java.time.ZoneId;

/**
 * La stagione di un'edizione: dà il nome sull'etichetta ("Edizione d'estate
 * 2026") e il colore delle pagine. La sceglie il distillatore quando crea
 * l'edizione; l'anno è quello dell'annuncio.
 *
 * Per le edizioni create prima che si scegliesse (fino a dicembre 2026) vale la
 * stagione meteorologica del giorno dell'annuncio, a Roma: è quella che il
 * front-end mostrava già, ed è quella che scrive la migrazione
 * (migrazioni/stagione-edizioni.sql).
 */
public enum Stagione {
    PRIMAVERA, ESTATE, AUTUNNO, INVERNO;

    private static final ZoneId ROMA = ZoneId.of("Europe/Rome");

    /** Stagioni meteorologiche: dicembre-febbraio inverno, marzo-maggio primavera, e così via. */
    public static Stagione di(Instant momento) {
        return switch (momento.atZone(ROMA).getMonthValue()) {
            case 12, 1, 2 -> INVERNO;
            case 3, 4, 5 -> PRIMAVERA;
            case 6, 7, 8 -> ESTATE;
            default -> AUTUNNO;
        };
    }
}
