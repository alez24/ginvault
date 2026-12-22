-- =============================================================================
-- Dati demo, Edizioni (lo lancia k8s/dati-demo.ps1 a tabelle vuote, a servizi
-- fermi).
--
-- Due edizioni appena annunciate da Marco, come le crea Edizione.nuova:
-- 12 kg di lavanda dell'Alta Val Varaita a 20 g = 600 bottiglie, quote
-- 300 / 150 / 150, prelazione dei soci per 7 giorni da adesso.
--   - la prima, stagione AUTUNNO: la storia di Elena parte da qui (ordina 12 kg);
--   - la seconda, stagione ESTATE: la storia di Giulia (lo script ci aggiunge
--     l'antefatto delle 111 bottiglie, docs/demo-storia-giulia-antefatto.sql).
--
-- Ognuna ha la sua riga EdizioneCreata nell'outbox, da pubblicare: quando
-- Edizioni riparte la pubblica su edizioni.eventi, e Produzione ne fa il piano
-- e Notifiche impara il nome, come se Marco l'avesse appena creata.
-- Id fissi (anche quello dell'evento), casuali come quelli che genera il servizio:
-- due giri danno lo stesso risultato.
-- =============================================================================
BEGIN;

CREATE TEMP TABLE demo (edizione uuid, formulazione uuid, evento uuid, stagione text) ON COMMIT DROP;
INSERT INTO demo VALUES
  ('3d3c28c9-f9d6-4ca7-9c47-3ff5e2f4e225', 'cb558565-b3e6-4273-97b8-20bd720f4f33',
   'b6fce1e2-a2ba-44f9-b6a6-7f7c2333d0ef', 'AUTUNNO'),
  ('15837c08-5132-4ee6-88f3-42658baf517e', '6e4339c2-db4d-4d3f-a0a3-2fa92699a483',
   '2cde9f41-3d32-4222-889a-c9d3e1516e63', 'ESTATE');

INSERT INTO edizione (id, botanica_di_stagione, botanica_disponibile_kg, creata_il, formulazione_id,
                      formulazione_versione, grammi_per_bottiglia, revisione, tiratura, origine_botanica,
                      botanica_annunciata_kg, bottiglie_numerate, prelazione_fino_al, tiratura_annunciata, stagione)
SELECT edizione, 'lavanda', 12.000, now(), formulazione, 1, 20.00, 0, 600, 'Alta Val Varaita (Alpi Cozie)',
       12.000, 0, now() + interval '7 days', 600, stagione
FROM demo;

INSERT INTO quota (edizione_id, canale, bottiglie, prenotate)
SELECT d.edizione, q.canale, q.bottiglie, 0
FROM demo AS d, (VALUES ('SOCI', 300), ('BAR', 150), ('ONLINE', 150)) AS q (canale, bottiglie);

INSERT INTO quota_annunciata (edizione_id, canale, bottiglie)
SELECT d.edizione, q.canale, q.bottiglie
FROM demo AS d, (VALUES ('SOCI', 300), ('BAR', 150), ('ONLINE', 150)) AS q (canale, bottiglie);

-- La busta come la scrive ScritturaOutbox: {eventId, tipo, versione, occorsoIl, payload}
INSERT INTO outbox (chiave, creato_il, event_id, messaggio, pubblicato_il, tentativi, tipo, topic)
SELECT d.edizione::text, now(), d.evento,
       json_build_object(
         'eventId', d.evento, 'tipo', 'EdizioneCreata', 'versione', 1,
         'occorsoIl', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
         'payload', json_build_object(
           'edizioneId', d.edizione,
           'formulazione', json_build_object('id', d.formulazione, 'versione', 1),
           'botanicaDiStagione', 'lavanda', 'grammiPerBottiglia', 20.00,
           'origineBotanica', 'Alta Val Varaita (Alpi Cozie)', 'kgPrevisti', 12.000, 'tiratura', 600,
           'quote', json_build_object('SOCI', 300, 'BAR', 150, 'ONLINE', 150),
           'stagione', d.stagione))::text,
       NULL, 0, 'EdizioneCreata', 'edizioni.eventi'
FROM demo AS d
ORDER BY d.edizione;

COMMIT;
