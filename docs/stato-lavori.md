# GinVault: stato dei lavori

Aggiornato al 22 dicembre 2026. Tutto quello che è stato fatto finora, in ordine,
e il punto esatto in cui siamo arrivati.

## In breve: dove siamo

- **C'è solo `main`, con dentro tutto.** Il 22 dicembre `bobby023`, un compagno
  del gruppo, ha unito la PR #15 (`pagamento-stripe` in `miglioramenti-demo`,
  merge `0a6f5b6`) e subito dopo la PR #14 (`miglioramenti-demo` in `main`,
  merge `be2c9cb`). I branch delle PR dalla #1 alla #15 erano già dentro
  `main` e sono stati cancellati.
- **Il pagamento dal browser è provato** (22 dicembre sera, dall'utente, con il
  login e lo Stripe vero in modalità test): la `4242` è CONFERMATA, la `0002`
  ANNULLATA per pagamento rifiutato. Vedi
  [Pagamento con Stripe e interfaccia](#pagamento-con-stripe-e-interfaccia).
  Le PR #14 e #15 erano state unite prima di questa prova; il gruppo tiene
  tutto in `main`.
- Dopo la sistemazione delle PR #11-#13 si è lavorato direttamente su `main`, un
  commit per punto; per le PR #14 e #15 si è tornati ai branch.
- **PR #11, #12 e #13** (Giovanni, 21 e 22 dicembre): il codice allineato a
  quello raccontato nella Project Review 2 e il repository pulito per l'esame
  (vedi [Allineamento alla Project Review 2](#allineamento-alla-project-review-2)).
  Sono scelte che restano.
  - **PR #11** (merge `86033da`, 21 dicembre): Stripe solo dentro Pagamenti
    (messaggi di pagamento alla versione 2, la versione 1 si legge ancora),
    controllo dell'`Origin` sul WebSocket nel gateway, password dei database
    dal `.env`, diagrammi UML e slide delle Project Review.
  - **PR #12** (merge `8905dbf`, 22 dicembre), l'unione finale su `main`:
    creazione delle edizioni ripetibile senza danni, nessuna password di
    default negli `application.yml`, la presentazione finale in
    `presentazione/`, README riordinati (il vecchio README è
    [`guida-tecnica.md`](guida-tecnica.md)).
  - Poi sei commit direttamente su `main`, sulla presentazione e sul README
    (da `f562920` a `d638fe9`).
  - **PR #13** (merge `2cbf91d`, 22 dicembre): la slide finale senza il link
    al repository.
- **Sistemazione dopo le PR #11-#13** (22 dicembre, vedi
  [la sezione](#sistemazione-dopo-le-pr-11-13)): le sei righe delle password
  per chi ha già i volumi di Compose (`16df370`), i comandi di verifica e le
  scelte per l'orale tornati in `k8s/README.md` (`ab65336`), i tag delle
  immagini nuove nei manifest (`2975628`), `DB_PASSWORD` per IntelliJ nella
  guida tecnica (`1b835cb`) e questo file.
- **Miglioramenti per la demo** (22 dicembre, branch `miglioramenti-demo`,
  PR #14, vedi [la sezione](#miglioramenti-per-la-demo)): il ruolo attivo
  «Agisci come…» (`68a256b`); stagione dell'edizione, tracciabilità dei lotti
  nell'area soci, conferma della maggiore età e tetto di 600 bottiglie
  producibili (`fd4b634`); lo script dei dati demo (`e80186f`); l'impaginazione
  di home, area soci, edizione e piano (`fd21adf`); tag, deploy e questo file
  (`db57562`). Poi le ultime correzioni chieste dall'utente: la conferma della
  maggiore età per ogni acquisto, anche in prelazione (`8e2ab93`); il cliente
  in «Agisci come…» per tutti, con la tracciabilità di quello che ha comprato
  (`13d2634`); id casuali fissi nei dati demo (`bbceda0`); tag, deploy e
  questo file (l'ultimo commit). Il branch porta anche due commit fatti su `main` e mai
  pushati: l'errore di Maven su `giacenze-api:0.2.0` nei problemi frequenti
  (`2db8810`) e il test del 403 sull'`Origin` del WebSocket con un utente
  loggato (`842a150`).
- **Pagamento con Stripe e interfaccia** (22 dicembre, branch
  `pagamento-stripe`, PR #15; vedi [la sezione](#pagamento-con-stripe-e-interfaccia)): il modulo
  della carta di Stripe al posto del menu (`4a00999`), la prenotazione in tre
  passi con ricevuta e annullamento (`c3abb88`), campanella, home per ruolo,
  tracciabilità illustrata e stagioni (`6f4784c`), poi tag, deploy e documenti.
- **Da fare a mano, una volta, da chi ha già avviato Compose:** le sei righe
  `<SERVIZIO>_DB_PASSWORD` nel proprio `.env` (README, «Avvio rapido»). Senza,
  `docker compose up` si ferma subito.
- **Il cluster gira con il codice di `main` (deploy provato il 22 dicembre).**
  A `be2c9cb` i file compilati nei pod erano uguali a quelli compilati da
  `main`, per tutti gli otto servizi. Prima le immagini delle PR #11-#13, applicate come in
  [«Aggiornare un cluster che gira già»](../k8s/README.md#aggiornare-un-cluster-che-gira-già)
  (Edizioni, Pagamenti e Notifiche insieme). Poi quelle del branch, l'ultima
  volta il 22 dicembre sera con `pagamento-stripe`: `edizioni:0.11`,
  `pagamenti:0.4`, `frontend:0.10`; restano `produzione:0.7`, `gateway:0.6`,
  `ricette:0.3`, `magazzino:0.4`, `notifiche:0.2`. 19 pod Running, dead letter topic vuoti.
- **Sul cluster ci sono i dati demo** di `k8s/dati-demo.ps1`, rilanciato
  il 22 dicembre alle 16:30 con gli id nuovi: le tre storie pronte a partire,
  la prelazione di Giulia aperta fino al 29 dicembre 2026 alle 16:30. Le
  prenotazioni di prova di prima sono nei backup (`pg_dump`) in
  `%USERPROFILE%\ginvault-backup` (quello è `20261222-163015`).
  In più, dalla prova del pagamento: 2 bottiglie confermate (la 1 e la 2)
  sull'edizione d'autunno e un'edizione nuova con pompelmo (`c60b0121`), senza
  prenotazioni attive. L'edizione d'estate di Giulia è intatta (111 bottiglie).
  Da rimettere a posto prima dell'esame.
- Sul cluster: 19 pod (2 repliche per ricette, produzione, notifiche e
  frontend), con Istio 1.31.4 (istiod, i sidecar nei microservizi e nel
  front-end, mTLS STRICT tra i sidecar, circuit breaker su edizioni → ricette).
  Ogni microservizio ha la sua ServiceAccount, e le AuthorizationPolicy
  permettono solo le chiamate previste. Dopo un riavvio del PC servono di
  nuovo Docker Desktop e `minikube start`.
- **Le storie e i plus, tutti in `main`:**
  - storia di Elena: i 7 passi, da `86fe672` a `cbb04e5`, nella PR #4 (merge
    `3d00b6f`, 10 novembre); la PR #5 (`7af367a`) ha aggiornato questo file;
  - storia di Giulia: i 7 commit, da `8443fb6` a `a82d44b`, nella PR #6
    (merge `1d63dad`, 12 novembre);
  - Istio e circuit breaker: `7f359c1` e `ced8654` nella PR #7 (merge
    `3b592e5`, 3 dicembre);
  - identità e AuthorizationPolicy: `739c914` nella PR #8 (merge `18e7fc0`,
    3 dicembre); la PR #9 (`4096060`, merge `35db3d1`) ha aggiornato questo
    file;
  - consumer Kafka scalato: `4e3fc46` nella PR #10 (merge `1829968`, 14
    dicembre).
- **Fatto dall'utente il 13 novembre:** il login e le demo dal browser, sul
  cluster, funzionano. Il 3 dicembre le ha rifatte con le AuthorizationPolicy
  attive: funzionano. La chiave Stripe è nel Secret `pagamenti-stripe`
  (controllato il 12 novembre, senza leggerne il valore).

## Cronologia dei commit

| Commit | Data | Cosa |
|---|---|---|
| `a623f5b` | 4 nov | **Fondamenta**: 5 microservizi Spring Boot 3.5 (edizioni, ricette, produzione, magazzino, pagamenti) con `/health` e un PostgreSQL ciascuno; gateway Spring Cloud Gateway con route `/api/<servizio>/**`; notifiche in NestJS; Docker Compose con reti private e Kafka 4.3 KRaft |
| `f8f725f` | 4 nov | **Sicurezza**: login OAuth2 Google/GitHub sul gateway (pattern BFF, sessione con cookie), ruoli dal `.env`; il gateway firma un JWT RS256 di 5 minuti e pubblica la JWKS; i servizi sono resource server (`@PreAuthorize`); test di sicurezza |
| `0954acb` (PR #1) | 6 nov | **Kubernetes minimo**: namespace, gateway, edizioni ed edizioni-db su Minikube con Ingress, probe, `crea-secret.ps1` (Secret dal `.env` senza valori nel repository), `k8s/README.md` |
| `5706f72` (PR #2) | 6 nov | **Storia di Marco**: Ricette (formulazioni con prove di assaggio, scelta del panel); Edizioni validate chiamando Ricette via REST (timeout 2 s, ACL `CatalogoRicette`); tiratura al massimo 600 e quote per canale; ricalcolo che toglie da ONLINE, poi BAR, mai SOCI né sotto le prenotate; CSRF sul gateway; NetworkPolicy per ogni DB; Testcontainers e WireMock |
| `3cb57a8` (PR #3) | 7 nov | **Frontend React**: login, back-office del distillatore, tema "gin di montagna" con animazioni |
| `524e350` (PR #3) | 7 nov | **Storia di Giulia (solo frontend)**: area soci con dati finti (prenotazioni, tiratura da 600 a 540) |
| `c9806ed` (PR #3) | 7 nov | Frontend in un container nginx, in Compose su `http://localhost` |
| `dfa6bb9` (PR #3) | 7 nov | Frontend su Kubernetes: 2 repliche, Ingress per path, NetworkPolicy per front-end e gateway |
| `86fe672` (PR #4) | 7 nov | **Elena, passo 1: Kafka** (vedi sotto) |
| `830a03f` (PR #4) | 8 nov | **Elena, passo 2: Magazzino** (vedi sotto) |
| `0298ebb` (PR #4) | 10 nov | **Elena, passo 3: Produzione** (vedi sotto) |
| `497fd93` (PR #4) | 10 nov | **Elena, passo 4: gRPC Produzione ↔ Magazzino** (vedi sotto) |
| `080310f` (PR #4) | 10 nov | **Elena, `AnnullaRiserva` e passo 5: Edizioni consuma `ResaRicalcolata`** (vedi sotto) |
| `2c5b712` (PR #4) | 10 nov | **Elena, passo 6: frontend per Elena**, più la correzione di Produzione sul lotto della consegna (vedi sotto) |
| `cbb04e5` (PR #4) | 10 nov | **Elena, passo 7: integrazione e demo** (vedi sotto) |
| `47e9b33` (PR #5) | 11 nov | Stato dei lavori dopo l'unione della PR #4 |
| `8443fb6` (PR #6) | 11 nov | **Giulia, passo 1: prelazione e prenotazioni in Edizioni** (vedi sotto) |
| `dab4cda` (PR #6) | 11 nov | **Giulia, passo 2: Pagamenti con Stripe in modalità test** (vedi sotto) |
| `926e959` (PR #6) | 11 nov | **Giulia, passo 3: la SAGA del pagamento in Edizioni** (vedi sotto) |
| `7b1edf3` (PR #6) | 11 nov | **Giulia, passo 4: Notifiche con Kafka e WebSocket** (vedi sotto) |
| `33a1597` (PR #6) | 11 nov | **Giulia, passo 5: l'area soci con i dati veri** (vedi sotto) |
| `f4e7c9d` (PR #6) | 11 nov | **Giulia, passo 6: pagamenti e notifiche su Kubernetes** (vedi sotto) |
| `a82d44b` (PR #6) | 11 nov | **Giulia, passo 7: integrazione e demo** (vedi sotto) |
| `7f359c1` (PR #7) | 13 nov | **Istio e circuit breaker**: i 4 passi (vedi sotto) |
| `ced8654` (PR #7) | 13 nov | **Edizioni: i 502, 503 e 504 di Istio diventano «Ricette non disponibile»** (edizioni 0.7, vedi sotto) |
| `739c914` (PR #8) | 3 dic | **Identità e AuthorizationPolicy**: una ServiceAccount per servizio, deny-by-default con una ALLOW per servizio, `docs/demo-authz.md` (vedi sotto) |
| `4096060` (PR #9) | 14 dic | Stato dei lavori dopo l'unione della PR #8 |
| `4e3fc46` (PR #10) | 14 dic | **Consumer Kafka scalato**: Produzione a 2 repliche con un consumer per topic, test del publisher dell'outbox con due repliche, `docs/demo-kafka-scalato.md` (vedi sotto) |
| `cd52661` (PR #11) | 21 dic | **Stripe resta dentro Pagamenti**: `MetodoDiPagamento`, messaggi di pagamento alla versione 2, i consumer leggono anche la 1 (vedi sotto) |
| `f1125f7` (PR #11) | 21 dic | Gateway: controllo dell'`Origin` sul WebSocket degli avvisi |
| `d935b0d` (PR #11) | 21 dic | Password dei database dal `.env`, non più in `docker-compose.yml` |
| `4211c03` (PR #11) | 21 dic | Diagrammi UML, slide delle Project Review, stato dei lavori |
| `ccc8299` (PR #12) | 21 dic | **Edizioni: creazione idempotente** dopo un esito incerto con Ricette (id dell'edizione deterministico) |
| `729fa3f` (PR #12) | 21 dic | Nessuna password di default nelle configurazioni dei servizi |
| `5c5e9ce` (PR #12) | 21 dic | Materiale per la discussione del 18 gennaio |
| `bacc833` (PR #12) | 22 dic | **Presentazione finale** per la discussione del 18 gennaio, in `presentazione/` |
| `764447b` (PR #12) | 22 dic | README più chiari: avvio rapido, guida tecnica, Kubernetes |
| da `f562920` a `d638fe9` (`main`) | 22 dic | Sei commit sulla presentazione (UML e pattern del corso, ritocchi) e sul README (solo le tecnologie dei requisiti) |
| `469245e` (PR #13) | 22 dic | Presentazione: tolto il link al repository dalla slide finale |
| `16df370` | 22 dic | Password di Compose: le sei righe per chi ha già i volumi (vedi sotto) |
| `ab65336` | 22 dic | `k8s/README.md`: comandi di verifica e scelte per l'orale recuperati |
| `2975628` | 22 dic | Kubernetes: immagini nuove per il codice delle PR #11-#13 |
| `1b835cb` | 22 dic | Guida tecnica: `DB_PASSWORD` nella Run configuration di IntelliJ |
| questo file | 22 dic | Stato dei lavori dopo le PR #11-#13 |
| `2db8810` | 22 dic | `k8s/README.md`: l'errore di Maven su `giacenze-api:0.2.0` nei problemi frequenti |
| `842a150` | 22 dic | Gateway: test del 403 sull'`Origin` del WebSocket con un utente loggato |
| `68a256b` (PR #14) | 22 dic | **Ruolo attivo**: «Agisci come…» nell'intestazione; il gateway tiene il ruolo nella sessione e mette nel JWT solo quello |
| `fd4b634` (PR #14) | 22 dic | **Funzioni per la demo**: stagione dell'edizione, tracciabilità dei lotti nell'area soci, conferma della maggiore età online, al massimo 600 bottiglie producibili |
| `e80186f` (PR #14) | 22 dic | **Dati demo**: `k8s/dati-demo.ps1` fa il backup, azzera dati e topic e prepara le tre storie |
| `fd21adf` (PR #14) | 22 dic | **Estetica**: area soci, edizione e piano usano tutta la larghezza; la home non ripete il menu |
| `db57562` (PR #14) | 22 dic | Tag delle immagini, deploy e questo file |
| `8e2ab93` (PR #14) | 22 dic | **Maggiore età**: la conferma serve per ogni acquisto, anche in prelazione |
| `13d2634` (PR #14) | 22 dic | **Il cliente**: si sceglie da «Agisci come» e vede la tracciabilità di ciò che ha comprato |
| `bbceda0` (PR #14) | 22 dic | **Dati demo**: id casuali fissi per formulazioni, edizioni ed eventi |
| `7fd4c9b` (PR #14) | 22 dic | `edizioni:0.10`, `gateway:0.6`, `produzione:0.7`, `frontend:0.8`, deploy, dati demo rilanciati, questo file |
| `4a00999` (PR #15) | 22 dic | **Pagamento** con lo Stripe Payment Element, `RichiestaPagamento` v3 |
| `c3abb88` (PR #15) | 22 dic | **Prenotazione** in tre passi, ricevuta, annullamento prima di pagare |
| `6f4784c` (PR #15) | 22 dic | **Interfaccia**: campanella, home per ruolo, tracciabilità illustrata, stagioni |
| `790c9f1` (PR #15) | 22 dic | `edizioni:0.11`, `pagamenti:0.3`, `frontend:0.9`, deploy, documenti, demo di Giulia |

Le PR dalla #1 alla #15 sono unite in `main` con merge commit: quello della
PR #4 è `3d00b6f`, quello della PR #5 è `7af367a`, quello della PR #6 è
`1d63dad` (12 novembre), quello della PR #7 è `3b592e5` e quello della PR #8
è `18e7fc0` (3 dicembre), quello della PR #9 è `35db3d1` e quello della PR
#10 è `1829968` (14 dicembre), quello della PR #11 è `86033da` (21
dicembre), quelli della PR #12 e della PR #13 sono `8905dbf` e `2cbf91d` (22
dicembre). I sei commit sulla presentazione e quelli della sistemazione del 22
dicembre sono direttamente su `main`, senza PR. La PR #15
è entrata in `miglioramenti-demo` con `0a6f5b6`, e con la PR #14 (`be2c9cb`) in
`main`: le ha unite `bobby023` il 22 dicembre.

## Allineamento alla Project Review 2

Il 21 dicembre il codice è stato confrontato con le slide presentate alla
Project Review 2 (in `presentazione/`): bounded context, rapporti tra i
contesti, architettura e prototipo. Quasi tutto coincideva già; le differenze
e i punti aperti sono stati chiusi così.

- **Stripe resta dentro Pagamenti** (slide «Pagamenti → Stripe: Conformist,
  ma solo dentro Pagamenti: fuori escono i nostri eventi»). Prima gli id di
  Stripe uscivano: `pm_card_visa` passava da front-end, Edizioni e
  `pagamenti.comandi`, e gli esiti avevano `riferimentoStripe`. Ora:
  - il metodo di pagamento è nostro, `MetodoDiPagamento` in Pagamenti:
    `CARTA_DI_PROVA` e `CARTA_DI_PROVA_RIFIUTATA`; lo traduce negli id di Stripe
    solo l'adapter `PagamentiStripe.idStripe`;
  - `RichiestaPagamento`, `PagamentoRiuscito` e `RimborsoEseguito` passano alla
    **versione 2** (`riferimentoProvider` al posto di `riferimentoStripe`); i
    consumer leggono la v1 e la v2 (Pagamenti traduce il metodo della v1,
    Edizioni usa `@JsonAlias`, Notifiche accetta tutte e due). Vedi
    [`eventi.md`](eventi.md#le-versioni-dei-messaggi-di-pagamento);
  - il menu di Edizioni (`edizioni.vendita.metodi-di-pagamento`) e il front-end
    usano i nomi nuovi; il front-end mostra ancora bene le prenotazioni pagate
    con i vecchi id.
- **Circuit breaker** (decisione che era aperta): resta su Edizioni → Ricette,
  come presentato nella PR2 (slide di Marco: «Su Kubernetes il circuit breaker
  di Istio taglia subito le chiamate»). Il requisito «un guasto del pagamento
  non blocca il resto» lo copre la SAGA asincrona con Kafka.
- **`Origin` del WebSocket** (era un limite noto): `OriginWebSocketFilter` nel
  gateway risponde 403 a un handshake da un'origine diversa da `http://localhost`
  e `http://localhost:5173` (`WEBSOCKET_ORIGINI_AMMESSE`), prima di firmare il JWT.
- **Password dei database fuori da `docker-compose.yml`**: vengono dal `.env`
  (`EDIZIONI_DB_PASSWORD`, ...; modello in `.env.example`). `k8s/crea-secret.ps1`
  non mette più nel Secret del gateway la chiave di Stripe e queste password.
  **Da fare a mano una volta:** aggiungere le 6 righe al proprio `.env`; con i
  volumi già esistenti la password è il nome del servizio, oppure
  `docker compose down -v`.
- **Cosa conserva l'Edizione:** oltre a id, versione e grammi per bottiglia
  (come dice la slide), anche il nome della botanica di stagione, la parola
  comune con Produzione e Magazzino. README corretto; in discussione va detto a voce.
- **Diagrammi UML** in [`presentazione/diagrammi/`](../presentazione/diagrammi/), in Mermaid:
  class diagram dell'aggregato Edizione, sequence (Marco, gRPC, SAGA di Giulia, login),
  collaboration del raccolto scarso, state machine di Prenotazione ed Edizione, Kafka, deploy.
- **Le presentazioni** delle Project Review 1 e 2 e quella finale sono in `presentazione/`.
- **Verifica sulle slide di lezione** (21 dicembre, seconda parte):
  - Stripe non compare in nessuna slide del corso (`01_slide_teoria/`): vale
    come servizio di terze parti «non visto a lezione» (manca solo la conferma
    che non sia stato citato a voce);
  - **creazione dell'edizione idempotente**: l'esempio Ordini/Tavoli della
    lezione sul circuit breaker (timeout dopo un'operazione già fatta) è il
    nostro Edizioni → Ricette. L'id dell'edizione ora è deterministico
    (`RiferimentoFormulazione.idDellEdizione`): dopo un esito incerto, riprovare
    completa la creazione invece di lasciare la formulazione «usata» da
    un'edizione mai salvata;
  - **nessuna password di default** negli `application.yml` e in
    `notifiche/src/configurazione.ts`;
  - Redis per rendere stateless il gateway (slide 08a) resta un plus non fatto.
- **Materiale per la discussione** in [`presentazione/`](../presentazione/README.md):
  la presentazione finale (`GinVault_Discussione_finale.pptx`, con le note per chi parla,
  e il PDF) e i diagrammi Mermaid.
- **Test** (21 dicembre): Pagamenti 45 (3 saltati: Stripe vero), Edizioni 143,
  gateway 35, Notifiche 20, front-end 106, tutti verdi. Un test di
  `EdizioniIntegrazioneTest` è fallito una volta per un timeout di 2 s del
  WireMock di Ricette con la macchina carica, e ripetuto è passato.

## Sistemazione dopo le PR #11-#13

Richiesta del 22 dicembre: le scelte delle PR #11-#13 restano; si completa
quello che mancava nella documentazione e nella configurazione, senza tornare
indietro. Un commit per punto, push diretto su `main`.

| Punto | Commit | Cosa |
|---|---|---|
| 0 | — | i test di `main` così com'era (`2cbf91d`), prima di toccare qualcosa |
| 1 | `16df370` | `.env.example` (in commento) e «Avvio rapido» del README: le sei righe `<SERVIZIO>_DB_PASSWORD` per chi ha già i volumi di Compose, o `docker compose down -v`, che cancella i dati |
| 2 | `ab65336` | `k8s/README.md`: la sezione «Comandi di verifica» e i punti di «Scelte e limiti» tolti dall'accorciamento |
| 3 | `2975628` | i tag delle immagini nuove nei manifest e nei comandi di build, e come aggiornare un cluster che gira già |
| 5 | `1b835cb` | `docs/guida-tecnica.md`: `DB_PASSWORD` nella Run configuration di IntelliJ |
| 4 | questo file, per ultimo | in cima: tutto su `main`, le PR #11-#13 e questi commit; tolte le frasi sui branch che non ci sono più |

- **Punto 0, test su `2cbf91d`** (container `maven:3.9-eclipse-temurin-21`
  per i servizi Java, `npm test` per gli altri): edizioni 147, pagamenti 45
  (3 saltati: `StripeVeroTest`, vuole la chiave vera), gateway 35, ricette 43,
  magazzino 64, produzione 68, notifiche 20 (unità e integrazione), front-end
  106 più la build. Tutti verdi al primo giro, anche i due test di
  temporizzazione di edizioni e magazzino.
- **Test alla fine:** dopo i cinque commit il codice dei servizi è lo stesso di
  `2cbf91d` (cambiano solo documentazione, `.env.example` e manifest), quindi
  gli esiti sono quelli del punto 0. I manifest si generano senza errori con
  `kubectl kustomize k8s/` e `kubectl kustomize k8s/istio/`.
- **Password di Compose.** Con il `.env` di prima, `docker compose config
  --quiet` (che legge il `.env` senza stamparlo) si ferma subito:
  `required variable EDIZIONI_DB_PASSWORD is missing a value`. Le vecchie
  password erano il nome del servizio (`git show 1829968:docker-compose.yml`).
  Le sei righe le aggiunge a mano ognuno nel proprio `.env`: non è stato
  provato `docker compose up` con le righe nuove.
- **Comandi di verifica.** Ne mancavano 65, non 69: due delle righe contate
  erano testo e due differivano solo per gli spazi. Sono tornati tutti,
  controllati sul codice di oggi (nomi di policy, tabelle e colonne delle
  entità, 19 pod), tranne quelli che non valevano più e sono stati riscritti:
  - le prove di rete dal container dell'applicazione passano da Envoy, che
    accetta sempre la connessione: ora partono da `istio-proxy` o da un pod
    senza sidecar. Lo stesso errore c'era nella prova gRPC di magazzino, ora
    corretta;
  - gli strumenti di Kafka hanno `KAFKA_HEAP_OPTS=-Xmx128m`; il topic di prova
    riceve i messaggi da `echo` dentro `kafka-0`, non dallo stdin di
    PowerShell; i consumer si fermano da soli (`--timeout-ms`).

  Il comando per macOS/Linux del Secret del gateway ora toglie la chiave di
  Stripe e le password di Compose, come `crea-secret.ps1`.
- **Immagini.** Dopo `1829968` sono cambiati tutti e otto i servizi; anche
  ricette, magazzino e produzione, per l'`application.yml` senza password di
  default. Ogni tag sale di uno.
- **Ordine dell'aggiornamento.** Le versioni nuove di Edizioni, Pagamenti e
  Notifiche leggono anche i messaggi v1, quelle vecchie scartano i v2 (dead
  letter, e la prenotazione scade dopo 15 minuti). Non c'è un ordine sicuro
  con un servizio vecchio e uno nuovo accesi insieme: si fermano tutti e tre e
  ripartono alla versione nuova; i messaggi del frattempo aspettano nei topic.
  Gli altri Deployment due alla volta, per gli 8 GiB.
- **Verificato sul codice:** con l'id deterministico un secondo salvataggio
  della stessa edizione dà 409 e non sovrascrive niente (`@Version` nullo →
  `persist` → vincolo sulla chiave), e Ricette accetta già l'utilizzo ripetuto
  dalla stessa edizione.
- **Non provato quel giorno:** il deploy delle immagini nuove e la prova del
  pagamento (`CARTA_DI_PROVA` → CONFERMATA, `CARTA_DI_PROVA_RIFIUTATA` →
  ANNULLATA, niente in `pagamenti.dlt` ed `edizioni.dlt`): Minikube era
  spento. Il deploy è stato fatto più tardi, con Minikube acceso; la prova
  del pagamento solo per metà (vedi
  [Miglioramenti per la demo](#miglioramenti-per-la-demo)).

## Miglioramenti per la demo

Richiesta del 22 dicembre, per la demo d'esame del 18 gennaio: cinque passi
sul branch `miglioramenti-demo`, uno dopo l'altro, un commit per passo solo con
i test verdi, push del branch e PR #14, da unire dopo la prova dal browser. È stata
unita prima della prova, da `bobby023`.

### Prima: il deploy delle PR #11-#13 e la prova del pagamento

- Immagini delle PR #11-#13 costruite e applicate come in «Aggiornare un
  cluster che gira già»: Edizioni, Pagamenti e Notifiche fermati insieme e
  ripartiti alla versione nuova, poi gli altri due alla volta. 19 pod Running,
  nessun errore nei log, consumer di nuovo nei loro gruppi, dead letter topic
  a offset 0 prima e dopo.
- **Prova del pagamento, metà fatta.** Dal browser dell'utente, la prenotazione
  `e38da825` con la Visa di prova: `RichiestaPagamento` v2
  (`"metodo":"CARTA_DI_PROVA"`) in `pagamenti.comandi`, `PagamentoRiuscito` v2
  (`riferimentoProvider`) in `pagamenti.esiti`, `PrenotazioneConfermata` in
  `edizioni.eventi`, circa 2 secondi in tutto, dead letter vuoti. La carta
  rifiutata non è stata provata: con l'account GitHub l'edizione era già al
  massimo di 6 bottiglie.
- Senza login non si prova né il pagamento (serve un JWT, e la chiave del
  gateway sta solo in memoria) né il 403 sull'`Origin` (senza login il gateway
  risponde 401 prima del filtro). Per il secondo c'è ora un test del gateway
  intero (`842a150`).

### I cinque passi

| Passo | Commit | Cosa |
|---|---|---|
| 1 | `68a256b` | **Ruolo attivo.** Chi ha più ruoli sceglie «Agisci come…» nell'intestazione. `POST /auth/ruolo-attivo`, con il CSRF, accetta solo un ruolo assegnato (403 altrimenti); il ruolo sta nella sessione del gateway e il JWT porta solo quello. Menu e pagine si adeguano, anche nelle altre schede aperte. README: come dare un ruolo a ogni compagno senza leggere il `.env` |
| 2 | `fd4b634` | **Funzioni.** Stagione scelta alla creazione dell'edizione (in Edizioni e nel piano di Produzione, con la migrazione dei dati che ci sono già); tracciabilità nell'area soci (`GET /api/produzione/tracciabilita/{edizioneId}`: formulazione, lotti con origine ed esito del controllo qualità); conferma della maggiore età per la vendita online, controllata anche da Edizioni (409 `MAGGIORE_ETA_NON_CONFERMATA`); «bottiglie producibili» al massimo 600 |
| 3 | `e80186f` | **Dati demo.** `k8s/dati-demo.ps1`: chiede di scrivere AZZERA, fa un `pg_dump` di ogni database fuori dal repository, ferma i servizi, svuota tabelle e topic (così i vecchi eventi non ricreano niente), scrive i dati di partenza con id fissi e fa ripartire tutto. Lanciato due volte di fila sul cluster: stessa fotografia dei dati |
| 4 | `fd21adf` | **Estetica.** Screenshot di tutte le pagine a 1440 e 390 px, prima e dopo, con un backend finto. La home non ripete il menu; area soci, edizione vista dal socio, dettaglio edizione e piano usano lo spazio a destra |
| 5 | `db57562` | **Chiusura.** Test di tutti i servizi, `frontend:0.7`, deploy, questo file |

### Test

| Servizio | 22 dic, prima (`2cbf91d`) | Dopo il passo 5 |
|---|---|---|
| edizioni | 147 | 157 |
| produzione | 68 | 75 |
| gateway | 35 | 46 (37 con `842a150`) |
| ricette | 43 | 43 |
| magazzino | 64 | 64 |
| pagamenti | 45, 3 saltati (`StripeVeroTest`) | 45, 3 saltati |
| notifiche | 20 | 20 |
| front-end | 106 e la build | 111, la build e `tsc -b` |

Tutti verdi al primo giro, anche i due test di temporizzazione di edizioni e
magazzino. `frontend:0.7` rifà i test e la build dentro l'immagine.

### Scelte prese durante il lavoro

- **Ruolo attivo:** chi ha più ruoli parte da DISTILLATORE, poi RESP_ACQUISTI,
  SOCIO, ADMIN, CLIENTE. Ogni account è anche CLIENTE (`13d2634`; prima lo era
  solo chi non stava in nessun elenco). La scelta vale per la sessione.
- **Stagione:** se non arriva (eventi vecchi, dati di prima) vale la stagione
  meteorologica della data di creazione, a Roma. Le migrazioni sono in
  `migrazioni/*.sql`, partono a ogni avvio e si possono ripetere.
- **Tracciabilità:** è per edizione; non mostra fornitori né ordini. La
  vedono SOCIO, DISTILLATORE, RESP_ACQUISTI e ADMIN per ogni edizione, e dal
  `13d2634` il CLIENTE per quelle di cui ha una prenotazione confermata. Le
  consegne vecchie con l'origine diversa hanno l'esito «non registrato».
- **Maggiore età:** all'inizio solo per la vendita online; dal `8e2ab93` per
  ogni acquisto, anche in prelazione.
- **Dati demo:** scritti con SQL e outbox, perché senza OAuth lo script non ha
  un JWT. Marco parte da zero, Elena dal passo 3 (edizione d'autunno annunciata),
  Giulia dal passo 4 (prelazione aperta, 111 bottiglie già prenotate da 56
  soci). Lo script vuole `-Conferma` quando non si può rispondere alla domanda.
- **Estetica:** nessun colore, font o logo nuovo. Le coppie prima/dopo sono
  fuori dal repository, in `%USERPROFILE%\ginvault-screenshot`.

### Le ultime correzioni (22 dicembre, pomeriggio)

Richiesta dell'utente, sempre sulla PR #14 e senza unirla:

| Commit | Cosa |
|---|---|
| `8e2ab93` | **Maggiore età per ogni acquisto.** Edizioni rifiuta ogni prenotazione senza `"maggiorenne": true` (409 `MAGGIORE_ETA_NON_CONFERMATA`), anche quella del socio in prelazione, e registra sempre quando è stata confermata. Il modulo mostra sempre la spunta |
| `13d2634` | **Il cliente.** Il gateway dà CLIENTE a ogni account, quindi chi ha altri ruoli può sceglierlo da «Agisci come…». Il front-end apre al cliente l'area soci con il nome «Le tue bottiglie»: niente edizioni in prelazione (il motivo `PRELAZIONE`), le regole della vendita online. Produzione legge `PrenotazioneConfermata` da `edizioni.eventi` e tiene chi ha comprato quale edizione (`acquisto_confermato`, con l'id della prenotazione come chiave): `GET /tracciabilita/{edizione}` risponde a un cliente solo con una prenotazione confermata, altrimenti 403 «Tracciabilità riservata» |
| `bbceda0` | **Id demo realistici.** Formulazioni, edizioni ed eventi dei dati demo hanno UUID v4 casuali e fissi: nella pagina dell'edizione non si legge più «Formulazione n. d1000000» |
| ultimo commit | Tag, deploy, dati demo rilanciati, questo file |

**La consegna di Elena sull'edizione di Giulia** si fa già, senza modifiche:
dopo che Giulia ha pagato (bottiglie 112 e 113), Elena in **Acquisti → Nuovo
ordine** sceglie «Edizione d'estate 2026», non quella d'autunno, ordina 12 kg
ai Raccoglitori dell'Alta Val Varaita e registra la consegna da 10,8 kg
conforme. Produzione ricalcola 540, Edizioni porta la tiratura da 600 a 540 e
Notifiche manda l'avviso a Giulia. `docs/demo-storia-elena.md` e il messaggio
finale dello script dicono ancora «sull'edizione d'autunno».

| Servizio | Test |
|---|---|
| edizioni | 157 |
| gateway | 47 (un test del login aggiornato: ora i ruoli sono CLIENTE e DISTILLATORE) |
| produzione | 78 |
| front-end | 113, `tsc -b`, e i test e la build dentro `frontend:0.8` |

Non toccati, quindi non rilanciati: ricette, magazzino, pagamenti, notifiche.
Le pagine del cliente sono state guardate con il backend finto (screenshot in
`%USERPROFILE%\ginvault-screenshot\cliente`). Gli id di fornitori e lotto dei
campi di Magazzino restano `f0000000-…` e `a0000000-…`: `DatiIniziali` li crea
solo se mancano, e cambiarli duplicherebbe i dati nei database che ci sono già.

### Non provato

- I flussi dal browser con il login vero: «Agisci come…» (anche Cliente), la
  stagione nel modulo dell'edizione, la tracciabilità (anche da cliente) e la
  conferma della maggiore età nell'area soci, le tre storie sui dati demo.
- La metà della prova del pagamento con la carta rifiutata.

## Pagamento con Stripe e interfaccia

Branch `pagamento-stripe`, da `miglioramenti-demo` (22 dicembre), un commit per
passo. PR #15, unita da `bobby023` lo stesso giorno, prima della prova dal
browser, che resta **da fare**.

| Passo | Commit | Cosa |
|---|---|---|
| 1 | `4a00999` | **Pagamento.** Stripe Payment Element, solo carte e senza Link, nello stile del sito. Il browser crea un ConfirmationToken e manda a Edizioni solo quell'id, come `metodoPagamento` opaco. `RichiestaPagamento` v3 e `PagamentoRiuscito` con la carta per la ricevuta; le versioni di prima si leggono ancora. `GET /api/pagamenti/configurazione` dà la chiave pubblicabile. CSP: solo i domini della guida di Stripe |
| 2 | `c3abb88` | **Tre passi.** Quantità, pagamento, conferma con ricevuta e ritiro. `POST /prenotazioni/{id}/annullamento` prima di pagare; con il pagamento partito risponde 409 `PAGAMENTO_IN_CORSO` |
| 3 | `6f4784c` | **Interfaccia.** Campanella con i non letti, «Per te, oggi» nella home per ogni ruolo, tracciabilità come sentiero illustrato, colore e disegno per stagione |
| 4 | `790c9f1` | **Chiusura.** Test, tag, deploy, documenti, demo di Giulia |

### Scelte

- **Doppio clic:** tre difese. Il pulsante si blocca al primo clic; Edizioni
  blocca la riga dell'edizione e accetta una sola richiesta per prenotazione
  (409); Pagamenti usa l'id della prenotazione come chiave di idempotenza.
- **Annullamento contro pagamento:** i due bloccano la stessa riga, quindi ne
  passa uno solo. Se il pagamento è già partito, decide il suo esito.
- **3D Secure:** non gestito. Il pagamento parte dal server quando il browser
  ha già ricevuto il 202, quindi la carta che lo chiede risulta rifiutata, con
  il motivo. È tra i limiti della [guida tecnica](guida-tecnica.md#limiti-noti).
- **Il riferimento della carta non si salva** in Edizioni: vale una volta sola.
- **Un solo WebSocket** per tutto il sito, aperto da socio e da cliente. Resta
  montato al cambio di ruolo.
- **Home:** al massimo quattro voci. Un servizio che non risponde lascia vuota
  la sua parte, da distillatore e da responsabile acquisti.
- **Trovato con gli screenshot:** la lista dei tre passi usava la classe
  `.passi` della home, che sul telefono scorreva in orizzontale. Corretto.

### Test e prove

| Servizio | Test |
|---|---|
| edizioni | 167 |
| pagamenti | 61, 6 saltati senza chiave (`StripeVeroTest`) |
| `StripeVeroTest` con lo Stripe vero, in modalità test | 6 su 6 |
| notifiche | 20 (codice non cambiato) |
| front-end | 138, `tsc -b`, e i test e la build dentro `frontend:0.9` |

Dopo l'unione, tutti i servizi rilanciati su `main` (`be2c9cb`): edizioni 167,
gateway 47, produzione 78, ricette 43, magazzino 64, notifiche 20, front-end
138, tutti verdi. **Pagamenti: 54 verdi, 6 saltati senza chiave e 1 in errore**
in entrambi i giri completi,
`PagamentiStripeTest.unaCartaDelModuloCheChiedeIl3DSecureFallisceConUnMessaggioChiaro`,
con «Read timed out». Era un difetto del test, non del servizio: è il primo della
classe a fare una chiamata HTTP, e a freddo quella chiamata può superare i 500
ms che il test concede allo Stripe finto. **Corretto** con una chiamata di
riscaldamento in `@BeforeAll`: la suite di Pagamenti è verde (62 test, 6
saltati senza chiave) e la classe da sola passa tre volte su tre.

**Deploy** (22 dicembre, sera): `edizioni:0.11`, `pagamenti:0.3`,
`frontend:0.9`; gli altri invariati. 19 pod Running, dead letter topic vuoti,
il vincolo della causa aggiornato dalla migrazione, le 56 prenotazioni
dell'antefatto al loro posto. Dati demo non rilanciati. Il `pg_dump` di prima è
in `%USERPROFILE%\ginvault-backup\20261222-190937-prima-pagamento-stripe`.

**Il modulo non compariva dopo aver messo la chiave** (`pagamenti:0.4`,
`frontend:0.10`). Due cause:

- `GET /configurazione` si poteva tenere in cache 5 minuti, anche con la chiave
  `null`: chi aveva aperto la pagina prima del riavvio continuava a leggere
  «manca la chiave», senza richiederla. Ora è `no-store`, dal server e dal
  front-end.
- La `STRIPE_PUBLISHABLE_KEY` messa nel `.env` era rifiutata da Stripe
  («Invalid API Key»). Sostituita dall'utente, funziona. Quando si cambia:
  `.\k8s\crea-secret.ps1`, poi `kubectl rollout restart deployment/pagamenti
  -n ginvault`.

La pagina ora distingue quattro casi: chiave mancante, configurazione non letta
(con lo stato HTTP), chiave rifiutata da Stripe, Stripe.js non caricato. Con
l'immagine vera e la chiave d'esempio della documentazione di Stripe il modulo
compare, accetta la carta e manda a Edizioni un `ctoken_...` (Chromium separato,
backend finto).

**Prova dal browser con il login** (22 dicembre, sul cluster), controllata nei
database e nei log:

| Carta | Prenotazione | Esito |
|---|---|---|
| `4242` | `72c7b6a8`, 90,00 € | CONFERMATA, bottiglie 1 e 2, avviso «Prenotazione confermata» |
| `0002` | `5b108e19`, 90,00 € | ANNULLATA (`PAGAMENTO_RIFIUTATO`), bottiglie di nuovo libere, avviso «Pagamento non riuscito» |
| nessuna | `a74f32fa` | ANNULLATA (`SCADUTA`) dopo 15 minuti, avviso «Prenotazione scaduta» |

Un solo addebito, dead letter topic vuoti, nessun messaggio fermo nelle outbox.

### Non provato

- Con il login, sul cluster: l'annullamento chiesto dall'utente. La ricevuta, la
  campanella e la home di ogni ruolo non sono state controllate a una a una.
- Gli screenshot (prima e dopo, 1440 e 390 px) hanno i dati di un backend finto
  e il modulo di Stripe non configurato: sono in
  `%USERPROFILE%\ginvault-screenshot\passo3-interfaccia`.

## Istio e circuit breaker

Richiesta dell'11 novembre, con le stesse regole di lavoro: un passo alla
volta, stop per l'ok, commit solo su richiesta, `.env` mai letto.

| # | Passo | Stato |
|---|---|---|
| 1 | Installazione: istioctl, profilo minimal (solo istiod), sidecar solo nei microservizi e nel front-end; NetworkPolicy, probe, test busybox, le tre demo | ✅ `7f359c1` |
| 2 | mTLS: PeerAuthentication STRICT tra i microservizi; DB e Kafka senza sidecar raggiungibili; come vedere che edizioni → ricette è cifrato | ✅ `7f359c1` |
| 3 | Circuit breaker su Edizioni → Ricette: ricette a 2 repliche, DestinationRule (connectionPool, outlierDetection), VirtualService con timeout e un retry; nel README timeout dell'applicazione e timeout del mesh | ✅ `7f359c1` |
| 4 | Demo della resilienza con la fault injection (abort e delay): senza circuit breaker, con il circuito aperto, la richiusura dopo 30 s; `docs/demo-istio.md` | ✅ `7f359c1` |

Vincolo dell'utente: **la memoria**. Minikube ha 8 GiB e si cambiano solo
ricreando il cluster: prima di installare si misura e si sceglie la
configurazione più leggera; se ne servisse di più, si chiede prima.

### Passo 1: installazione

- **Misura prima di Istio:** il container minikube usava **3,66 GiB su 8**
  (4 CPU). I 17 pod circa 2,5 GiB (i Java 250-320 MiB l'uno, kafka 510 MiB), il
  sistema circa 0,85 GiB. Il nodo dichiara ~15,5 GiB, la memoria della VM di
  Docker Desktop, e la somma dei limiti era già 9,6 GiB: lo scheduler non
  protegge dagli 8 GiB veri.
- **Branch:** `main` non aveva la storia di Giulia (nessun push). Scelta
  dell'utente: prima push di `storia-giulia`, PR e merge, poi `istio` da
  `main`. Il passo 1 è stato fatto intanto, senza commit. Dopo il merge della
  PR #6 (`1d63dad`) il branch `istio` è nato da `main` aggiornato, e le
  modifiche non committate ci sono passate così com'erano (i file toccati
  erano uguali in `a82d44b` e in `1d63dad`).
- **Istio 1.31.4** (supporta Kubernetes 1.32-1.37; la 1.32.0 era uscita da due
  giorni). `istioctl` scaricato da GitHub, sha256 controllato, in
  `$HOME\istio\1.31.4\istioctl.exe`, fuori dal repository.
  `istioctl x precheck`: nessun problema.
- **`k8s/istio/installazione.yaml`** (IstioOperator per `istioctl install`):
  - profilo minimal: solo istiod, nessun ingress gateway (resta nginx), niente
    Kiali/Prometheus/Grafana;
  - istiod: una replica senza autoscaling, richiesta 100m / 256Mi (di default
    2 GiB);
  - sidecar: richiesta 10m / 48Mi, limite 500m / 256Mi (di default 1 GiB),
    `concurrency: 1`, `holdApplicationUntilProxyStarts: true`.
- **`k8s/istio/sidecar.yaml`**: Sidecar `default`, ogni Envoy conosce solo
  `./*` e `istio-system/*`. **`k8s/istio/kustomization.yaml`**: le risorse di
  Istio a parte, perché senza Istio installato `kubectl apply -k k8s/` deve
  continuare a funzionare.
- **Iniezione:**
  - label `istio-injection: enabled` in `namespace.yaml`;
  - la label `sidecar.istio.io/inject: "false"` (non l'annotazione,
    deprecata) nel template dei sei DB, di Kafka e del Job `kafka-topic`;
  - `appProtocol: tcp` sulle porte dei Service dei DB e di Kafka.
- **Applicazione:**
  - `kubectl apply -k k8s/istio`;
  - `kubectl delete job kafka-topic` (template immutabile) e `kubectl apply -k k8s`:
    DB e `kafka-0` si sono ricreati, con i dati nei volumi;
  - poi `rollout restart` degli 8 Deployment, due alla volta (picco 4,14 GiB).
- **Sidecar nativi:** con Kubernetes 1.37 `istio-proxy` è negli
  `initContainers` con `restartPolicy: Always`. Le probe sono riscritte su
  `:15020/app-health/<container>/...`.
- **Verificato sul cluster (11 nov):**
  - 17 pod Running: 10 `2/2` (frontend ×2, gateway, edizioni, ricette,
    magazzino, produzione, pagamenti, notifiche ×2), 7 `1/1` (DB e
    `kafka-0`); il Job `Completed` senza sidecar. `istioctl proxy-status`: 10
    proxy sincronizzati.
  - Memoria: **4,1 GiB su 8**. istiod 57 MiB, i 10 sidecar 281 MiB in tutto
    (27-30 MiB l'uno).
  - NetworkPolicy:
    - istiod e il webhook non sono bloccati: le policy sono solo in entrata e
      nessuna è in `istio-system`;
    - le probe sulla 15020 passano anche verso frontend, gateway e magazzino:
      nessun riavvio, pod Ready;
    - il **test busybox** completo dà gli stessi risultati di prima.
  - **Scoperta:** con il sidecar `nc -z` dal container dell'applicazione dice
    sempre APERTO (la connessione la accetta Envoy: ricette → kafka «APERTO»).
    Il test ora usa pod di prova con `sidecar.istio.io/inject=false` e, dai
    microservizi, il container `istio-proxy` (utente 1337, fuori dal redirect,
    stesso IP e stesse label). Ha `nc`, `curl` e `bash`, non `wget`.
  - I percorsi delle tre demo, senza login:
    - Ingress → front-end (`/`, `/soci`: 200);
    - Ingress → gateway → i sei servizi (`/api/<servizio>/health`: 200), API
      401 senza sessione;
    - edizioni → ricette con `server: envoy` e in `istio_requests_total`;
    - **gRPC** produzione → magazzino:9084: `grpcurl` da un container effimero
      nel pod di produzione riceve `UNAUTHENTICATED`, e il sidecar di
      magazzino lo conta (`source_workload="produzione"`, stato 16: tra i
      sidecar c'è già mTLS in modalità PERMISSIVE);
    - **WebSocket**: upgrade `101` da Envoy su `/avvisi`, poi la chiusura 4401
      dell'applicazione;
    - **Kafka**: consumer group con i loro membri (edizioni 6, produzione 6,
      pagamenti 3, notifiche 2);
    - pagamenti → api.stripe.com attraverso Envoy (401 senza chiave).
  - Statistiche: Istio di default espone poche statistiche di Envoy (niente
    `upstream_rq_*` per cluster né `outlier_detection`). Per il passo 4 vanno
    accese con `proxyStatsMatcher`, solo sul pod di edizioni.
- **`k8s/README.md`:**
  - la sezione «Istio: istiod e i sidecar»;
  - `istioctl` nei prerequisiti, Istio nell'avvio e nella demo completa;
  - il test delle NetworkPolicy con i sidecar;
  - quattro problemi frequenti nuovi e le scelte (profilo minimal, limiti dei
    sidecar, Kafka fuori dal mesh).
- **Non fatto:** il giro delle tre demo dal browser con il login OAuth (lo fa
  l'utente). In particolare la creazione di un'edizione (edizioni → ricette
  con il JWT), l'integrazione di un lotto (gRPC con il JWT) e gli avvisi in
  diretta di Giulia.

### Passo 2: mTLS

- **`k8s/istio/peer-authentication.yaml`**, nel kustomization di `k8s/istio/`:
  - PeerAuthentication `default`, senza selector: **STRICT** per tutto il
    namespace;
  - `frontend-da-ingress` e `gateway-da-ingress`: STRICT, tranne la porta
    8080 del container, **PERMISSIVE**. Il controller ingress-nginx non ha il
    sidecar: con STRICT anche lì il sito risponderebbe 502. Tra virgolette
    (`"8080":`): kustomize rifiuta una chiave numerica («json: unsupported
    type: map[interface {}]interface {}»).
- **DB e Kafka restano raggiungibili** senza toccarli: non hanno un Envoy che
  applichi la PeerAuthentication, e l'auto mTLS del client usa il chiaro
  verso i pod senza la label `security.istio.io/tlsMode: istio`.
- **Le identità:** tutti i pod usano la ServiceAccount `default`, quindi tutti
  hanno `spiffe://cluster.local/ns/ginvault/sa/default`. Il certificato lo
  firma istiod (la CA del mesh, radice di 10 anni), dura 24 ore e si rinnova
  da solo. Non cambiato: una ServiceAccount per servizio è il passo successivo,
  se servono `AuthorizationPolicy` per identità (da decidere con l'utente).
- **Verificato sul cluster (12 nov):**
  - `istioctl x describe pod`: ricette «Workload mTLS mode: STRICT»; gateway
    STRICT con «8080: PERMISSIVE»;
  - da un pod senza sidecar, HTTP in chiaro verso ricette, magazzino,
    pagamenti e notifiche: «Connection reset by peer» (la connessione TCP si
    apre, la accetta Envoy, poi la chiude). Il test delle NetworkPolicy con
    `nc -z` dà gli stessi risultati di prima;
  - Ingress: `/`, `/soci` e i sei `/api/<servizio>/health` 200,
    `/api/edizioni/regole-di-vendita` 401;
  - edizioni riavviato sotto STRICT: Hikari partito, 6 partizioni Kafka,
    JWKS dal gateway, nessun errore;
  - metriche del sidecar di ricette (`istio_requests_total`): edizioni e
    gateway con `connection_security_policy="mutual_tls"` e il loro
    `source_principal`; gRPC produzione → magazzino (stato 16) e WebSocket
    verso notifiche (101) in `mutual_tls`;
  - **cattura con tcpdump** (container effimero `--profile=netadmin` nel pod
    di ricette): da edizioni su `eth0` solo byte TLS; su `lo`, da Envoy
    (127.0.0.6) all'applicazione, il `GET /health` in chiaro con l'header
    `x-forwarded-client-cert` (`By=spiffe://.../sa/default`); da busybox il
    `GET` in chiaro su `eth0`, senza risposta;
  - `istioctl proxy-config secret deploy/ricette`: «default» (24 ore) e
    «ROOTCA»;
  - `kubectl port-forward` verso ricette: 200 (entra da localhost, senza
    Envoy);
  - memoria: **4,33 GiB su 8**.
- **`k8s/README.md`:** la sezione «Istio: mTLS tra i microservizi» (oggetti,
  auto mTLS, certificati, le tre prove con i comandi PowerShell e come leggere
  la cattura), la riga del file, la nota nel test delle NetworkPolicy, due
  problemi frequenti, due scelte e limiti (un'identità sola, la 8080 in
  chiaro dall'Ingress).

### Passo 3: circuit breaker su Edizioni → Ricette

- **Misura prima:** 4,49 GiB su 8 (ricette 250 MiB più 29 MiB di sidecar).
  Richieste di memoria dei pod: 5,1 GiB, che con la seconda replica di ricette
  salgono a 5,5 GiB, sotto gli 8 veri.
- **`k8s/istio/circuit-breaker-ricette.yaml`**, nel kustomization di
  `k8s/istio/`:
  - **DestinationRule `ricette`**:
    - `connectionPool`: 10 connessioni, 5 richieste in coda, 10 richieste e 2
      retry attivi, `connectTimeout` 0,5 s;
    - `outlierDetection`: `consecutive5xxErrors: 3`, `interval: 1s`,
      `baseEjectionTime: 30s`, `maxEjectionPercent: 100`,
      `minHealthPercent: 0`;
    - niente `tls`: l'mTLS automatico resta.
  - **VirtualService `ricette`**:
    - la route `da-edizioni` (`sourceLabels`): `timeout: 1.8s`,
      `attempts: 1`, `perTryTimeout: 0.8s`,
      `retryOn: gateway-error,connect-failure,refused-stream`;
    - la route `altri`, per il gateway, con i default di Istio.
  - I numeri stanno dentro i 2 s di edizioni: 0,8 + 0,8 < 1,8 < 2. Il retry
    è sicuro perché le due chiamate sono idempotenti: la GET, e la POST
    `/utilizzo` per la stessa edizione.
- **`k8s/ricette.yaml`:**
  - `replicas: 2`: ricette non ha stato in memoria né lavori pianificati;
  - il commento del Service: con Istio, a zero pod, il 503 arriva subito.
- **`k8s/edizioni.yaml`:** l'annotazione `proxy.istio.io/config` con
  `proxyStatsMatcher`, che accende le statistiche del cluster verso ricette.
  Il nome del cluster nelle statistiche di Istio finisce con `;`
  (`cluster.outbound|8082||ricette.ginvault.svc.cluster.local;.upstream_rq_total`).
  Il primo prefisso, con il punto finale, non trovava niente: corretto e
  riapplicato.
- **Verificato sul cluster (12 nov):**
  - `istioctl analyze` senza problemi; `proxy-config` di edizioni con tutti i
    valori. La route di edizioni ha `previous_hosts`: il retry va sull'altro
    pod. Il gateway ha solo `altri`: nessun timeout, 2 retry;
  - 20 chiamate da edizioni: 200, divise 12 e 8 tra i pod, `mutual_tls`;
  - ricette a zero repliche: 503 `no healthy upstream` in 3 ms. Riportato a
    2 repliche;
  - memoria: **4,82 GiB su 8**.
- **Prove per il passo 4**, con oggetti temporanei già tolti (un
  VirtualService con `fault`, due EnvoyFilter, un container effimero con curl
  nel pod di edizioni):
  - **`fault.abort` nel VirtualService non apre il circuito.**
    - Il fault agisce nel sidecar di edizioni, prima di scegliere un pod: 8
      risposte 503, ma `upstream_rq_total` fermo e `ejections_active: 0`.
    - Il 503 lo inventa il sidecar di chi chiama, e ricette non è mai stato
      chiamato.
  - **`fault.delay` nel VirtualService non lo ferma il timeout di 1,8 s**: 3 s
    di ritardo, poi 200. A fermarlo sarebbe solo il timeout di edizioni
    (2 s).
  - **Lo stesso filtro di Envoy, `envoy.filters.http.fault`, sul sidecar di
    ricette (EnvoyFilter in entrata) funziona:**
    - con un abort 503: dopo 3 richieste i due pod sono esclusi
      (`ejections_active: 2`, `OUTLIER CHECK FAILED`). Per circa 1 s passano
      ancora delle richieste: Envoy raccoglie gli aggiornamenti di stato in
      finestre di 1 s. Poi `no healthy upstream` in 1-2 ms, senza chiamare
      ricette (`upstream_rq_total` fermo, `upstream_cx_none_healthy` che
      sale);
    - dopo 30 s i pod sono riammessi. Con il guasto ancora attivo vengono
      riesclusi per 60 s; tolto il guasto, 200;
    - con un ritardo di 1,5 s: due 504 `upstream request timeout` a 1,6 s (due
      tentativi da 0,8 s), poi il circuito aperto. I timeout contano come
      errori 5xx;
    - le probe non passano da Envoy (le manda l'agente da 127.0.0.6): il
      guasto non rende i pod NotReady.
- **Documentazione:**
  - `k8s/README.md`, la sezione «Istio: circuit breaker su Edizioni → Ricette»:
    - gli oggetti;
    - la tabella timeout dell'applicazione / timeout del mesh, e chi decide
      cosa;
    - che cosa succede nei vari casi;
    - comandi, verifiche e percorsi nella dashboard.
  - Sempre in `k8s/README.md`:
    - schema e tabella dei file;
    - diciotto pod nella demo completa;
    - Ricette spento con il 503 immediato;
    - due problemi frequenti;
    - tre scelte e limiti.
- **Correzioni a cose rimaste indietro dal passo 1:**
  - `docs/demo-storia-marco.md`, Ricette spento: con Istio il 503 arriva
    subito, con il messaggio «Ricette ha risposto in modo inatteso…», non dopo
    2 s. Riaccensione con 2 repliche;
  - `docs/demo-storia-giulia.md`: i pod `2/2`;
  - `README.md`: il circuit breaker non «arriverà con Istio», c'è (righe
    toccate: solo le due frasi; la riga 7 dell'utente resta fuori).
- **Proposte:**
  - `CatalogoRicetteRest` tratta un 503 o 504 di Envoy come «risposta
    inattesa»: si potrebbero trattare 502, 503 e 504 come «non disponibile»
    (edizioni 0.7). Il suo Javadoc dice ancora che il circuit breaker
    «arriverà con Istio». **Fatto il 13 novembre**, vedi
    [Il messaggio di edizioni](#il-messaggio-di-edizioni-edizioni-07);
  - una ServiceAccount per servizio, dal passo 2: si fa dopo il merge, con le
    AuthorizationPolicy.

### Passo 4: la demo con i guasti

- **Scelta:** i guasti stanno dalla parte di Ricette. Al passo 3 si era visto
  che il `fault` del VirtualService agisce nel sidecar di chi chiama e non
  apre il circuito. Avevo proposto l'EnvoyFilter, e l'utente ha detto di
  andare avanti con tutti i passi.
- **`k8s/istio/demo/`**, fuori da ogni kustomization:
  - `guasto-503.yaml`, `guasto-lento.yaml` (1,5 s) e `guasto-un-po-lento.yaml`
    (0,5 s):
    - sono EnvoyFilter con lo stesso nome, `guasto-ricette`;
    - aggiungono `envoy.filters.http.fault` al sidecar di Ricette, in
      entrata;
    - valgono solo sui pod con la label `ginvault/guasto=si`, che si mette al
      volo, su un pod o su tutti e due;
  - `senza-outlier-detection.yaml`: la DestinationRule con gli stessi
    timeout, retry e connectionPool, ma senza circuit breaker;
  - `vs-fault-abort.yaml` e `vs-fault-delay.yaml`: il VirtualService vero più
    il `fault` di Istio, per mostrare che cosa non fa;
  - ognuno si torna indietro con `kubectl apply -k k8s/istio/` o
    `kubectl delete envoyfilter guasto-ricette`.
- **`docs/demo-istio.md`:**
  - prima di cominciare: il client è un container effimero con curl nel pod
    di edizioni, e ci sono quattro funzioni PowerShell (`Chiamate`, `Stato`,
    `Ricevute`, `Endpoint`);
  - sidecar e mTLS in breve, poi la configurazione;
  - un pod guasto;
  - senza circuit breaker;
  - con il circuito aperto;
  - la richiusura dopo 30 s;
  - la coda piena;
  - perché non basta il `fault` del VirtualService;
  - dal browser con il login, facoltativo;
  - pulizia, riepilogo e la tabella delle statistiche di Envoy.
- **Verificato sul cluster (12 nov)**, comandi PowerShell compresi:
  - **un pod guasto:**
    - 12 risposte 200 su 12: 3 retry, poi il pod escluso;
    - la label letta al volo da istiod;
  - **Ricette lento, senza outlier detection:** 8 risposte 504 su 8, tutte
    dopo circa 1,62 s; Ricette riceve 16 chiamate, 2 a richiesta;
  - **Ricette lento, con il circuit breaker:**
    - 4 risposte 504, poi `no healthy upstream` in circa 1 ms;
    - con altre 20 chiamate i contatori di Ricette e `upstream_rq_total` sono
      fermi, mentre `upstream_cx_none_healthy` sale di 20;
  - **richiusura:** esclusione alle 02:24:32 circa (ora UTC dei pod), di
    nuovo 200 alle 02:25:02, cioè dopo 30 s;
  - **coda:** 25 richieste insieme contro Ricette a 0,5 s danno 15 risposte
    200 e 10 risposte 503, con `upstream_rq_pending_overflow` a +10, nessuna
    esclusione e nessun retry. Anche senza guasto 25 richieste nello stesso
    istante ne fanno traboccare 3;
  - **`fault` del VirtualService:**
    - abort: 10 risposte 503 in 1 ms, Ricette mai chiamato, 0 esclusioni;
    - delay: 3 s di ritardo e poi 200, con `curl -m 2` resa dopo 2 s;
  - **pod di Ricette:** sempre `2/2 Ready`, 0 riavvii. Le probe le manda
    l'agente da 127.0.0.6, senza passare da Envoy;
  - **alla fine:**
    - nessun EnvoyFilter e nessuna label `ginvault/guasto`;
    - `kubectl diff -k k8s/` vuoto;
    - 18 pod Ready;
    - dall'Ingress `/`, `/soci` e i sei `/health` 200, un'API 401;
    - memoria **4,89 GiB su 8**.
- **Documentazione:**
  - `k8s/README.md`:
    - la riga `istio/demo/` nella tabella dei file;
    - «Provare i guasti» nella sezione del circuit breaker;
    - il puntatore alla demo in «Demo per l'esame»;
    - tre problemi frequenti, due scelte e limiti (i limiti del
      connectionPool, l'EnvoyFilter);
  - il link alla demo nel `README.md`;
  - un commento in `kustomization.yaml` e in `circuit-breaker-ricette.yaml`.
- **Altri numeri rimasti indietro, corretti:**
  - `k8s/README.md`: `2/2` di magazzino senza Kafka, edizioni `1/2` senza
    database, gli 11 sidecar di `proxy-status`, `0/1` o `1/2` nei problemi
    frequenti;
  - le demo di Elena e di Marco: 18 pod, `2/2`.
- **Dal browser, con il login:** fatto dall'utente il 13 novembre, funziona.

### Il messaggio di edizioni (edizioni 0.7)

Secondo commit della PR #7, su richiesta dell'utente del 13 novembre.

- **`CatalogoRicetteRest`:**
  - 502, 503 e 504 (`HttpServerErrorException.BadGateway`,
    `ServiceUnavailable` e `GatewayTimeout`) diventano «Ricette non è
    disponibile in questo momento: l'edizione non è stata creata. Riprova tra
    poco.»; per la POST `/utilizzo`, «Ricette non è disponibile e non ha
    confermato l'utilizzo della formulazione…»;
  - prima erano «Ricette ha risposto in modo inatteso…», che resta per il 500
    vero, per i 401 e 403 e per il JSON illeggibile;
  - nel log la causa, per esempio `503 Service Unavailable: "no healthy
    upstream"`;
  - per Marco non cambia niente: sempre 503 con `Retry-After: 5`, nessuna
    edizione creata. Cambia solo il testo;
  - il Javadoc ora dice che il circuit breaker lo fa Istio, con i numeri della
    DestinationRule e del VirtualService.
- **`CatalogoRicetteRestTest`:** un test parametrico per 502, 503 e 504, sulla
  GET della formulazione e sulla POST `/utilizzo`.
- **Immagine `edizioni:0.7`:**
  - `k8s/edizioni.yaml`;
  - il comando di build e la tabella in `k8s/README.md`;
  - l'elenco delle immagini in `k8s/README.md` e nella demo di Giulia.
- **Documentazione:**
  - `k8s/README.md`: il testo per ogni caso nella sezione del circuit
    breaker; tolto il limite «il messaggio di edizioni»;
  - `README.md`: una riga nella tabella dei casi di Edizioni chiama Ricette, e
    una frase sul circuit breaker (la riga 7 dell'utente resta fuori);
  - `docs/demo-storia-marco.md`, Ricette spento: il nuovo messaggio;
  - `docs/demo-istio.md`, sezione 9: il messaggio vero di edizioni, quello che
    il front-end mostra dal Problem Detail. Prima c'era scritto
    «momentaneamente fermo», che è il testo di riserva del front-end per un
    503 senza Problem Detail.
- **Verificato (13 nov):**
  - 142 test di edizioni verdi (erano 139), con Maven in Docker;
  - `edizioni:0.7` costruita con `minikube image build`, `kubectl apply -k k8s/`;
  - il pod `2/2`, avviato in circa 10 s;
  - da edizioni a ricette `/health` 200, attraverso il sidecar;
  - nessun EnvoyFilter, `kubectl diff -k k8s/istio/` vuoto;
  - dall'Ingress `/`, `/soci` e i sei `/health` 200, un'API 401.
- **Non verificato sul cluster:** il nuovo testo con un guasto vero, perché
  serve la POST di Marco con il login. Lo coprono i test.

## Plus 2: il consumer Kafka scalato

Richiesta del 14 dicembre, con le scelte dell'utente:
- **Edizioni non si scala:** ha la SAGA e l'outbox, il rischio non vale.
- **Produzione a 2 repliche,** 1 consumer per pod e 3 partizioni.
- **Prima** verificare che il publisher dell'outbox di Produzione sia sicuro
  con 2 repliche; se non lo è, sistemarlo con un test.
- **`docs/demo-kafka-scalato.md`** con due esempi:
  - Notifiche, le partizioni divise tra i due pod;
  - Produzione: le partizioni divise, un pod cancellato e il
    ribilanciamento senza perdere messaggi, le consegne della stessa
    edizione in ordine grazie alla chiave.
- **Comandi PowerShell e dashboard;** README e stato dei lavori; commit, PR e
  merge alla fine.

| # | Passo | Stato |
|---|---|---|
| 0 | Commit di questo file dopo la PR #8, PR #9 unita con merge commit | ✅ `4096060`, merge `35db3d1` |
| 1 | Il publisher dell'outbox con 2 repliche: verifica e test | ✅ PR #10 |
| 2 | Produzione a 2 repliche, 1 consumer per topic in ogni pod | ✅ PR #10 |
| 3 | `docs/demo-kafka-scalato.md`, provata sul cluster | ✅ PR #10 |
| 4 | README, `docs/eventi.md`, le altre demo, questo file | ✅ PR #10 |

### Il publisher dell'outbox con due repliche

- **Era già sicuro.** `PubblicatoreOutbox` fa ogni giro in una transazione
  con `pg_try_advisory_xact_lock`: con due repliche ne lavora una sola, e
  l'altra salta il giro. PostgreSQL libera il blocco dopo che il commit è
  visibile. In READ COMMITTED la replica successiva legge l'outbox con uno
  snapshot preso dopo aver ottenuto il blocco: vede le righe già segnate e
  non le rimanda.
- **Mancava un test che lo provasse.** Ora c'è, in `ProduzioneIntegrazioneTest`:
  `dueReplicheInsiemeMandanoOgniEventoDellOutboxUnaVoltaSolaEInOrdine`.
  - 40 righe di outbox con la stessa chiave, scritte in una transazione;
  - due thread chiamano `pubblica()` nello stesso istante, ognuno nella sua
    transazione, come due pod;
  - c'è anche il publisher schedulato, un terzo concorrente;
  - poi si legge `produzione.eventi` fino alla fine: i 40 eventi ci sono
    una volta sola, nell'ordine in cui sono stati scritti.
- **La controprova:** con il blocco tolto per un momento
  (`if (false && ...)`), lo stesso test fallisce, «some elements were not
  expected»: eventi mandati due volte. Poi il file è tornato com'era.
- **Test:** produzione 68 su 68 (erano 67).
- Il resto, già a posto:
  - i consumer sono idempotenti (`evento_elaborato`, `event_id` chiave
    primaria);
  - il piano ha `@Version`;
  - le policy guardano la label e la ServiceAccount, non il pod.

### Produzione a due repliche

- **`k8s/produzione.yaml`:** `replicas: 2` e, nella ConfigMap,
  `SPRING_KAFKA_LISTENER_CONCURRENCY: "1"`. In `application.yml` restano 3
  consumer, per Compose; c'è solo un commento in più, l'immagine resta
  `produzione:0.4`.
- **Perché 1 consumer per pod:** con 3 per pod e 3 partizioni il secondo pod
  resterebbe senza partizioni.
- **Applicato** con `kubectl apply -n ginvault -f k8s/produzione.yaml` (non
  `-k`, per non far ripartire il Job `kafka-topic`), poi
  `kubectl rollout restart`: il pod vecchio aveva ancora 3 consumer.
- **Memoria:** da 4,85 a 5,48 GiB su 8.
- **`k8s/edizioni.yaml`, solo un commento:** diceva che edizioni si potrebbe
  scalare; ora dice perché resta a una replica. Oltre alla SAGA e
  all'outbox, ha il job `ScadenzaPrenotazioni`, che con due repliche
  girerebbe in tutti e due i pod. Per lo stesso motivo la demo
  «Scalabilità» di `k8s/README.md` ora usa produzione.

### La demo, provata sul cluster (14 dicembre)

- **Notifiche:** 6 partizioni, 3 a pod; nel log di ognuno
  `Nel gruppo "notifiche": ...`.
- **Produzione:** per topic 2 partizioni a un pod, 1 all'altro.
- **La chiave:** 5 consegne di lavanda, tutte su `magazzino.eventi-1`,
  offset di fila, stesso pod, nel piano nello stesso ordine.
- **Il ribilanciamento:**
  - 20 consegne, una ogni 1,5 s circa;
  - dopo la sesta, cancellato il pod che legge la partizione 1;
  - in 0,1-0,4 s il pod rimasto ha preso le 3 partizioni;
  - il pod nuovo è entrato nel gruppo dopo 10-20 s;
  - nel piano 20 consegne su 20, nessuna doppia, nello stesso ordine;
  - lag 0, niente in `produzione.dlt`.

  Provato due volte. Nel primo giro la partizione di lavanda è rimasta al
  pod vecchio, nel secondo è passata al nuovo: l'ordine è restato in tutti e
  due.
- **Tutta la demo** l'ho rilanciata da una sessione nuova, con le funzioni
  e i comandi così come sono scritti; le uscite nel documento sono quelle di
  quel giro.
- **La pulizia** toglie i piani della demo (le edizioni con l'id
  `00000000-0000-4000-8000-...`) e la loro riga nella proiezione di
  Notifiche.
  - Finché ci sono, i piani si vedono nel back-office di Marco e nei nuovi
    ordini di Elena (`GET /piani` li elenca tutti).
  - I messaggi restano nei topic, già letti, e `evento_elaborato` ne tiene
    gli id: riletti si scarterebbero.
- **Le consegne della demo sono complete** (3 kg su 3): la resa resta 12 kg,
  quindi nessuna `ResaRicalcolata` arriva a Edizioni.

### Scoperte

- **Da PowerShell 5.1 allo stdin di `kubectl exec`** i byte arrivano con un BOM
  UTF-8 davanti alla prima riga e `\r\n` in fondo a ogni riga, qualunque sia
  `$OutputEncoding`.
  - Nella prima prova la prima consegna aveva come chiave `\uFEFFlavanda`,
    ed è finita in un'altra partizione.
  - Ora i messaggi passano in base64, come argomento, e si decodificano
    dentro `kafka-0`.
  - In più PowerShell 5.1 non manda le righe man mano: le raccoglie e le
    scrive alla fine.
- **Il Kafka del cluster, prima del 14 dicembre, non aveva mai ricevuto un
  messaggio:** segmenti vuoti dal 7 novembre, outbox vuote. Non si è perso
  niente; nessun flusso a eventi era passato dal cluster. I primi eventi
  sono di stasera: prenotazioni e pagamenti alle 22:03 e alle 22:05, e
  un'edizione da 60 kg di lavanda alle 22:10. Probabilmente l'utente stava
  usando il sito mentre preparavo la demo.
- **Gli strumenti di Kafka** girano dentro `kafka-0`, che ha un limite di 1 GiB
  con il broker a `-Xmx512m`: nella demo hanno `KAFKA_HEAP_OPTS=-Xmx128m`.

## Identità e AuthorizationPolicy

Richiesta del 3 dicembre, con le stesse regole di lavoro: un passo alla volta,
stop per l'ok, commit solo su richiesta, `.env` mai letto, test busybox dopo
ogni modifica alle policy. Dopo l'ok al passo A: B, C e D di fila e un commit
unico alla fine, `739c914`, nella PR #8 (merge `18e7fc0`).

| # | Passo | Stato |
|---|---|---|
| 0 | Pulizia: la `c` in `DettaglioOrdine.tsx`, la riga 7 del `README.md`; merge della PR #7; branch `authz` | ✅ fatto |
| A | Identità: una ServiceAccount per microservizio, `automountServiceAccountToken: false`; con istioctl un ID SPIFFE diverso per ogni pod | ✅ `739c914` |
| B | Deny-by-default: una AuthorizationPolicy che nega tutto, più le ALLOW per le chiamate previste (ingress-nginx, gateway, edizioni → ricette, produzione → magazzino:9084, WebSocket di notifiche, probe) | ✅ `739c914` |
| C | Prova: una chiamata non prevista riceve 403 `RBAC: access denied`; le demo di Marco, Elena, Giulia e Istio funzionano; `docs/demo-authz.md` | ✅ `739c914` |
| D | Documentazione: «chi può chiamare chi», NetworkPolicy contro AuthorizationPolicy, la dashboard; questo file | ✅ `739c914` |

### Pulizia e merge della PR #7

- **`frontend/src/pagine/acquisti/DettaglioOrdine.tsx`:** tolta la `c` di
  troppo (`cimport`). Era solo nella copia di lavoro, mai committata: dopo la
  correzione il file è identico a quello in `main`, quindi non serve un commit
  su `authz`.
- **`README.md`:** `git restore`, la riga 7 dell'utente annullata su sua
  richiesta. Era l'unica differenza.
- **Front-end:** 106 test su 106 verdi, `npm run build` riuscita (l'avviso sui
  chunk oltre 500 kB c'era già).
- **PR #7:** l'ultimo commit era ancora `ced8654`, la PR senza conflitti.
  `gh pr merge 7 --merge`, con il controllo dello SHA: merge commit
  `3b592e5`. Poi `main` aggiornato e il branch `authz`.

### Passo A: una ServiceAccount per servizio

- **`k8s/serviceaccount.yaml`**, nel kustomization:
  - otto ServiceAccount: gateway, frontend, edizioni, ricette, produzione,
    magazzino, pagamenti, notifiche;
  - tutte con `automountServiceAccountToken: false`: nessun servizio usa
    l'API di Kubernetes (controllato nel codice: nessun client Kubernetes,
    nessuna lettura del token);
  - il sidecar non ne ha bisogno: per il certificato usa il suo token nel
    volume `istio-token`.
- **Gli otto Deployment:** `serviceAccountName: <nome>` nel template del pod.
- **Restano su `default`:** i sei database, Kafka e il Job dei topic, che non
  hanno il sidecar.
- **Sul cluster:**
  - prima, memoria a **4,64 GiB su 8**;
  - le ServiceAccount con `kubectl apply -f`;
  - i Deployment uno alla volta (`kubectl apply -f k8s/<servizio>.yaml -n
    ginvault`, poi `rollout status`). Tutti insieme sarebbero stati fino a 8
    pod in più nello stesso momento;
  - dopo, **4,90 GiB**.
- **Verificato (3 dic):**
  - 18 pod Ready, ognuno dei microservizi con la sua ServiceAccount;
  - nel container di edizioni `/var/run/secrets/kubernetes.io/serviceaccount`
    non esiste; nel sidecar c'è `istio-token`;
  - **con istioctl**, dal certificato di ognuno degli 11 sidecar
    (`istioctl proxy-config secret`, il *Subject Alternative Name*): un ID
    SPIFFE diverso per ogni servizio, da `.../sa/gateway` a
    `.../sa/notifiche`;
  - dalla parte di chi riceve: il sidecar di ricette vede edizioni come
    `spiffe://cluster.local/ns/ginvault/sa/edizioni` e il gateway come
    `.../sa/gateway`, tutti e due in `mutual_tls`;
  - `istioctl proxy-status`: 11 sidecar sincronizzati;
  - **i percorsi delle demo:**
    - dall'Ingress `/`, `/soci` e i sei `/health` 200, un'API 401;
    - gRPC produzione → magazzino:9084, da un container effimero con curl nel
      pod di produzione: `grpc-status: 16` (manca il JWT) con
      `server: envoy`;
    - WebSocket dal pod del gateway a `notifiche:8086/avvisi`: `101` da
      Envoy, poi la chiusura 4401 «JWT mancante o non valido»;
  - `kubectl diff -k k8s/`: solo il Job `kafka-topic`, che si cancella da solo
    dopo l'esecuzione.
- **Documentazione:**
  - `k8s/README.md`:
    - la riga di `serviceaccount.yaml` nella tabella dei file;
    - la sezione nuova «Istio: identità e AuthorizationPolicy», per ora con
      le identità: la funzione PowerShell `Identita` e le metriche di ricette;
    - corretti i punti che dicevano «tutti i pod usano la ServiceAccount
      `default`»: NetworkPolicy, mTLS, scelte e limiti;
  - un commento in `istio/peer-authentication.yaml` e in `docs/demo-istio.md`.
- **Dashboard:** il percorso **Cluster → Service Accounts** l'ho
  controllato al passo D.

### Passo B: deny-by-default

- **La richiesta dell'utente per ingress-nginx:**
  - su frontend e gateway accettare le richieste senza principal, solo sulle
    porte in `PERMISSIVE`;
  - la NetworkPolicy garantisce che lì arrivi solo il namespace
    `ingress-nginx`;
  - un'alternativa migliore andava spiegata prima di applicarla.
- **Applicata la sua soluzione.** Le alternative non mi sembrano migliori qui:
  - **sidecar nel controller:** l'addon di Minikube si riapplica a ogni
    `minikube start`, servono le annotazioni `service-upstream` e
    `upstream-vhost`, e c'è un sidecar in più;
  - **ingress gateway di Istio:** un Deployment in più e l'Ingress da
    riscrivere;
  - **`ipBlocks`:** l'IP del controller cambia.
- **Una precisazione** sulla premessa «la NetworkPolicy garantisce», scritta
  nel README e nei commenti:
  - vale intera per il front-end;
  - sul gateway la NetworkPolicy fa entrare anche i pod con la label dei
    microservizi, per la JWKS. Un pod con quella label ma senza sidecar
    arriva quindi in chiaro alla 8080 del gateway, come un browser (401 senza
    sessione), ma non va oltre: i servizi accettano solo l'identità del
    gateway;
  - lo stesso vale per il container `istio-proxy`.
- **`k8s/istio/authorization-policy.yaml`**, nel kustomization di
  `k8s/istio/`:
  - `nega-tutto`: `spec: {}`, nessun selector;
  - `verso-frontend`: `notPrincipals: ["*"]` sulla 8080;
  - `verso-gateway`:
    - `notPrincipals: ["*"]` sulla 8080;
    - le sei identità dei servizi, solo `GET /.well-known/jwks.json`;
  - `verso-edizioni` (8081), `verso-produzione` (8083), `verso-pagamenti`
    (8085), `verso-notifiche` (8086, anche il WebSocket): solo `sa/gateway`;
  - `verso-ricette` (8082): `sa/gateway` e `sa/edizioni`;
  - `verso-magazzino`: `sa/gateway` sulla 8084, `sa/produzione` sulla 9084.
- **Le chiamate previste** le ho ricavate dalle ConfigMap (`*_URI`,
  `JWKS_URI`, `MAGAZZINO_GRPC`) e dal codice: niente webhook in entrata, gli
  altri flussi passano da Kafka o escono verso Stripe.
- **Le porte** sono quelle dei container (frontend 8080, non la 80 del
  Service).
- **Prima di applicare:** `kubectl apply -k k8s/istio/ --dry-run=server` e
  `istioctl analyze`, senza problemi.
- **Commenti** in `istio/peer-authentication.yaml` e in
  `networkpolicy-frontend-gateway.yaml`: le AuthorizationPolicy contano su
  quelle policy.

### Passo C: le prove e `docs/demo-authz.md`

- **Verificato (3 dic)**, con container effimeri con `curl` nei pod dei
  servizi (le chiamate escono con l'identità del pod):
  - **previste, tutte passano:**
    - edizioni → ricette 200;
    - gateway → i sei `/health` 200;
    - i sei servizi → JWKS del gateway 200;
    - gRPC produzione → magazzino:9084 `grpc-status 16` (lo dà magazzino:
      manca il JWT);
    - WebSocket gateway → notifiche `101`;
  - **non previste, subito `403 RBAC: access denied`:**
    - ricette e produzione → magazzino:8084;
    - ricette → edizioni;
    - edizioni → notifiche, anche il WebSocket;
    - edizioni → gateway `/api/ricette/health`;
  - **pod di prova** con il sidecar, la ServiceAccount `prova` e la label dei
    microservizi (`k8s/istio/demo/pod-di-prova.yaml`): 403 verso edizioni,
    ricette e la JWKS del gateway. La NetworkPolicy del gateway lo faceva
    passare;
  - **label contro identità sul gRPC:**
    - un pod con la label di produzione e l'identità `prova`
      (`k8s/istio/demo/finta-produzione.yaml`, readiness sempre falsa, così
      non entra nel Service): `grpc-status 7`, `RBAC: access denied`;
    - da ricette, senza la label, la NetworkPolicy ferma la connessione: dopo
      30,2 s `grpc-status 14`, «connection timeout» (3 tentativi da 10 s);
  - **metriche:** i 403 in `istio_requests_total` del sidecar che riceve,
    con il `source_principal` di chi ha chiamato;
  - **dall'Ingress:**
    - `/`, `/soci` e i sei `/health` 200, un'API 401;
    - il login Google con `redirect_uri=http://localhost/...`;
    - il WebSocket senza login 401 dal gateway;
    - `/.well-known/jwks.json` dall'Ingress è la pagina del front-end, non la
      JWKS: non è esposta;
  - **test busybox completo:** stessi risultati di prima, perché le
    NetworkPolicy non sono cambiate. La JWKS dal container `istio-proxy`
    risponde ancora: arriva in chiaro, senza identità, come l'Ingress;
  - **probe:** `kubectl rollout restart deployment/ricette`, i pod nuovi
    Ready. La readiness è riscritta su `15020 /app-health/ricette/readyz`;
  - **demo di Istio con le policy:**
    - un pod guasto: 8 risposte 200 su 8, con 2 retry;
    - tutti e due i pod guasti: circuito aperto, `no healthy upstream` in 1-2
      ms;
    - dopo la pulizia di nuovo 200, `ejections_active` 0;
  - **demo di Marco, Elena e Giulia:** provati senza login i loro percorsi
    tra i servizi (tabella nella sezione 8 di `docs/demo-authz.md`). Il giro
    dal browser con il login l'ha rifatto l'utente il 3 dicembre, con le
    policy attive: funziona;
  - **alla fine:**
    - pod di prova e ServiceAccount `prova` cancellati, nessun EnvoyFilter;
    - `kubectl diff -k k8s/istio/` vuoto, `kubectl diff -k k8s/` solo il Job
      `kafka-topic`;
    - 18 pod Ready;
    - memoria **5,31 GiB su 8**: i container effimeri e i pod di prova;
      prima delle policy 4,90.
- **`docs/demo-authz.md`:**
  - le funzioni PowerShell `Client`, `Chiama`, `Grpc`, `WebSocket`,
    `Negate`;
  - le identità e le policy;
  - le chiamate previste, quelle non previste, il pod di prova;
  - i due livelli;
  - l'Ingress, le probe, le quattro demo;
  - la pulizia e il riepilogo.

  I comandi li ho rilanciati così come sono scritti, da una sessione nuova.

### Passo D: la documentazione

- **`k8s/README.md`:**
  - la sezione «Istio: identità e AuthorizationPolicy»:
    - deny-by-default;
    - la tabella «chi può chiamare chi»;
    - l'Ingress Controller senza identità e le alternative scartate;
    - che cosa non passa dalle policy: database e Kafka, che restano protetti
      dalle NetworkPolicy, le probe, `kubectl exec` e `port-forward`;
    - la tabella NetworkPolicy contro AuthorizationPolicy;
    - i comandi e la dashboard;
  - l'introduzione e lo schema;
  - la tabella dei file, il commento di `apply -k k8s/istio/`;
  - le sezioni NetworkPolicy e mTLS;
  - quattro problemi frequenti, tre scelte e limiti;
  - la demo per l'esame;
  - la prova del WebSocket, ora dal pod del gateway.
- **La dashboard v2.7.0**, controllata accendendo l'addon per pochi minuti e
  leggendo il menu nel suo codice, poi spento:
  - **Cluster → Service Accounts**;
  - **Cluster → Network Policies**;
  - **Custom Resource Definitions → authorizationpolicies.security.istio.io**;
  - corretto un errore vecchio: il README diceva «Service → Network
    Policies».
- **`README.md`:** lo stato (Istio, le identità, le AuthorizationPolicy;
  database e Kafka protetti dalle NetworkPolicy), il link alla demo, la riga
  sulla porta 9084.
- **`docs/demo-istio.md`:** il client deve stare nel pod di edizioni.

## La storia di Giulia

> Giulia è socia del club. Marco annuncia l'edizione d'estate e Giulia, in
> prelazione, prenota 2 bottiglie e le paga con Stripe. Il raccolto scarso di
> Elena porta la tiratura da 600 a 540: a Giulia arriva l'avviso in diretta, e
> le sue bottiglie, la 112 e la 113, restano sue.

I sette passi, sul branch `storia-giulia`, uniti in `main` con la PR #6
(`1d63dad`):

| # | Passo | Stato |
|---|---|---|
| 1 | Edizioni: stato dell'edizione, prelazione dei soci, prenotazioni, Club finto | ✅ `8443fb6` |
| 2 | Pagamenti con Stripe in modalità test: `pagamenti.comandi` → `pagamenti.esiti`, outbox, consumer idempotente | ✅ `dab4cda` |
| 3 | La SAGA in Edizioni: conferma, annullamento con le bottiglie rilasciate, scadenza, rimborso se il pagamento arriva tardi; alla conferma i numeri di bottiglia, progressivi per edizione | ✅ `926e959` |
| 4 | Notifiche (NestJS): consumer Kafka e WebSocket, `TiraturaRidotta` a chi ha prenotato | ✅ `7b1edf3` |
| 5 | Front-end: l'area soci con i dati veri, le carte di prova, gli avvisi in diretta, senza lista d'attesa | ✅ `33a1597` |
| 6 | Kubernetes: pagamenti e notifiche con i loro DB, NetworkPolicy, chiave Stripe nel Secret | ✅ `f4e7c9d` |
| 7 | Integrazione e demo: `docs/demo-storia-giulia.md`, README | ✅ `a82d44b` |

Le scelte dell'utente (11 novembre):

- **Stripe:** account vero in modalità test. La chiave segreta è già nel
  `.env` come `STRIPE_SECRET_KEY`, e non si legge.
- **Pagamento lato server** con le carte di prova `pm_card_visa` (va a buon
  fine) e `pm_card_chargeDeclined` (rifiutata), scelte da un menu.
- **Numeri di bottiglia alla conferma:** progressivi per edizione, senza buchi
  né doppioni anche con conferme simultanee, con un test di concorrenza. La
  storia finisce con le bottiglie 112 e 113.
- **Lista d'attesa fuori:** dall'area soci si toglie.

### Passo 1: prelazione e prenotazioni (`8443fb6`)

- **Stato dell'edizione** (`StatoEdizione`):
  - `IN_PRELAZIONE` dall'annuncio, per 7 giorni: prenotano solo i soci;
  - poi `IN_VENDITA`, e `ESAURITA` quando la quota ONLINE è tutta prenotata;
  - non si salva: si calcola dall'orologio e dalle quote, così la prelazione
    finisce da sola, senza un giro periodico;
  - il distillatore può aprire la vendita prima (`POST /edizioni/{id}/vendita`),
    utile anche in demo.
- **L'annuncio resta:** tiratura, kg e quote annunciati (`tiratura_annunciata`,
  `botanica_annunciata_kg`, tabella `quota_annunciata`). I ricalcoli non li
  toccano: i soci vedranno «da 600 a 540». Nelle edizioni create prima sono
  vuoti, e quelle edizioni risultano già in vendita.
- **Club finto** (`ClubPreimpostato`, il mock del piano):
  - 7 giorni di prelazione e al massimo 2 bottiglie per socio;
  - il ritiro è una masterclass in distilleria, il primo sabato dopo almeno sei
    settimane dall'annuncio, dalle 18 alle 20 (annuncio l'8 luglio → sabato
    22 agosto).
- **Prenotazione:** un aggregato a parte (tabella `prenotazione`), che si
  riferisce all'edizione per id.
  - Nasce solo da `Edizione.prenota`, in attesa di pagamento, con scadenza a
    15 minuti. Le bottiglie escono subito dalla quota.
  - In prelazione: solo i soci, dalla quota SOCI, a 45 €.
  - Dopo: soci e clienti, dalla quota ONLINE, a 52 €, al massimo 6 a persona.
  - Il limite per persona conta le prenotazioni non annullate dello stesso canale.
- **Concorrenza:** chi prenota legge l'edizione con il blocco della riga
  (`EdizioneRepository.findPerModifica`, `PESSIMISTIC_WRITE`). Le prenotazioni
  della stessa edizione vanno in fila, e bottiglie libere e limite per persona
  tornano anche con molte richieste insieme.
- **API** (dal gateway, sotto `/api/edizioni`):
  - `POST /edizioni/{id}/prenotazioni` per SOCIO e CLIENTE, corpo `{"bottiglie": 2}`;
  - `GET /prenotazioni` e `GET /prenotazioni/{id}`: solo le proprie (404 per
    quelle degli altri);
  - `GET /regole-di-vendita` per tutti i ruoli;
  - la lettura delle edizioni è aperta anche a SOCIO e CLIENTE;
  - i rifiuti sono 409 con `motivo`: `PRELAZIONE_DEI_SOCI`,
    `LIMITE_PER_PERSONA`, `QUOTA_ESAURITA`.
- **Configurazione:** `edizioni.vendita.*` in `application.yml` (prezzi,
  bottiglie per cliente, tempo per pagare). Compose e K8s non cambiano.
- **Verificato (11 nov):** 114 test di edizioni verdi, 34 nuovi:
  - `PrenotazioneTest` (dominio): prelazione, vendita online, limiti, quota
    esaurita, annuncio conservato dopo il ricalcolo;
  - `ClubPreimpostatoTest`: annuncio l'8 luglio → masterclass del 22 agosto alle
    18 (+02:00), d'inverno +01:00;
  - `PrenotazioniControllerTest`: ruoli, acquirente dal `sub` e dal ruolo SOCIO,
    400, 409 con il motivo, 404;
  - `PrenotazioniIntegrazioneTest` (PostgreSQL e Kafka veri): la storia di
    Giulia via HTTP e due prove di concorrenza. 12 clienti insieme per 5
    bottiglie online: 5 prenotazioni, 7 `QuotaEsaurita`, prenotate = 5. Lo
    stesso socio con 4 richieste insieme: 2 riescono, 2 oltre il limite.
  - Nel log SQL il blocco è `select ... from edizione ... for no key update`.
  - **Non fatto:** immagine `edizioni:0.6` e cluster (si aggiornano con i
    passi di Kubernetes e integrazione).

### Passo 2: Pagamenti con Stripe (`dab4cda`)

- **Il flusso:** Edizioni (dal passo 3) manda un comando su
  `pagamenti.comandi`; Pagamenti chiama Stripe e pubblica l'esito su
  `pagamenti.esiti` con l'outbox. Chiave: l'id della prenotazione. I contratti
  sono in [`docs/eventi.md`](eventi.md#i-messaggi-della-storia-di-giulia).
  - `RichiestaPagamento` → `PagamentoRiuscito` o `PagamentoFallito`;
  - `RichiestaRimborso` → `RimborsoEseguito`. Serve al passo 3 (pagamento
    arrivato a prenotazione scaduta), ma è già qui: così Pagamenti è completo.
- **Stripe** (`PagamentiStripe`, SDK `stripe-java` 34.1.0):
  - un PaymentIntent creato e confermato dal server (`confirm=true`, niente
    redirect), importo in centesimi;
  - `pm_card_visa` → riuscito; `pm_card_chargeDeclined` → `CARTA_RIFIUTATA`,
    `generic_decline`; una carta che chiede il 3D Secure →
    `AUTENTICAZIONE_RICHIESTA`;
  - chiave di idempotenza `ginvault-pagamento-<prenotazione>` (e
    `ginvault-rimborso-<prenotazione>`): un comando rielaborato non addebita
    due volte;
  - 2 s per connettersi, 10 s per la risposta, nessun nuovo tentativo dentro
    l'SDK. Rete giù, 5xx, 429 o chiave sbagliata → si riprova (1, 2, 4, 8 s),
    poi `pagamenti.dlt`;
  - a Stripe vanno solo gli id (metadata `prenotazioneId`, `edizioneId`), non
    chi ha prenotato;
  - la chiave arriva da `STRIPE_SECRET_KEY` e non va mai nei log. Una chiave
    live fa fallire l'avvio; senza chiave il servizio parte, con un WARN.
- **Stripe fuori dalla transazione:** prima la chiamata, poi in un solo commit
  il pagamento, la riga di outbox e il comando elaborato.
- **Doppioni fermati tre volte:** `comando_elaborato` (stesso `eventId`); un
  pagamento per prenotazione (UNIQUE `prenotazione_id`: un altro comando
  ripete l'esito senza richiamare Stripe); la chiave di idempotenza di Stripe.
- **Tabelle:** `pagamento`, `outbox`, `comando_elaborato`.
- **Compose:** i topic `pagamenti.comandi`, `pagamenti.esiti`,
  `pagamenti.dlt`; pagamenti su `kafka-net`, con `KAFKA_BOOTSTRAP` e
  `STRIPE_SECRET_KEY: ${STRIPE_SECRET_KEY:-}`, e parte dopo `kafka-topic`.
  `.env.example` ha la riga `STRIPE_SECRET_KEY=`. Kubernetes al passo 6.
- **Verificato (11 nov):** 44 test di pagamenti, 41 verdi e 3 saltati:
  - `PagamentoTest` (11, dominio);
  - `PagamentiStripeTest` (14, Stripe finto con WireMock): parametri e header
    mandati, 402, 3D Secure, 400, 500, 429, 401 senza la chiave nel messaggio,
    Stripe lento (interrotto a 500 ms, una sola chiamata), chiave vuota, live
    o pubblicabile, rimborso;
  - `PagamentiIntegrazioneTest` (9, PostgreSQL e Kafka veri, Stripe finto):
    - carta buona e carta rifiutata;
    - lo stesso comando due volte: Stripe chiamato una volta;
    - un altro comando per la stessa prenotazione: esito ripetuto;
    - 500 e poi 200: pagato al secondo tentativo, con la stessa chiave;
    - Stripe sempre giù: `pagamenti.dlt` dopo 4 chiamate, nessun pagamento;
    - comandi illeggibili o sconosciuti: subito in `pagamenti.dlt`, e il
      comando buono dopo passa;
    - rimborso; rimborso di un pagamento rifiutato → `pagamenti.dlt`;
  - `SicurezzaTest` (7), come prima;
  - in Compose: pagamenti healthy, i 3 topic creati, il gruppo `pagamenti`
    con 3 consumer, nessun messaggio sui topic veri.
  - **Da fare:** `StripeVeroTest` (3 test contro lo Stripe vero in modalità
    test) è saltato. Nel container `STRIPE_SECRET_KEY` arriva vuota, mentre
    le variabili di GitHub arrivano: nel `.env` la riga di Stripe manca, è
    vuota o ha un altro nome. Si rilancia con
    `docker compose -f pagamenti/stripe-vero.yml --env-file .env run --rm stripe-vero`.

### Passo 3: la SAGA in Edizioni (`926e959`)

- **SAGA orchestrata da Edizioni**, con lo stato nella prenotazione. Il giro
  completo è in [`docs/eventi.md`](eventi.md#la-saga-in-edizioni).
  - `POST /prenotazioni/{id}/pagamento {"metodo": "pm_card_visa"}` → 202.
    Nello stesso commit parte il comando `RichiestaPagamento` (outbox), con
    l'importo in centesimi e la descrizione per la dashboard di Stripe.
  - `PagamentoRiuscito` → `CONFERMATA` con i numeri di bottiglia →
    `PrenotazioneConfermata`.
  - `PagamentoFallito` → `ANNULLATA` (`PAGAMENTO_RIFIUTATO`), le bottiglie
    tornano libere (compensazione) → `PrenotazioneAnnullata`.
  - **Tempo finito:** `ScadenzaPrenotazioni` gira ogni 30 s e annulla
    (`SCADUTA`) le prenotazioni in attesa oltre i 15 minuti, al massimo 100 per
    giro, ognuna nella sua transazione.
  - **Pagamento arrivato tardi:** a prenotazione annullata non la riapre. Parte
    `RichiestaRimborso` (una volta sola), poi `RimborsoEseguito` lo segna.
  - **Pagamento dopo l'ora ma prima della scadenza:** conferma, perché le
    bottiglie erano ancora tenute.
- **Numeri di bottiglia:** il contatore `bottiglie_numerate` nell'edizione
  (`DEFAULT 0`, così ddl-auto aggiunge la colonna anche con righe), assegnati
  in sequenza alla conferma. I numeri sono nella tabella `bottiglia_numerata`,
  con `UNIQUE (edizione_id, numero)`.
- **Regola dei blocchi:** ogni passo che cambia una prenotazione blocca prima
  la riga dell'edizione e solo dopo la legge. Per questo le query
  `edizioneDi` leggono solo l'id dell'edizione, senza caricare la
  prenotazione. Conferme simultanee, scadenza e pagamento della stessa
  prenotazione vanno così in fila.
- **API:**
  - errori: 400 se la carta non è nel menu (con `metodiAccettati`), 404 se non
    è tua, 409 con `motivo` (`PAGAMENTO_GIA_RICHIESTO`, `PRENOTAZIONE_SCADUTA`,
    `PRENOTAZIONE_CHIUSA`);
  - `GET /regole-di-vendita` ha `metodiDiPagamento`;
  - la prenotazione ha `pagamento`, `numeriBottiglia`, `annullamento` e
    `rimborso`.
- **Kafka:**
  - il listener `edizioni-pagamenti` su `pagamenti.esiti`, nel gruppo
    `edizioni`, con idempotenza, retry e `edizioni.dlt` come per le rese;
  - `PrenotazioneNonTrovata` va subito nel dead letter;
  - in `evento_elaborato` l'esito: `CONFERMATA`, `ANNULLATA`,
    `RIMBORSO_RICHIESTO`, `RIMBORSATA` o `GIA_REGISTRATO`.
- **Configurazione** (`edizioni.vendita.*`): `metodi-di-pagamento`,
  `controllo-scadenze-ms`, `scadenze-per-giro`. In Compose i topic c'erano
  già dal passo 2: cambia solo un commento.
- **Verificato (11 nov):** 139 test di edizioni verdi (erano 114), 25 nuovi:
  - `PagamentoDellaPrenotazioneTest` (13, dominio):
    - dopo 111 bottiglie numerate, quelle di Giulia sono la 112 e la 113;
    - un'annullata non lascia buchi nei numeri;
    - carta rifiutata e scadenza liberano le bottiglie;
    - rimborso del pagamento arrivato tardi;
    - esiti ripetuti senza effetto;
    - 409 con i tre motivi;
  - `PrenotazioniControllerTest` (+5): 202, 401/403, 400 senza metodo o con
    una carta fuori menu, 409 con il motivo, 404;
  - `SagaPagamentoTest` (7, PostgreSQL e Kafka veri; la parte di Pagamenti la
    fa il test sui topic dei Testcontainers):
    - Giulia via HTTP: comando letto da `pagamenti.comandi`, esito su
      `pagamenti.esiti`, bottiglie 112 e 113 nell'API e in
      `PrenotazioneConfermata`;
    - la carta rifiutata e la compensazione;
    - la scadenza e poi il rimborso del pagamento tardivo;
    - un esito ripetuto con lo stesso `eventId` o con uno nuovo;
    - gli errori HTTP;
    - un esito sconosciuto subito in `edizioni.dlt`;
    - **concorrenza:** 20 conferme nello stesso istante prendono i numeri da 1
      a 40, senza buchi né doppioni, e ogni prenotazione due numeri vicini.
  - In Compose: edizioni healthy con il nuovo schema (`bottiglie_numerate`
    NOT NULL DEFAULT 0, `bottiglia_numerata` con il vincolo UNIQUE, indice
    `ix_prenotazione_scadenza`). Il database di Compose era vuoto, quindi
    l'aggiunta della colonna a righe esistenti non è stata provata. Compose è
    di nuovo spento.
  - **Non fatto:** il giro con Pagamenti e lo Stripe vero (serve la riga del
    `.env`, vedi passo 2) e l'immagine per il cluster (passo 6).

### Passo 4: Notifiche (`7b1edf3`)

- **Cosa fa:** Notifiche (NestJS) legge `edizioni.eventi` e `pagamenti.esiti`
  nel gruppo `notifiche`, salva gli avvisi nel suo PostgreSQL (`notifiche-db`)
  e li spinge sui WebSocket aperti. Il contratto e il protocollo sono in
  [`docs/eventi.md`](eventi.md#il-consumer-di-notifiche).
- **Avvisi**, in italiano, a chi riguardano:
  - `PrenotazioneConfermata`: l'importo e i numeri ("Le tue bottiglie sono la
    112 e la 113.");
  - `PrenotazioneAnnullata`: carta rifiutata o tempo finito, con la
    spiegazione di Edizioni;
  - `TiraturaRidotta` e `TiraturaAumentata`: a ognuno che ha bottiglie
    confermate dell'edizione, con i suoi numeri ("Le tue bottiglie, la 112 e
    la 113, restano tue.");
  - `RimborsoEseguito`: l'importo restituito;
  - `EdizioneCreata` serve solo alla proiezione (il nome della botanica). Gli
    altri tipi si ignorano.
- **Proiezione** (`edizione`, `prenotazione_confermata`): Notifiche non chiama
  Edizioni. Limite noto: chi ha una prenotazione ancora da pagare non riceve
  l'avviso della tiratura.
- **Consumer:** kafkajs 2.2.4, che con Kafka 4.3 funziona (lo provano i test).
  Le regole dei consumer Spring:
  - una transazione con `evento_elaborato`, l'offset dopo il commit;
  - retry dopo 1, 2, 4 e 8 secondi;
  - `notifiche.dlt` nella stessa partizione, con gli header `kafka_dlt-*`;
  - con Kafka spento il servizio parte e risponde lo stesso: `/health` è UP con
    `"kafka":"NON_COLLEGATO"` e il consumer si ricollega.
- **Fan-out tra repliche:** ogni notifica fa un `NOTIFY` nella sua
  transazione; ogni replica è in `LISTEN` e consegna ai WebSocket che ha lei.
- **WebSocket** `/api/notifiche/avvisi` (adapter `ws` di Nest):
  - il JWT del gateway si verifica all'handshake: 4401 se manca o non è valido;
  - alla scadenza del JWT (5 minuti) si chiude con 4001 e il client si
    ricollega con uno nuovo;
  - messaggi `connesso` (con `nonLette`), `notifica` e `ping` ogni 25 s
    (nginx chiude dopo 60 s di silenzio).
- **REST:** `GET /api/notifiche/notifiche` (le ultime 50 e `nonLette`),
  `POST .../{id}/letta` (204, 404 se è di un altro) e `POST .../lette`. Il
  `ProvaController` provvisorio è tolto.
- **Compose:**
  - `notifiche-db`, con la porta 5446 nell'override;
  - `notifiche` anche su `kafka-net` e `notifiche-db-net`;
  - `notifiche.dlt` tra i topic di `kafka-topic`.
- **Dettagli tecnici:**
  - nel `CMD` c'è `--disable-warning=TimeoutNegativeWarning`: kafkajs chiama
    `setTimeout` con un ritardo negativo e Node 24 lo segnala a ogni volta;
  - il producer del dead letter non è idempotente;
  - `@testcontainers/kafka` funziona solo con le immagini Confluent: i test
    usano `apache/kafka:4.3.0` con un `GenericContainer`.
- **Verificato (11 nov):** 19 test verdi (`npm test`, con Docker Desktop
  acceso):
  - 11 di unità: i testi degli avvisi e il lettore degli eventi;
  - 8 di integrazione, con PostgreSQL e Kafka dei Testcontainers, due istanze
    di Notifiche e un finto gateway con la sua JWKS:
    - Giulia con la 112 e la 113: la conferma, poi la tiratura da 600 a 540 in
      diretta; Anna ha il suo avviso, Marco nessuno;
    - fan-out: collegata all'istanza che non legge Kafka, riceve lo stesso;
    - lo stesso evento due volte dà una notifica sola; `RicalcoloRifiutato` si
      ignora;
    - scadenza e rimborso;
    - dead letter: JSON rotto subito, errore del database dopo i tentativi, e
      la partizione non si blocca;
    - WebSocket chiuso con 4401 (senza JWT, firma sbagliata, issuer sbagliato)
      e con 4001 alla scadenza;
    - REST 401, 404, 400, letta e tutte lette;
    - `/health`.
  - In Compose (solo notifiche, il suo DB e Kafka; nessun messaggio sui topic
    veri):
    - healthy, schema creato;
    - gruppo `notifiche` con le 3 partizioni dei due topic, `notifiche.dlt` con
      3 partizioni;
    - un WebSocket senza JWT si chiude con 4401, REST risponde 401;
    - con Kafka fermo `/health` resta UP, e il consumer rientra nel gruppo
      quando Kafka torna;
    - Compose di nuovo spento.
  - **Non fatto:** il giro dal browser con il gateway (passo 5) e il cluster
    (passo 6, compreso `notifiche.dlt` nel Job `kafka-topic`).

### Passo 5: il front-end dell'area soci (`33a1597`)

- **Dati veri:** l'area soci legge Edizioni (`/api/edizioni/prenotazioni`,
  `/edizioni`, `/regole-di-vendita`) e Notifiche. `src/mock/soci.ts` e il suo
  test sono cancellati.
- **`/soci`:**
  - gli avvisi non letti, in diretta; chiuderne uno lo segna come letto, e con
    più di uno c'è «Segna tutti come letti»;
  - le prenotazioni, con lo stato (da pagare, confermata, annullata), la
    scadenza («entro le 10:15, tra 14 minuti»), i numeri e il ritiro;
  - «Da prenotare»: le edizioni in cui chi guarda può ancora prenotare;
  - le regole del club, dai numeri di Edizioni.
- **`/soci/edizioni/{id}`:**
  - il modulo per prenotare: quante bottiglie, fino a quante se ne possono
    ancora prenotare; la regola di `Edizione.prenota` è copiata in
    `possibilita()`, ma decide il servizio;
  - il pagamento: il menu delle carte di prova (`pm_card_visa`,
    `pm_card_chargeDeclined`), il totale e il conto alla rovescia;
  - dopo la POST (202) «Pagamento in corso». La pagina rilegge a ogni avviso
    dell'edizione, e da sola ogni 2 secondi (ogni 10 dopo il primo minuto),
    finché la prenotazione è confermata o annullata;
  - l'esito: i numeri delle bottiglie, oppure il perché dell'annullamento e
    l'eventuale rimborso;
  - poi le bottiglie con il cartellino, il ritiro, la tracciabilità e la
    tiratura da 600 a 540 con le quote che calano.
- **Avvisi in diretta** (`src/sessione/Avvisi.tsx`): un WebSocket per tutta
  l'area soci.
  - A ogni `connesso` rilegge l'elenco REST.
  - Le notifiche si aggiungono senza doppioni.
  - Ricollegamento: subito dopo 4001, mai dopo 4401, altrimenti dopo 1, 2, 5
    e 10 secondi, poi ogni 30.
  - Il proxy di Vite ha `ws: true`. nginx l'upgrade lo faceva già.
- **Tracciabilità:** solo dai dati dell'edizione: la versione della ricetta, i
  grammi, la provenienza e i kg rispetto a quelli annunciati.
  - Le dosi non ci sono: Ricette le mostra solo a DISTILLATORE e ADMIN.
  - Il controllo qualità non c'è: l'imbottigliamento non esiste.
- **Lista d'attesa tolta:** dalla descrizione del ruolo CLIENTE, dal piano
  (ruoli e class diagram) e dalle pagine.
- **Verificato (11 nov):**
  - `npm test`: 106 test verdi. Nuovi: `api/soci.test.ts` (fasi, limiti per
    canale, quota esaurita, numeri, carte) e `api/notifiche.test.ts`
    (messaggi, ricollegamento, stato degli avvisi), più gli euro e le scadenze
    in `numeri.test.ts`;
  - `npm run build`: tipi e build a posto;
  - il giro nel browser, con il login OAuth, è nella demo del passo 7.

### Passo 6: Kubernetes (`f4e7c9d`)

- **Manifest nuovi**, come quelli di magazzino:
  - `pagamenti-db.yaml`, `notifiche-db.yaml`: PVC, Deployment (`Recreate`) e
    Service;
  - `pagamenti.yaml`: ConfigMap, Deployment, Service :8085;
  - `notifiche.yaml`: ConfigMap, Deployment con **2 repliche**, Service :8086.
- **Label:** tutti e due hanno `app.kubernetes.io/component: microservizio`
  (scaricano la JWKS del gateway) e `ginvault/usa-kafka: "true"`.
- **Chiave di Stripe:** Secret a parte, `pagamenti-stripe`, con la sola
  `STRIPE_SECRET_KEY`.
  - `crea-secret.ps1` la legge dalla riga del `.env` (spazi e virgolette come
    Compose) e dice se c'è ed è di test, senza stamparla.
  - Lo script crea anche `pagamenti-db` e `notifiche-db` con password casuali.
  - `gateway-segreti` resta fatto da tutto il `.env`: contiene anche la chiave,
    che il gateway non usa.
- **NetworkPolicy:** `pagamenti-db-solo-da-pagamenti` e
  `notifiche-db-solo-da-notifiche` in `networkpolicy-db.yaml` (dieci in tutto).
  Pagamenti esce su Internet verso `api.stripe.com`: le policy filtrano solo
  l'entrata.
- **Kafka:** il Job `kafka-topic` crea anche `pagamenti.comandi`,
  `pagamenti.esiti`, `pagamenti.dlt` e `notifiche.dlt`, gli stessi topic di
  Compose.
- **Notifiche:**
  - startup e readiness su `/health`, che dà 503 senza DB;
  - liveness `tcpSocket`, perché con il DB giù riavviare Node non serve;
  - `runAsUser: 1000`: con il solo nome utente `node` e `runAsNonRoot` il pod
    non partirebbe.
- **Immagini:** `edizioni:0.6`, `pagamenti:0.1`, `notifiche:0.1`,
  `frontend:0.4` (`minikube image build`). Il gateway resta `0.3`: il suo
  codice non è cambiato, e la route di notifiche faceva già da WebSocket.
- **`k8s/README.md`:**
  - la sezione «Pagamenti e Notifiche (storia di Giulia)»: la SAGA, la chiave,
    i consumer group, le due repliche con LISTEN/NOTIFY, le probe, la
    dashboard;
  - aggiornati i file, l'avvio, i Secret, le NetworkPolicy con il test e la
    demo.
- **Verificato sul cluster (11 nov):**
  - 17 pod `1/1 Running` e il Job `kafka-topic` `Completed`. Al primo avvio i
    due pod di notifiche si sono riavviati una volta: erano partiti prima di
    `notifiche-db` (`ECONNREFUSED`);
  - consumer group:
    - `pagamenti` su `pagamenti.comandi`;
    - `edizioni` su `pagamenti.esiti` e `produzione.eventi`;
    - `notifiche` con le 6 partizioni divise tra i due pod;
  - su `notifiche-db` due connessioni `LISTEN notifiche_nuove`, una per pod;
  - test busybox, dopo le policy nuove:
    - da un pod qualsiasi i sei DB, il front-end, il gateway, Kafka e
      `magazzino:9084` sono BLOCCATI; `magazzino:8084`, `pagamenti:8085` e
      `notifiche:8086` sono APERTI;
    - pagamenti raggiunge Kafka, il suo DB e la JWKS, non `notifiche-db` né
      `edizioni-db`; notifiche lo stesso, a parti invertite;
    - ricette non raggiunge Kafka;
    - `api.stripe.com:443` è raggiungibile da pagamenti;
  - dall'Ingress, da un pod nel cluster: `/soci` dà la pagina del front-end
    0.4; `/api/notifiche/notifiche`, `/api/edizioni/regole-di-vendita` e
    l'handshake WebSocket su `/api/notifiche/avvisi` senza sessione danno 401
    dal gateway.
- **Da sistemare (utente):** nel `.env` non c'è la riga `STRIPE_SECRET_KEY=`.
  Lo dice `crea-secret.ps1`, e `gateway-segreti` ha 8 chiavi, cioè solo OAuth
  e ruoli. Per questo la chiave arrivava vuota anche in Compose. Pagamenti lo
  scrive nel log («STRIPE_SECRET_KEY non impostata»). Dopo aver aggiunto la
  riga:
  - rilanciare `.\k8s\crea-secret.ps1`;
  - `kubectl rollout restart deployment/pagamenti -n ginvault`.

### Passo 7: integrazione e demo (`a82d44b`)

- **[`docs/demo-storia-giulia.md`](demo-storia-giulia.md):** la demo dal
  browser su Minikube, come quella di Elena.
  - Prerequisiti: la riga `STRIPE_SECRET_KEY=` nel `.env`, poi
    `crea-secret.ps1` e il riavvio di pagamenti; un account con SOCIO,
    DISTILLATORE e RESP_ACQUISTI.
  - Marco annuncia l'edizione: 600 bottiglie, in prelazione.
  - L'antefatto: 111 bottiglie già confermate da 56 soci.
  - Giulia prova la carta rifiutata, poi paga con la Visa e ha le bottiglie
    112 e 113, con l'avviso in diretta.
  - Elena registra la consegna da 10,8 kg: la tiratura scende a 540 e a
    Giulia arriva l'avviso con i suoi numeri.
  - Poi: dietro le quinte (topic, consumer group, tabelle), le due repliche
    di Notifiche, la scadenza, il riepilogo dei casi e la stessa demo con
    Compose.
- **[`docs/demo-storia-giulia-antefatto.sql`](demo-storia-giulia-antefatto.sql):**
  l'antefatto scritto nel database di Edizioni, in una transazione sola:
  - 55 prenotazioni da 2 e una da 1, confermate, con i numeri da 1 a 111;
  - la quota dei soci e il contatore dell'edizione aggiornati, come in
    `Edizione.conferma`;
  - si ferma se l'edizione non è in prelazione o se nella quota dei soci non
    ci sono 111 bottiglie libere.
  Serve perché nel browser c'è un account solo, e un socio ne prenota al
  massimo 2.
- **README:**
  - lo stato, lo schema (`notifiche-db`, `kafka-net`, Stripe, WebSocket) e la
    tabella dei servizi;
  - la sezione «Prenotazioni, pagamenti e notifiche», i test della storia e
    tre limiti noti nuovi: l'`Origin` del WebSocket, Stripe solo in modalità
    test, l'avviso della tiratura solo a chi ha confermato;
  - la riga 7, con gli spazi già cambiati prima del passo, non è nel commit.
- **`k8s/README.md`:** la storia di Giulia nella Demo completa. Nello schema
  della SAGA c'era `PagamentoRifiutato`: l'evento si chiama `PagamentoFallito`.
- **Verificato (11 nov), in Docker Compose con il codice del branch.** Al
  posto del gateway un container «finti» con la sua JWKS e i JWT di prova; al
  posto di Stripe uno Stripe finto con le risposte della modalità test
  (`STRIPE_API_BASE`). Il container e gli script sono rimasti fuori dal
  repository.
  - La storia completa, con 56 soci via API:
    - 111 bottiglie numerate da 1 a 111 in 2,3 s;
    - Giulia confermata in 1,6 s con 112 e 113, con l'avviso sul WebSocket;
    - Anna con la carta rifiutata, annullata in 1,6 s; Giulia non riceve il
      suo avviso;
    - la consegna da 10,8 kg: 540 in 1,9 s (SOCI 300, ONLINE 90), e l'avviso
      a Giulia con «la 112 e la 113»;
    - 409 `LIMITE_PER_PERSONA` e `PAGAMENTO_GIA_RICHIESTO`, 400 per la carta
      fuori menu, 4401 senza JWT;
    - gli avvisi segnati come letti; i dead letter topic vuoti.
  - Il giro della demo, con un account solo e l'antefatto SQL: la carta
    rifiutata annullata in 3,2 s, la nuova prenotazione, la Visa confermata
    in 1,3 s con 112 e 113, la tiratura a 540 in 1,9 s con l'avviso.
  - Compose è spento, ma i suoi volumi hanno i dati di queste prove:
    `docker compose down -v` li cancella (lo decide l'utente).
  - Sul cluster: 17 pod Ready dopo il riavvio di minikube.
- **Da fare (utente):**
  - la riga `STRIPE_SECRET_KEY=sk_test_...` nel `.env`, poi
    `.\k8s\crea-secret.ps1` e il riavvio di pagamenti;
  - il giro dal browser, con il login OAuth e lo Stripe vero in modalità test;
  - push e PR: fatti l'11 novembre su richiesta dell'utente (PR #6), unita
    il 12 novembre (`1d63dad`).

## La storia di Elena

> Elena, responsabile acquisti, ordina 12 kg di lavanda per l'edizione
> d'estate. Per la pioggia ne arrivano 10,8. Prova a coprire la differenza con
> un lotto dei campi dell'azienda, ma Marco lo rifiuta: ha un'origine diversa.
> Elena registra la consegna ridotta, e la riduzione arriva da sola fino
> all'edizione: 600 → 540 bottiglie.

I sette passi:

| # | Passo | Stato |
|---|---|---|
| 1 | Kafka 4.x KRaft in Compose e su K8s, 3 topic | ✅ committato `86fe672` |
| 2 | Servizio magazzino (8084): ordini, consegne, lotti, fornitori, outbox | ✅ committato `830a03f` |
| 3 | Servizio produzione (8083): piani, consumer idempotenti, retry, DLT, `ResaRicalcolata` | ✅ committato `0298ebb` |
| 4 | gRPC Produzione ↔ Magazzino: `Giacenze`, integrazione di un lotto, 409 per origine diversa, 503 | ✅ committato `497fd93` |
| 4+ | `AnnullaRiserva`: compensazione se il piano non si salva dopo la riserva | ✅ committato `080310f` |
| 5 | Edizioni consuma `ResaRicalcolata` → `TiraturaRidotta` / `TiraturaAumentata` / `RicalcoloRifiutato` | ✅ committato `080310f` |
| 6 | Frontend per Elena (area acquisti) e integrazione del lotto per il distillatore | ✅ committato `2c5b712` |
| 7 | Gateway, compose, K8s, README, `docs/demo-storia-elena.md` | ✅ committato `cbb04e5` |

Tutti e sette sono in `main` con la PR #4.

### Passo 1: Kafka (`86fe672`)

- **Compose:**
  - Kafka 4.3 in modalità KRaft, broker singolo, sulla rete dedicata
    `kafka-net` (condivisa solo con edizioni, produzione e magazzino);
  - heap massimo 512 MB;
  - creazione automatica dei topic spenta.
- **Topic:** `edizioni.eventi`, `magazzino.eventi`, `produzione.eventi`, con 3
  partizioni ciascuno. Li crea il servizio `kafka-topic`, che poi termina; i
  servizi dipendono da lui con `service_completed_successfully`.
- **Kubernetes** (`k8s/kafka.yaml`):
  - Service headless;
  - StatefulSet `kafka-0` con PVC;
  - Job `kafka-topic` che si cancella da solo dopo un'ora;
  - NetworkPolicy: Kafka accetta solo i pod con la label `ginvault/usa-kafka: "true"`.
- **Contratto degli eventi** in `docs/eventi.md`:
  - una busta JSON `{eventId, tipo, versione, occorsoIl, payload}`;
  - la chiave del messaggio è l'id dell'edizione o la botanica;
  - nessun header `__TypeId__`.

### Passo 2: Magazzino (`830a03f`)

- **Servizio Spring Boot sulla porta 8084**, con il suo DB `magazzino-db`.
  Subdomain Approvvigionamento.
- **Endpoint** (ruolo RESP_ACQUISTI; in lettura anche DISTILLATORE e ADMIN):
  - `POST /ordini`;
  - `POST /ordini/{id}/consegne`: registra la consegna, anche ridotta, crea il
    lotto e aggiorna lo storico del fornitore;
  - `GET /lotti?botanica=`;
  - `GET /fornitori/{id}`.
- **Regole:**
  - una consegna per ordine;
  - non più kg di quelli ordinati;
  - l'origine del lotto è quella del fornitore;
  - una consegna può essere "ridotta" e "in ritardo" insieme.
- **Transactional outbox:**
  - `ConsegnaRegistrata` si scrive nella tabella `outbox` nella stessa
    transazione della consegna;
  - un publisher, ogni secondo, la manda su Kafka;
  - se Kafka è giù la consegna si registra lo stesso e l'evento parte quando
    Kafka torna, nello stesso ordine.
- **Dati iniziali:**
  - fornitori "Raccoglitori dell'Alta Val Varaita" (`f0000000-…-0001`) e
    "Campi GinVault" (`…-0002`);
  - il lotto dei campi (`a0000000-…-0001`, 2 kg, origine diversa).
- **Su K8s:** `magazzino.yaml`, `magazzino-db.yaml` e la sua NetworkPolicy.
  Provato anche l'outbox con Kafka spento, su un topic usa e getta.

### Passo 3: Produzione (`0298ebb`)

**Edizioni**
- **Origine della botanica:** creare un'edizione richiede `origineBotanica`
  (per esempio "Alta Val Varaita (Alpi Cozie)"). Senza, la risposta è 400.
- **Evento:** l'edizione creata pubblica `EdizioneCreata` su `edizioni.eventi`
  passando dall'outbox (stesso schema di magazzino).
- **Immagine:** `ginvault/edizioni:0.4`.

**Produzione (porta 8083, DB `produzione-db`)**
- **Piano di produzione:** da `EdizioneCreata` nasce un `PianoDiProduzione`
  (edizione, botanica, grammi per bottiglia, origine richiesta, kg previsti).
- **Consegne:** con `ConsegnaRegistrata` il piano ricalcola i kg disponibili.
  Se cambiano, parte `ResaRicalcolata` su `produzione.eventi`, via outbox.
- **API** (DISTILLATORE, RESP_ACQUISTI, ADMIN):
  - `GET /piani?edizione=`;
  - `GET /piani/{id}`, con `bottiglieProducibili` (10,8 kg a 20 g = 540).
- **Consumer idempotenti:** la tabella `evento_elaborato` è scritta nella stessa
  transazione dell'effetto, quindi lo stesso evento rimandato si scarta. In più,
  ogni ordine conta una volta sola.
- **Retry con backoff:** nuovi tentativi dopo 1, 2, 4 e 8 secondi. Servono per
  esempio se la consegna arriva prima della sua edizione.
- **Dead letter topic** `produzione.dlt`: il messaggio ci va finiti i tentativi,
  oppure subito se riprovare non serve (JSON illeggibile, versione non
  supportata). Finisce nella stessa partizione, con gli header `kafka_dlt-*`.
- **Due listener separati** (uno per topic, 3 consumer ciascuno) nel gruppo
  `produzione`: i tentativi su una consegna non bloccano la lettura delle edizioni.

**Frontend** (`ginvault/frontend:0.2`)
- Campo "Origine della lavanda" nel modulo di creazione dell'edizione.
- L'origine compare anche nel dettaglio dell'edizione.

**Compose e Kubernetes**
- **Compose:** `KAFKA_BOOTSTRAP` per edizioni e produzione; topic `produzione.dlt`.
- **Manifest nuovi:** `k8s/produzione.yaml` e `k8s/produzione-db.yaml`, più la
  policy `produzione-db-solo-da-produzione`.
- **Manifest aggiornati:**
  - `produzione-db` aggiunto a `crea-secret.ps1` e a `kustomization.yaml`;
  - `produzione.dlt` aggiunto al Job dei topic.

**Documentazione**
- `docs/eventi.md`:
  - i payload di `EdizioneCreata` v1 e `ResaRicalcolata` v1;
  - la sezione su idempotenza, retry e dead letter.
- `README.md`: sezione Produzione e sezione test.
- `k8s/README.md`: sezione "Consumer di produzione", dodici pod, sette NetworkPolicy.

**Verifiche fatte**
- **Test:**

  | Servizio | Test superati |
  |---|---|
  | produzione | 34/34 |
  | edizioni | 70/70 |
  | frontend | 63/63 |

  I test di produzione, con Postgres e Kafka veri (Testcontainers), provano:
  - la catena dall'edizione alla resa;
  - l'idempotenza (lo stesso evento rimandato non ricalcola due volte);
  - il retry, nel caso in cui la consegna arriva prima dell'edizione;
  - il dead letter, subito o dopo i tentativi.
- **Cluster:**
  - 12 pod Ready;
  - il gruppo `produzione` ha 6 consumer, uno per partizione;
  - `produzione.dlt` ha 3 partizioni;
  - test busybox: database e Kafka bloccati da un pod qualsiasi; produzione
    raggiunge Kafka, il suo DB e la JWKS, ma non `magazzino-db`.
- **Non provato sul cluster:** la catena con messaggi veri, perché i messaggi
  di prova non vanno mai sui topic veri. Lì la catena è coperta dai test, e la
  mostreremo nella demo del passo 7.

**File del passo 3:**
- **modificati:**
  - `README.md`, `docker-compose.yml`, `docs/eventi.md`, `frontend/README.md`;
  - edizioni: `pom.xml`, `EdizioniController`, `Richieste`, `EdizioneVista`,
    `ServizioEdizioni`, `Edizione`, `application.yml` e i tre test;
  - frontend: `api/edizioni.ts`, `api/errori.ts`, `DettaglioEdizione.tsx`,
    `ModuloEdizione.tsx`, `regole.test.ts`;
  - k8s: `README.md`, `crea-secret.ps1`, `edizioni.yaml`, `frontend.yaml`,
    `kafka.yaml`, `kustomization.yaml`, `networkpolicy-db.yaml`;
  - produzione: `pom.xml`, `application.yml`, `GatewayDiProva`;
- **nuovi:**
  - edizioni: `Configurazione`, `EdizioneCreata`, le quattro classi
    dell'outbox in `infrastruttura/eventi`;
  - k8s: `produzione.yaml`, `produzione-db.yaml`;
  - produzione: tutto `api/`, `applicazione/`, `dominio/`,
    `infrastruttura/eventi/`, `Configurazione` e i tre test nuovi.

### La regola dei kg disponibili

**Com'è nata.**
1. La prima versione era "previsti meno kg mancanti": un ordine *in più* di
   un'altra origine toglieva kg all'edizione.
2. La seconda calcolava sulle consegne; l'hai approvata con una correzione.
3. La correzione: una consegna di un'altra origine non deve coprire i kg
   previsti. Prima 2 kg arrivati dai campi davano 12 − 2 = 10 kg, anche con
   l'ordine da 12 kg dall'Alta Val Varaita ancora aperto.

**La regola approvata:**

    disponibili = min(previsti, max(0, previsti − Σ kg ordinati con l'origine richiesta) + Σ kg utilizzabili)

- **Kg utilizzabili:** quelli arrivati, ma solo se il lotto è conforme e ha
  l'origine richiesta.
- **Ordini aperti:** Produzione vede un ordine solo quando arriva la sua
  consegna. Gli ordini ancora aperti stanno quindi nei kg previsti non
  coperti, cioè si aspettano ancora.

| Caso | Conto | Kg disponibili |
|---|---|---|
| La consegna di Elena | 0 + 10,8 | 10,8 (540 bottiglie) |
| Due ordini da 6 kg, uno consegnato completo | (12 − 6) + 6 | 12 (test) |
| Ordine da 12 aperto, prima arrivano 2 kg dai campi | (12 − 0) + 0 | 12 (test); poi l'ordine da 12 arriva ridotto: 10,8 |
| Un ordine in più dai campi dopo Elena | non toglie niente | resta 10,8 |
| Un riordino dall'Alta Val Varaita | | torna a 12 |

### Passo 4: gRPC Produzione ↔ Magazzino (`497fd93`)

Tutto spiegato in [docs/grpc.md](grpc.md). Scelte confermate: la regola
dell'origine prima della riserva, `GET /piani/{id}/lotti`, `lottoId` facoltativo
in `ResaRicalcolata` v1, immagini con `docker build` + `minikube image load`.

- **Modulo condiviso `giacenze-api`:**
  - contiene `giacenze.proto`, servizio `Giacenze` con `Disponibilita` e
    `RiservaLotto`;
  - grpc-java 1.85.1 e protoc 3.25.9, le versioni dell'esempio ufficiale;
  - kg come stringhe decimali;
  - i Dockerfile lo ricevono come secondo build context con nome
    (`--build-context giacenze-api=giacenze-api`, in Compose `additional_contexts`).
- **Magazzino (server, porta 9084):**
  - `ServerGiacenze` (SmartLifecycle accanto a Tomcat), `ServizioGiacenze`
    (status gRPC), `AutenticazioneGrpc` (stesso JwtDecoder e ruoli delle REST);
  - le riserve stanno nell'aggregato `LottoDiBotanica` (tabella `lotto_riserva`):
    idempotenti su (lotto, piano), mai oltre i kg liberi, solo su lotti
    utilizzabili, con `@Version` per le riserve contemporanee;
  - `LottoVista` ha in più `kgDisponibili`.
- **Produzione (client):**
  - `POST /piani/{id}/integrazioni` (DISTILLATORE, ADMIN) e `GET /piani/{id}/lotti`;
  - flusso: piano → `Disponibilita` → regola di dominio (origine prima di
    tutto) → `RiservaLotto` → integrazione e `ResaRicalcolata` via outbox;
  - deadline 2 s su ogni chiamata, JWT inoltrato nel metadata;
  - 409 con `motivo` (`ORIGINE_DIVERSA`...), 503 + `Retry-After` se magazzino
    è lento o spento, 502 per gli errori inattesi;
  - lo stesso lotto rimandato con gli stessi kg risponde 200 `GIA_INTEGRATO`;
  - `ResaRicalcolata` v1 ha in più il campo facoltativo `lottoId`.
- **Compose:** `additional_contexts`, `MAGAZZINO_GRPC: magazzino:9084`; la 9084
  non è pubblicata.
- **K8s:**
  - immagini `magazzino:0.2` e `produzione:0.2`, costruite con `docker build`
    e caricate con `minikube image load`;
  - Service magazzino con la porta `grpc`;
  - NetworkPolicy `magazzino-grpc-solo-da-produzione`
    (`networkpolicy-magazzino.yaml`).
- **Test:**
  - magazzino 61/61 (nuovi `GiacenzeGrpcTest`, `LottoDiBotanicaTest`);
  - produzione 59/59 (nuovo `IntegrazioneLottiTest` con un magazzino gRPC
    finto; più test di dominio e del controller).
- **Verificato sul cluster (10 nov):**
  - pod 0.2 Ready, "Server gRPC Giacenze in ascolto sulla porta 9084";
  - busybox: 9084 BLOCCATO da un pod qualsiasi, da edizioni e dal gateway,
    APERTO da produzione; 8084 sempre APERTO; DB, front-end, gateway e Kafka
    BLOCCATI come prima;
  - grpcurl via port-forward senza JWT → `Unauthenticated`;
  - le tabelle `lotto_riserva` e `piano_integrazione` sono create.
  Non è stata fatta un'integrazione vera sul cluster: serve il JWT di un
  login OAuth (si farà nella demo del passo 7).
- **Deciso nel passo 5:** con un'integrazione la resa risale (10,8 → 12), e
  le bottiglie in più tornano a ONLINE (`TiraturaAumentata`).

### `AnnullaRiserva`: la compensazione (`080310f`)

Dettagli in [docs/grpc.md](grpc.md#la-compensazione-annullariserva).

- **Contratto:** `giacenze-api` 0.2.0, `rpc AnnullaRiserva(lotto_id,
  piano_id)`. Risponde con i kg liberati e `nessuna_riserva`.
- **Magazzino:**
  - `LottoDiBotanica.annullaRiserva(pianoId)` toglie la riserva del piano;
  - è idempotente: senza riserva risponde OK con `nessuna_riserva = true` e
    0 kg liberati;
  - ruoli DISTILLATORE e ADMIN;
  - lotto sconosciuto → `NOT_FOUND`, modifica concorrente (`@Version`) →
    `ABORTED`.
- **Produzione** (`ServizioIntegrazioni`), se il salvataggio del piano fallisce
  dopo la riserva:
  1. rilegge il piano: se il lotto è già integrato (ha vinto una richiesta
     uguale, per esempio un doppio clic), risponde `GIA_INTEGRATO` e non annulla;
  2. altrimenti chiama `AnnullaRiserva` e scrive un WARN "Compensazione: ...";
  3. se anche l'annullamento fallisce, scrive un ERROR "riserva orfana" e lo
     aggiunge all'errore di partenza (`addSuppressed`);
  4. Marco riceve sempre l'errore di partenza (409 "Modifica concorrente" nei
     test).
- **Compose:** la 9084 è protetta solo dal JWT (annotato in `docs/grpc.md` e
  nel README).
- **Immagini:** `magazzino:0.3` e `produzione:0.3`.
- **Test:**
  - magazzino 64/64: annullare libera i kg, la seconda volta non cambia niente,
    lotto sconosciuto e ruolo sbagliato;
  - produzione 64/64:
    - il piano che non si salva, con un CHECK di prova sul DB, fa annullare la
      riserva;
    - l'annullamento che fallisce lascia l'errore di partenza e il log della
      riserva orfana;
    - un test unitario per la rilettura (richiesta concorrente vincente).

### Passo 5: Edizioni consuma `ResaRicalcolata` (`080310f`)

Dettagli in [docs/eventi.md](eventi.md#il-consumer-di-edizioni).

- **Consumer:**
  - Edizioni legge `produzione.eventi` nel gruppo `edizioni`: un listener, 3
    consumer, `ack-mode: record`, niente auto-commit;
  - stesse classi di Produzione: `ConsumerEventi`, `ElaborazioneEventi`,
    `LettoreEventi`, `ConfigurazioneKafka`, `EventoElaborato`;
  - idempotente con `evento_elaborato`, che qui ha anche l'`esito`;
  - retry 1, 2, 4, 8 s;
  - dead letter `edizioni.dlt` nella stessa partizione. Ci vanno subito
    `EventoNonValido` ed `EdizioneNonTrovata`.
- **Dominio** (`Edizione.applicaResa`):
  - se la tiratura scende, il ricalcolo esistente (ONLINE → BAR, mai SOCI, mai
    sotto le prenotate) → `TiraturaRidotta`;
  - se sale, le bottiglie in più vanno a ONLINE, fino a 600 →
    `TiraturaAumentata`;
  - se non si può → `RicalcoloRifiutato`, e l'edizione resta com'era. Motivi:
    `QUOTE_NON_RIDUCIBILI`, oppure `BOTANICA_INSUFFICIENTE` se i kg non
    bastano per una bottiglia (anche 0 kg);
  - stessa tiratura → nessun evento (esito `INVARIATA`).
- **Eventi** (tutti via outbox, nel commit dell'edizione):
  - `TiraturaRidotta` e `TiraturaAumentata` hanno in più `causa` (il motivo
    della resa) e `resaRicalcolataId` (l'`eventId` della resa, `null` per il
    ricalcolo manuale);
  - `RicalcoloRifiutato` ha anche la spiegazione in italiano e le quote con le
    prenotate.
- **Ricalcolo manuale di Marco:** ora pubblica anche lui `TiraturaRidotta` o
  `TiraturaAumentata`. Il rifiuto resta un 409, senza evento.
- **Tolto** `InoltroTiratureRidotte`, che scriveva `TiraturaRidotta` solo nel
  log: ora l'evento va nell'outbox.
- **Compose e K8s:**
  - topic `edizioni.dlt` nel servizio e nel Job `kafka-topic`;
  - immagine `edizioni:0.5`;
  - nessuna NetworkPolicy nuova: edizioni aveva già la label
    `ginvault/usa-kafka`.
- **Test:** edizioni 82/82.
  - `EdizioneTest`: 540 con la causa, ritorno a 600 dopo il lotto integrato,
    rifiuto sotto le prenotate e con 0 kg, nessun evento a tiratura invariata;
  - `ResaRicalcolataTest` (Postgres e Kafka veri): la catena 600 → 540 →
    600, `RicalcoloRifiutato`, l'idempotenza, il retry (un CHECK di prova su
    `evento_elaborato`), il dead letter subito per un messaggio illeggibile e
    per un'edizione che non esiste.
- **Documentazione:** `docs/eventi.md` (payload dei tre eventi, il consumer di
  Edizioni), `README.md`, `docs/grpc.md` (limiti), `k8s/README.md` (sezione
  "Consumer di edizioni"), `docs/demo-storia-marco.md` (il ricalcolo di
  Marco ora si vede nell'outbox e nel topic, non più solo nel log).
- **Verificato sul cluster (10 nov):**
  - `edizioni:0.5`, `magazzino:0.3` e `produzione:0.3` Ready, 13 pod;
    kafka-0 non è ripartito;
  - il Job `kafka-topic` ricreato ha creato `edizioni.dlt`, con 3 partizioni;
  - il gruppo `edizioni` ha 3 consumer, uno per partizione di
    `produzione.eventi`; `produzione` ne ha sempre 6;
  - `evento_elaborato` di edizioni ha la colonna `esito` (`not null`, messo a
    mano con un `alter` sulla tabella ancora vuota);
  - "Server gRPC Giacenze in ascolto sulla porta 9084" in magazzino.
  Nessun messaggio sui topic veri e nessuna NetworkPolicy cambiata (edizioni
  aveva già la label `ginvault/usa-kafka`), quindi niente test busybox. La
  catena 600 → 540 sul cluster si vedrà nella demo del passo 7.

### Passo 6: frontend per Elena (`2c5b712`)

Il frontend, la documentazione e una correzione di Produzione (in fondo). Le
pagine usano le API vere di Magazzino e Produzione; le route del gateway
c'erano già. Il dettaglio è in
[`frontend/README.md`](../frontend/README.md#area-acquisti-e-piano-di-produzione-storia-di-elena).

- **Area acquisti** (voce di menu «Acquisti», ruolo RESP_ACQUISTI), con tre schede:
  - **Ordini** (`/acquisti`): da ricevere e consegnati, barra dei kg, etichette
    (atteso da N giorni, ridotta, in ritardo).
  - **Nuovo ordine**: l'edizione si sceglie tra i piani di produzione, perché
    Elena non legge le edizioni. Se il fornitore ha un'altra origine, la pagina
    lo avvisa.
  - **Consegna** (`/acquisti/ordini/{id}`): kg, giorno, scadenza, esito del
    controllo qualità e nota. Mentre si scrive compare l'avviso «Consegna
    ridotta: 10,8 su 12 kg».
  - **Lotti**, con il filtro per botanica.
  - **Scheda del fornitore**, con lo storico.
- **Piano di produzione** (voce «Produzione», ruolo DISTILLATORE): l'elenco dei
  piani e la pagina del piano con **Integra un lotto**.
  - L'anteprima avvisa già quando un lotto ha un'origine diversa.
  - Il 409 `ORIGINE_DIVERSA` è spiegato con le due origini; nessun kg è
    riservato.
  - La pagina dell'edizione porta al suo piano.
- **Regole delle anteprime** in `regole.ts`, come quelle del ricalcolo. Le
  stesse dei servizi: consegna, nuovo ordine, confronto delle origini, kg
  dell'integrazione.
- **Test:** `npx tsc -b` pulito e `npm test` con 9 file e 93 test.
  Nuovi: `regole-elena.test.ts`, `Acquisti.test.ts`; ampliati i test di numeri,
  errori e navigazione.
- **Verifica visiva:** 13 schermate, desktop e telefono, con un finto gateway e
  Chrome headless nello scratchpad (non nel repository).
- **Correzione di Produzione: il lotto della consegna.** Prima Produzione
  proponeva e accettava il lotto arrivato con una consegna dello stesso piano.
  Integrare 1,2 kg dal lotto da 10,8 di Elena portava il piano a 12 kg,
  contando due volte la stessa lavanda. Adesso:
  - `PianoDiProduzione` lo rifiuta con il nuovo motivo `LOTTO_DELLA_CONSEGNA`
    (409, con `ordineId`), prima della riserva in magazzino;
  - `GET /piani/{id}/lotti` non lo restituisce più;
  - se l'evento della consegna arriva dopo che il suo lotto è stato integrato,
    nel conto dei kg quel lotto vale una volta sola;
  - test: due nuovi in `PianoDiProduzioneTest`, uno in `IntegrazioneLottiTest`.

  Resta un limite, scritto in `docs/grpc.md`: il lotto della consegna di
  un'altra edizione, con la stessa botanica e la stessa origine, si può ancora
  integrare. Servirebbe che la consegna riservasse il lotto per l'edizione
  dell'ordine.

### Passo 7: integrazione e demo (`cbb04e5`)

- **Gateway e Compose:** niente da cambiare.
  - Le route `/api/magazzino/**` e `/api/produzione/**` c'erano dal primo
    commit, con `StripPrefix=2`.
  - In Compose i due servizi avevano già JWKS, Kafka, gRPC e healthcheck.
- **Kubernetes:**
  - immagini nuove: `produzione:0.4` (`docker build --build-context
    giacenze-api=giacenze-api` + `minikube image load`) e `frontend:0.3`
    (`minikube image build`);
  - i tag aggiornati in `k8s/produzione.yaml`, `k8s/frontend.yaml`,
    `k8s/README.md` e `frontend/README.md`;
  - `kubectl apply -k k8s/`: rollout di produzione e frontend, Job
    `kafka-topic` ricreato, kafka-0 non è ripartito;
  - nessuna NetworkPolicy cambiata, quindi niente test busybox.
- **`docs/demo-storia-elena.md`:** la storia dal front-end, in nove passi.
  - Marco crea l'edizione (600). Elena ordina 12 kg e registra 10,8. La catena
    porta l'edizione a 540. Il lotto dei campi viene rifiutato con
    `ORIGINE_DIVERSA`.
  - I messaggi dei tre topic con `kafka-console-consumer`, con partizione,
    offset e chiave.
  - L'idempotenza: produzione spento, offset del gruppo `produzione` indietro
    di uno solo su `magazzino.eventi:1`, riavvio, e nel log `già elaborato,
    scartato`. Nessun messaggio scritto nei topic veri.
  - L'outbox: Kafka spento (`scale statefulset kafka --replicas=0`), Elena
    riordina 1,2 kg e registra la consegna (201), la riga aspetta con i
    tentativi. Kafka torna, l'evento parte, l'edizione torna a 600 con
    `TiraturaAumentata`.
  - La stessa storia dalla console del browser, i comandi equivalenti per
    Compose, il riepilogo dei casi.
- **README:** il riquadro «Stato» e la sezione Kubernetes aggiornati, con i
  link alle due demo. In `k8s/README.md` i rimandi alla demo di Elena.
- **Verificato (10 nov):**
  - **la storia intera, con le immagini del cluster, in uno stack Compose a
    parte** (`-p ginvault-prova`). Al posto del gateway c'era una JWKS di prova
    con token firmati in locale, solo nello scratchpad:
    - piano creato 1,2 s dopo `EdizioneCreata`;
    - edizione a 540 (ONLINE 90) 2,1 s dopo la consegna;
    - `GET …/lotti` con il solo lotto dei campi;
    - 409 `ORIGINE_DIVERSA` con le due origini;
    - i messaggi nei topic come nella demo;
    - la `ConsegnaRegistrata` riletta e scartata;
    - con Kafka spento la consegna risponde 201, poi l'evento parte al
      tentativo 6, 5 s dopo il ritorno di Kafka. Piano a 12 kg, edizione a 600;
  - **su Minikube, senza login:**
    - `/api/{edizioni,ricette,produzione,magazzino}/health` 200 dal gateway;
    - `/api/magazzino/ordini` e `/api/produzione/piani` 401;
    - i gruppi `produzione` (6 consumer) ed `edizioni` (3);
    - le tabelle e le colonne usate nelle query della demo.
  - **Non verificato:** il giro dal browser sul cluster. Richiede il login
    OAuth con un account che abbia DISTILLATORE e RESP_ACQUISTI.

## Regole di lavoro concordate

- Un passo alla volta. Alla fine di ognuno: un resoconto breve con i comandi
  per verificare, poi stop in attesa dell'ok.
- **Niente commit finché non lo dici**, e niente push se non richiesto.
- Nei commit e nelle PR nessuna riga "Co-Authored-By: Claude".
- Messaggi di commit in italiano, che dicono cosa cambia.
- **Dal 22 dicembre c'è solo `main`:** un commit per punto e push diretto su
  `main`, con i compagni avvisati di non pushare nel frattempo. Per i
  miglioramenti della demo l'utente ha chiesto invece un branch
  (`miglioramenti-demo`), un commit per passo e una PR da non unire prima
  della sua prova dal browser. Se `git pull`
  trova commit nuovi di qualcun altro, ci si ferma e lo si dice prima di
  andare avanti. (Fino alla PR #13 si lavorava su un branch, con una PR
  aperta con la GitHub CLI, `gh`, login `alez24`, e unita con merge commit.)
- Non si rimette nel repository il nome del gruppo.
- **Il `.env` non si legge né si stampa.** I segreti li leggono Compose e
  `kubectl` (`crea-secret.ps1`), e si verificano dentro i container.
- Si seguono le convenzioni di edizioni e ricette: resource server, test con
  Testcontainers, Dockerfile, manifest K8s con NetworkPolicy.
- **Kubernetes:**
  - si spiegano gli oggetti, con i comandi `kubectl` (PowerShell 5.1) e il
    percorso nella dashboard;
  - ogni DB ha la sua policy in `networkpolicy-db.yaml`;
  - i servizi che scaricano la JWKS hanno la label
    `app.kubernetes.io/component: microservizio`;
  - quelli che usano Kafka hanno la label `ginvault/usa-kafka: "true"`;
  - dopo ogni modifica alle policy si ripete il test busybox.
- **I messaggi di prova vanno solo su topic usa e getta** (`prova.chiavi`,
  `prova.outbox`), mai sui topic veri.
- **Compose e `minikube tunnel` usano tutti e due la porta 80:** mai insieme.
- **Memoria del cluster:** prima di installare qualcosa si misura
  (`kubectl top`, `docker stats minikube`) e si propone la configurazione più
  leggera; per più memoria bisogna ricreare il cluster, quindi si chiede prima.
- **Con Istio** il test delle NetworkPolicy si fa senza Envoy: pod di prova con
  `sidecar.istio.io/inject=false`, `kubectl exec -c istio-proxy` dai
  microservizi.
- **Prove dei guasti con Istio:** gli oggetti temporanei (EnvoyFilter, label
  `ginvault/guasto`, varianti della DestinationRule e del VirtualService) si
  tolgono sempre alla fine, e si controlla con `kubectl diff -k k8s/` e
  `kubectl get envoyfilter -n ginvault`.
- **Una modifica a tutti i Deployment** si applica un Deployment alla volta,
  aspettando il rollout: insieme ripartirebbero tutti, con un pod in più
  ciascuno, oltre gli 8 GiB.
- **`kubectl diff`** vuole un programma `diff`: da Git Bash, non da
  PowerShell.
- **Dopo una modifica alle AuthorizationPolicy:**
  - il test busybox;
  - le chiamate previste e quelle non previste di `docs/demo-authz.md`;
  - le prove dall'Ingress.
- **Messaggi su Kafka da PowerShell:** in base64, come argomento di
  `kubectl exec` (vedi `Manda` in `docs/demo-kafka-scalato.md`), mai dallo
  stdin.

## Comandi per riprendere

PowerShell, dalla cartella `ginvault`:

```powershell
# Stato del lavoro
git status
git log --oneline -5
gh pr list --state all --limit 5

# Test di un servizio senza giacenze-api (edizioni, ricette, pagamenti)
docker run --rm -v "${PWD}/edizioni:/workspace" -v ginvault-m2:/root/.m2 -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -w /workspace maven:3.9-eclipse-temurin-21 mvn -B test
# Notifiche (NestJS): test di unità e di integrazione, con Docker Desktop acceso
cd notifiche; npm test; cd ..
# Pagamenti contro lo Stripe vero (modalità test): la chiave la passa Compose dal .env
docker compose -f pagamenti/stripe-vero.yml --env-file .env run --rm stripe-vero
# Magazzino e produzione: prima il modulo condiviso
docker run --rm -v "${PWD}:/repo" -v ginvault-m2:/root/.m2 -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -w /repo maven:3.9-eclipse-temurin-21 sh -c 'mvn -B -q -f giacenze-api/pom.xml install && mvn -B -f magazzino/pom.xml test && mvn -B -f produzione/pom.xml test'

# Cluster
minikube start
kubectl get pods -n ginvault
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group produzione
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group edizioni
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group notifiche
# Le immagini che girano
kubectl get deploy -n ginvault -o custom-columns='NOME:.metadata.name,IMMAGINE:.spec.template.spec.containers[0].image'
kubectl logs -n ginvault -l app.kubernetes.io/name=produzione -c produzione --prefix --tail=20   # i due pod
# Dati demo da capo (backup in %USERPROFILE%\ginvault-backup, poi chiede di scrivere AZZERA)
.\k8s\dati-demo.ps1
```

Per vedere il frontend su Minikube serve `minikube tunnel`, aperto in un
PowerShell come amministratore, con Compose spento.

## Cosa resta del piano (`docs/piano.md`)

Il codice è finito: tutti i passi del piano, i quattro plus e l'allineamento
alla Project Review 2 (vedi sopra). Resta il lavoro «da esame»:

- **il resto della prova dal browser** di quello che è entrato con le PR #14 e
  #15: l'annullamento chiesto dall'utente, la ricevuta, la campanella e la home
  di ogni ruolo (il pagamento con le due carte è fatto, vedi
  [Pagamento con Stripe e interfaccia](#pagamento-con-stripe-e-interfaccia));
- **i dati demo da rimettere a posto** sul cluster prima dell'esame;
- **la presentazione finale** (sezione 6 del piano), in `presentazione/`:
  obiettivi, le tre storie, DDD strategico, l'architettura con la legenda
  implementato / mock / ignorato, il tactical DDD di Edizioni, i quattro plus.
  Fatta: `presentazione/GinVault_Discussione_finale.pptx`, 28 slide con le note per chi parla, e il PDF;
- **la checklist dei requisiti**, da compilare nel modulo della docente prima
  della discussione;
- **la prova generale**: il raccolto scarso dall'inizio alla fine in
  production mode (`docker compose -f docker-compose.yml up -d --build --wait`),
  più la parte Kubernetes/Istio se la si mostra;
- **da verificare nel gruppo:** che Stripe non sia stato visto a lezione,
  altrimenti non conta come servizio di terze parti.
- **Riserve non fatte**, solo se avanza tempo: gRPC in server streaming,
  osservabilità (Kiali, Prometheus e Grafana costerebbero 0,5-1 GiB sugli 8
  di Minikube).
