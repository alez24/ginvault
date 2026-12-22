-- =============================================================================
-- Dati demo, Edizioni (lo lancia k8s/dati-demo.ps1 a tabelle vuote, a servizi
-- fermi).
--
-- Due edizioni appena annunciate da Marco, come le crea Edizione.nuova:
-- 12 kg di lavanda dell'Alta Val Varaita a 20 g = 600 bottiglie, quote
-- 300 / 150 / 150, prelazione dei soci per 7 giorni da adesso.
--   - d2...01, stagione AUTUNNO: la storia di Elena parte da qui (ordina 12 kg);
--   - d2...02, stagione ESTATE: la storia di Giulia (lo script ci aggiunge
--     l'antefatto delle 111 bottiglie, docs/demo-storia-giulia-antefatto.sql).
--
-- Ognuna ha la sua riga EdizioneCreata nell'outbox, da pubblicare: quando
-- Edizioni riparte la pubblica su edizioni.eventi, e Produzione ne fa il piano
-- e Notifiche impara il nome, come se Marco l'avesse appena creata.
-- Id fissi (anche quello dell'evento): due giri danno lo stesso risultato.
-- =============================================================================
BEGIN;

CREATE TEMP TABLE demo (edizione uuid, formulazione uuid, evento uuid, stagione text) ON COMMIT DROP;
INSERT INTO demo VALUES
  ('d2000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
   'd3000000-0000-4000-8000-000000000001', 'AUTUNNO'),
  ('d2000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000002',
   'd3000000-0000-4000-8000-000000000002', 'ESTATE');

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
