-- =============================================================================
-- Dati demo, Ricette (lo lancia k8s/dati-demo.ps1 a tabelle vuote).
--
-- Le formulazioni da cui nascono le due edizioni già annunciate:
--   - "Gin alla lavanda d'autunno" -> l'edizione d'autunno della storia di Elena;
--   - "Gin alla lavanda d'estate"  -> l'edizione d'estate della storia di Giulia.
-- Una prova sola (versione 1: ginepro 25, lavanda 20, coriandolo 5 g), scelta dal
-- panel e già usata: come le lascia Ricette dopo "Scegli questa versione" e
-- "Crea l'edizione". La storia di Marco parte invece da zero e crea la sua.
-- Id fissi, come in edizioni.sql: due giri danno lo stesso risultato.
-- =============================================================================
BEGIN;

INSERT INTO formulazione (id, botanica_di_stagione, edizione_id, nome, revisione, stato, versione_scelta) VALUES
  ('cb558565-b3e6-4273-97b8-20bd720f4f33', 'lavanda', '3d3c28c9-f9d6-4ca7-9c47-3ff5e2f4e225',
   'Gin alla lavanda d''autunno', 0, 'USATA', 1),
  ('6e4339c2-db4d-4d3f-a0a3-2fa92699a483', 'lavanda', '15837c08-5132-4ee6-88f3-42658baf517e',
   'Gin alla lavanda d''estate', 0, 'USATA', 1);

WITH prove AS (
  INSERT INTO prova_di_assaggio (registrata_il, versione, formulazione_id)
  SELECT now() - interval '1 day', 1, id FROM formulazione
  WHERE id IN ('cb558565-b3e6-4273-97b8-20bd720f4f33', '6e4339c2-db4d-4d3f-a0a3-2fa92699a483')
  RETURNING id
)
INSERT INTO dose (prova_id, botanica, grammi_per_bottiglia, posizione)
SELECT p.id, d.botanica, d.grammi, d.posizione
FROM prove AS p,
     (VALUES ('ginepro', 25, 0), ('lavanda', 20, 1), ('coriandolo', 5, 2)) AS d (botanica, grammi, posizione);

COMMIT;
