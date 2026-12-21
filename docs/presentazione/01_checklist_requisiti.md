# 01 · Checklist dei requisiti (9 CFU, team da 4)

Gruppo da **4** (PR2, slide 1): valgono i requisiti dei team da 4 (Kubernetes
obbligatorio, 3 user story, Tactical DDD di un bounded context).

La regola della docente: un requisito conta **solo se sappiamo spiegarlo**, cioè
perché la configurazione è quella, cosa significano le impostazioni e dove si
vede nell'interfaccia (Docker Desktop, dashboard di Kubernetes, console di Kafka).

Colonna «Chi lo sa spiegare»: **DA CHIEDERE AL GRUPPO**. Dal repository non si
ricava chi ha scritto cosa: i commit di `main` sono quasi tutti dell'account
`alez24`/Alessandro, più quelli di Giovanni, e non dicono chi ha lavorato su cosa. Va
compilata insieme, e **ogni riga deve avere almeno due nomi**.

## Requisiti imprescindibili

| Requisito | Stato | Dove si vede | Come lo mostriamo | Chi lo sa spiegare |
|---|---|---|---|---|
| Numero di microservizi (≥ 4, ≥ 3 domain logic, ≤ 1 tecnico) | **fatto**: 5 domain logic + 1 tecnico | `docker-compose.yml`; `00_analisi.md` §1 | Docker Desktop: i container; `kubectl get pods -n ginvault` | DA CHIEDERE AL GRUPPO |
| User story: 3 per i team da 4, che fanno comunicare i servizi | **fatto**: Marco (composition), Elena (choreography), Giulia (orchestration) | `docs/demo-storia-marco.md`, `demo-storia-elena.md`, `demo-storia-giulia.md`; PR2 slide 10-13 | demo dal browser | DA CHIEDERE AL GRUPPO |
| Strati ben divisi e low coupling | **fatto**: package `api` / `applicazione` / `dominio` / `infrastruttura` in ogni servizio; nessuna classe di dominio condivisa | `edizioni/src/main/java/it/ginvault/edizioni/` (stessa struttura negli altri) | mostrare l'albero dei package e l'ACL `CatalogoRicette` | DA CHIEDERE AL GRUPPO |
| Servizi accessori anche mock | **fatto**: Club mock | `edizioni/.../infrastruttura/club/ClubPreimpostato.java` | slide «Cosa entra nel prototipo» | DA CHIEDERE AL GRUPPO |
| Comunicazione: ≥ 1 sync REST + ≥ 1 async (RabbitMQ o Kafka) | **fatto**: REST edizioni→ricette; Kafka su 5 topic | `CatalogoRicetteRest.java`; `docs/eventi.md` | demo di Marco (REST) e di Elena (Kafka); console Kafka | DA CHIEDERE AL GRUPPO |
| Database low coupling, coerente con DDD | **fatto**: un PostgreSQL per servizio, rete privata servizio-DB, NetworkPolicy per DB | `docker-compose.yml` (reti `*-db-net`); `k8s/networkpolicy-db.yaml` | `docker network ls`; test busybox in `k8s/README.md` | DA CHIEDERE AL GRUPPO |
| Deploy completo con Docker Compose | **fatto** (production mode: `docker compose -f docker-compose.yml up -d --build --wait`) | `docker-compose.yml`, i `Dockerfile` | Docker Desktop: container healthy, reti, volumi | DA CHIEDERE AL GRUPPO |
| Security: Spring Security con JWT/OAuth2 | **fatto**: gateway OAuth2 client + JWT RS256; servizi resource server | `gateway/.../SecurityConfig.java`, `InoltroJwtFilter.java`, `*/sicurezza/SecurityConfig.java` | login, poi DevTools: cookie `SESSION`; JWT nei log/`/me` | DA CHIEDERE AL GRUPPO |
| Almeno un paio di autenticatori esterni | **fatto**: Google e GitHub | `gateway/src/main/resources/application.yml` | pagina di login con i due pulsanti | DA CHIEDERE AL GRUPPO |
| Ruoli multipli con endpoint riservati da annotazioni | **fatto**: SOCIO, CLIENTE, DISTILLATORE, RESP_ACQUISTI, ADMIN con `@PreAuthorize` | controller in `*/api/*Controller.java`; `AssegnazioneRuoli.java` | 403 con un utente senza ruolo (`GET /api/ricette/prova`) | DA CHIEDERE AL GRUPPO |
| Documentazione | **in corso**: questa cartella, `docs/diagrammi.md`, README | `docs/presentazione/` | slide | DA CHIEDERE AL GRUPPO |

## Requisiti addizionali

| Requisito | Stato | Dove si vede | Come lo mostriamo | Chi lo sa spiegare |
|---|---|---|---|---|
| 2° / 3° meccanismo di comunicazione | **fatto**: Kafka (async) e **gRPC** produzione→magazzino | `giacenze-api/src/main/proto/giacenze.proto`, `docs/grpc.md` | demo di Elena: «Integra un lotto» → rifiuto per origine diversa | DA CHIEDERE AL GRUPPO |
| Deploy su Kubernetes/Minikube (obbligatorio da 4) | **fatto**, completo | `k8s/`, `k8s/README.md` | dashboard di Minikube; `kubectl get all -n ginvault` | DA CHIEDERE AL GRUPPO |
| Servizio di terze parti non visto a lezione | **fatto**: Stripe (modalità test). Verificato: Stripe non compare in nessuna slide di lezione (`01_slide_teoria/`). **DA CHIEDERE AL GRUPPO**: se è stato citato a voce | `pagamenti/.../PagamentiStripe.java` | dashboard di Stripe in test mode: il PaymentIntent con `prenotazioneId` nei metadata | DA CHIEDERE AL GRUPPO |

## Requisiti dei team da 4

| Requisito | Stato | Dove si vede | Come lo mostriamo | Chi lo sa spiegare |
|---|---|---|---|---|
| Kubernetes obbligatorio | **fatto** | `k8s/` | come sopra | DA CHIEDERE AL GRUPPO |
| 3 user story | **fatto** | vedi sopra | vedi sopra | DA CHIEDERE AL GRUPPO |
| Tactical DDD di un bounded context | **fatto**: Edizioni (aggregate Edizione e Prenotazione, value object Tiratura/Quota/RiferimentoFormulazione, domain event, repository, ACL) | `edizioni/.../dominio/`; `diagrammi/03-class-edizione.mmd` | class diagram | DA CHIEDERE AL GRUPPO |

## Plus (per la lode)

| Plus | Stato | Dove si vede | Come lo mostriamo | Chi lo sa spiegare |
|---|---|---|---|---|
| SAGA motivata | **fatto**: orchestrata da Edizioni (prenotazione → pagamento → conferma o compensazione) | `ServizioPrenotazioni.java`, `Edizione.pagamentoRiuscito/pagamentoFallito/scadenza` | demo di Giulia: carta rifiutata → bottiglie liberate | DA CHIEDERE AL GRUPPO |
| Transactional Outbox motivata | **fatto**, 4 servizi | `*/infrastruttura/eventi/ScritturaOutbox.java`, `PubblicatoreOutbox.java` | demo di Elena §9: consegna con Kafka spento | DA CHIEDERE AL GRUPPO |
| Servizio non Spring | **fatto**: notifiche (NestJS) | `notifiche/` | `docker compose ps`, log di Nest | DA CHIEDERE AL GRUPPO |
| WebSocket per notifiche push | **fatto** | `avvisi.gateway.ts`, `frontend/src/sessione/Avvisi.tsx` | avviso in diretta a Giulia quando la tiratura scende | DA CHIEDERE AL GRUPPO |
| Service mesh + circuit breaker dimostrato | **fatto**: Istio, outlier detection su edizioni→ricette | `k8s/istio/circuit-breaker-ricette.yaml`, `docs/demo-istio.md` | demo-istio §4-6: 503 subito, richiusura dopo 30 s | DA CHIEDERE AL GRUPPO |
| Scaling consumer Kafka con partizionamento per chiave | **fatto**: produzione a 2 repliche, 3 partizioni, chiave = edizione/botanica | `k8s/produzione.yaml`, `docs/demo-kafka-scalato.md` | `kafka-consumer-groups.sh --describe --group produzione` | DA CHIEDERE AL GRUPPO |
| gRPC streaming | **mancante** (solo unary) | — | — | — |
| Servizio stateless con Redis e più repliche | **mancante**: il gateway tiene la sessione in memoria, 1 replica | `k8s/gateway.yaml` | spiegarlo come limite noto (vedi `05_da_sistemare.md`) | — |
| Osservabilità | **mancante** | — | — | — |

## In sintesi

- Imprescindibili, addizionali e requisiti da 4: **tutti fatti**.
- Plus: **6 su 9** (SAGA, outbox, non Spring, WebSocket, Istio + circuit
  breaker, consumer scalato).
- Da chiudere nel gruppo: la colonna «chi lo sa spiegare»; la conferma che
  Stripe non è stato visto a lezione.
