# 04 · Preparazione alle domande individuali sul codice

La docente può chiamare chiunque su qualsiasi parte del codice, anche scritta
da altri. Qui c'è una mappa per orientarsi e le domande più probabili, con
risposte brevi e il file da aprire.

## 1. Mappa del codice

Tutti i servizi Spring hanno la stessa struttura a strati
(`<servizio>/src/main/java/it/ginvault/<servizio>/`):

| Package | Cosa contiene | Dipende da |
|---|---|---|
| `api` | controller REST, DTO di richiesta (`Richieste`), `GestoreErrori` (eccezioni → ProblemDetail) | `applicazione` |
| `applicazione` | servizi applicativi, un metodo per caso d'uso; viste (DTO di risposta); transazioni | `dominio` |
| `dominio` | aggregate, value object, domain event, interfacce di repository e porte (es. `CatalogoRicette`) | niente di Spring tranne JPA |
| `infrastruttura` | adapter: REST verso Ricette, gRPC, Kafka (outbox, consumer), Stripe, mock del Club | `dominio` |
| `sicurezza` | `SecurityConfig` (resource server JWT), `ProvaController` | — |

### Il flusso di una richiesta: «Marco crea l'edizione»

1. `gateway`: `SecurityConfig.catenaApi` (sessione e CSRF) → `InoltroJwtFilter`
   (firma il JWT) → route `edizioni` (`application.yml`, `StripPrefix=2`).
2. `edizioni/api/EdizioniController.crea` (`@PreAuthorize("hasRole('DISTILLATORE')")`,
   `@Valid` sulla richiesta).
3. `edizioni/applicazione/ServizioEdizioni.crea`:
   `CatalogoRicette.trova` → `Edizione.nuova` → `CatalogoRicette.segnaUsata` →
   `repository.saveAndFlush` in un `TransactionTemplate`.
4. Nel commit, Spring Data pubblica `EdizioneCreata` (`@DomainEvents`) e
   `infrastruttura/eventi/ScritturaOutbox` (`@TransactionalEventListener(BEFORE_COMMIT)`)
   scrive la riga di outbox.
5. `infrastruttura/eventi/PubblicatoreOutbox` (job periodico) manda la riga su
   `edizioni.eventi` e la segna pubblicata.

### Il flusso di un evento: «ConsegnaRegistrata arriva a Produzione»

1. `produzione/infrastruttura/eventi/ConsumerEventi` (listener Kafka, group `produzione`).
2. `LettoreEventi`: busta e payload (tolerant reader) → `EventoNonValido` se illeggibile (subito in DLT).
3. `ElaborazioneEventi`: in una transazione, registra l'`eventId` in
   `evento_elaborato` (se c'è già: duplicato, si scarta), aggiorna il piano,
   scrive `ResaRicalcolata` nell'outbox.
4. Errori temporanei: retry 1-2-4-8 s (`ConfigurazioneKafka`), poi `produzione.dlt`.

### Servizio per servizio

| Servizio | Classi da conoscere |
|---|---|
| edizioni | `Edizione`, `Prenotazione`, `Tiratura`, `Quota`, `RiferimentoFormulazione`, `FormulazioneInCatalogo`; `ServizioEdizioni`, `ServizioPrenotazioni`; `CatalogoRicetteRest`; `ClubPreimpostato`; `ScadenzaPrenotazioni` (job) |
| ricette | `Formulazione` (aggregate con le versioni), `ProvaDiAssaggio`, `Dose`, `StatoFormulazione`; `FormulazioniController` |
| produzione | `PianoDiProduzione`; `ServizioProduzione`, `ServizioIntegrazioni`; `ClientGiacenze`, `InoltroJwt` (gRPC) |
| magazzino | `OrdineDiAcquisto`, `LottoDiBotanica`, `Fornitore` + `VoceStorico`, `EsitoQualita`; `ServizioApprovvigionamento`; `ServizioGiacenze`, `AutenticazioneGrpc` |
| pagamenti | `Pagamento`, `RichiestaDiPagamento`, `MetodoDiPagamento`, `ProviderDiPagamento` (porta); `PagamentiStripe` (adapter); `LettoreComandi`, `ElaborazioneComandi` |
| notifiche | `consumer-eventi.service.ts`, `lettore-eventi.ts`, `elaborazione-eventi.service.ts`, `avvisi.gateway.ts`, `ascolto-notifiche.service.ts` (LISTEN/NOTIFY tra repliche), `auth/jwt-auth.guard.ts` |
| gateway | `SecurityConfig`, `AssegnazioneRuoli`, `UtentiOAuth2Config`, `EmettitoreJwt`, `JwtConfig`, `InoltroJwtFilter`, `JwksController`, `OriginWebSocketFilter` |
| frontend | `src/api/http.ts` (CSRF, errori), `src/api/*.ts` (una per servizio), `src/sessione/Avvisi.tsx` (WebSocket), `src/navigazione.ts` (aree per ruolo) |

## 2. Domande probabili, per area

### Security, OAuth2, JWT e ruoli

1. **Perché il JWT non arriva al browser?** Pattern BFF: il browser ha solo il
   cookie `SESSION` (HttpOnly), quindi uno script iniettato non può rubare un
   token. Il gateway firma un JWT nuovo a ogni richiesta (`InoltroJwtFilter`).
2. **Perché non inoltrate il token di Google/GitHub?** Non contiene i nostri
   ruoli, e quello di GitHub non è un JWT. Il nostro è RS256, 5 minuti, con
   `roles` (`EmettitoreJwt`).
3. **Come verifica il servizio il JWT?** Resource server: scarica la chiave
   pubblica da `/.well-known/jwks.json` del gateway, verifica firma, `iss` e
   scadenza; i ruoli diventano authority `ROLE_*` (`<servizio>/sicurezza/SecurityConfig.java`).
4. **Come si assegnano i ruoli?** Dagli elenchi `RUOLI_*` del `.env`, per
   identità `google:<email>` o `github:<login>`; default CLIENTE (`AssegnazioneRuoli`).
5. **Perché CSRF attivo?** Con una sessione a cookie un altro sito può far
   partire una POST; con il double submit cookie (`XSRF-TOKEN` → header
   `X-XSRF-TOKEN`) no. Per il WebSocket, che non può mettere header, c'è il
   controllo dell'`Origin` (`OriginWebSocketFilter`).

### Kafka

1. **Perché quella chiave?** La chiave sceglie la partizione: con l'id
   dell'edizione tutti i suoi eventi restano in ordine (prima `EdizioneCreata`,
   poi `TiraturaRidotta`). Magazzino usa la botanica (`docs/eventi.md`).
2. **Cosa succede con due repliche di Produzione?** Stesso consumer group: le 3
   partizioni si dividono tra i due pod; un'edizione resta su un pod solo, quindi
   l'ordine per edizione non cambia (`docs/demo-kafka-scalato.md`).
3. **Perché 3 partizioni e replication factor 1?** 3 = massimo parallelismo per
   group; 1 perché c'è un solo broker.
4. **Perché `auto.create.topics.enable=false`?** Un errore di battitura farebbe
   nascere un topic che nessuno legge; così il produttore fallisce subito.
5. **Perché Kafka e non RabbitMQ?** Il log si rilegge (prove di idempotenza,
   nuovi consumer come Notifiche), l'ordine è per chiave, i consumer scalano
   per partizione. RabbitMQ non è usato.

### REST e gRPC

1. **Perché REST tra Edizioni e Ricette?** Marco aspetta la risposta per
   sapere se l'edizione esiste: serve sincrono. Timeout 2 s e 503 chiaro
   (`CatalogoRicetteRest`).
2. **Perché gRPC tra Produzione e Magazzino?** Partnership con un contratto
   tipizzato evoluto insieme (`giacenze.proto`), chiamate brevi e frequenti, deadline.
3. **Come passa l'identità in gRPC?** Il JWT dell'utente nei metadata
   (`InoltroJwt`); Magazzino lo verifica e controlla i ruoli per metodo (`AutenticazioneGrpc`).
4. **Cosa succede se Ricette va in timeout dopo aver segnato la formulazione?**
   Esito incerto, 503 a Marco. Riprovare è innocuo: l'id dell'edizione è
   deterministico (`RiferimentoFormulazione.idDellEdizione`), Ricette vede la
   stessa edizione e la creazione si completa. È l'esempio Ordini/Tavoli della
   lezione sul circuit breaker.

### Docker Compose e Dockerfile

1. **Perché tante reti?** Ogni DB è raggiungibile solo dal suo servizio
   (`*-db-net`), Kafka solo da chi lo usa (`kafka-net`), nginx non vede i servizi.
2. **Come funziona l'ordine di avvio?** `depends_on` con `service_healthy`
   (pg_isready, `/health`) e `service_completed_successfully` per `kafka-topic`.
3. **Perché il Dockerfile è multi-stage?** Si compila nell'immagine Maven e si
   copia solo il jar in un'immagine JRE alpine, con utente non root `spring`.
4. **Dove sono i segreti?** Nel `.env` (non committato): OAuth, ruoli, Stripe,
   password dei DB. Il compose usa `${VAR:?messaggio}` per fermarsi se mancano.

### Kubernetes

1. **Differenza tra Deployment e StatefulSet?** Kafka è uno StatefulSet:
   nome stabile `kafka-0` e il suo PVC `dati-kafka-0`; i servizi sono stateless
   e intercambiabili (`k8s/kafka.yaml`).
2. **Come arriva il traffico?** `minikube tunnel` → Ingress nginx su `localhost`
   → per path al Service del front-end o del gateway (`k8s/ingress.yaml`).
3. **Come proteggete i DB?** Una NetworkPolicy per DB: solo il pod del suo
   servizio (`k8s/networkpolicy-db.yaml`); con Istio anche AuthorizationPolicy deny-by-default.
4. **Dove sono le password?** Nei Secret creati da `k8s/crea-secret.ps1`: quelle dei DB casuali, mai nei file.

### Errori e duplicati (DLQ, idempotenza, retry)

1. **Come gestite un messaggio duplicato?** Tabella `evento_elaborato`
   (`comando_elaborato` in Pagamenti) con l'`eventId`, nella stessa transazione
   dell'effetto: il secondo arrivo è scartato.
2. **E un messaggio illeggibile?** `EventoNonValido` → subito nel dead letter
   topic, senza bloccare la partizione; errori temporanei: retry 1-2-4-8 s, poi DLT.
3. **Perché l'outbox?** Senza, salvare e pubblicare sono due operazioni: se
   Kafka è giù dopo il commit, l'evento si perde. Con l'outbox evento e dato
   entrano nello stesso commit; il publisher riprova finché Kafka risponde.
4. **Un pagamento può partire due volte?** No: chiave di idempotenza di Stripe
   `ginvault-pagamento-<prenotazione>` e un pagamento per prenotazione in Pagamenti.

### Scelte DDD

1. **Perché Prenotazione non sta dentro Edizione?** Ha un ciclo di vita suo
   (pagamento, scadenza, rimborso) e tante prenotazioni nello stesso aggregato
   renderebbero ogni modifica un conflitto; l'Edizione tiene solo i contatori delle quote.
2. **Cos'è l'ACL di Edizioni?** `CatalogoRicette` è la porta del dominio;
   `CatalogoRicetteRest` traduce JSON e stati di Ricette in `FormulazioneInCatalogo`.
3. **Perché nessuno shared kernel?** Ogni servizio ha la sua copia dei
   contratti (record `...V1`/`...V2`): un servizio cambia il suo modello senza
   toccare gli altri. L'unico file comune è il `.proto` (partnership).
4. **Stripe è conformist: dove?** Solo nell'adapter `PagamentiStripe`; fuori
   escono `CARTA_DI_PROVA` e `riferimentoProvider` (messaggi v2).

## 3. Le domande tipo della docente

- **«Perché sync qui e async lì?»** Sync quando l'utente aspetta un sì/no
  subito (Marco crea l'edizione; integrazione di un lotto con gRPC). Async
  quando un fatto deve propagarsi tra contesti senza legarli nel tempo (la
  consegna ridotta che arriva alla tiratura), o quando un sistema esterno può
  essere lento o giù (Stripe dietro Kafka: un guasto del pagamento non blocca
  le prenotazioni).
- **«Perché questo exchange e queste binding key?»** Non usiamo RabbitMQ: la
  domanda equivalente è «perché questi topic e queste chiavi» (vedi Kafka 1-3).
- **«Come gestite errori e duplicati?»** Vedi la sezione sopra: outbox,
  idempotenza con `eventId`, retry con backoff, dead letter; lato REST timeout e
  circuit breaker; lato Stripe chiavi di idempotenza.
- **«Cosa cambiereste?»** Gateway stateless con Redis (sessione) e chiave RSA da
  un Secret, per avere più repliche; job che pulisce outbox ed `evento_elaborato`;
  Flyway al posto di `ddl-auto: update`; gRPC streaming per le giacenze; osservabilità.
- **«Come scalerebbe?»** Servizi stateless: più repliche dietro il Service.
  Consumer: fino a 3 per group (partizioni). Colli di bottiglia: il gateway
  (sessione in memoria, 1 replica) e Kafka a un nodo (replication factor 1).
