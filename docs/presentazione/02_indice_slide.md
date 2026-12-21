# 02 · Indice delle slide (discussione del 18/01/2027)

Segue la struttura della Project Review 2 (`presentazione/GinVault_Project_Review_2.pdf`:
I Recap · II Bounded context · III Architettura · IV User story · V Prototipo)
e aggiunge le sezioni che chiede la discussione: UML, messaggistica, deploy,
security, plus e scelte. Stile della PR2: poche parole, il dettaglio nelle note.

I diagrammi sono in `docs/presentazione/diagrammi/` (`.mmd` e `png/` pronti da
incollare). Dove la PR2 ha già un buon diagramma, si riusa quello, corretto.

Durata della parte di gruppo: **DA CHIEDERE AL GRUPPO** (dalla docente).
Con ~20 slide servono circa 20 minuti più la demo.

---

## I · Obiettivi

### 1. Titolo
- GinVault: dai bounded context all'architettura a microservizi di una distilleria di gin di montagna
- I Re Magi: Alessandro Olivero, Andrea Franco, Giovanni Grillo, Samuele Iudice
- **Diagramma:** nessuno (copertina della PR2)
- **A voce:** il gruppo è da 4, quindi Kubernetes, 3 user story e Tactical DDD.

### 2. Obiettivi del progetto
- Edizioni limitate stagionali: ≤ 600 bottiglie numerate, prelazione dei soci
- Un raccolto scarso deve propagarsi da solo fino alla tiratura e ai soci
- Tracciabilità: ogni bottiglia legata a lotti e origine della botanica
- Prototipo verticale: 6 microservizi, 3 user story, Compose e Kubernetes
- **Diagramma:** i tre numeri della PR2 (600 · 7 giorni · 6 reparti)
- **A voce:** cosa rende il dominio interessante: la stagionalità costringe a ricalcolare, ed è un evento che attraversa più contesti.

## II · DDD strategico

### 3. Subdomain e bounded context
- 10 subdomain, 8 bounded context, 2 in outsourcing (Pagamenti con Stripe, Fiscale)
- Core: Ricette, Edizioni; Produzione core/support; Magazzino support
- Club ed eventi: mock dentro Edizioni
- **Diagramma:** la tabella della PR2 (slide 4), invariata
- **A voce:** perché Ricette ed Edizioni sono core (il saper fare e l'esclusività del marchio).

### 4. Context map
- Ricette → Edizioni: Customer/Supplier, ACL `CatalogoRicette`
- Produzione ↔ Magazzino: Partnership, un `.proto` comune
- Edizioni ↔ Produzione ↔ Magazzino: Published language (eventi versionati)
- Stripe → Pagamenti: Conformist, **solo dentro Pagamenti**
- Nessuno shared kernel
- **Diagramma:** `diagrammi/02-context-map.mmd` oppure la tabella della PR2 (slide 5)
- **A voce, cosa è cambiato dalla PR2:**
  1. Stripe: alla PR2 lo dichiaravamo confinato, ma gli id `pm_card_*` uscivano da Pagamenti. Ora il metodo è nel nostro linguaggio (`CARTA_DI_PROVA`) e i messaggi di pagamento sono alla v2 (`pagamenti/.../dominio/MetodoDiPagamento.java`, `docs/eventi.md`).
  2. L'Edizione conserva della formulazione id, versione, grammi per bottiglia **e il nome della botanica**, la parola comune con Produzione e Magazzino (`edizioni/.../dominio/Edizione.java`).
  3. Rispetto alla PR1: niente lista d'attesa e niente Satispay (fuori dal prototipo).

### 5. Tactical DDD di Edizioni
- Aggregate root `Edizione`: tiratura, quote, numerazione
- Aggregate root `Prenotazione`, collegata per id
- Value object: `Tiratura`, `Quota`, `RiferimentoFormulazione`
- Domain event via outbox; repository con lock ottimistico (`@Version`)
- **Diagramma:** `diagrammi/03-class-edizione.mmd`
- **A voce:** perché Prenotazione è un aggregato separato (ciclo di vita e transazioni diversi); l'id dell'edizione è deterministico (`RiferimentoFormulazione.idDellEdizione()`) per rendere idempotente la creazione.

## III · Architettura

### 6. Architettura complessiva
- Ingress nginx → front-end e gateway BFF
- 6 microservizi, un PostgreSQL ciascuno
- REST, gRPC, Kafka, WebSocket, OAuth2, HTTPS verso Stripe
- **Diagramma:** quello della PR2 (slide 9), oppure `diagrammi/01-architettura.mmd`
- **A voce:** Ricette non usa Kafka; il gateway è l'unico punto d'ingresso.

### 7. Implementato, mock, ignorato
- Realizzati: front-end, gateway, i 6 servizi, Kafka, Ingress
- Mock: Club (`ClubPreimpostato`); Qualità come esito nel lotto (`EsitoQualita`)
- Solo su carta: Coltivazione, Commerciale; ignorato: Software fiscale
- **Diagramma:** la slide 15 della PR2
- **A voce:** **correggere la slide 7 della PR2**. Produzione elenca «Lotto di gin, Prelievo», che nel codice non esistono: c'è il `PianoDiProduzione` con consegne e integrazioni (`produzione/.../dominio/`).

### 8. Front-end e gateway
- Una web app, un'area per ruolo (pubblica, soci, distillatore, acquisti)
- BFF: il browser ha solo il cookie di sessione, il JWT resta dietro
- Il front-end parla solo con Edizioni per prenotare e pagare (orchestratore)
- **Diagramma:** la slide 6 della PR2
- **A voce:** il collegamento alla slide «dalla PR1 alla PR2» del corso (BC orchestratore).

## IV · User story e UML

### 9. Tre storie, tre pattern di collaborazione
- Marco, distillatore: composition (REST)
- Elena, acquisti: choreography (Kafka + gRPC)
- Giulia, socia: orchestration (SAGA)
- Un solo evento le lega: il raccolto scarso di lavanda
- **Diagramma:** la slide 10 della PR2

### 10. Marco: sequence REST
- Edizioni legge la formulazione da Ricette e la segna usata
- Timeout 2 s, token relay del JWT, 503 se Ricette non c'è
- Riprovare dopo un esito incerto è innocuo
- **Diagramma:** `diagrammi/04-sequence-marco-rest.mmd`
- **A voce:** è il caso «Handling timeout cancellations» della lezione sul circuit breaker. Prima la formulazione restava bruciata; ora l'id dell'edizione è deterministico, quindi il nuovo tentativo completa la creazione (`EdizioniIntegrazioneTest.dopoUnEsitoIncertoRiprovareCompletaLEdizioneSenzaBruciareLaFormulazione`).

### 11. Elena: collaboration asincrona
- `ConsegnaRegistrata` → `ResaRicalcolata` → `TiraturaRidotta` → avviso
- Chiave = botanica o edizione: ordine garantito per partizione
- **Diagramma:** `diagrammi/06-collaboration-elena.mmd`

### 12. Elena e Marco: sequence gRPC
- `Disponibilita`, poi la regola (origine), poi `RiservaLotto`
- Compensazione con `AnnullaRiserva` se il piano non si salva
- **Diagramma:** `diagrammi/05-sequence-grpc-integrazione.mmd`
- **A voce:** perché gRPC qui (partnership, contratto tipizzato, risposta immediata a Marco).

### 13. Giulia: la SAGA
- Prenotazione IN_ATTESA_PAGAMENTO per 15 minuti
- Comando `RichiestaPagamento` → esito da Pagamenti
- Compensazione: annullamento e bottiglie liberate; rimborso se il pagamento arriva tardi
- **Diagrammi:** `diagrammi/07-sequence-giulia-saga.mmd`, `diagrammi/08-state-prenotazione.mmd`

### 14. State machine dell'Edizione
- IN_PRELAZIONE → IN_VENDITA → ESAURITA (e ritorno)
- Stato calcolato, non salvato
- **Diagramma:** `diagrammi/09-state-edizione.mmd`

## V · Messaggistica, deploy, security

### 15. Kafka
- 5 topic, uno per contesto (più i comandi per Pagamenti), 3 partizioni
- Chiavi: edizione, botanica, prenotazione
- Consumer group per servizio; retry 1-2-4-8 s, poi dead letter `*.dlt`
- Busta comune versionata
- **Diagramma:** `diagrammi/10-kafka.mmd`
- **A voce:** perché Kafka e non RabbitMQ: log rileggibile, ordine per chiave, consumer scalabili per partizione.

### 16. Deploy con Docker Compose
- Reti separate: frontend, backend, kafka, una per DB
- Healthcheck e `depends_on`: `up --wait`
- Segreti dal `.env`, nessuna password nel compose
- **Diagramma:** `diagrammi/11-deploy-compose.mmd`

### 17. Deploy su Kubernetes
- Deployment, Service, ConfigMap, PVC, StatefulSet Kafka, Ingress
- NetworkPolicy, ServiceAccount, Secret da script
- Istio: mTLS STRICT, AuthorizationPolicy deny-by-default
- **Diagramma:** `diagrammi/12-deploy-kubernetes.mmd`

### 18. Security
- Login OAuth2 con Google e GitHub, ruoli dal `.env`
- JWT RS256 di 5 minuti firmato dal gateway, JWKS pubblica
- `@PreAuthorize` sui controller; CSRF; Origin sul WebSocket
- **Diagramma:** `diagrammi/13-sequence-login-oauth2.mmd`

## VI · Plus e scelte

### 19. Plus implementati
- SAGA · Transactional outbox (4 servizi) · Notifiche in NestJS con WebSocket
- Istio con circuit breaker dimostrato · Consumer Kafka scalato · Stripe
- **Diagramma:** nessuno; una riga per plus con il file
- **A voce:** limiti onesti: niente Redis (gateway a 1 replica), niente gRPC streaming, niente osservabilità.

### 20. Scelte progettuali
- Sync dove serve una risposta subito (Marco, Elena con gRPC), async dove il processo attraversa contesti
- Outbox: mai un evento senza il dato, mai un dato senza l'evento
- Consumer idempotenti: `evento_elaborato` per `eventId`
- Circuit breaker su Ricette: Pagamenti è già asincrono
- **A voce:** cosa cambieremmo (vedi `04_domande_codice.md`).

### 21. Demo
- La storia del raccolto scarso dall'inizio alla fine (vedi `03_demo.md`)
