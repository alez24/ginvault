-- Migrazione dei dati: la stagione delle edizioni (dicembre 2026).
--
-- Fino a dicembre 2026 la stagione non si sceglieva: il front-end la ricavava
-- dal giorno dell'annuncio. Hibernate (ddl-auto: update) aggiunge la colonna
-- "stagione", ma vuota: qui le edizioni che c'erano già ricevono la stagione
-- meteorologica dell'annuncio, a Roma (la stessa di Stagione.di), e poi la
-- colonna diventa obbligatoria.
--
-- Spring Boot lo esegue a ogni avvio, DOPO che Hibernate ha aggiornato lo
-- schema (spring.jpa.defer-datasource-initialization). Si può ripetere: dopo la
-- prima volta non trova più righe senza stagione, e SET NOT NULL su una colonna
-- già NOT NULL non cambia niente.
UPDATE edizione
SET stagione = CASE
        WHEN EXTRACT(MONTH FROM creata_il AT TIME ZONE 'Europe/Rome') IN (12, 1, 2) THEN 'INVERNO'
        WHEN EXTRACT(MONTH FROM creata_il AT TIME ZONE 'Europe/Rome') IN (3, 4, 5) THEN 'PRIMAVERA'
        WHEN EXTRACT(MONTH FROM creata_il AT TIME ZONE 'Europe/Rome') IN (6, 7, 8) THEN 'ESTATE'
        ELSE 'AUTUNNO'
    END
WHERE stagione IS NULL;

ALTER TABLE edizione ALTER COLUMN stagione SET NOT NULL;
