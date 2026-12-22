-- Migrazione dei dati del piano di produzione (dicembre 2026).
--
-- Hibernate (ddl-auto: update) aggiunge le colonne nuove, ma vuote: qui le
-- righe che c'erano già ricevono un valore. Spring Boot lo esegue a ogni avvio,
-- DOPO che Hibernate ha aggiornato lo schema (defer-datasource-initialization);
-- si può ripetere: dopo la prima volta non trova più righe da riempire.

-- 1. La stagione del piano: fino a dicembre 2026 EdizioneCreata non la portava.
--    Vale la stagione meteorologica del giorno in cui è nato il piano, a Roma
--    (la stessa regola di Edizioni; il piano nasce pochi secondi dopo l'edizione).
UPDATE piano_di_produzione
SET stagione = CASE
        WHEN EXTRACT(MONTH FROM creato_il AT TIME ZONE 'Europe/Rome') IN (12, 1, 2) THEN 'INVERNO'
        WHEN EXTRACT(MONTH FROM creato_il AT TIME ZONE 'Europe/Rome') IN (3, 4, 5) THEN 'PRIMAVERA'
        WHEN EXTRACT(MONTH FROM creato_il AT TIME ZONE 'Europe/Rome') IN (6, 7, 8) THEN 'ESTATE'
        ELSE 'AUTUNNO'
    END
WHERE stagione IS NULL;

ALTER TABLE piano_di_produzione ALTER COLUMN stagione SET NOT NULL;

-- 2. L'esito del controllo qualità di ogni consegna: prima si leggeva solo nel
--    motivo. "lotto non conforme..." -> NON_CONFORME; "consegna completa/ridotta"
--    è passata dal controllo -> CONFORME; "origine diversa" non dice l'esito e
--    resta NULL (la pagina mostra "non registrato").
UPDATE piano_consegna
SET esito_qualita = CASE
        WHEN motivo LIKE 'lotto non conforme%' THEN 'NON_CONFORME'
        ELSE 'CONFORME'
    END
WHERE esito_qualita IS NULL
  AND (motivo LIKE 'lotto non conforme%' OR motivo LIKE 'consegna %');
