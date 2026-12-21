# 05 · Controlli finali: cosa potrebbe notare la docente

Stato al 21/12/2026, branch `allineamento-pr2` (PR #11). Per ogni punto:
cosa c'è, dove, e se è già sistemato o va solo saputo spiegare.

## Già sistemato il 21/12

| Problema | Cosa è stato fatto | Dove |
|---|---|---|
| Password dei DB in chiaro in `docker-compose.yml` | arrivano dal `.env` (`<SERVIZIO>_DB_PASSWORD`) | `docker-compose.yml`, `.env.example` |
| Password di default negli `application.yml` (`${DB_PASSWORD:edizioni}`) | nessun default; in notifiche nessun default in `configurazione.ts` | `*/src/main/resources/application.yml`, `notifiche/src/configurazione.ts` |
| Chiave Stripe e password nel Secret del gateway su K8s | `crea-secret.ps1` le esclude | `k8s/crea-secret.ps1` |
| Il modello di Stripe usciva da Pagamenti, contro la slide «Conformist solo dentro Pagamenti» | metodi di GinVault e messaggi v2 | `pagamenti/.../MetodoDiPagamento.java`, `docs/eventi.md` |
| `Origin` del WebSocket non controllato | `OriginWebSocketFilter` nel gateway | `gateway/.../sicurezza/OriginWebSocketFilter.java` |
| Esito incerto Edizioni → Ricette: la formulazione restava bruciata (il caso Ordini/Tavoli della lezione sul circuit breaker) | id dell'edizione deterministico: riprovare completa la creazione | `edizioni/.../dominio/RiferimentoFormulazione.java` (`idDellEdizione`), `EdizioniIntegrazioneTest` |

**Da fare a mano, per ognuno:** aggiungere le 6 righe `*_DB_PASSWORD` al
proprio `.env` (vedi `.env.example`). Chi avvia un servizio da IntelliJ deve
mettere `DB_PASSWORD` nella Run configuration.

## Da saper spiegare (non sono errori, ma possono uscire)

### Endpoint senza controllo dei ruoli
- `GET /me` in ogni servizio Spring: solo autenticato, restituisce chi sei
  (`*/sicurezza/ProvaController.java`).
- `GET /notifiche`, `POST /notifiche/lette`, `POST /notifiche/{id}/letta`: ogni
  utente autenticato, ma vede e modifica **solo le sue** (filtro sul `sub`,
  `notifiche/src/notifiche/notifiche.controller.ts`).
- `GET /prova` in ogni servizio Spring: endpoint di verifica dei ruoli rimasto
  nel codice di produzione. **DA CHIEDERE AL GRUPPO**: se toglierlo o tenerlo
  per la demo dei 403.
- Pagamenti non ha endpoint di business: si usa solo via Kafka (la route
  `/api/pagamenti/**` del gateway arriva a `/health`, `/me`, `/prova`).

### Database
- Nessun servizio condivide il database: un PostgreSQL per servizio, rete
  privata (`*-db-net`) e NetworkPolicy dedicate. Da mostrare con
  `docker network inspect` o il test busybox di `k8s/README.md`.
- Lo schema lo crea Hibernate (`ddl-auto: update`), non uno strumento di
  migrazione (Flyway/Liquibase). Va bene per il prototipo, ma non in produzione.

### Limiti noti (README, «Limiti noti»)
- **Gateway stateful:** sessione e chiave RSA in memoria, quindi 1 replica.
  Le slide «Stateless vs Stateful» propongono proprio Redis per le sessioni:
  è il plus mancante più naturale (vedi sotto).
- **Kafka a un nodo**, replication factor 1: se il broker cade, gli eventi
  aspettano nelle outbox ma il broker è un single point of failure.
- Le righe pubblicate dell'outbox e di `evento_elaborato` non si cancellano mai.
- Il circuit breaker c'è solo su Kubernetes (Istio), non in Compose.

## Requisiti dichiarati ma difficili da dimostrare

| Cosa | Rischio | Come prepararsi |
|---|---|---|
| Stripe «non visto a lezione» | se a lezione è stato citato a voce, non conta | verificato: **non compare in nessuna slide** di `01_slide_teoria/`. **DA CHIEDERE AL GRUPPO** la conferma |
| OAuth Google/GitHub e Stripe in aula | servono Internet e i redirect URI registrati | provare dalla rete dell'aula; tenere un video di riserva (**DA CHIEDERE AL GRUPPO**) |
| Istio, circuit breaker, consumer scalato | servono Minikube con 8 GiB e il tempo per avviarlo | avviare il cluster prima dell'esame, oppure mostrarlo solo se richiesto |
| Area soci, «tracciabilità» (PR2 slide 6) | nel codice c'è la provenienza della botanica, non la tracciabilità bottiglia → lotti | dirlo così: origine e numeri di bottiglia sì, il legame bottiglia-lotto di gin no |

## Diagrammi della PR2 da correggere

| Slide PR2 | Cosa dice | Cosa c'è nel codice |
|---|---|---|
| 5 (rapporti di forza) | Edizioni tiene «solo l'id della formulazione, la versione e i grammi per bottiglia» | anche il **nome della botanica di stagione** (`Edizione.botanicaDiStagione`), la parola comune con Produzione e Magazzino |
| 7 (microservizi 1/2) | Produzione: «Piano di produzione (aggregate), Lotto di gin, Prelievo» | **Lotto di gin e Prelievo non esistono**: c'è `PianoDiProduzione` con consegne e integrazioni (`produzione/.../dominio/`) |
| 8 (microservizi 2/2) | «un mock dentro Edizioni dice chi è socio» | chi è socio lo dice il **ruolo SOCIO nel JWT**; il mock del Club dà durata della prelazione, bottiglie per socio e ritiro (`edizioni/.../dominio/Club.java`) |
| 9 (architettura) | Notifiche con freccia bidirezionale verso Kafka | Notifiche **legge** soltanto (scrive solo nel suo `notifiche.dlt`) |
| PR1, storia di Marco | «chi è in lista d'attesa viene avvisato» | niente lista d'attesa: l'avviso della tiratura va a chi ha bottiglie confermate |

## Plus non fatti (se avanza tempo prima del 18/01)

In ordine di utilità per la discussione:

1. **Gateway stateless con Redis e 2 repliche**: Spring Session su Redis,
   chiave RSA da un Secret condiviso; Redis in Compose e su K8s (Deployment +
   Service + NetworkPolicy + AuthorizationPolicy). Chiude il limite più
   visibile e corrisponde alle slide 08a. Tocca gateway, compose e K8s: **DA
   CHIEDERE AL GRUPPO** se farlo a ridosso dell'esame.
2. **gRPC server streaming**, ad esempio le giacenze di una botanica in tempo reale.
3. **Osservabilità**: Kiali, Prometheus e Grafana con Istio (costa 0,5-1 GiB
   sugli 8 di Minikube).
