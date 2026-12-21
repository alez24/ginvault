# 00 · Analisi del repository

Ricavata dal codice di `main` più il branch `allineamento-pr2` (dicembre 2026).
Ogni riga indica il file da cui viene. Dove un'informazione non si ricava dal
repository c'è scritto **DA CHIEDERE AL GRUPPO**.

Gruppo: **4 persone**, «I Re Magi»: Alessandro Olivero, Andrea Franco, Giovanni
Grillo, Samuele Iudice (fonte: `presentazione/GinVault_Project_Review_2.pdf`,
slide 1). Valgono quindi i requisiti dei team da 4: Kubernetes obbligatorio,
3 user story, Tactical DDD di un bounded context.

## 1. Microservizi

| Servizio | Responsabilità | Bounded context | Tipo | Linguaggio / framework | Database | Stato | Fonte |
|---|---|---|---|---|---|---|---|
| **edizioni** | Edizioni limitate: tiratura (≤ 600), quote per canale (SOCI/BAR/ONLINE), prelazione, prenotazioni, numerazione delle bottiglie; orchestra la SAGA del pagamento | Edizioni (core) | domain logic | Java 21, Spring Boot 3.5 | PostgreSQL `edizioni-db` | implementato | `edizioni/src/main/java/it/ginvault/edizioni/dominio/Edizione.java`, `.../applicazione/ServizioPrenotazioni.java` |
| **ricette** | Formulazioni versionate, prove di assaggio, scelta del panel, formulazione usata una volta sola | Ricette (core) | domain logic | Java 21, Spring Boot 3.5 | PostgreSQL `ricette-db` | implementato | `ricette/src/main/java/it/ginvault/ricette/dominio/Formulazione.java` |
| **produzione** | Piani di produzione, kg di botanica disponibili, resa, integrazione di lotti, tracciabilità | Produzione (core/support) | domain logic | Java 21, Spring Boot 3.5 | PostgreSQL `produzione-db` | implementato | `produzione/src/main/java/it/ginvault/produzione/dominio/PianoDiProduzione.java` |
| **magazzino** | Ordini di acquisto, consegne (anche ridotte), lotti di botanica con esito qualità, fornitori con storico, riserve dei lotti (gRPC) | Magazzino / Approvvigionamento (support) | domain logic | Java 21, Spring Boot 3.5, grpc-java | PostgreSQL `magazzino-db` | implementato | `magazzino/src/main/java/it/ginvault/magazzino/dominio/LottoDiBotanica.java`, `.../infrastruttura/grpc/ServizioGiacenze.java` |
| **pagamenti** | Adattatore verso Stripe (modalità test): addebiti e rimborsi idempotenti, esiti come eventi | Pagamenti (generic, in outsourcing) | domain logic (adattatore) | Java 21, Spring Boot 3.5, stripe-java | PostgreSQL `pagamenti-db` | implementato | `pagamenti/src/main/java/it/ginvault/pagamenti/infrastruttura/stripe/PagamentiStripe.java` |
| **notifiche** | Avvisi per utente salvati e spinti in diretta su WebSocket | — (servizio tecnico) | **tecnico** | TypeScript, NestJS 12, Node 24, kafkajs | PostgreSQL `notifiche-db` | implementato | `notifiche/src/avvisi/avvisi.gateway.ts`, `notifiche/src/eventi/consumer-eventi.service.ts` |
| **gateway** | API gateway / BFF: login OAuth2, sessione, JWT interno firmato, routing | — (infrastruttura) | infrastruttura | Java 21, Spring Cloud Gateway (WebFlux) | nessuno (sessione in memoria) | implementato | `gateway/src/main/java/it/ginvault/gateway/sicurezza/SecurityConfig.java`, `.../jwt/InoltroJwtFilter.java` |
| **frontend** | Una web app con un'area per ruolo | — | front-end | React 19, Vite 7, servito da nginx | — | implementato | `frontend/src/App.tsx`, `frontend/nginx/default.conf` |
| Club ed eventi | Prelazione, bottiglie per socio, masterclass di ritiro | Esperienze & Club | — | dentro edizioni | — | **mock** (`@Service` con dati fissi) | `edizioni/src/main/java/it/ginvault/edizioni/infrastruttura/club/ClubPreimpostato.java` |
| Coltivazione, Qualità, Commerciale | — | support | — | — | — | **solo su carta** (Qualità: l'esito sta nel lotto, `EsitoQualita`) | PR2 slide 4 e 8; `magazzino/.../dominio/EsitoQualita.java` |
| Software fiscale | accise e registri | generic | — | — | — | **ignorato** (outsourcing) | PR2 slide 4 |

Servizi "domain logic": 5 (edizioni, ricette, produzione, magazzino,
pagamenti); "tecnico": 1 (notifiche). Il requisito per i team da 4 chiede
almeno i numeri dei team da 2-3 (4 servizi, ≥ 3 domain logic, ≤ 1 tecnico):
soddisfatto.

Contratto condiviso: `giacenze-api/` è un modulo Maven con il **solo** file
`.proto` (stub gRPC generati), non classi di dominio (`giacenze-api/README.md`).

## 2. Comunicazione

| Da → a | Meccanismo | Sync/async | Cosa | Fonte |
|---|---|---|---|---|
| Browser → frontend/gateway | HTTP via nginx (Compose) o Ingress nginx (K8s) | sync | pagine, `/api/**`, `/auth`, `/oauth2`, `/login`, `/logout` | `frontend/nginx/default.conf`, `k8s/ingress.yaml` |
| gateway → 6 servizi | REST, route `/api/<servizio>/**` con `StripPrefix=2` | sync | JWT nell'header `Authorization` | `gateway/src/main/resources/application.yml` |
| **edizioni → ricette** | **REST** (`RestClient`, timeout 2 s, token relay) | sync | `GET /formulazioni/{id}`, `POST /formulazioni/{id}/utilizzo` | `edizioni/.../infrastruttura/ricette/CatalogoRicetteRest.java` |
| **produzione → magazzino** | **gRPC** `Giacenze` su `magazzino:9084`, deadline 2 s, JWT nei metadata | sync | `Disponibilita`, `RiservaLotto`, `AnnullaRiserva` | `giacenze-api/src/main/proto/giacenze.proto`, `produzione/.../infrastruttura/magazzino/ClientGiacenze.java` |
| edizioni → produzione, notifiche | **Kafka** `edizioni.eventi` | async | `EdizioneCreata`, `TiraturaRidotta/Aumentata`, `RicalcoloRifiutato`, `PrenotazioneConfermata/Annullata` | `docs/eventi.md`, `edizioni/.../eventi/ScritturaOutbox.java` |
| magazzino → produzione | Kafka `magazzino.eventi` | async | `ConsegnaRegistrata` | `magazzino/.../eventi/ScritturaOutbox.java` |
| produzione → edizioni | Kafka `produzione.eventi` | async | `ResaRicalcolata` | `produzione/.../eventi/ScritturaOutbox.java` |
| edizioni → pagamenti | Kafka `pagamenti.comandi` (comandi) | async | `RichiestaPagamento` v2, `RichiestaRimborso` | `edizioni/.../eventi/ScritturaOutbox.java` |
| pagamenti → edizioni, notifiche | Kafka `pagamenti.esiti` | async | `PagamentoRiuscito` v2, `PagamentoFallito`, `RimborsoEseguito` v2 | `pagamenti/.../eventi/ScritturaOutbox.java` |
| pagamenti → Stripe | HTTPS (SDK ufficiale), chiave di idempotenza per prenotazione | sync, esterno | PaymentIntent, Refund | `PagamentiStripe.java` |
| notifiche → browser | **WebSocket** `/api/notifiche/avvisi` via gateway | push | `{"tipo": "notifica", ...}` | `notifiche/src/avvisi/avvisi.gateway.ts` |
| gateway → Google, GitHub | OAuth2 Authorization Code | sync, esterno | login | `gateway/src/main/resources/application.yml` |

**RabbitMQ: NON usato.** Il secondo meccanismo asincrono non serve: Kafka
(async) e gRPC (sync) sono il secondo e terzo meccanismo oltre a REST.

### Kafka (`docs/eventi.md`, `docker-compose.yml` servizio `kafka-topic`, `k8s/kafka.yaml`)

Kafka 4.3 in KRaft, un nodo; creazione automatica dei topic spenta; 3 partizioni,
replication factor 1.

| Topic | Produttore | Chiave | Consumer group |
|---|---|---|---|
| `edizioni.eventi` | edizioni | id edizione | `produzione`, `notifiche` |
| `magazzino.eventi` | magazzino | nome della botanica | `produzione` |
| `produzione.eventi` | produzione | id edizione | `edizioni` |
| `pagamenti.comandi` | edizioni | id prenotazione | `pagamenti` |
| `pagamenti.esiti` | pagamenti | id prenotazione | `edizioni`, `notifiche` |
| `produzione.dlt`, `edizioni.dlt`, `pagamenti.dlt`, `notifiche.dlt` | i consumer (dead letter) | chiave originale | nessuno |

Busta comune `{eventId, tipo, versione, occorsoIl, payload}`; niente header
`__TypeId__` (`spring.json.add.type.headers=false`).

## 3. Security

- **Gateway = BFF** (`gateway/.../sicurezza/SecurityConfig.java`): due catene.
  - API (`/api/**`, `/auth/**`): `/api/*/health` pubblico, il resto
    autenticato; 401 invece del redirect; CSRF con cookie `XSRF-TOKEN` e header
    `X-XSRF-TOKEN`.
  - Web: `oauth2Login` con **Google e GitHub**; `/gateway/**` solo `ADMIN`;
    logout con POST e CSRF.
- **Ruoli** dagli elenchi `RUOLI_SOCIO`, `RUOLI_DISTILLATORE`,
  `RUOLI_RESP_ACQUISTI`, `RUOLI_ADMIN` del `.env`; chi non c'è è `CLIENTE`
  (`gateway/.../sicurezza/AssegnazioneRuoli.java`).
- **JWT interno**: `InoltroJwtFilter` toglie l'`Authorization` del client e ne
  firma uno nuovo RS256 di 5 minuti con `sub`, `name`, `email`, `roles`
  (`gateway/.../jwt/EmettitoreJwt.java`); JWKS pubblica su
  `/.well-known/jwks.json` (`JwksController.java`).
- **Servizi = resource server** (`<servizio>/.../sicurezza/SecurityConfig.java`):
  `/health` pubblico, il resto autenticato, sessione STATELESS,
  `@EnableMethodSecurity` + `@PreAuthorize` sui controller.
- **WebSocket**: JWT verificato all'handshake (`avvisi.gateway.ts`); `Origin`
  controllato dal gateway (`OriginWebSocketFilter.java`).
- **gRPC**: JWT dell'utente nei metadata, ruoli per metodo
  (`magazzino/.../grpc/AutenticazioneGrpc.java`).

Endpoint e ruoli (annotazioni `@PreAuthorize`):

| Servizio | Endpoint | Ruoli |
|---|---|---|
| edizioni | `POST /edizioni`, `POST /edizioni/{id}/ricalcolo`, `POST /edizioni/{id}/vendita` | DISTILLATORE |
| edizioni | `GET /edizioni`, `GET /edizioni/{id}` | DISTILLATORE, ADMIN, SOCIO, CLIENTE |
| edizioni | `POST /edizioni/{id}/prenotazioni`, `GET /prenotazioni[/{id}]`, `POST /prenotazioni/{id}/pagamento` | SOCIO, CLIENTE |
| edizioni | `GET /regole-di-vendita` | tutti i ruoli |
| ricette | `POST /formulazioni`, `.../versioni`, `.../scelta`, `.../utilizzo` | DISTILLATORE |
| ricette | `GET /formulazioni[/{id}]` | DISTILLATORE, ADMIN |
| produzione | `/piani/**` (classe) | DISTILLATORE, RESP_ACQUISTI, ADMIN |
| produzione | `POST /piani/{id}/integrazioni` | DISTILLATORE, ADMIN |
| magazzino | `POST /ordini`, `POST /ordini/{id}/consegne` | RESP_ACQUISTI |
| magazzino | `GET /ordini[/{id}]`, `/fornitori/**`, `/lotti/**` | RESP_ACQUISTI, DISTILLATORE, ADMIN |
| ogni servizio Spring | `GET /prova` (endpoint di verifica dei ruoli) | uno per servizio |
| notifiche | `GET /notifiche`, `POST /notifiche/lette`, `POST /notifiche/{id}/letta` | ogni utente autenticato (solo le proprie, filtro sul `sub`) |

Fonti: i controller in `*/src/main/java/.../api/*Controller.java`,
`notifiche/src/notifiche/notifiche.controller.ts`.

## 4. Deploy

### Docker Compose (`docker-compose.yml`, `docker-compose.override.yml`)

- **Servizi**: 6 PostgreSQL 17, `kafka` (KRaft), `kafka-topic` (job che crea i
  topic), i 6 microservizi, `gateway`, `frontend`.
- **Reti**: `frontend-net` (frontend, gateway), `backend` (gateway e servizi),
  `kafka-net` (solo i 5 servizi che usano Kafka), una `<servizio>-db-net` per
  ogni coppia servizio-DB ("database per service" anche a livello di rete).
- **Volumi**: un volume per DB, `kafka-data`.
- **Porte sull'host**: solo `80` (frontend) e `8080` (gateway); in sviluppo
  l'override espone i DB su `127.0.0.1:5441-5446`.
- **Healthcheck** e `depends_on: service_healthy`: `up --wait` finisce quando
  il front-end è pronto.
- **Segreti** dal `.env` (OAuth, ruoli, Stripe, password dei DB), modello in
  `.env.example`.
- **Dockerfile** multi-stage: `maven:3.9-eclipse-temurin-21` → `eclipse-temurin:21-jre-alpine`
  con utente non root `spring`; notifiche `node:24-alpine`; frontend
  `node:24-alpine` → `nginx-unprivileged:1.30-alpine`.

### Kubernetes / Minikube (`k8s/`, `k8s/README.md`)

| Oggetto | Dove |
|---|---|
| Namespace `ginvault` | `namespace.yaml` |
| 8 ServiceAccount (una per servizio) | `serviceaccount.yaml` |
| Deployment + Service + ConfigMap per servizio; repliche: ricette 2, produzione 2, notifiche 2, frontend 2, gli altri 1 | `<servizio>.yaml` |
| Deployment + Service + PVC per ogni DB | `<servizio>-db.yaml` |
| StatefulSet Kafka + Service headless + Job dei topic | `kafka.yaml` |
| Ingress nginx su `localhost` | `ingress.yaml` |
| 10 NetworkPolicy | `networkpolicy-*.yaml` |
| Secret creati da script (OAuth, Stripe, password DB casuali) | `crea-secret.ps1` |
| Istio: mTLS STRICT, Sidecar, circuit breaker (DestinationRule + VirtualService), 9 AuthorizationPolicy deny-by-default | `k8s/istio/` |

## 5. Plus implementati

| Plus | Stato | Dove |
|---|---|---|
| SAGA (orchestrata) | fatto | `edizioni/.../applicazione/ServizioPrenotazioni.java`, `docs/eventi.md#la-saga-in-edizioni` |
| Transactional Outbox | fatto, in 4 servizi | `*/infrastruttura/eventi/ScritturaOutbox.java` + `PubblicatoreOutbox.java` (edizioni, magazzino, produzione, pagamenti) |
| Servizio non Spring | fatto | `notifiche/` (NestJS) |
| WebSocket per notifiche push | fatto | `notifiche/src/avvisi/avvisi.gateway.ts`, `frontend/src/sessione/Avvisi.tsx` |
| Service mesh + circuit breaker dimostrato | fatto | `k8s/istio/circuit-breaker-ricette.yaml`, `docs/demo-istio.md` |
| Scaling consumer Kafka con partizionamento per chiave | fatto | `k8s/produzione.yaml` (2 repliche), `docs/demo-kafka-scalato.md` |
| Servizio di terze parti | fatto (Stripe, non presente nelle slide di lezione) | `pagamenti/` |
| gRPC (unary) | fatto, ma **non streaming** | `giacenze.proto` |
| gRPC streaming | **non fatto** | — |
| Redis, servizio reso stateless con più repliche | **non fatto** (gateway con sessione in memoria, 1 replica) | `k8s/gateway.yaml` |
| Osservabilità (Prometheus/Grafana/Kiali) | **non fatto** | — |
