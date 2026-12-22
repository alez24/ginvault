# GinVault · guida tecnica

La guida completa: architettura, sicurezza, i servizi uno per uno, i test e i
comandi utili. Per partire in fretta basta il [README](../README.md); il piano
del progetto è in [`piano.md`](piano.md).

GinVault è il progetto d'esame per il corso TAASS: un backend a microservizi con
API Gateway, Kafka e un database PostgreSQL per ogni servizio, che gira con
Docker Compose e su Kubernetes (Minikube).

**Indice**

- [Cosa è realizzato](#cosa-è-realizzato)
- [Architettura](#architettura) e [struttura del repository](#struttura-del-repository)
- [Configurazione](#configurazione) e [avvio](#avvio)
- [Sicurezza](#sicurezza-come-funziona)
- I servizi: [Edizioni → Ricette](#edizioni-chiama-ricette-validazione-rest),
  [tiratura](#edizione-tiratura-quote-e-ricalcolo),
  [Magazzino](#magazzino-approvvigionamento-e-transactional-outbox),
  [Produzione](#produzione-piani-consumer-idempotenti-e-dead-letter),
  [Prenotazioni, pagamenti e notifiche](#prenotazioni-pagamenti-e-notifiche-storia-di-giulia)
- [Test](#test), [comandi utili](#comandi-utili), [IntelliJ](#sviluppo-in-intellij),
  [limiti noti](#limiti-noti)

## Cosa è realizzato

Ogni servizio si avvia, ha `GET /health` e il proprio database; i servizi Spring
hanno anche un endpoint di prova protetto da ruolo (`GET /prova`).

| Parte | Cosa c'è | Demo |
|---|---|---|
| Ricette ed Edizioni | formulazioni con prove di assaggio, edizioni validate da Ricette via REST, tiratura e ricalcolo | [storia di Marco](demo-storia-marco.md) |
| Magazzino e Produzione | ordini, consegne, lotti e piani di produzione; una consegna ridotta arriva da sola fino alla tiratura (600 → 540) | [storia di Elena](demo-storia-elena.md) |
| Edizioni, Pagamenti e Notifiche | prelazione dei soci e prenotazioni, SAGA del pagamento con Stripe in modalità test, numeri di bottiglia, avvisi in diretta su WebSocket | [storia di Giulia](demo-storia-giulia.md) |
| Tra i servizi | Kafka con transactional outbox, consumer idempotenti, retry e dead letter; gRPC (`Giacenze`) | [eventi](eventi.md), [gRPC](grpc.md) |
| Front-end | React, servito da nginx su `http://localhost`: back-office di Marco, area acquisti di Elena, area soci di Giulia | [`frontend/README.md`](../frontend/README.md) |
| Kubernetes | tutto il sistema, Kafka compreso, dietro un Ingress; NetworkPolicy su database, front-end, gateway, Kafka e porta gRPC | [`k8s/README.md`](../k8s/README.md) |
| Istio | mTLS tra i servizi, circuit breaker su Edizioni → Ricette, un'identità per servizio, AuthorizationPolicy. Database e Kafka non hanno il sidecar: li proteggono le NetworkPolicy | [Istio](demo-istio.md), [AuthorizationPolicy](demo-authz.md) |
| Consumer scalato | Produzione ha due repliche che si dividono le partizioni dei suoi topic | [consumer Kafka scalato](demo-kafka-scalato.md) |

## Architettura

Con Docker Compose:

```mermaid
flowchart TB
  browser(["Browser<br/>solo il cookie SESSION"])
  idp["Google / GitHub"]
  frontend["<b>frontend</b> · nginx :80<br/>app React e proxy"]
  gateway["<b>gateway</b> :8080<br/>login OAuth2, sessione, firma del JWT"]

  browser -->|"http://localhost"| frontend
  frontend -->|"/api /auth /oauth2 /login /logout"| gateway
  gateway <-->|"login OAuth2"| idp

  subgraph servizi ["Microservizi: ognuno con il suo PostgreSQL"]
    edizioni["edizioni :8081"]
    ricette["ricette :8082"]
    produzione["produzione :8083"]
    magazzino["magazzino :8084<br/>gRPC :9084"]
    pagamenti["pagamenti :8085"]
    notifiche["notifiche :8086<br/>NestJS"]
  end

  gateway -->|"/api/#lt;servizio#gt;/** + JWT"| servizi
  edizioni -->|"REST"| ricette
  produzione -->|"gRPC"| magazzino
  pagamenti -->|"HTTPS"| stripe["Stripe<br/>modalità test"]
  servizi <-.->|"eventi (tutti tranne ricette)"| kafka[("kafka :9092<br/>KRaft")]
```

- **Browser → front-end → gateway.** Il browser ha solo il cookie `SESSION`: il
  JWT non arriva mai lì. nginx serve l'app React e passa al gateway le richieste
  di API, login e logout. Il gateway è raggiungibile anche dall'host sulla 8080,
  per `curl` e per il dev server di Vite.
- **Reti di Compose.** `frontend-net` unisce solo front-end e gateway; `backend`
  unisce gateway e servizi; ogni database è su una rete privata condivisa
  **solo** con il suo servizio; `kafka-net` unisce Kafka a edizioni, produzione,
  magazzino, pagamenti e notifiche.
- **Kafka.** Topic `edizioni.eventi`, `magazzino.eventi`, `produzione.eventi`,
  `pagamenti.comandi`, `pagamenti.esiti`: vedi [eventi.md](eventi.md).
- **gRPC** da produzione a magazzino (`:9084`, servizio `Giacenze`:
  `Disponibilita`, `RiservaLotto`, `AnnullaRiserva`), deadline 2 s, JWT
  dell'utente nel metadata: vedi [grpc.md](grpc.md).
- **Notifiche** manda gli avvisi sul WebSocket `/api/notifiche/avvisi`, che dal
  browser passa da nginx e dal gateway.

| Servizio    | Tecnologia                  | Porta | Database (porta in sviluppo) | `GET /prova` richiede |
|-------------|-----------------------------|-------|------------------------------|-----------------------|
| frontend    | React 19 + Vite 7, nginx 1.30 | 80 (nginx: 8080) | –                | –                     |
| gateway     | Spring Cloud Gateway        | 8080  | –                            | –                     |
| edizioni    | Spring Boot 3.5 / Java 21   | 8081  | `edizioni-db` (5441)         | SOCIO                 |
| ricette     | Spring Boot 3.5 / Java 21   | 8082  | `ricette-db` (5442)          | DISTILLATORE          |
| produzione  | Spring Boot 3.5 / Java 21   | 8083  | `produzione-db` (5443)       | DISTILLATORE          |
| magazzino   | Spring Boot 3.5 / Java 21   | 8084 (gRPC 9084) | `magazzino-db` (5444) | RESP_ACQUISTI      |
| pagamenti   | Spring Boot 3.5 / Java 21   | 8085  | `pagamenti-db` (5445)        | CLIENTE               |
| notifiche   | NestJS 12 / Node 24         | 8086  | `notifiche-db` (5446)        | – (nessun `/prova`)   |
| kafka       | Apache Kafka 4.3 (KRaft)    | 9092  | –                            | –                     |

## Struttura del repository

```
ginvault/
├── docker-compose.yml            # tutto il sistema (production mode)
├── docker-compose.override.yml   # solo sviluppo: porte dei DB sul portatile
├── .env.example                  # modello del .env (segreti OAuth, ruoli, Stripe, password dei DB)
├── edizioni/                     # un progetto Maven indipendente per servizio:
│                                 #   pom.xml, Dockerfile, src/{main,test}
├── ricette/  produzione/  magazzino/  pagamenti/   # stessa struttura
├── giacenze-api/                 # modulo Maven condiviso: il contratto gRPC (giacenze.proto)
├── gateway/                      # Spring Cloud Gateway: login, sessione, JWT
├── notifiche/                    # NestJS
├── frontend/                     # React + Vite, servito da nginx (frontend/README.md)
├── k8s/                          # manifest Kubernetes per Minikube (k8s/README.md)
├── docs/                         # questa guida, piano, eventi, gRPC, stato dei lavori, demo
└── presentazione/                # Project Review 1 e 2, presentazione finale, diagrammi UML
                                  # (presentazione/README.md)
```

## Configurazione

Serve solo **Docker Desktop** avviato: Java, Maven e Node non sono necessari,
perché si compila dentro i container (Dockerfile multi-stage). Tutto lo stack
occupa circa **2,1 GB di RAM**.

Serve anche un **file `.env`**. Senza, **ogni** comando `docker compose` (anche
`logs` ed `exec`) si ferma con `required variable GOOGLE_CLIENT_ID is missing a value`.

1. **Copia il modello:** `cp .env.example .env` (PowerShell:
   `Copy-Item .env.example .env`). Il `.env` è nel `.gitignore`.
2. **Google:** [Cloud Console](https://console.cloud.google.com) → *API e servizi*
   → *Credenziali* → *Crea credenziali* → *ID client OAuth* → *Applicazione web*.
   - URI di reindirizzamento: `http://localhost/login/oauth2/code/google`
     (front-end con Compose e Ingress di Kubernetes) e
     `http://localhost:8080/login/oauth2/code/google` (dev server di Vite e
     login diretto sul gateway).
   - Con la schermata di consenso in modalità *Testing*, aggiungi gli account
     del gruppo tra gli *utenti di test*.
   - ID client e secret vanno in `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.
3. **GitHub:** *Settings* → *Developer settings* → *OAuth Apps* → *New OAuth App*.
   - Homepage URL `http://localhost`, callback
     `http://localhost/login/oauth2/code/github`.
   - Client ID e un nuovo Client secret vanno in `GITHUB_CLIENT_ID` e
     `GITHUB_CLIENT_SECRET`.
   - Un'OAuth App ha **un solo** callback, ma per gli indirizzi di loopback
     GitHub accetta un `redirect_uri` su un'altra porta (documentato per
     `127.0.0.1`): così funziona anche il dev server di Vite, che passa dalla 8080.
4. **Ruoli:** negli elenchi `RUOLI_*` le identità separate da virgola, nella
   forma `google:<email>` o `github:<login>`:
   ```
   RUOLI_SOCIO=google:mario.rossi@gmail.com
   RUOLI_ADMIN=github:mrossi,google:mario.rossi@gmail.com
   ```
   Un utente può avere più ruoli, e ogni account è anche **CLIENTE** (chi non
   è in nessun elenco è solo cliente). I
   ruoli si leggono al login: dopo una modifica riavvia il gateway
   (`docker compose up -d gateway`) e rifai il login. Con più ruoli si agisce
   con uno alla volta, il **ruolo attivo**: lo si sceglie da «Agisci come» nel
   front-end (`POST /auth/ruolo-attivo`, con il token CSRF), il gateway lo tiene
   nella sessione e accetta solo ruoli assegnati (altrimenti 403), e nel JWT per
   i servizi mette solo quello. All'accesso vale il primo tra DISTILLATORE,
   RESP_ACQUISTI, SOCIO, ADMIN, CLIENTE. Da cliente l'area soci si chiama «Le
   tue bottiglie»: niente edizioni in prelazione, e la tracciabilità solo delle
   edizioni di cui ha una prenotazione confermata.
5. **Password dei database:** una per ogni `<SERVIZIO>_DB_PASSWORD` (per esempio
   `openssl rand -base64 18`). Le ricevono il container Postgres e il suo
   servizio. Postgres le legge solo quando crea il volume: con volumi creati
   prima di queste variabili la password è il nome del servizio (`edizioni`,
   `ricette`, ...). O scrivi quella, o riparti da zero con `docker compose down -v`.
6. **Stripe:** `STRIPE_SECRET_KEY` e `STRIPE_PUBLISHABLE_KEY`, vedi [Pagamenti](#prenotazioni-pagamenti-e-notifiche-storia-di-giulia).

## Avvio

```bash
# Sviluppo: legge docker-compose.yml + docker-compose.override.yml (porte dei DB esposte)
docker compose up -d --build --wait

# Production mode (demo d'esame): legge SOLO docker-compose.yml
docker compose -f docker-compose.yml up -d --build --wait
```

Il primo avvio richiede qualche minuto (immagini e dipendenze Maven/npm), i
successivi sono rapidi grazie alla cache. Il front-end parte per ultimo, quando
il gateway è pronto: `--wait` torna quando tutto il sistema risponde. Poi si
apre **http://localhost**.

> **Porta 80.** La usa anche `minikube tunnel`: non tenere aperti Compose e il
> tunnel insieme. Con la porta occupata `docker compose up` si ferma con
> `bind: address already in use` (o `ports are not available`).

**Su Kubernetes (Minikube)** gira lo stesso sistema dietro un Ingress su
`http://localhost`: le pagine vanno al front-end (2 repliche), `/api`, `/auth`,
`/oauth2`, `/login` e `/logout` al gateway; ricette, produzione e notifiche hanno
2 repliche. Prerequisiti, avvio, gli oggetti uno per uno e la *Demo completa*
sono in [`k8s/README.md`](../k8s/README.md); le storie in
[Marco](demo-storia-marco.md), [Elena](demo-storia-elena.md) (eventi Kafka,
idempotenza, outbox) e [Giulia](demo-storia-giulia.md) (SAGA del pagamento,
avvisi in diretta).

## Sicurezza: come funziona

Il gateway applica il pattern **BFF (Backend For Frontend)**: il browser ha solo
un cookie di sessione, il JWT viaggia solo tra gateway e servizi.

1. **Login.** `/login` → Google o GitHub (flusso *Authorization Code*). Il
   gateway scambia il `code` con un token del provider usando il
   `client_secret`, legge chi è l'utente e gli assegna i ruoli GinVault dal
   `.env`. Il browser riceve il cookie `SESSION` (HttpOnly).
2. **Ogni chiamata API.** Il gateway toglie qualsiasi `Authorization` arrivato
   dal client e il cookie, firma (RSA, RS256) un JWT nuovo valido 5 minuti con
   `sub`, `name`, `email` e `roles`, e lo inoltra come `Authorization: Bearer ...`.
3. **I servizi** (resource server) verificano firma, scadenza e issuer con la
   chiave pubblica del gateway (`/.well-known/jwks.json`) e controllano i ruoli
   con `@PreAuthorize` (Spring) o `@Ruoli` (NestJS).
4. **CSRF** su POST, PUT e DELETE. Le risposte delle API portano il cookie
   `XSRF-TOKEN`, leggibile da JavaScript; la richiesta deve rimandarne il valore
   nell'header `X-XSRF-TOKEN`, altrimenti il gateway risponde 403. Un sito
   malevolo può far partire una POST con i cookie dell'utente, ma non può
   leggere il cookie per copiarlo nell'header.
5. **Header `X-Forwarded-*`** (`Host`, `Proto`, `Port`, `Prefix`) verso i
   servizi, che così costruiscono link pubblici giusti (per esempio
   `Location: http://localhost/api/ricette/formulazioni/{id}` anche se ricevono
   solo `/formulazioni`). Il gateway li accetta e li aggiunge solo da IP fidati
   (`trusted-proxies`: loopback e reti private).

| Situazione                                   | Risposta |
|----------------------------------------------|----------|
| API senza login (`/api/**`, `/auth/**`)      | 401      |
| Pagina senza login (es. `/gateway/routes`)   | redirect a `/login` |
| JWT assente, scaduto, firmato da altri, issuer sbagliato | 401 |
| JWT valido ma ruolo mancante                 | 403      |
| POST/PUT/DELETE senza `X-XSRF-TOKEN` uguale al cookie | 403 (dal gateway) |
| `/health` senza login                        | solo `{"status":"UP"}` |
| `/health` con ruolo ADMIN                    | anche i dettagli (DB, disco...) |

Il ruolo **SOCIO** dà accesso all'area soci. La *prelazione* su un'edizione
invece non è un ruolo: la verifica Edizioni con il mock del Club (7 giorni
dall'annuncio, al massimo 2 bottiglie per socio).

### Provare il login nel browser

1. `http://localhost` → **Accedi con Google** o **Accedi con GitHub**: torni alla
   home con il tuo nome e il menu dei tuoi ruoli (Formulazioni ed Edizioni per
   DISTILLATORE, Area soci per SOCIO).
2. `http://localhost/auth/me`: identità e ruoli in sessione.
3. `http://localhost/api/edizioni/me`: cosa legge il servizio dal JWT.
4. `http://localhost/api/edizioni/prova`: 200 se sei SOCIO, altrimenti 403.
   Stessa cosa per `/api/<servizio>/prova` con i ruoli della tabella dei servizi.
5. `http://localhost:8080/gateway/routes`: le route del gateway (solo ADMIN).
   Il front-end non inoltra questo path: si apre direttamente sul gateway, e la
   sessione vale anche lì perché i browser non distinguono i cookie per porta.
6. **Esci** nel menu: `POST /logout` con il token CSRF, poi di nuovo la home.

### Verifiche senza login

```bash
curl -I http://localhost/                             # front-end: 200, Content-Security-Policy...
curl -i http://localhost/auth/me                      # 401, passando da nginx al gateway
curl http://localhost:8080/health                     # {"status":"UP"} (niente dettagli)
curl http://localhost:8080/api/edizioni/health        # {"status":"UP"}
curl -i http://localhost:8080/api/edizioni/me         # 401
curl http://localhost:8080/.well-known/jwks.json      # chiave pubblica del gateway
```

> **Windows PowerShell:** usa `curl.exe`, perché `curl` è un alias di
> `Invoke-WebRequest`; oppure apri l'URL nel browser.

## Edizioni chiama Ricette: validazione REST

Quando Marco (DISTILLATORE) crea un'edizione con `POST /edizioni`, Edizioni
chiede a Ricette se la formulazione si può usare. La chiamata va da servizio a
servizio sulla rete interna, senza passare dal gateway.

```mermaid
sequenceDiagram
  actor Marco
  participant G as gateway
  participant E as edizioni
  participant R as ricette
  participant DB as edizioni-db
  Marco->>G: POST /api/edizioni/edizioni
  G->>E: POST /edizioni + JWT di Marco
  Note over E,R: stesso JWT di Marco, timeout 2 s
  E->>R: 1. GET /formulazioni/{id}
  R-->>E: deve essere SCELTA
  Note over E: 2. regole dell'edizione, in memoria
  E->>R: 3. POST /formulazioni/{id}/utilizzo
  R-->>E: ora è USATA
  E->>DB: 4. INSERT, solo se il passo 3 va a buon fine
  E-->>Marco: 201 + Location
```

- **Anti-Corruption Layer.** Il dominio di Edizioni vede solo l'interfaccia
  `CatalogoRicette` e il suo modello (`FormulazioneInCatalogo`); URL, JSON e
  codici HTTP di Ricette li conosce solo l'adapter `CatalogoRicetteRest`.
- **Cosa conserva l'edizione.** Il riferimento alla formulazione (id +
  versione), i grammi di botanica di stagione per bottiglia (servono per la
  tiratura) e il nome della botanica di stagione, che è anche la parola comune
  con Produzione e Magazzino (la chiave dei kg). Le dosi no. La copia è sicura
  perché in Ricette una versione non si modifica mai (se ne crea una nuova), e
  utile perché il ricalcolo della tiratura funziona anche con Ricette giù.
- **Token relay.** Edizioni inoltra a Ricette lo stesso JWT che ha ricevuto,
  quindi Ricette applica le sue regole sui ruoli.
- **Rete di sicurezza.** Nel database di Edizioni c'è un vincolo `unique` su
  (`formulazione_id`, `formulazione_versione`).

| Caso                                                    | Risposta a Marco | Edizione creata? |
|---------------------------------------------------------|------------------|------------------|
| formulazione SCELTA, versione giusta                    | 201 + `Location` | sì               |
| formulazione inesistente, non scelta o versione diversa | 422              | no               |
| già usata (dalla GET, dalla `/utilizzo` o dal vincolo)  | 409              | no               |
| Ricette spento, irraggiungibile o oltre i 2 s           | 503 + `Retry-After`, messaggio chiaro, nessuno stack trace | no |
| Ricette fermo per Istio: 502, 503 o 504 del sidecar     | 503 + `Retry-After`, "Ricette non è disponibile in questo momento" | no |
| nessun JWT / ruolo diverso da DISTILLATORE              | 401 / 403 (Ricette non viene chiamato) | no |
| ripetuta dopo un 503 con esito incerto (Ricette l'aveva già segnata per **questa** edizione) | 201: la creazione si completa | sì |

**Limiti, voluti:**

- **Le due chiamate sincrone non sono transazionali.** Ricette può segnare la
  formulazione USATA e poi Edizioni non riuscire a salvare (database giù o
  timeout sulla risposta di `/utilizzo`): Marco riceve un 503 con esito
  incerto. **Riprovare è innocuo**: l'id dell'edizione dipende solo da
  formulazione e versione (`RiferimentoFormulazione.idDellEdizione`), quindi
  Ricette risponde «USATA da questa edizione», `/utilizzo` si ripete senza
  conflitto e il salvataggio si completa. È la soluzione delle slide sul circuit
  breaker per un timeout dopo un'operazione già eseguita: rendere idempotente
  l'operazione da ripetere. Più robusta sarebbe una **SAGA** su Kafka (Edizioni
  salva e pubblica `EdizioneCreata`, Ricette la segna USATA o fa annullare
  l'edizione).
- **Il circuit breaker non è nel codice: lo fa Istio.** Su Kubernetes timeout,
  un retry sull'altra replica di Ricette e *outlier detection* sono
  configurazione del sidecar Envoy di Edizioni (vedi
  [k8s/README.md](../k8s/README.md#istio-circuit-breaker-su-edizioni--ricette)).
  Edizioni traduce i 502, 503 e 504 del sidecar nel suo 503 "Ricette non
  disponibile". In Compose, senza Istio, ogni richiesta prova Ricette e al
  peggio aspetta 2 secondi.

## Edizione: tiratura, quote e ricalcolo

**tiratura = min(600, grammi di botanica disponibili / grammi per bottiglia)**,
arrotondata per difetto e sempre tra 1 e 600.

| Botanica disponibile | Grammi per bottiglia | Tiratura | SOCI | BAR | ONLINE |
|---|---|---|---|---|---|
| 12 kg di lavanda | 20 g | 600 | 300 | 150 | 150 |
| 10,8 kg (la lavanda nuova arriva scarsa) | 20 g | 540 | 300 | 150 | 90 |

- **Creazione.** Una quota per canale (SOCI, BAR, ONLINE), con somma uguale
  alla tiratura (altrimenti 422). Serve l'**origine** della botanica di stagione
  (`origineBotanica`, es. "Alta Val Varaita (Alpi Cozie)"): l'edizione le resta
  fedele, e Produzione non conta i lotti di un'altra origine. L'edizione creata
  pubblica `EdizioneCreata` su `edizioni.eventi`, con la stessa transactional
  outbox di Magazzino.
- **Ricalcolo manuale.** `POST /edizioni/{id}/ricalcolo` (solo DISTILLATORE)
  con `{"botanicaDisponibileKg": 10.8}`. Se la tiratura scende:
  - si toglie prima da ONLINE, poi da BAR, **mai da SOCI**;
  - **nessuna quota scende sotto le bottiglie già prenotate** (se ONLINE è
    prenotato si passa a BAR);
  - se non basta, 409 con la spiegazione e l'edizione resta com'era.

  Se la tiratura **sale** (lotto integrato, altra lavanda arrivata), le
  bottiglie in più vanno tutte a ONLINE, fino a 600.
- **Prenotazioni.** Le bottiglie prenotate escono dalla quota del loro canale e
  ci tornano se la prenotazione si annulla (vedi
  [Prenotazioni, pagamenti e notifiche](#prenotazioni-pagamenti-e-notifiche-storia-di-giulia)).

### Il ricalcolo automatico, da Produzione

Edizioni consuma `ResaRicalcolata` da `produzione.eventi` (consumer group
`edizioni`) e applica la stessa regola del ricalcolo manuale: dopo la consegna
di Elena non serve nessuna azione.

| Evento ricevuto | Effetto | Evento pubblicato su `edizioni.eventi` |
|---|---|---|
| `ResaRicalcolata` 10,8 kg | 600 → 540 | `TiraturaRidotta` |
| `ResaRicalcolata` 12 kg | 540 → 600 | `TiraturaAumentata` |
| `ResaRicalcolata` 10,8 kg, con ONLINE e BAR tutte prenotate | l'edizione resta com'è | `RicalcoloRifiutato` |

- `RicalcoloRifiutato` dice perché (`QUOTE_NON_RIDUCIBILI`, o
  `BOTANICA_INSUFFICIENTE` se i kg non bastano per una bottiglia), con la
  spiegazione in italiano e le quote con le prenotate. Un rifiuto non è un
  errore: il messaggio è elaborato lo stesso.
- Gli eventi li registra l'aggregato `Edizione`; Spring Data li pubblica al
  `save()` (`@DomainEvents`) e `ScritturaOutbox` li scrive nell'outbox **nello
  stesso commit** dell'edizione. Hanno la `causa` (il motivo della resa) e
  l'`eventId` della resa.
- Anche il ricalcolo manuale di Marco pubblica `TiraturaRidotta` o
  `TiraturaAumentata`; se non si può, resta un 409 per lui e non parte niente.
- Il consumer è **idempotente**, con **retry** (1, 2, 4, 8 s) e **dead letter**
  `edizioni.dlt`, come quello di Produzione. Una resa per un'edizione che non
  esiste va subito nel dead letter: l'edizione nasce prima della resa, quindi
  non arriverà più.

`TiraturaRidotta` e `TiraturaAumentata` le legge anche **Notifiche**, per
avvisare chi ha bottiglie confermate, con i suoi numeri. Il formato degli
eventi è in [eventi.md](eventi.md).

```bash
# Gli eventi di Edizioni in uscita e le rese già applicate
docker compose exec edizioni-db psql -U edizioni -d edizioni -c "select tipo, chiave, pubblicato_il, tentativi from outbox order by creato_il"
docker compose exec edizioni-db psql -U edizioni -d edizioni -c "select event_id, tipo, esito, partizione, posizione, elaborato_il from evento_elaborato order by elaborato_il"
```

## Magazzino: approvvigionamento e transactional outbox

Il subdomain **Approvvigionamento**: Elena (RESP_ACQUISTI) ordina le botaniche
ai fornitori e registra le consegne. Dal gateway: `/api/magazzino/...`.

| Endpoint | Ruolo | Cosa fa |
|---|---|---|
| `POST /ordini` | RESP_ACQUISTI | ordine APERTO: fornitore, botanica, kg, consegna attesa, edizione |
| `POST /ordini/{id}/consegne` | RESP_ACQUISTI | registra la consegna, anche ridotta: chiude l'ordine, crea il lotto, aggiorna lo storico del fornitore. 201 + `Location` del lotto |
| `GET /ordini`, `GET /ordini/{id}` | RESP_ACQUISTI, DISTILLATORE, ADMIN | ordini, con la consegna (`ridotta`, `kgMancanti`, `inRitardo`, `giorniDiRitardo`) |
| `GET /lotti?botanica=lavanda`, `GET /lotti/{id}` | RESP_ACQUISTI, DISTILLATORE, ADMIN | lotti con origine, scadenza, esito qualità, `utilizzabile` |
| `GET /fornitori`, `GET /fornitori/{id}` | RESP_ACQUISTI, DISTILLATORE, ADMIN | scheda del fornitore: riepilogo (puntuali, in ritardo, ridotte) e storico, dalla consegna più recente |

Regole della consegna (aggregato `OrdineDiAcquisto`):

- **una consegna per ordine**: chiude l'ordine anche se ridotta; una seconda → 409;
- kg arrivati maggiori di zero e **non più di quelli ordinati** (422);
- consegna non nel futuro, scadenza dopo la consegna (422);
- *ridotta* = meno kg degli ordinati; *in ritardo* = dopo la data attesa. Quella
  di Elena è tutte e due: 10,8 kg su 12, sei giorni dopo il 31 luglio;
- l'**origine** del lotto è quella del fornitore, non si scrive a mano: è il dato
  che Produzione confronta con l'origine richiesta dall'edizione;
- la `nota` della consegna (es. "pioggia durante la fioritura") finisce nello
  storico del fornitore.

All'avvio `DatiIniziali` crea, se mancano, i due fornitori della storia
(Raccoglitori dell'Alta Val Varaita e Campi GinVault) e il **lotto dei campi**:
2 kg di lavanda di origine diversa, quello che Elena proporrà e Marco rifiuterà.
Gli id sono fissi, in `DatiIniziali.java`.

### Transactional outbox

Registrare la consegna e pubblicare `ConsegnaRegistrata` su Kafka sono due
scritture su due sistemi diversi: separate, un crash o Kafka spento in mezzo
lascerebbero una consegna senza evento (l'edizione non scende mai a 540) o un
evento senza consegna. Per questo:

1. nella **stessa transazione** della consegna, `ScritturaOutbox`
   (`@TransactionalEventListener(phase = BEFORE_COMMIT)`) scrive l'evento, già
   in JSON, nella tabella `outbox`: o tutto o niente;
2. `PubblicatoreOutbox`, ogni secondo, manda su Kafka le righe non pubblicate in
   ordine di `numero`, aspetta la conferma (`acks=all`) e segna `pubblicato_il`;
3. se Kafka non risponde, la riga resta con `tentativi` e `ultimo_errore`, e il
   giro si ferma per non cambiare l'ordine degli eventi; si riprova al giro
   dopo. La richiesta HTTP di Elena non aspetta mai Kafka;
4. la garanzia è **almeno una volta**: se la conferma si perde, lo stesso evento
   (stesso `eventId`) può partire due volte, e il consumer di Produzione scarta
   i doppioni.

Un blocco *advisory* di PostgreSQL (`pg_try_advisory_xact_lock`) fa lavorare un
solo publisher alla volta anche con più repliche.

```bash
# La tabella outbox: cosa è partito, cosa aspetta e perché
docker compose exec magazzino-db psql -U magazzino -d magazzino -c "select numero, tipo, chiave, tentativi, pubblicato_il, ultimo_errore from outbox order by numero"
# Il contenuto di un evento (la busta JSON di docs/eventi.md)
docker compose exec magazzino-db psql -U magazzino -d magazzino -c "select jsonb_pretty(messaggio::jsonb) from outbox order by numero desc limit 1"
```

**Vedere l'outbox al lavoro:** `docker compose stop kafka`, registra un'altra
consegna (risponde 201 lo stesso), guarda la riga in attesa con `tentativi` che
sale, poi `docker compose start kafka`: dopo qualche secondo la riga ha
`pubblicato_il` e il messaggio è nel topic. Su Kubernetes la stessa prova è in
[k8s/README.md](../k8s/README.md#transactional-outbox-con-kafka-spento).

### Provare senza front-end

Dalla console del browser, dopo il login con un utente in `RUOLI_RESP_ACQUISTI`
(la funzione `api` è in
[demo-storia-marco.md](demo-storia-marco.md#1-login-e-console-del-browser)):

```js
const fornitore = 'f0000000-0000-4000-8000-000000000001';   // Alta Val Varaita
const ordine = await api('POST', '/api/magazzino/ordini', {
  fornitoreId: fornitore, botanica: 'lavanda', kgOrdinati: 12,
  consegnaAttesa: '2026-07-31', edizioneId: crypto.randomUUID() });
await api('POST', `/api/magazzino/ordini/${ordine.id}/consegne`, {
  kgArrivati: 10.8, consegnataIl: '2026-08-06', scadenza: '2027-08-31',
  esitoQualita: 'CONFORME', nota: 'pioggia durante la fioritura' });
await api('GET', `/api/magazzino/fornitori/${fornitore}`);
await api('GET', '/api/magazzino/lotti?botanica=lavanda');
```

Con un `edizioneId` inventato, come qui, Produzione non trova il piano e dopo i
tentativi la consegna finisce in `produzione.dlt`. Con l'id di un'edizione vera
il piano scende a 10,8 kg.

## Produzione: piani, consumer idempotenti e dead letter

I **piani di produzione** nascono e cambiano con gli eventi; l'unica azione a
mano è di Marco: integrare un lotto del magazzino, via gRPC. Dal gateway:
`/api/produzione/...`.

```mermaid
flowchart LR
  ec["edizioni.eventi<br/>EdizioneCreata"] --> p1["nuovo piano<br/>12 kg di lavanda, 600 bottiglie"]
  cr["magazzino.eventi<br/>ConsegnaRegistrata 10,8 kg"] --> p2["piano a 10,8 kg<br/>540 bottiglie"]
  p1 -.-> p2
  p2 --> rr["produzione.eventi<br/>ResaRicalcolata"]
  rr --> ed["Edizioni: 600 → 540<br/>TiraturaRidotta"]
```

| Endpoint | Ruolo | Cosa fa |
|---|---|---|
| `GET /piani`, `GET /piani?edizione={id}` | DISTILLATORE, RESP_ACQUISTI, ADMIN | i piani, dal più recente (o quello di un'edizione) |
| `GET /piani/{id}` | DISTILLATORE, RESP_ACQUISTI, ADMIN | un piano: stagione, kg previsti, disponibili e mancanti, `bottiglieProducibili` (mai oltre 600, come la tiratura), le consegne con i kg utilizzabili, l'`esitoQualita` e il motivo, i lotti integrati |
| `GET /tracciabilita/{edizioneId}` | SOCIO, DISTILLATORE, RESP_ACQUISTI, ADMIN; CLIENTE solo con una prenotazione confermata dell'edizione | per l'area soci: formulazione (id e versione), stagione, origine richiesta e i lotti della botanica con origine, kg, `esitoQualita` (`CONFORME`, `NON_CONFORME`), `usato` e `provenienza` (`CONSEGNA` o `INTEGRAZIONE`). Niente ordini né fornitori. 404 se l'edizione non ha ancora un piano; 403 «Tracciabilità riservata» a un cliente senza prenotazione confermata. Chi ha comprato, Produzione lo sa da `PrenotazioneConfermata` (tabella `acquisto_confermato`) |
| `GET /piani/{id}/lotti` | DISTILLATORE, RESP_ACQUISTI, ADMIN | i lotti della botanica in magazzino (gRPC `Disponibilita`), con `stessaOrigine`, senza quelli arrivati con le consegne del piano |
| `POST /piani/{id}/integrazioni` | DISTILLATORE, ADMIN | `{"lottoId", "kg"}`: integra un lotto proposto da Elena. 201, oppure 409 con il motivo (`ORIGINE_DIVERSA`: "origine diversa: l'edizione deve restare fedele alla sua origine"), 503 se il magazzino non risponde in 2 secondi |

Regole del piano (aggregato `PianoDiProduzione`):

- conta solo la **botanica di stagione** dell'edizione, le altre consegne si ignorano;
- i kg di una consegna sono **utilizzabili** solo se il lotto è CONFORME e ha
  l'**origine richiesta** dall'edizione; altrimenti zero;
- `disponibili = min(previsti, max(0, previsti − Σ ordinati con l'origine richiesta) + Σ utilizzabili)`.
  Produzione vede un ordine solo quando arriva la consegna: gli ordini ancora
  aperti sono nei kg previsti non coperti. Esempi:
  - la consegna di Elena: `0 + 10,8 = 10,8`;
  - due ordini da 6 kg, uno consegnato: `6 + 6 = 12`;
  - 2 kg dai campi (altra origine) non tolgono niente;
  - un riordino dall'Alta Val Varaita riporta a 12;
- ogni ordine conta una volta; `ResaRicalcolata` parte solo se il valore cambia;
- un **lotto integrato** deve avere l'origine richiesta e non superare i kg
  mancanti; i suoi kg, riservati in magazzino con `RiservaLotto`, si sommano
  agli utilizzabili: `10,8 + 1,2 = 12`;
- il **lotto arrivato con una consegna del piano** non si integra
  (`LOTTO_DELLA_CONSEGNA`): i suoi kg sono già contati. Se la consegna arriva
  dopo l'integrazione del suo lotto, quel lotto conta una volta sola.

### gRPC con il Magazzino

L'unica chiamata sincrona tra Produzione e Magazzino (dettagli in
[grpc.md](grpc.md)):

- il contratto è il modulo condiviso [`giacenze-api`](../giacenze-api), con
  `giacenze.proto`; Magazzino espone il servizio `Giacenze` sulla porta 9084;
- Produzione lo chiama con una deadline di 2 secondi e inoltra il JWT di Marco
  nel metadata;
- la regola dell'origine si applica **prima** della riserva: il lotto dei campi
  è rifiutato senza toccare il magazzino;
- se il piano non si salva dopo la riserva, Produzione la annulla con
  `AnnullaRiserva` (compensazione best effort, con log);
- su Kubernetes solo produzione può aprire la 9084: la NetworkPolicy guarda la
  label del pod, l'AuthorizationPolicy di Istio la sua identità;
- **in Compose la 9084 è protetta solo dal JWT.** Non è pubblicata sull'host, ma
  le reti di Compose non filtrano per porta: ogni container della rete
  `backend` può collegarsi, e senza un JWT con il ruolo giusto riceve
  `UNAUTHENTICATED` o `PERMISSION_DENIED`.

```bash
# Le riserve in magazzino e le integrazioni nei piani
docker compose exec magazzino-db psql -U magazzino -d magazzino -c "select lotto_id, piano_id, kg, riservata_da, riservata_il from lotto_riserva"
docker compose exec produzione-db psql -U produzione -d produzione -c "select piano_id, lotto_id, origine, kg, motivo from piano_integrazione"
```

### I consumer

Dettagli in [eventi.md](eventi.md#consumer-idempotenza-retry-e-dead-letter).

- **Idempotenti:** in una sola transazione si controlla la tabella
  `evento_elaborato`, si applica l'evento, si scrivono l'outbox e l'`eventId`;
  lo stesso evento rimandato si scarta.
- **Retry con backoff:** 1, 2, 4, 8 secondi. Serve per esempio se la consegna
  arriva prima dell'edizione (i due topic non hanno un ordine tra loro).
- **Dead letter topic** `produzione.dlt`: ci va il messaggio dopo i tentativi, o
  subito se riprovare non serve (JSON illeggibile, versione non supportata).
  Gli header dicono da dove veniva e perché è stato scartato.
- **Due listener**, uno per topic, con 3 consumer ciascuno: i tentativi su
  `magazzino.eventi` non fermano la lettura di `edizioni.eventi`.
- **Consumer scalato:** su Kubernetes due repliche, con un consumer per topic
  ciascuna, si dividono le 3 partizioni. Se una se ne va, l'altra prende tutto
  e riparte dall'ultimo offset salvato; il publisher dell'outbox lavora una
  replica alla volta (blocco advisory). Demo in
  [demo-kafka-scalato.md](demo-kafka-scalato.md).

```bash
# Piani e consegne applicate
docker compose exec produzione-db psql -U produzione -d produzione -c "select edizione_id, botanica, kg_previsti, kg_disponibili from piano_di_produzione"
docker compose exec produzione-db psql -U produzione -d produzione -c "select ordine_id, kg_ordinati, kg_arrivati, kg_utilizzabili, motivo from piano_consegna"
# Gli eventi già elaborati (la difesa contro i doppioni)
docker compose exec produzione-db psql -U produzione -d produzione -c "select event_id, tipo, topic, partizione, posizione, elaborato_il from evento_elaborato order by elaborato_il"
```

## Prenotazioni, pagamenti e notifiche (storia di Giulia)

Giulia è socia: nei 7 giorni di **prelazione** dopo l'annuncio prenota 2
bottiglie dalla quota dei soci, a 45 €, e le paga con Stripe in modalità test.
Il pagamento è una **SAGA orchestrata da Edizioni**, tutta su Kafka (il giro
completo è in [eventi.md](eventi.md#la-saga-in-edizioni)).

```mermaid
sequenceDiagram
  actor Giulia
  participant E as edizioni
  participant K as Kafka
  participant P as pagamenti
  participant S as Stripe
  participant N as notifiche
  Giulia->>E: POST /prenotazioni/{id}/pagamento
  E-->>Giulia: 202, RichiestaPagamento nell'outbox (stesso commit)
  E->>K: pagamenti.comandi: RichiestaPagamento
  K->>P: RichiestaPagamento
  P->>S: PaymentIntent
  P->>K: pagamenti.esiti: PagamentoRiuscito o PagamentoFallito
  K->>E: esito
  Note over E: riuscito: CONFERMATA, bottiglie 112 e 113<br/>fallito: ANNULLATA, bottiglie di nuovo libere
  E->>K: edizioni.eventi: PrenotazioneConfermata, PrenotazioneAnnullata, TiraturaRidotta
  K->>N: eventi
  N-->>Giulia: avviso su WebSocket
```

Endpoint di Edizioni (dal gateway: `/api/edizioni/...`):

| Endpoint | Ruolo | Cosa fa |
|---|---|---|
| `GET /regole-di-vendita` | tutti | prezzi (45 € in prelazione, 52 € online), bottiglie per persona (2 e 6), 15 minuti per pagare |
| `POST /edizioni/{id}/prenotazioni` | SOCIO, CLIENTE | `{"bottiglie": 2, "maggiorenne": true}`: 201, da pagare entro 15 minuti; 409 con `motivo` (`PRELAZIONE_DEI_SOCI`, `LIMITE_PER_PERSONA`, `QUOTA_ESAURITA`, `MAGGIORE_ETA_NON_CONFERMATA`). La conferma dell'età serve per ogni acquisto, anche in prelazione |
| `GET /prenotazioni`, `GET /prenotazioni/{id}` | SOCIO, CLIENTE | solo le proprie (404 per quelle degli altri), con pagamento, numeri di bottiglia, annullamento e rimborso |
| `POST /prenotazioni/{id}/annullamento` | SOCIO, CLIENTE | annulla prima di pagare (causa `RINUNCIA`) e libera le bottiglie; 409 `PAGAMENTO_IN_CORSO` se il pagamento è già partito, `PRENOTAZIONE_CHIUSA` se è confermata o annullata |
| `POST /prenotazioni/{id}/pagamento` | SOCIO, CLIENTE | `{"metodoPagamento": "ctoken_..."}`, il riferimento dato dal modulo di Stripe nel browser, per Edizioni una stringa opaca: 202; 400 se manca; 409 `PAGAMENTO_GIA_RICHIESTO`, `PRENOTAZIONE_SCADUTA`, `PRENOTAZIONE_CHIUSA` |
| `POST /edizioni/{id}/vendita` | DISTILLATORE | chiude la prelazione prima dei 7 giorni |

**Edizioni**

- Le bottiglie escono dalla quota alla prenotazione. Chi prenota blocca la riga
  dell'edizione (`PESSIMISTIC_WRITE`): bottiglie libere e limite per persona
  tengono anche con molte richieste insieme.
- **Numeri di bottiglia** alla conferma, progressivi per edizione: il contatore
  `bottiglie_numerate` e la tabella `bottiglia_numerata`, con
  `UNIQUE (edizione_id, numero)`. Un'annullata non lascia buchi.
- Dopo 15 minuti senza esito `ScadenzaPrenotazioni` (ogni 30 s) annulla la
  prenotazione (`SCADUTA`). Un pagamento arrivato dopo non la riapre: parte
  `RichiestaRimborso`.

**Pagamenti** (Spring Boot, `pagamenti-db`)

- Consumer idempotente di `pagamenti.comandi` (gruppo `pagamenti`), outbox per
  `pagamenti.esiti`, retry (1, 2, 4, 8 s) e `pagamenti.dlt`.
- Stripe si chiama fuori dalla transazione, con la chiave di idempotenza
  `ginvault-pagamento-<prenotazione>`: un comando rielaborato non addebita due
  volte. A Stripe vanno solo gli id della prenotazione e dell'edizione.
- La chiave è `STRIPE_SECRET_KEY` nel `.env` (dashboard di Stripe in modalità
  test, *Sviluppatori* → *Chiavi API*). Una chiave live fa fallire l'avvio;
  senza chiave il servizio parte con un WARN e i comandi finiscono in
  `pagamenti.dlt`.
- `GET /api/pagamenti/configurazione` dà al browser la chiave pubblicabile
  (`STRIPE_PUBLISHABLE_KEY`, `pk_test_...`), pubblica per natura: serve al
  modulo della carta. Il modulo crea un ConfirmationToken, e Pagamenti crea e
  conferma il PaymentIntent con quello.

**Notifiche** (NestJS, `notifiche-db`)

- Legge `edizioni.eventi` e `pagamenti.esiti` (gruppo `notifiche`) con le regole
  dei consumer Spring: idempotenza, retry, `notifiche.dlt`.
- Gli avvisi, in italiano: la conferma con i numeri, l'annullamento, la tiratura
  cambiata (a chi ha bottiglie confermate, con i suoi numeri), il rimborso.
- REST per ogni utente con il login: `GET /api/notifiche/notifiche`,
  `POST .../{id}/letta`, `POST .../lette`.
- WebSocket `/api/notifiche/avvisi`: il gateway aggiunge il JWT all'handshake e
  Notifiche lo verifica. Chiude con 4401 se manca e con 4001 quando scade (dopo
  5 minuti: il front-end si ricollega); manda un `ping` ogni 25 s.
- Contro il *Cross-Site WebSocket Hijacking* il gateway controlla l'header
  `Origin` dell'handshake (`OriginWebSocketFilter`): aprono il WebSocket solo le
  pagine di GinVault (`http://localhost`, e `http://localhost:5173` per il dev
  server di Vite; variabile `WEBSOCKET_ORIGINI_AMMESSE`), un altro sito riceve
  403 prima che il gateway firmi il JWT. Il cookie di sessione partirebbe anche
  da un altro sito; l'`Origin` invece la pagina non la può falsificare.
- Con più repliche (2 su Kubernetes) ogni notifica fa un `NOTIFY` su
  `notifiche-db`, e ogni replica la consegna ai WebSocket che ha lei.

Messaggi e protocollo sono in
[eventi.md](eventi.md#i-messaggi-della-storia-di-giulia).

```bash
# Le prenotazioni e i numeri di bottiglia
docker compose exec edizioni-db psql -U edizioni -d edizioni -c "select stato, bottiglie, causa_annullamento, confermata_il from prenotazione order by prenotata_il"
docker compose exec edizioni-db psql -U edizioni -d edizioni -c "select edizione_id, numero, prenotazione_id from bottiglia_numerata order by numero"
# I pagamenti, con il riferimento di Stripe
docker compose exec pagamenti-db psql -U pagamenti -d pagamenti -c "select * from pagamento"
# Gli avvisi
docker compose exec notifiche-db psql -U notifiche -d notifiche -c "select destinatario, tipo, titolo, letta_il from notifica order by creata_il"
```

## Test

### Come lanciarli

Da IntelliJ (tasto destro sulla cartella `src/test` → *Run*) oppure senza Maven
installato, in un container. In entrambi i casi Docker Desktop deve essere
avviato: il container di Maven usa il Docker del portatile per avviare quelli di
Testcontainers.

```bash
# PowerShell, dalla cartella ginvault (sostituire "edizioni" con il servizio voluto)
docker run --rm -v "${PWD}/edizioni:/workspace" -v ginvault-m2:/root/.m2 -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -w /workspace maven:3.9-eclipse-temurin-21 mvn -B test

# Magazzino e produzione dipendono da giacenze-api: si monta tutto il repository e lo si installa prima
docker run --rm -v "${PWD}:/repo" -v ginvault-m2:/root/.m2 -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -w /repo maven:3.9-eclipse-temurin-21 sh -c 'mvn -B -q -f giacenze-api/pom.xml install && mvn -B -f magazzino/pom.xml test && mvn -B -f produzione/pom.xml test'
```

Il volume `ginvault-m2` conserva le dipendenze Maven tra un'esecuzione e l'altra.

- **Notifiche:** `npm test` nella cartella `notifiche` (Node 24, Docker acceso).
- **Stripe vero:** `StripeVeroTest` parla con Stripe in modalità test e senza la
  chiave si salta; si lancia con
  `docker compose -f pagamenti/stripe-vero.yml --env-file .env run --rm stripe-vero`.

### Cosa provano

Ogni servizio Spring ha test di sicurezza (401/403/200, token scaduto, firma
falsa, issuer sbagliato). Il gateway ha test sul flusso BFF: JWT inoltrato,
header falsi rimossi, pagina di login, JWKS, ruoli. Ricette, Edizioni, Magazzino
e Produzione hanno anche test di dominio, test web (`@WebMvcTest`) e test di
integrazione con un PostgreSQL vero, avviato da
[Testcontainers](https://testcontainers.com/).

| Servizio | Cosa si prova in più |
|---|---|
| **Edizioni → Ricette** | la parte di Ricette la fa [WireMock](https://wiremock.org/), un server HTTP vero: 404, 409, timeout e JWT inoltrato |
| **Magazzino** | un **Kafka vero** (`apache/kafka:4.3.0`, come in Compose): un consumer legge il topic e verifica chiave, busta JSON e partizione. Outbox: con Kafka **in pausa** la consegna risponde 201 e la riga resta in attesa con i tentativi falliti; quando Kafka riprende l'evento parte da solo; se la riga di outbox non si può scrivere (un trigger di prova la rifiuta) non si salva nemmeno la consegna |
| **Edizioni** (Kafka) | `EdizioneCreata` arriva su `edizioni.eventi` dall'outbox. `ResaRicalcolataTest` scrive su `produzione.eventi` al posto di Produzione: 10,8 kg → 540 e `TiraturaRidotta`, il lotto integrato (12 kg) → 600 e `TiraturaAumentata`; con ONLINE e BAR tutte prenotate `RicalcoloRifiutato` e l'edizione non cambia; la stessa resa rimandata si scarta; il database che rifiuta per un momento fa riprovare; un messaggio illeggibile e una resa per un'edizione che non esiste vanno subito in `edizioni.dlt` |
| **Produzione** (Kafka) | scrive sui topic di Edizioni e Magazzino. La catena: `EdizioneCreata` → piano da 12 kg; `ConsegnaRegistrata` da 10,8 → piano a 10,8 e `ResaRicalcolata`. **Idempotenza**: lo stesso messaggio rimandato, e uno con lo stesso `eventId` ma un altro ordine, non cambiano niente (il test aspetta che il consumer group abbia superato il loro offset). **Retry**: una consegna arrivata prima della sua edizione passa al nuovo tentativo. **Dead letter**: un messaggio non JSON e uno in versione 2 ci vanno subito e la consegna buona dopo di loro passa; una consegna per un'edizione che non esiste ci va dopo i tentativi, nella stessa partizione, con gli header `kafka_dlt-*` |
| **gRPC** | `GiacenzeGrpcTest` (magazzino) avvia il server vero su una porta libera e lo chiama con un client come quello di Produzione. `IntegrazioneLottiTest` (produzione) usa un magazzino finto con lo stesso contratto, su una porta vera: rifiuto per origine diversa, deadline di 2 secondi, magazzino lento o spento (503), JWT inoltrato, compensazione con `AnnullaRiserva` se il piano non si salva |
| **Edizioni** (Giulia) | `PrenotazioneTest` e `PagamentoDellaPrenotazioneTest` (dominio); `PrenotazioniIntegrazioneTest` e `SagaPagamentoTest` con PostgreSQL e Kafka veri (la parte di Pagamenti la fa il test sui topic): prelazione e limiti, carta rifiutata con le bottiglie che tornano libere, scadenza, rimborso, concorrenza (12 clienti insieme per 5 bottiglie; 20 conferme nello stesso istante con i numeri da 1 a 40, senza buchi né doppioni) |
| **Pagamenti** | `PagamentiStripeTest` con uno Stripe finto (WireMock: 402, 3D Secure, 500, 429, Stripe lento); `PagamentiIntegrazioneTest` con PostgreSQL e Kafka veri: lo stesso comando due volte chiama Stripe una volta sola, e con Stripe sempre giù il comando va in `pagamenti.dlt` |
| **Notifiche** | PostgreSQL e Kafka dei Testcontainers, due istanze di Notifiche e un finto gateway con la sua JWKS: gli avvisi di Giulia in diretta anche sull'istanza che non legge Kafka, i doppioni, il dead letter, i WebSocket chiusi con 4401 e 4001 |

## Comandi utili

```bash
docker compose ps                                  # tutti "Up ... (healthy)"
docker compose logs -f gateway                     # log di un servizio (Ctrl+C per uscire)
docker compose up -d --build --wait edizioni       # ricostruisce e riavvia un solo servizio
docker compose restart edizioni                    # riavvia senza ricostruire
docker compose stop                                # ferma tutto (i container restano)
docker compose down                                # rimuove container e reti (i dati restano nei volumi)
docker compose down -v                             # rimuove anche i volumi: DB e Kafka ripartono vuoti
```

### Database

```bash
# Console psql dentro il container
docker compose exec edizioni-db psql -U edizioni -d edizioni
```

In sviluppo i DB si raggiungono anche dal portatile, solo su `127.0.0.1` (non
dalla rete Wi-Fi): `localhost:5441` (edizioni) … `localhost:5446` (notifiche).
Utente e database sono il nome del servizio, la password quella del `.env`
(`EDIZIONI_DB_PASSWORD`, ...). Si aprono anche con il *Database tool* di
IntelliJ.

### Kafka

```bash
# Stato del quorum KRaft (il nodo 1 è leader e unico votante)
docker compose exec kafka /opt/kafka/bin/kafka-metadata-quorum.sh --bootstrap-server localhost:9092 describe --status

# I topic, con partizioni e leader (li crea il servizio kafka-topic, che poi termina)
docker compose exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe
docker compose logs kafka-topic

# I messaggi di un topic, con chiave e partizione (Ctrl+C per uscire)
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic magazzino.eventi --from-beginning --formatter-property print.key=true --formatter-property print.partition=true

# Il consumer group di Produzione: chi legge quale partizione, offset e lag
docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group produzione
# Il dead letter topic, con gli header che dicono perché (Ctrl+C per uscire)
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic produzione.dlt --from-beginning --formatter-property print.headers=true
```

I topic esistono solo se li crea `kafka-topic`: la creazione automatica è
spenta, e un nome sbagliato fa fallire il produttore invece di creare un topic
nuovo. Topic, chiavi e formato JSON sono in [eventi.md](eventi.md).

> **Git Bash su Windows:** i percorsi che iniziano con `/` (es. `/opt/kafka/...`)
> diventano percorsi Windows. Anteponi `MSYS_NO_PATHCONV=1` al comando, oppure
> usa PowerShell.

### Isolamento

```bash
# Un servizio non vede il DB di un altro
docker compose exec ricette sh -c "nc -z -w 2 edizioni-db 5432"     # → nc: bad address 'edizioni-db'
# nginx (front-end) vede solo il gateway: i servizi non sono sulla sua rete
docker compose exec frontend sh -c "nc -z -w 2 edizioni 8081"       # → nc: bad address 'edizioni'
# Kafka lo vedono solo i servizi che usano gli eventi (rete kafka-net)
docker compose exec ricette sh -c "nc -z -w 2 kafka 9092"           # → nc: bad address 'kafka'
docker compose exec edizioni sh -c "nc -z -w 2 kafka 9092 && echo raggiungibile"   # → raggiungibile
# Un servizio chiamato senza passare dal gateway (quindi senza JWT) rifiuta la richiesta
docker compose exec gateway sh -c "wget -S -qO /dev/null http://edizioni:8081/me"   # → 401
```

## Sviluppo in IntelliJ

- Ogni servizio è un progetto Maven a sé: tasto destro su `<servizio>/pom.xml`
  → *Add as Maven Project*.
- Per magazzino e produzione aggiungi anche `giacenze-api/pom.xml` e installalo
  una volta (*Maven* → `giacenze-api` → *Lifecycle* → `install`) prima di
  compilarli.
- Un servizio avviato da IntelliJ usa i default di `application.yml`: il suo DB
  su `localhost:544x` (esposto da `docker-compose.override.yml`) e la JWKS del
  gateway su `localhost:8080`.
- **La password del DB va messa nella *Run configuration*.** `application.yml`
  non ha più una password di default (`password: ${DB_PASSWORD:}`), quindi
  senza la variabile il servizio prova con una password vuota e non parte
  (`password authentication failed` o «no password was provided»). In
  *Run → Edit Configurations… → Environment variables* scrivi la stessa
  password che Compose dà al suo database, cioè la riga `<SERVIZIO>_DB_PASSWORD`
  del tuo `.env`. Con i volumi creati prima della PR #11 è il nome del
  servizio:

  | Servizio | Environment variables |
  |---|---|
  | edizioni | `DB_PASSWORD=edizioni` |
  | ricette | `DB_PASSWORD=ricette` |
  | produzione | `DB_PASSWORD=produzione` |
  | magazzino | `DB_PASSWORD=magazzino` |
  | pagamenti | `DB_PASSWORD=pagamenti` |
  | notifiche (Node, fuori da IntelliJ: `$env:DB_PASSWORD='notifiche'; npm run start:dev`) | `DB_PASSWORD=notifiche` |

  La *Run configuration* resta in `.idea/`, che è nel `.gitignore`: la password
  non finisce in un commit. Non spuntare *Store as project file*, che la
  salverebbe in `.run/`, dentro il repository.
- Il gateway in Docker inoltra le richieste ai container, non al servizio
  avviato in IntelliJ.

## Limiti noti

| Limite | Dettaglio |
|---|---|
| Sessione e chiave RSA del gateway in memoria | se il gateway si riavvia bisogna rifare il login. Con più repliche del gateway la sessione andrà su Redis e tutte le repliche dovranno firmare con la stessa chiave, letta da un segreto condiviso |
| Stripe solo in modalità test | il modulo accetta solo carte (niente Link né wallet), e il pagamento lo conferma il server |
| Niente 3D Secure | il pagamento parte dal server dopo che il browser ha già risposto (202), quindi la verifica della banca non si può mostrare. Una carta che la chiede (es. `4000 0025 0000 3155`) non viene addebitata: la prenotazione si annulla con un messaggio che lo spiega (`AUTENTICAZIONE_RICHIESTA`). Con carte europee vere sarebbe un limite serio |
| Avviso della tiratura | va solo a chi ha bottiglie confermate, non a chi ha una prenotazione ancora da pagare |
| Aumento di tiratura tutto su ONLINE | scelta provvisoria, da discutere (vedi [tiratura](#edizione-tiratura-quote-e-ricalcolo)) |
| Outbox (magazzino, edizioni, produzione, pagamenti) ed eventi elaborati | le righe pubblicate restano in `outbox`, e quelle di `evento_elaborato` in Produzione: andranno cancellate dopo qualche giorno (Kafka tiene i messaggi 7) con un job periodico. Un evento che non può partire mai (per esempio un topic che non esiste) blocca quelli dopo di lui, per non cambiarne l'ordine: si vede da `tentativi` e `ultimo_errore` |
| gRPC Produzione → Magazzino ([grpc.md](grpc.md#limiti-noti)) | se il piano non si salva dopo la riserva e anche `AnnullaRiserva` fallisce, i kg restano riservati finché Marco non ripete la richiesta (idempotente): c'è un log ERROR, ma nessun job che riprova da solo. Il bilanciamento è per connessione, e va bene con una replica. In Compose la 9084 è protetta solo dal JWT |
| Edizioni → Ricette non transazionale | un timeout dopo che Ricette ha segnato la formulazione dà un 503 con esito incerto, ma riprovare è innocuo (vedi [Edizioni chiama Ricette](#edizioni-chiama-ricette-validazione-rest)). Il circuit breaker c'è solo su Kubernetes, con Istio |
