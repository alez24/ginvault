-- Migrazione dello schema: la causa RINUNCIA delle prenotazioni (dicembre 2026).
--
-- Hibernate scrive per ogni colonna enum un vincolo CHECK con i valori che
-- conosce quando crea la tabella: sui database di prima c'è
--   CHECK (causa_annullamento IN ('PAGAMENTO_RIFIUTATO', 'SCADUTA'))
-- e ddl-auto: update non lo aggiorna. Senza questa migrazione annullare una
-- prenotazione prima di pagarla (causa RINUNCIA) fallirebbe con un errore del
-- database.
--
-- Spring Boot lo esegue a ogni avvio, DOPO che Hibernate ha aggiornato lo
-- schema (spring.jpa.defer-datasource-initialization). Si può ripetere: il
-- vincolo si toglie e si rimette sempre uguale, con tutti i valori di
-- CausaAnnullamento.
ALTER TABLE prenotazione DROP CONSTRAINT IF EXISTS prenotazione_causa_annullamento_check;

ALTER TABLE prenotazione ADD CONSTRAINT prenotazione_causa_annullamento_check
    CHECK (causa_annullamento IN ('PAGAMENTO_RIFIUTATO', 'SCADUTA', 'RINUNCIA'));
