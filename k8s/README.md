# GinVault su Kubernetes (Minikube)

Tutto GinVault gira su un cluster Minikube, nel namespace `ginvault`: il
front-end, il gateway e i sei microservizi (edizioni, ricette, produzione,
magazzino, pagamenti, notifiche), ognuno con il suo PostgreSQL, più Kafka per
gli eventi. Si entra solo dall'Ingress, su `http://localhost`. Le NetworkPolicy
isolano database, front-end, gateway e Kafka; Istio aggiunge mTLS, circuit
breaker e AuthorizationPolicy tra i servizi.

```mermaid
flowchart TB
    browser(["Browser: http://localhost"])
    tunnel["minikube tunnel<br/>127.0.0.1:80"]

    subgraph cluster["Cluster Minikube"]
        ingress["Ingress Controller<br/>ingress-nginx"]

        subgraph ns["namespace ginvault"]
            frontend["frontend<br/>2 pod nginx, app React"]
            gateway["gateway :8080<br/>login OAuth2<br/>sessione, JWT"]

            subgraph servizi["Microservizi"]
                edizioni["edizioni :8081<br/>→ ricette (REST)"]
                ricette["ricette :8082<br/>2 pod"]
                produzione["produzione :8083<br/>2 pod<br/>→ magazzino (gRPC)"]
                magazzino["magazzino :8084<br/>gRPC :9084"]
                pagamenti["pagamenti :8085"]
                notifiche["notifiche :8086<br/>2 pod<br/>WebSocket avvisi"]
            end

            subgraph db["Un PostgreSQL per servizio"]
                edizionidb[("edizioni-db")]
                ricettedb[("ricette-db")]
                produzionedb[("produzione-db")]
                magazzinodb[("magazzino-db")]
                pagamentidb[("pagamenti-db")]
                notifichedb[("notifiche-db")]
            end

            kafka[("Kafka<br/>kafka-0 (StatefulSet)")]
        end
    end

    stripe(["api.stripe.com<br/>modalità test"])

    browser --> tunnel --> ingress
    ingress -- "/api /auth /oauth2 /login /logout" --> gateway
    ingress -- "tutto il resto" --> frontend
    gateway -- "REST + JWT" --> servizi
    edizioni --- edizionidb
    ricette --- ricettedb
    produzione --- produzionedb
    magazzino --- magazzinodb
    pagamenti --- pagamentidb
    notifiche --- notifichedb
    db ~~~ kafka
    servizi -. "eventi (tutti tranne ricette)" .-> kafka
    kafka ~~~ stripe
    pagamenti -- "HTTPS" --> stripe
```

In breve:

- **Ingresso.** Il browser parla solo con `http://localhost`: pagine e API
  hanno la stessa origine, quindi i cookie del gateway valgono ovunque e non
  serve CORS. Il JWT non arriva mai al browser, che ha solo il cookie `SESSION`.
- **Gateway.** Fa il login OAuth2, tiene la sessione, firma un JWT e inoltra
  `/api/<servizio>/**` al servizio giusto. I servizi verificano il JWT con la
  chiave pubblica del gateway (`GET /.well-known/jwks.json`).
- **Eventi.** Edizioni, magazzino, produzione, pagamenti e notifiche pubblicano
  e consumano eventi su Kafka ([`docs/eventi.md`](../docs/eventi.md)).
- **Sicurezza, a livelli:**
  - [NetworkPolicy](#networkpolicy): ogni database accetta solo il suo
    servizio, Kafka solo chi lo usa;
  - [Istio](#istio-istiod-e-i-sidecar): un sidecar Envoy in ogni microservizio
    e nel front-end (non nei database, in Kafka e nel Job);
  - [mTLS](#istio-mtls-tra-i-microservizi) tra i sidecar;
  - [circuit breaker](#istio-circuit-breaker-su-edizioni--ricette) sulle
    chiamate da edizioni a ricette;
  - [AuthorizationPolicy](#istio-identità-e-authorizationpolicy): passano solo
    le chiamate previste.

## Avvio rapido

### Prerequisiti (una volta sola)

1. Docker Desktop avviato, Minikube ≥ 1.39, kubectl (va bene quello di Docker Desktop).
2. Il cluster. Conviene prima fermare lo stack Compose (`docker compose down`)
   per liberare RAM:
   ```powershell
   minikube start --driver=docker --cpus=4 --memory=8g
   minikube addons enable ingress
   minikube addons enable metrics-server
   ```
   8 GB pensando già a Istio: la memoria non si cambia senza ricreare il cluster.
3. Il file `.env` compilato (vedi il [README principale](../README.md)).
4. Redirect URI registrati sulle app OAuth:
   - Google: `http://localhost/login/oauth2/code/google`
   - GitHub: `http://localhost/login/oauth2/code/github`
5. `istioctl` 1.31.4, fuori dal repository. Istio 1.31 supporta Kubernetes da
   1.32 a 1.37 (il cluster è 1.37):
   ```powershell
   $v = '1.31.4'; $d = "$HOME\istio"
   New-Item -ItemType Directory -Force "$d\download", "$d\$v" | Out-Null
   curl.exe -sSL -o "$d\download\istioctl-$v-win-amd64.zip" "https://github.com/istio/istio/releases/download/$v/istioctl-$v-win-amd64.zip"
   curl.exe -sSL "https://github.com/istio/istio/releases/download/$v/istioctl-$v-win-amd64.zip.sha256"   # lo sha256 atteso...
   (Get-FileHash "$d\download\istioctl-$v-win-amd64.zip" -Algorithm SHA256).Hash                         # ...uguale a questo
   Expand-Archive "$d\download\istioctl-$v-win-amd64.zip" -DestinationPath "$d\$v" -Force
   Set-Alias istioctl "$d\$v\istioctl.exe"    # per questa PowerShell; per sempre, la cartella nel PATH
   istioctl version --remote=false            # client version: 1.31.4
   istioctl x precheck                        # No issues found
   ```

Da sapere sul cluster:

- Runtime **containerd** (default di Minikube 1.39): le immagini si
  costruiscono con `minikube image build`; `minikube docker-env` su Windows
  non funziona.
- CNI **kindnet**: applica le NetworkPolicy e lascia passare le probe HTTP del
  kubelet (arrivano da 10.244.0.1, l'IP del nodo).
- `kubectl top node` mostra CPU e RAM della VM di Docker Desktop, non i limiti
  di Minikube (4 CPU, 8 GB).

### Avvio da cluster vuoto

Da PowerShell, nella cartella del progetto:

```powershell
# 1) Immagini, costruite DENTRO il nodo Minikube (nessun registry)
minikube image build -t ginvault/edizioni:0.11 .\edizioni
minikube image build -t ginvault/ricette:0.3  .\ricette
minikube image build -t ginvault/pagamenti:0.4 .\pagamenti
minikube image build -t ginvault/notifiche:0.2 .\notifiche
#    magazzino e produzione hanno bisogno anche del modulo giacenze-api, che sta
#    fuori dalla loro cartella: un secondo build context con nome, che
#    minikube image build non sa passare. Si costruiscono con Docker Desktop
#    e si caricano nel nodo.
docker build --build-context giacenze-api=giacenze-api -t ginvault/magazzino:0.4 magazzino
docker build --build-context giacenze-api=giacenze-api -t ginvault/produzione:0.7 produzione
minikube image load ginvault/magazzino:0.4
minikube image load ginvault/produzione:0.7
minikube image build -t ginvault/gateway:0.6  .\gateway
minikube image build -t ginvault/frontend:0.10 .\frontend   # npm ci, test e build di Vite dentro l'immagine

# 2) Namespace e Secret (legge il .env, non stampa i valori)
.\k8s\crea-secret.ps1

# 3) Istio: istiod in istio-system, una volta per cluster (istioctl: vedi Prerequisiti).
#    Prima dei pod, così nascono già con il sidecar
istioctl install -f k8s\istio\installazione.yaml -y

# 4) Tutti gli altri oggetti (la prima volta il nodo scarica apache/kafka:4.3.0 da Docker Hub)
kubectl apply -k k8s/
kubectl apply -k k8s/istio/     # Sidecar, PeerAuthentication (mTLS STRICT), circuit breaker su ricette, AuthorizationPolicy

# 5) Attendere che i pod siano pronti
kubectl wait -n ginvault --for=condition=Ready pod -l '!job-name' --timeout=180s   # tutti i pod, tranne quelli dei Job
kubectl wait -n ginvault --for=condition=Complete job --all --timeout=180s         # il Job dei topic Kafka è terminato
kubectl get pods -n ginvault
```

Poi, in un **PowerShell come amministratore** (il tunnel apre la porta 80 del
portatile), da lasciare aperto:

```powershell
minikube tunnel
```

### Aprire l'app

Nel browser apri `http://localhost` (mai `127.0.0.1`, che risponde 404 di
proposito: i redirect URI sono registrati su `localhost`) → **Accedi** →
GitHub o Google. Controlli rapidi dopo il login: `/auth/me` (identità e ruoli
dalla sessione del gateway), `/api/edizioni/me` e `/api/ricette/me` (la stessa
identità letta dal JWT), `/api/edizioni/prova` (solo ruolo SOCIO).

Le storie complete: Marco dal front-end nella [Demo completa](#demo-completa)
(dalla console del browser in [`docs/demo-storia-marco.md`](../docs/demo-storia-marco.md)),
Elena in [`docs/demo-storia-elena.md`](../docs/demo-storia-elena.md), Giulia in
[`docs/demo-storia-giulia.md`](../docs/demo-storia-giulia.md).

**Dopo un riavvio del PC:** Docker Desktop → `minikube start` → `minikube tunnel`
(da amministratore). Oggetti e dati restano; il gateway riparte senza sessioni
e con una nuova chiave di firma, quindi va rifatto il login.

### Aggiornare un cluster che gira già

Le immagini di oggi sono `edizioni:0.11`, `pagamenti:0.4`, `notifiche:0.2`,
`gateway:0.6`, `frontend:0.10`, `ricette:0.3`, `magazzino:0.4` e
`produzione:0.7`. Rispetto alle PR #11-#13 (`edizioni:0.8`, `gateway:0.4`,
`frontend:0.5`, `produzione:0.5`: messaggi di pagamento alla versione 2,
creazione idempotente delle edizioni, controllo dell'Origin sul WebSocket,
nessuna password di default negli `application.yml`) cambiano:

- `gateway:0.6`: il ruolo attivo («Agisci come…»), il JWT porta solo quello,
  e ogni account è anche CLIENTE;
- `edizioni:0.11`: la stagione dell'edizione (con la migrazione delle edizioni
  che ci sono già), la conferma della maggiore età per ogni acquisto, il
  metodo di pagamento opaco (`RichiestaPagamento` v3) e l'annullamento prima di
  pagare (con la migrazione del vincolo sulla causa);
- `pagamenti:0.4`: legge `RichiestaPagamento` v3 (e ancora v1 e v2), conferma il
  pagamento con il token del modulo e dà al browser la chiave pubblicabile
  (`GET /configurazione`). Prima si rilancia `crea-secret.ps1`, con
  `STRIPE_PUBLISHABLE_KEY` nel `.env`;
- `produzione:0.7`: la tracciabilità dei lotti per l'area soci, anche per il
  cliente con una prenotazione confermata (tabella `acquisto_confermato`,
  dagli eventi `PrenotazioneConfermata`), e il tetto di 600 bottiglie
  producibili (con la migrazione dei piani);
- `frontend:0.10`: le pagine di tutto questo, «Le tue bottiglie» per il
  cliente, il modulo di Stripe, la prenotazione in tre passi, la campanella e la
  home per ruolo.

Le migrazioni partono da sole all'avvio e si possono ripetere. Prima si
costruiscono tutte le immagini, con i comandi del passo 1 di
[Avvio da cluster vuoto](#avvio-da-cluster-vuoto).

**Edizioni, Pagamenti e Notifiche si aggiornano insieme.** Le versioni nuove
leggono anche i messaggi di prima, ma quelle vecchie scartano i nuovi: se
uno dei tre resta indietro, `RichiestaPagamento` v3 o `PagamentoRiuscito` v2
finiscono in `pagamenti.dlt` o in `edizioni.dlt`, e la prenotazione si annulla
da sola dopo 15 minuti, anche se la carta era buona. Per questo si fermano
prima tutti e tre, e ripartono già alla versione nuova: i messaggi arrivati
nel frattempo aspettano nei topic e nelle outbox.

```powershell
# 1) I tre della SAGA: fermi, poi di nuovo su con le immagini nuove
kubectl scale deployment/edizioni deployment/pagamenti deployment/notifiche -n ginvault --replicas=0
kubectl get pods -n ginvault -l 'app.kubernetes.io/name in (edizioni,pagamenti,notifiche)'   # finché risponde "No resources found"
kubectl apply -n ginvault -f k8s/edizioni.yaml -f k8s/pagamenti.yaml -f k8s/notifiche.yaml
kubectl rollout status deployment/edizioni -n ginvault
kubectl rollout status deployment/pagamenti -n ginvault
kubectl rollout status deployment/notifiche -n ginvault

# 2) Gli altri, due alla volta (ogni pod nuovo parte prima che il vecchio si fermi:
#    con 8 GiB conviene non raddoppiare tutto insieme). Il gateway riparte senza sessioni
kubectl apply -n ginvault -f k8s/gateway.yaml -f k8s/frontend.yaml
kubectl rollout status deployment/gateway -n ginvault
kubectl rollout status deployment/frontend -n ginvault
kubectl apply -n ginvault -f k8s/ricette.yaml -f k8s/magazzino.yaml
kubectl rollout status deployment/ricette -n ginvault
kubectl rollout status deployment/magazzino -n ginvault
kubectl apply -n ginvault -f k8s/produzione.yaml
kubectl rollout status deployment/produzione -n ginvault

# 3) Controlli: niente da cambiare, 19 pod Running, le immagini nuove
kubectl apply -k k8s/
kubectl get pods -n ginvault
kubectl get deploy -n ginvault -o custom-columns='NOME:.metadata.name,IMMAGINE:.spec.template.spec.containers[0].image'
```

Poi una prenotazione dal browser con la carta `4242 4242 4242 4242` deve
diventare CONFERMATA, una con `4000 0000 0000 0002` ANNULLATA, e nei dead letter topic non deve
arrivare niente di nuovo:

```powershell
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-get-offsets.sh --bootstrap-server localhost:9092 --topic-partitions 'pagamenti.dlt,edizioni.dlt,notifiche.dlt'   # stessi numeri di prima
```

### macOS / Linux

`crea-secret.ps1` è uno script PowerShell. I comandi equivalenti (l'ultimo va
ripetuto per ogni database):

```bash
kubectl apply -f k8s/namespace.yaml
# al gateway solo le sue righe: non le chiavi di Stripe né le password di Compose
kubectl create secret generic gateway-segreti -n ginvault \
    --from-env-file=<(grep -vE '^\s*(STRIPE_[A-Z_]+|[A-Z]+_DB_PASSWORD)\s*=' .env) \
    --dry-run=client -o yaml | kubectl apply --server-side --field-manager crea-secret -f -
kubectl get secret edizioni-db -n ginvault >/dev/null 2>&1 || \
  kubectl create secret generic edizioni-db -n ginvault \
    --from-literal=POSTGRES_USER=edizioni \
    --from-literal=POSTGRES_PASSWORD="$(openssl rand -base64 24 | tr -d '+/=')"
```

Tutto il resto è stato provato solo su **Windows con driver Docker**. Su macOS e
Linux va verificato che `minikube tunnel` porti `http://localhost` all'Ingress.

## File

| File | Contenuto |
|---|---|
| `namespace.yaml` | Namespace `ginvault`, con la label `istio-injection=enabled` |
| `serviceaccount.yaml` | Otto ServiceAccount, una per microservizio, senza token dell'API: l'identità di ogni pod nel mesh |
| `<servizio>.yaml` | ConfigMap, Deployment, Service di edizioni, ricette (2 repliche), magazzino (porte 8084 e gRPC 9084), produzione (2 repliche), pagamenti, notifiche (2 repliche), gateway |
| `<servizio>-db.yaml` | PersistentVolumeClaim, Deployment, Service del PostgreSQL di ogni servizio |
| `frontend.yaml` | Deployment (2 repliche), Service |
| `kafka.yaml` | Service headless, StatefulSet (con il suo PVC), Job che crea i topic |
| `ingress.yaml` | Ingress: `/api`, `/auth`, `/oauth2`, `/login`, `/logout` → gateway; il resto → frontend |
| `networkpolicy-*.yaml` | Le dieci NetworkPolicy ([NetworkPolicy](#networkpolicy)) |
| `kustomization.yaml` | Elenco dei file: `kubectl apply -k k8s/` li applica tutti |
| `crea-secret.ps1` | Secret `gateway-segreti` e `pagamenti-stripe` (dal `.env`) e i sei `<servizio>-db` (password casuali). I Secret non stanno in nessun file del repository |
| `dati-demo.ps1`, `dati-demo/` | Azzera i dati e prepara le tre storie, dopo un backup ([Dati demo](#dati-demo)) |
| `istio/installazione.yaml` | Configurazione per `istioctl install`: profilo minimal, risorse ridotte (non è in nessun kustomization) |
| `istio/sidecar.yaml` | Sidecar `default`: ogni Envoy conosce solo i Service di ginvault e istiod |
| `istio/peer-authentication.yaml` | mTLS `STRICT`; la porta 8080 di frontend e gateway accetta anche l'Ingress in chiaro |
| `istio/circuit-breaker-ricette.yaml` | DestinationRule e VirtualService per le chiamate a Ricette |
| `istio/authorization-policy.yaml` | `nega-tutto` più una ALLOW per servizio |
| `istio/kustomization.yaml` | `kubectl apply -k k8s/istio/`, dopo l'installazione |
| `istio/demo/` | Guasti per la demo del circuit breaker ([`docs/demo-istio.md`](../docs/demo-istio.md)) e pod di prova per le AuthorizationPolicy ([`docs/demo-authz.md`](../docs/demo-authz.md)). Non sono in nessun kustomization |

## Gli oggetti

Tutto il namespace (`get all` non include ConfigMap, Secret, PVC e Ingress):

```powershell
kubectl get all,configmap,secret,pvc,ingress -n ginvault
```

Nella dashboard (`minikube dashboard`) scegliere prima il namespace `ginvault`
dal menu in alto. Altri comandi per mostrare ogni pezzo, divisi per argomento,
sono in fondo: [Comandi di verifica](#comandi-di-verifica).

### Namespace, Secret, ConfigMap, PVC

- **Namespace `ginvault`**: contiene tutto. Cancellarlo cancella anche Secret
  e dati dei database. La sua label `istio-injection=enabled` accende i sidecar.
- **Secret** (solo base64, **non cifrati**): `gateway-segreti` (il `.env`) al
  gateway, `pagamenti-stripe` a pagamenti, `<servizio>-db` (utente e password)
  sia a Postgres sia al servizio. Lo script usa `kubectl apply --server-side`,
  così i valori non finiscono nell'annotazione `last-applied-configuration`.
  I pod li leggono solo all'avvio: dopo una modifica serve un
  `kubectl rollout restart`.
- **ConfigMap**: la configurazione non riservata (host del DB, `JWKS_URI`, URI
  delle route del gateway...), così la stessa immagine va bene in Compose e
  qui. `SERVER_FORWARD_HEADERS_STRATEGY=native` fa ricostruire al gateway il
  `redirect_uri` OAuth dagli header `X-Forwarded-*` dell'Ingress.
- **PVC** `<servizio>-db-dati`: 1 GiB, il PV lo crea la StorageClass
  `standard`. I dati sopravvivono al pod; cancellare il PVC li cancella.

### Deployment, probe e risorse

Deployment → ReplicaSet → Pod: il ReplicaSet ricrea il pod se muore.

| | edizioni-db | edizioni | gateway | frontend |
|---|---|---|---|---|
| Immagine | `postgres:17-alpine` | `ginvault/edizioni:0.11` | `ginvault/gateway:0.6` | `ginvault/frontend:0.10` (nginx) |
| Repliche | 1 | 1 | 1 (sessione e chiave in memoria) | 2 (solo file statici) |
| Strategia | `Recreate` (mai due Postgres sullo stesso volume) | `RollingUpdate` | `RollingUpdate` | `RollingUpdate`, `maxSurge 1`, `maxUnavailable 0` |
| startupProbe | `pg_isready`, fino a 60 s | `/health/liveness`, fino a 2 min | `/health/liveness`, fino a 2 min | nessuna |
| readinessProbe | `pg_isready` | `/health/readiness` (include il DB) | `/health/readiness` (non dipende dai servizi a valle) | `GET /` ogni 10 s |
| livenessProbe | `pg_isready` | `/health/liveness` (non include il DB) | `/health/liveness` | `GET /` ogni 20 s |
| Memoria requests / limits | 128 Mi / 512 Mi | 384 Mi / 768 Mi | 384 Mi / 768 Mi | 16 Mi / 64 Mi |

Gli altri servizi Java (ricette 0.3, magazzino 0.4, produzione 0.5, pagamenti
0.2) e i loro database sono fatti come edizioni ed edizioni-db. Notifiche (0.2,
Node) ha probe sue ([Pagamenti e Notifiche](#pagamenti-e-notifiche-storia-di-giulia)).

- **readiness** fallita: il pod esce dal Service ma non viene riavviato;
  **liveness** fallita: il container viene riavviato. La readiness dei servizi
  include il database ma **non Kafka**: con Kafka giù gli eventi aspettano
  nell'outbox.
- Le probe HTTP accettano anche un 3xx: per questo `/health/**` del gateway è
  pubblico (altrimenti sarebbe un redirect a `/login`, sempre "sano").
- **requests** = quanto lo scheduler riserva; **limits** = tetto (oltre:
  `OOMKilled`). `imagePullPolicy: Never`: l'immagine deve essere nel nodo.
- **Front-end**: `maxUnavailable: 0`, quindi non si ferma mai. È il pod più
  chiuso: `runAsNonRoot`, `readOnlyRootFilesystem`, `capabilities: drop ALL`.

```powershell
kubectl get deploy,rs,pods -n ginvault -o wide
kubectl describe pod -n ginvault -l app.kubernetes.io/name=edizioni   # env, probe, eventi
```

### Service e Ingress

Un **Service** (tutti ClusterIP) dà un IP fisso e un nome DNS ai pod, e
inoltra solo a quelli Ready, elencati nell'**EndpointSlice**. Il Service
`frontend` espone la 80 verso la 8080 dei pod. Il Service `magazzino` ha due
porte con nome: `http` 8084 (per il gateway) e `grpc` 9084 (per produzione,
`appProtocol: kubernetes.io/h2c`).

L'**Ingress** `ginvault` sono solo regole per l'host `localhost`; le esegue
l'**Ingress Controller** ingress-nginx (addon di Minikube, namespace
`ingress-nginx`), collegato dall'**IngressClass** `nginx`.

| Path (`Prefix`) | Service | Cosa c'è |
|---|---|---|
| `/api` | `gateway` | le API dei servizi |
| `/auth` | `gateway` | `/auth/me`: chi è l'utente, i suoi ruoli |
| `/oauth2`, `/login` | `gateway` | inizio e ritorno del login OAuth2 |
| `/logout` | `gateway` | uscita (POST con il token CSRF) |
| `/` | `frontend` | tutto il resto: `/`, `/soci`, `/distilleria/...`, `/assets/...` |

Se più regole vanno bene vince la più lunga. Le pagine dell'app non sono
file: nginx risponde con `index.html` e il percorso lo legge React Router. Con
il driver Docker su Windows l'IP del nodo non è raggiungibile: per questo
serve `minikube tunnel`.

```powershell
kubectl describe ingress ginvault -n ginvault                       # ogni path → IP dei pod
kubectl logs -n ingress-nginx deploy/ingress-nginx-controller -f   # ogni richiesta del browser
```

### StatefulSet, Service headless, Job: Kafka

Kafka 4.3 in modalità KRaft, un solo nodo (broker e controller), come in
Compose ([`kafka.yaml`](kafka.yaml)). Il contratto degli eventi è in
[`docs/eventi.md`](../docs/eventi.md).

- **StatefulSet**, perché un broker ha un'identità: il pod si chiama sempre
  `kafka-0`, e `volumeClaimTemplates` gli dà il suo PVC (`dati-kafka-0`), che
  ritrova quando viene ricreato. Cancellare lo StatefulSet non cancella il PVC.
- **Service headless** (`clusterIP: None`): il nome `kafka` risponde con l'IP
  del pod, e il broker si annuncia come
  `kafka-0.kafka.ginvault.svc.cluster.local:9092`.
  `publishNotReadyAddresses: true` mette il nome nel DNS anche prima che il pod
  sia Ready (serve all'avvio).
- **Job `kafka-topic`**: aspetta il broker, crea i topic con 3 partizioni
  (`--if-not-exists`, quindi ripetibile) e termina (`Completed`). Topic:
  `edizioni.eventi`, `magazzino.eventi`, `produzione.eventi`,
  `pagamenti.comandi`, `pagamenti.esiti` e i dead letter `produzione.dlt`,
  `edizioni.dlt`, `pagamenti.dlt`, `notifiche.dlt`. Un'ora dopo la fine
  (`ttlSecondsAfterFinished`) Kubernetes lo cancella; il prossimo `apply` lo
  ricrea.
- Heap di 512 MB (limite 1 GiB), probe TCP sulla 9092,
  `auto.create.topics.enable=false`. Lo usano solo i pod con la label
  `ginvault/usa-kafka: "true"` ([NetworkPolicy](#networkpolicy)).

```powershell
kubectl logs -n ginvault job/kafka-topic                  # topic creati, partizioni, leader
kubectl exec -n ginvault kafka-0 -- /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe
```

### Transactional outbox con Kafka spento

Magazzino non manda gli eventi dalla richiesta HTTP: li scrive nella tabella
`outbox`, nella stessa transazione della consegna, e un publisher li manda a
Kafka ogni secondo ([`docs/eventi.md`](../docs/eventi.md#transactional-outbox)).
La prova: si spegne Kafka, si registra una consegna, si riaccende Kafka.

```powershell
# La tabella: cosa è partito (pubblicato_il) e cosa aspetta (tentativi, ultimo_errore)
kubectl exec -n ginvault deploy/magazzino-db -- psql -U magazzino -d magazzino -c "select numero, tipo, chiave, tentativi, pubblicato_il, ultimo_errore from outbox order by numero"

# 1) Kafka spento: il pod kafka-0 sparisce, il PVC dati-kafka-0 resta
kubectl scale statefulset kafka -n ginvault --replicas=0

# 2) Dal browser Elena registra una consegna: risposta 201, come sempre.
#    magazzino resta 2/2 Ready; la riga resta con pubblicato_il vuoto e i tentativi salgono
kubectl logs -n ginvault deploy/magazzino --tail=20

# 3) Kafka torna (stesso nome kafka-0, stesso disco, IP nuovo)
kubectl scale statefulset kafka -n ginvault --replicas=1
kubectl wait -n ginvault --for=condition=Ready pod/kafka-0 --timeout=180s
#    Entro una ventina di secondi: "Evento ConsegnaRegistrata ... pubblicato al tentativo N"
```

L'evento parte qualche secondo dopo il ritorno di Kafka: il broker finisce di
partire anche dopo essere Ready (la probe guarda solo la porta) e il producer
prova prima il vecchio IP. Arriva una copia sola nel topic. La storia completa
è al passo 9 di [`docs/demo-storia-elena.md`](../docs/demo-storia-elena.md).

### Consumer di produzione

Produzione legge `edizioni.eventi` e `magazzino.eventi` nel consumer group
`produzione`, un listener per topic; i messaggi che non riesce a elaborare
vanno in `produzione.dlt`
([`docs/eventi.md`](../docs/eventi.md#consumer-idempotenza-retry-e-dead-letter)).

Su Kubernetes Produzione ha **due repliche**, con un consumer per topic in
ogni pod (`SPRING_KAFKA_LISTENER_CONCURRENCY: "1"` nella ConfigMap; in Compose
sono 3):

- delle 3 partizioni di ogni topic, due le legge un pod e una l'altro; la
  chiave sceglie la partizione, quindi gli eventi di una botanica arrivano in
  ordine a un consumer solo;
- se un pod se ne va, l'altro prende le sue partizioni dall'ultimo offset;
- due repliche sono sicure: il publisher dell'outbox lavora una replica alla
  volta (blocco advisory di PostgreSQL), i consumer sono idempotenti, il piano
  ha `@Version`. Edizioni resta a una replica (SAGA, scadenze, outbox).

```powershell
# Chi legge cosa: 6 righe, una per partizione, con il pod (HOST è il suo IP), offset e lag
kubectl exec -n ginvault kafka-0 -- /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group produzione
kubectl logs -n ginvault deploy/produzione --tail=30
```

La demo (ribilanciamento, ordine delle consegne, Notifiche) è in
[`docs/demo-kafka-scalato.md`](../docs/demo-kafka-scalato.md).

### Consumer di edizioni

Edizioni legge `produzione.eventi` nel group `edizioni` (3 consumer, uno per
partizione). Ogni `ResaRicalcolata` ricalcola la tiratura e scrive
nell'outbox, nello stesso commit, `TiraturaRidotta`, `TiraturaAumentata` o
`RicalcoloRifiutato`. Gli scarti vanno in `edizioni.dlt`
([`docs/eventi.md`](../docs/eventi.md#il-consumer-di-edizioni)).

Se manca un topic (per esempio `edizioni.dlt` su un cluster vecchio), si
cancella e si riapplica il Job; i topic che esistono già restano come sono:

```powershell
kubectl delete job kafka-topic -n ginvault --ignore-not-found
kubectl apply -k k8s/
kubectl wait -n ginvault --for=condition=Complete job/kafka-topic --timeout=120s

kubectl exec -n ginvault kafka-0 -- /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group edizioni
```

### Pagamenti e Notifiche (storia di Giulia)

La SAGA del pagamento ([`docs/eventi.md`](../docs/eventi.md)):

1. edizioni pubblica `RichiestaPagamento` su `pagamenti.comandi`;
2. pagamenti addebita con Stripe (`api.stripe.com`, modalità test) e
   pubblica `PagamentoRiuscito` o `PagamentoFallito` su `pagamenti.esiti`;
3. edizioni conferma la prenotazione (`PrenotazioneConfermata` su
   `edizioni.eventi`);
4. notifiche salva l'avviso e lo manda al browser di Giulia sul WebSocket.

**Le chiavi di Stripe** (`STRIPE_SECRET_KEY` e la pubblicabile
`STRIPE_PUBLISHABLE_KEY`) stanno nel Secret `pagamenti-stripe`, creato da
`crea-secret.ps1` dalle righe del `.env`; lo script dice se ci sono e sono di
test, senza stamparle. Le NetworkPolicy
filtrano solo il traffico in entrata, quindi pagamenti raggiunge Internet.

```powershell
.\k8s\crea-secret.ps1                                          # "chiave di test presente", oppure un AVVISO
kubectl rollout restart deployment/pagamenti -n ginvault       # dopo aver cambiato il .env
```

**Notifiche con due repliche.** Le sei partizioni dei suoi due topic
(`edizioni.eventi`, `pagamenti.esiti`) si dividono tra i due pod, e ogni
evento lo legge un pod solo; il WebSocket di Giulia però può stare sull'altro.
Per questo ogni avviso nuovo fa un `NOTIFY` su `notifiche-db`: tutti e due i
pod sono in `LISTEN` e ognuno consegna ai WebSocket che ha.

```powershell
kubectl logs -n ginvault -l app.kubernetes.io/name=notifiche --prefix --tail=20
kubectl exec -n ginvault deploy/notifiche-db -- psql -U notifiche -d notifiche -c 'select client_addr, state, query from pg_stat_activity where query like $$LISTEN%$$'
```

Il WebSocket (`ws://localhost/api/notifiche/avvisi`) passa da Ingress e
gateway; notifiche manda un `ping` ogni 25 s perché ingress-nginx chiude un
WebSocket muto dopo 60 s. Probe di notifiche: startup e readiness su
`GET /health` (503 se il DB non risponde), liveness `tcpSocket`. La demo è in
[`docs/demo-storia-giulia.md`](../docs/demo-storia-giulia.md).

### gRPC tra produzione e magazzino

Quando Marco integra un lotto nel piano, produzione chiama il servizio gRPC
`Giacenze` di magazzino su `magazzino:9084`, con una deadline di 2 s e il JWT
di Marco nel metadata ([`docs/grpc.md`](../docs/grpc.md)). Il server gRPC gira
nello stesso pod di magazzino, accanto a Tomcat.

La NetworkPolicy `magazzino-grpc-solo-da-produzione` apre la 9084 solo a
produzione e lascia la 8084 aperta (gateway e probe).

```powershell
kubectl logs -n ginvault deploy/magazzino | Select-String 'gRPC Giacenze'
# Da un pod qualsiasi (senza sidecar, se no nc direbbe sempre APERTO): 9084 BLOCCATO, 8084 APERTO
kubectl run prova-rete -n ginvault --rm -it --restart=Never --image=busybox:1.36 --labels=sidecar.istio.io/inject=false -- sh -c 'for s in magazzino:9084 magazzino:8084; do nc -z -w 3 ${s%:*} ${s#*:} && echo $s APERTO || echo $s BLOCCATO; done'
# Da produzione, dal container istio-proxy (il suo traffico non passa da Envoy): 9084 APERTO
kubectl exec -n ginvault deploy/produzione -c istio-proxy -- sh -c 'nc -z -w 3 magazzino 9084 2>/dev/null && echo magazzino:9084 APERTO || echo magazzino:9084 BLOCCATO'
```

Da edizioni e dal gateway la 9084 è bloccata: vedi [Comandi di verifica](#networkpolicy-dai-pod).

La chiamata a mano con `grpcurl` è in [`docs/grpc.md`](../docs/grpc.md#provarlo).

### NetworkPolicy

Di default ogni pod può collegarsi a qualsiasi altro. Come le reti private di
Compose, dieci NetworkPolicy chiudono il traffico in entrata verso i pod
sensibili:

| NetworkPolicy | Pod protetti | Chi può entrare | Porta |
|---|---|---|---|
| `<servizio>-db-solo-da-<servizio>` (sei) | ogni database | solo il suo servizio (per notifiche-db i due pod, anche per LISTEN/NOTIFY) | 5432 |
| `frontend-solo-da-ingress` | frontend | il controller ingress-nginx | 8080 |
| `gateway-da-ingress-e-servizi` | gateway | il controller ingress-nginx; i pod con `app.kubernetes.io/component: microservizio` (per la JWKS) | 8080 |
| `kafka-solo-da-chi-usa-kafka` | kafka | i pod con `ginvault/usa-kafka: "true"`; Kafka stesso sulla 9093 | 9092, 9093 |
| `magazzino-grpc-solo-da-produzione` | magazzino | produzione sulla 9084; tutti sulla 8084 | 9084, 8084 |

- `policyTypes: [Ingress]`: si filtra solo l'entrata, l'uscita resta libera.
- Per il controller servono `namespaceSelector` e `podSelector` **nella stessa
  voce** (AND); in due voci separate varrebbero in OR.
- `ports` è la porta del pod (8080 per il front-end), non quella del Service.
- Non toccano `kubectl exec`, `kubectl port-forward` e le probe del kubelet.
- I servizi tra loro restano raggiungibili a livello di rete: chi può chiamare
  chi lo decidono, per identità, le
  [AuthorizationPolicy](#istio-identità-e-authorizationpolicy). Le
  NetworkPolicy si fidano delle label: chi crea un pod con la label giusta passa.

**La prova.** I pod di prova nascono **senza sidecar**
(`sidecar.istio.io/inject=false`): con il sidecar `nc -z` direbbe sempre
APERTO, perché la connessione la accetta Envoy. Dai microservizi si prova dal
container `istio-proxy`, il cui traffico non passa da Envoy.

```powershell
kubectl get networkpolicy -n ginvault

# Un pod qualsiasi: database, front-end, gateway, Kafka e magazzino:9084 BLOCCATI; i servizi APERTI
kubectl run prova-rete -n ginvault --rm -it --restart=Never --image=busybox:1.36 --labels=sidecar.istio.io/inject=false -- sh -c 'for s in edizioni-db:5432 ricette-db:5432 magazzino-db:5432 produzione-db:5432 pagamenti-db:5432 notifiche-db:5432 frontend:80 gateway:8080 kafka:9092 magazzino:9084 magazzino:8084 pagamenti:8085 notifiche:8086 ricette:8082; do nc -z -w 3 ${s%:*} ${s#*:} && echo $s APERTO || echo $s BLOCCATO; done'
# Con la label di chi usa Kafka, Kafka risponde
kubectl run prova-rete -n ginvault --rm -it --restart=Never --image=busybox:1.36 --labels=sidecar.istio.io/inject=false,ginvault/usa-kafka=true -- sh -c 'nc -z -w 3 kafka 9092 && echo kafka APERTO || echo kafka BLOCCATO'

# Da edizioni (usa Kafka) Kafka sì, da ricette no
kubectl exec -n ginvault deploy/edizioni -c istio-proxy -- sh -c 'nc -z -w 3 kafka 9092 2>/dev/null && echo APERTO || echo BLOCCATO'
kubectl exec -n ginvault deploy/ricette -c istio-proxy -- sh -c 'nc -z -w 3 kafka 9092 2>/dev/null && echo APERTO || echo BLOCCATO'
# Ogni servizio: Kafka e il proprio database sì, quello di un altro no
kubectl exec -n ginvault deploy/magazzino -c istio-proxy -- sh -c 'for s in kafka:9092 magazzino-db:5432 edizioni-db:5432; do nc -z -w 3 ${s%:*} ${s#*:} 2>/dev/null && echo $s APERTO || echo $s BLOCCATO; done'
# Da edizioni la JWKS del gateway è raggiungibile, il front-end no
kubectl exec -n ginvault deploy/edizioni -c istio-proxy -- sh -c 'curl -sf -o /dev/null -m 3 http://gateway:8080/.well-known/jwks.json && echo JWKS APERTO || echo JWKS BLOCCATO; curl -sf -o /dev/null -m 3 http://frontend/ && echo FRONTEND APERTO || echo FRONTEND BLOCCATO'
```

I servizi APERTI accettano la connessione TCP, ma con l'mTLS `STRICT` una
richiesta HTTP in chiaro viene poi rifiutata (vedi la sezione mTLS).

### Istio: istiod e i sidecar

Istio 1.31.4, profilo **minimal**: solo il control plane, **istiod**, nel
namespace `istio-system`. L'Ingress resta nginx
([`istio/installazione.yaml`](istio/installazione.yaml)).

- **Iniezione.** Per ogni pod nuovo istiod aggiunge `istio-init` (regole
  iptables) e il sidecar `istio-proxy` (Envoy, come sidecar nativo). Lo
  accende la label `istio-injection=enabled` del namespace; la label
  `sidecar.istio.io/inject: "false"` lo spegne per i database, `kafka-0` e il
  Job. Un pod nato prima dell'installazione va riavviato
  (`kubectl rollout restart deployment/<nome> -n ginvault`).
- **Risorse del sidecar**: 10m / 48Mi richiesti, limite 500m / 256Mi.
  `holdApplicationUntilProxyStarts`: l'applicazione parte quando Envoy è pronto.
- **Le probe** passano dall'agente del sidecar
  (`:15020/app-health/<container>/readyz`).
- **`Sidecar` `default`** ([`istio/sidecar.yaml`](istio/sidecar.yaml)): ogni
  Envoy conosce solo i Service di ginvault; le destinazioni esterne (Stripe)
  passano lo stesso.

Per le applicazioni non cambia niente: edizioni → Envoy di edizioni → Envoy di
ricette → ricette.

```powershell
kubectl get pods -n istio-system                  # istiod 1/1 Running
istioctl proxy-status                             # i 12 sidecar, sincronizzati con istiod
kubectl get pods -n ginvault                      # 2/2 i microservizi e il front-end, 1/1 DB e Kafka
```

### Istio: mTLS tra i microservizi

Con l'**mTLS** client e server si mostrano a vicenda un certificato: il
traffico tra due sidecar è cifrato e ognuno sa chi c'è dall'altra parte. Le
applicazioni parlano ancora in chiaro, ma solo dentro il proprio pod.

| Da → a | Come passa |
|---|---|
| sidecar → sidecar (es. edizioni → ricette) | mTLS |
| pod senza sidecar → microservizio | rifiutato (`Connection reset by peer`) |
| servizio → database, Kafka | TCP in chiaro: dall'altra parte non c'è un sidecar |
| ingress-nginx → frontend, gateway (porta 8080) | HTTP in chiaro, accettato (`PERMISSIVE`) |

Gli oggetti, in [`istio/peer-authentication.yaml`](istio/peer-authentication.yaml):

- **`default`**: `STRICT` per tutto il namespace.
- **`frontend-da-ingress`** e **`gateway-da-ingress`**: `STRICT` tranne la
  porta 8080, `PERMISSIVE`, perché il controller ingress-nginx non ha il
  sidecar (altrimenti `http://localhost` risponderebbe 502).

In uscita il sidecar sceglie da solo (**auto mTLS**): mTLS verso i pod con il
sidecar, TCP in chiaro verso gli altri. I certificati li firma istiod, con
l'identità della ServiceAccount del pod; durano 24 ore e si rinnovano da soli.

**Come verificare che edizioni → ricette è cifrato:** la configurazione, le
metriche del sidecar di ricette, i pacchetti sul filo.

```powershell
# La configurazione
kubectl get peerauthentication -n ginvault          # default, frontend-da-ingress, gateway-da-ingress: STRICT
$r = kubectl get pod -n ginvault -l app.kubernetes.io/name=ricette -o jsonpath='{.items[0].metadata.name}'
istioctl x describe pod $r -n ginvault              # "Workload mTLS mode: STRICT"
$g = kubectl get pod -n ginvault -l app.kubernetes.io/name=gateway -o jsonpath='{.items[0].metadata.name}'
istioctl x describe pod $g -n ginvault              # STRICT, "8080: PERMISSIVE"
istioctl proxy-config secret deploy/ricette -n ginvault   # "default" (il certificato, 24 ore) e "ROOTCA"

# Le metriche: le richieste ricevute dal sidecar di ricette, una riga per chiamante.
# Da edizioni e dal gateway: mutual_tls, con l'identità del chiamante.
kubectl exec -n ginvault deploy/ricette -c istio-proxy -- pilot-agent request GET stats/prometheus 2>$null | Select-String 'istio_requests_total\{reporter="destination"' | ForEach-Object { if ($_.Line -match 'source_workload="([^"]*)".*source_principal="([^"]*)".*response_code="([^"]*)".*connection_security_policy="([^"]*)"\} (\d+)') { '{0,-10} {1,-11} {2} {3} {4}' -f $Matches[1], $Matches[4], $Matches[3], $Matches[5], $Matches[2] } }
#   edizioni   mutual_tls  200 6 spiffe://cluster.local/ns/ginvault/sa/edizioni
#   gateway    mutual_tls  200 2 spiffe://cluster.local/ns/ginvault/sa/gateway

# I pacchetti: tcpdump in un container effimero nel pod di ricette. Con --profile=netadmin
# può catturare; parte da solo e cattura per 60 s. Ogni container effimero vuole un nome
# nuovo e resta nella spec del pod (terminato) finché il pod non si ricrea.
$c = "cattura-$(Get-Random -Maximum 100000)"
kubectl debug -n ginvault $r --image=alpine:3.22 --profile=netadmin --container=$c --quiet -- sh -c 'apk add -q tcpdump && timeout 60 tcpdump -i any -nn -A -l tcp port 8082 and greater 100' | Out-Null
do { Start-Sleep -Seconds 1 } until ((kubectl logs -n ginvault $r -c $c 2>$null) -match 'listening on')
# Entro i 60 s, due richieste. Da un pod senza sidecar, in chiaro: RIFIUTATA
kubectl run prova-chiaro -n ginvault --rm -i --restart=Never --image=busybox:1.36 --labels=sidecar.istio.io/inject=false -- sh -c 'wget -q -T 3 -O /dev/null http://ricette:8082/health && echo RISPOSTA || echo RIFIUTATA'
# Da edizioni, attraverso il suo sidecar: RISPOSTA
kubectl exec -n ginvault deploy/edizioni -c edizioni -- sh -c 'wget -q -O /dev/null http://ricette:8082/health && echo RISPOSTA || echo RIFIUTATA'
# Che cosa ha visto la scheda di rete
kubectl logs -n ginvault $r -c $c | Select-String -Pattern 'Flags', 'GET /health'
```

Nella cattura, su `eth0` la richiesta di busybox si legge (`GET /health`), quella
di edizioni no (solo byte cifrati). La si rivede in chiaro solo su `lo`, da
`127.0.0.6`: è l'Envoy di ricette che la passa all'applicazione, dentro il pod.

### Istio: circuit breaker su Edizioni → Ricette

Quando Marco crea un'edizione, edizioni chiama ricette (`GET /formulazioni/{id}`
e `POST /formulazioni/{id}/utilizzo`) e aspetta al massimo 2 s. Ricette ha
**due repliche**, e il sidecar di edizioni decide quanto aspettare, se
riprovare e se un pod va escluso. Nel codice di edizioni non c'è niente di
tutto questo: traduce solo i 502, 503 e 504 di Envoy nel suo 503.

Gli oggetti, in [`istio/circuit-breaker-ricette.yaml`](istio/circuit-breaker-ricette.yaml):

- **DestinationRule `ricette`**, come si parla con i pod:
  - `connectionPool` (*bulkhead*): al massimo 10 connessioni e 5 richieste in
    coda, oltre subito 503; `connectTimeout` 0,5 s;
  - `outlierDetection` (il **circuit breaker**): un pod con 3 errori 5xx di
    fila (anche timeout e connessioni fallite) è escluso per 30 s, poi 60, 90
    se ricapita. Si possono escludere tutti e due (`maxEjectionPercent: 100`):
    il circuito è aperto e Envoy risponde `503 no healthy upstream` senza
    chiamare ricette.
- **VirtualService `ricette`**, quanto aspettare e se riprovare. Route
  `da-edizioni`: `timeout: 1.8s`, `perTryTimeout: 0.8s`, un retry su un
  **altro** pod, solo per 502/503/504 e connessioni fallite (un 500 sarebbe
  uguale anche sull'altro pod). Route `altri` (il gateway): default di Istio.

**Timeout dell'applicazione e timeout del mesh: chi decide cosa.**

| | Timeout dell'applicazione | Timeout del mesh |
|---|---|---|
| Dove | `ricette.timeout: 2s` in [`edizioni/.../application.yml`](../edizioni/src/main/resources/application.yml) | `timeout` e `retries` nel VirtualService, `connectTimeout` nella DestinationRule |
| Chi lo decide | chi scrive edizioni: quanto può aspettare Marco e che cosa rispondergli | chi gestisce la piattaforma: quanto aspettare un pod, se riprovare, quando escluderlo |
| Che cosa sa | il significato: 404 formulazione inesistente (422 a Marco), 409 già usata | solo il trasporto: 5xx, timeout, connessioni |
| Come si cambia | nuova immagine o variabile, e riavvio | `kubectl apply`, attivo in pochi secondi |
| Dove vale | ovunque: Compose, test, Kubernetes | solo su Kubernetes con Istio |

La regola: **il timeout del mesh, retry compresi, sta dentro quello
dell'applicazione** (0,8 + 0,8 s < 1,8 s < 2 s). Così edizioni riceve sempre
una risposta da Envoy prima di arrendersi, Envoy non riprova per richieste già
abbandonate, e i retry non si moltiplicano (edizioni non riprova per conto suo).

| Situazione | Envoy di edizioni | edizioni riceve |
|---|---|---|
| Tutto bene | sceglie uno dei due pod | la risposta di ricette |
| Un pod risponde 503 o è lento (> 0,8 s) | riprova sull'altro | la risposta dell'altro, nessun errore |
| Un pod sbaglia 3 volte di fila | lo esclude per 30 s | nessun errore |
| Sbagliano tutti e due | li esclude tutti e due: circuito aperto | 503 `no healthy upstream` in 1-2 ms |
| Nessun pod (`--replicas=0`) | la lista degli endpoint è vuota | 503 `no healthy upstream` subito |
| Più di 10 richieste insieme, più 5 in coda | rifiuta le altre | 503 |

In tutti i casi di errore Marco riceve 503 "Ricette non disponibile" con
`Retry-After: 5`, e nessuna edizione viene creata. Senza Istio (Compose) il
messaggio è "Ricette non risponde… più lento di 2 secondi", dopo il timeout di
edizioni.

```powershell
istioctl analyze -n ginvault                                        # No validation issues found
# I due pod visti da edizioni: OUTLIER CHECK OK, oppure FAILED se escluso
istioctl proxy-config endpoint deploy/edizioni -n ginvault --cluster "outbound|8082||ricette.ginvault.svc.cluster.local"
```

**Provare i guasti:** [`docs/demo-istio.md`](../docs/demo-istio.md). I guasti
stanno in [`istio/demo/`](istio/demo/): un EnvoyFilter mette il filtro `fault`
(503 o ritardo) **nel sidecar di Ricette**. Il `fault` di un VirtualService non
serve, perché agisce nel sidecar di chi chiama: Ricette non viene chiamato e
l'outlier detection non conta niente.

### Istio: identità e AuthorizationPolicy

Le NetworkPolicy guardano label e IP. Con l'mTLS ogni richiesta porta anche
un'**identità**: l'ID SPIFFE della ServiceAccount di chi chiama. È quella che
usano le AuthorizationPolicy.

**Una ServiceAccount per servizio** ([`serviceaccount.yaml`](serviceaccount.yaml),
otto in tutto), scelta con `serviceAccountName`: istiod firma il certificato
del sidecar con `spiffe://cluster.local/ns/ginvault/sa/<nome>`.
`automountServiceAccountToken: false`, perché nessun servizio chiama l'API di
Kubernetes. Database, Kafka e Job, senza sidecar, non hanno identità.

L'identità di ogni pod, letta dal certificato del suo sidecar:

```powershell
Set-Alias istioctl "$HOME\istio\1.31.4\istioctl.exe"
istioctl proxy-config secret deploy/edizioni -n ginvault    # "default" (il certificato, 24 ore) e "ROOTCA"

# Per ogni pod dei microservizi: l'ID SPIFFE scritto nel suo certificato
function Identita {
  foreach ($s in 'gateway','frontend','edizioni','ricette','produzione','magazzino','pagamenti','notifiche') {
    foreach ($p in (kubectl get pod -n ginvault -l app.kubernetes.io/name=$s -o jsonpath='{.items[*].metadata.name}').Split(' ')) {
      $j = istioctl proxy-config secret $p -n ginvault -o json | ConvertFrom-Json
      $b = ($j.dynamicActiveSecrets | Where-Object { $_.name -eq 'default' }).secret.tlsCertificate.certificateChain.inlineBytes
      $pem = [Text.Encoding]::ASCII.GetString([Convert]::FromBase64String($b))
      $c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 (,[Convert]::FromBase64String(($pem -split '-----')[2]))
      '{0,-28} {1}' -f $p, ($c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' }).Format($false)
    }
  }
}
Identita
#   gateway-7fb75dd9d-jsdhv      URL=spiffe://cluster.local/ns/ginvault/sa/gateway
#   edizioni-748d9ffdc8-4z6bf    URL=spiffe://cluster.local/ns/ginvault/sa/edizioni
#   ...
```

**Deny-by-default** ([`istio/authorization-policy.yaml`](istio/authorization-policy.yaml)):
`nega-tutto` non permette niente; poi una `verso-<servizio>` per servizio dice
chi può chiamarlo e su quale porta. Decide il sidecar di chi riceve: se nessuna
regola corrisponde risponde subito `403 RBAC: access denied` (in gRPC
`PERMISSION_DENIED`), e l'applicazione non vede la richiesta.

| Chi è chiamato | Porta | Chi può chiamarlo |
|---|---|---|
| frontend | 8080 | l'Ingress Controller (in chiaro, senza identità) |
| gateway | 8080 | l'Ingress Controller (in chiaro, senza identità); i sei servizi, solo `GET /.well-known/jwks.json` |
| edizioni | 8081 | gateway |
| ricette | 8082 | gateway, edizioni |
| produzione | 8083 | gateway |
| magazzino | 8084 | gateway |
| magazzino | 9084 (gRPC) | produzione |
| pagamenti | 8085 | gateway |
| notifiche | 8086 | gateway (anche il WebSocket) |
| tutto il resto | | nessuno: 403 |

Fuori dalle AuthorizationPolicy restano database e Kafka (senza sidecar: li
proteggono le NetworkPolicy), le probe, `kubectl exec`/`port-forward` e le
chiamate in uscita (Kafka, Stripe).

**L'Ingress Controller non ha identità**: su frontend e gateway una regola
accetta richieste senza principal (`notPrincipals: ["*"]`), solo sulla 8080;
che lì arrivi solo l'Ingress lo garantiscono le NetworkPolicy. Un pod con la
label dei microservizi ma senza sidecar arriva al gateway come un browser
(senza sessione: 401), e più in là non va.

**NetworkPolicy e AuthorizationPolicy, due livelli che si sommano:**

| | NetworkPolicy | AuthorizationPolicy |
|---|---|---|
| Livello | rete (L3/L4): IP e porte | applicazione (L7): identità, porta, metodo, percorso |
| Chi la applica | il plugin di rete (kindnet) | il sidecar Envoy di chi riceve |
| Si fida di | label dei pod | certificato mTLS firmato da istiod |
| Vale per | tutti i pod, anche database e Kafka | solo i pod con il sidecar |
| Che cosa ferma | la connessione (chi chiama aspetta il timeout) | la richiesta (subito 403) |

Sulla porta gRPC di magazzino ci sono tutte e due: un pod con la label di
produzione ma un'altra identità riceve subito `grpc-status 7`; un pod senza la
label non apre nemmeno la connessione (`grpc-status 14` dopo 30 s). Le prove
sono in [`docs/demo-authz.md`](../docs/demo-authz.md).

```powershell
kubectl get authorizationpolicy -n ginvault                 # nega-tutto e le otto verso-<servizio>
$r = kubectl get pod -n ginvault -l app.kubernetes.io/name=ricette -o jsonpath='{.items[0].metadata.name}'
istioctl x authz check $r -n ginvault                       # nel sidecar: nega-tutto e verso-ricette
```

## Demo completa

Dal cluster spento alla storia di Marco, tutta dal front-end. Comandi
PowerShell, nella cartella del progetto.

**0. Prima di cominciare.** Docker Desktop avviato e stack Compose spento
(`docker compose down`): il front-end di Compose e `minikube tunnel` vogliono
entrambi la porta 80.

**1. Il cluster.**

```powershell
minikube start
kubectl get node              # STATUS Ready
```

Senza opzioni `minikube start` riprende il cluster esistente. Se il cluster
non c'è ancora: [Prerequisiti](#prerequisiti-una-volta-sola).

**2. Immagini e Secret**, solo se mancano o se il codice è cambiato:

```powershell
minikube image ls | Select-String ginvault    # frontend:0.10, gateway:0.6, edizioni:0.11, ricette:0.3, magazzino:0.4, produzione:0.7, pagamenti:0.4, notifiche:0.2
```

Per un'immagine che manca, il suo comando di
[Avvio da cluster vuoto](#avvio-da-cluster-vuoto). Su un cluster nuovo anche
`.\k8s\crea-secret.ps1` e `istioctl install -f k8s\istio\installazione.yaml -y`.

**3. Apply.**

```powershell
kubectl apply -k k8s/
kubectl apply -k k8s/istio/
kubectl wait -n ginvault --for=condition=Ready pod -l '!job-name' --timeout=180s   # tutti i pod, tranne quelli dei Job
kubectl wait -n ginvault --for=condition=Complete job --all --timeout=180s         # il Job dei topic Kafka è terminato
kubectl get pods -n ginvault
```

Diciannove pod `Running`:
- `2/2` (applicazione + sidecar): due `frontend`, `gateway`, `edizioni`, due
  `ricette`, `magazzino`, due `produzione`, `pagamenti`, due `notifiche`;
- `1/1` (senza sidecar): i sei database e `kafka-0`.

In più il pod del Job `kafka-topic`, `0/1 Completed`.

**4. Tunnel**, in un **PowerShell come amministratore** da lasciare aperto:

```powershell
minikube tunnel
```

Poi, in un PowerShell normale:

```powershell
curl.exe -I http://localhost/          # 200 con Content-Security-Policy: il front-end
curl.exe -i http://localhost/auth/me   # 401: il gateway, ancora senza sessione
```

**5. Login.** Apri `http://localhost` → **Accedi** → **Accedi con GitHub**, con
l'account che è in `RUOLI_DISTILLATORE`. Nel menu compaiono **Formulazioni** ed
**Edizioni**; **Il mio profilo** mostra il ruolo DISTILLATORE. (Per vedere le
richieste passare: `kubectl logs -n ingress-nginx deploy/ingress-nginx-controller -f`.)

**6. La storia di Marco.**

1. **Formulazioni** → **Nuova formulazione**: `Gin alla lavanda 2026`,
   botanica di stagione `lavanda`, dosi ginepro 25, lavanda 18, coriandolo 6 →
   **Registra la formulazione** (versione 1).
2. **Aggiungi una prova**: lavanda 20, coriandolo 5 (versione 2); poi ginepro
   24, lavanda 22, coriandolo 5 (versione 3).
3. Sulla versione 2: **Scegli questa versione** → **Sì, scegli questa**.
4. **Kg di lavanda disponibili** `12` → 600 bottiglie. Quote **Metà ai soci, un
   quarto ai bar, il resto online** (300 / 150 / 150) → **Crea l'edizione**.
   Edizioni ha chiesto la formulazione a Ricette via REST, con il JWT di Marco.
5. Nella pagina dell'edizione, **Ricalcola con nuova disponibilità** `10,8` →
   **Ricalcola la tiratura**: 600 → 540, ONLINE da 150 a 90.
6. **Edizioni**: l'edizione nell'elenco, con la tiratura nuova.

Facoltativo, **Ricette spento** (503 subito, niente lasciato a metà):

1. Prepara `Gin d'inverno 2026` (botanica `arancia amara`, ginepro 25, arancia
   amara 15), sceglila, scrivi `9` kg e le quote, ma non creare l'edizione.
2. `kubectl scale deployment/ricette -n ginvault --replicas=0`
3. **Crea l'edizione** → errore "momentaneamente fermo" con **Riprova**: il
   sidecar di Edizioni sa che Ricette non ha pod e risponde 503 da solo.
4. Riaccendi Ricette:
   ```powershell
   kubectl scale deployment/ricette -n ginvault --replicas=2
   kubectl rollout status deployment/ricette -n ginvault    # aspetta che sia Ready
   ```
5. **Riprova**: l'edizione viene creata.

**6+. Le altre storie**, sullo stesso cluster:
[Elena](../docs/demo-storia-elena.md) (ordine, consegna ridotta, eventi Kafka;
ruoli DISTILLATORE e RESP_ACQUISTI) e
[Giulia](../docs/demo-storia-giulia.md) (prenotazione, pagamento con Stripe in
modalità test, avviso in diretta; chiave di test nel `.env` e ruoli SOCIO,
DISTILLATORE e RESP_ACQUISTI).

**7. Fine.** **Esci** nel menu; Ctrl+C nel PowerShell del tunnel;
`minikube stop` (oggetti e dati restano).

## Dati demo

Prima della demo d'esame, per partire puliti: lo script cancella i dati di
GinVault sul cluster e prepara le tre storie. Chiede di scrivere `AZZERA`, e
prima di toccare qualcosa salva un `pg_dump` di ogni database fuori dal repo.

```powershell
.\k8s\dati-demo.ps1                 # chiede la conferma; -Conferma la salta
.\k8s\dati-demo.ps1 -SoloBackup     # solo il backup, nessun dato cambia
```

Cosa fa, in ordine:

1. controlla che `kubectl` punti a `minikube`, che database e Kafka siano pronti
   e che Edizioni sia almeno alla 0.9 (serve la colonna `stagione`);
2. salva i 6 database in `%USERPROFILE%\ginvault-backup\<data-ora>\<servizio>.dump`
   (`pg_dump -Fc`), e si ferma se un file è vuoto;
3. ferma i 6 servizi con un database (`replicas: 0`) e aspetta che i pod
   spariscano: mentre cancella nessuno scrive righe o eventi;
4. svuota tutte le tabelle (`TRUNCATE ... RESTART IDENTITY CASCADE`);
5. svuota tutti i topic con `kafka-delete-records`, fino alla fine di ogni
   partizione;
6. scrive i dati di partenza, con id fissi (`k8s/dati-demo/*.sql` e
   l'antefatto di Giulia);
7. fa ripartire i servizi con le repliche di prima, e aspetta la catena:
   Edizioni pubblica le due `EdizioneCreata` dall'outbox, Produzione ne fa i
   piani, Notifiche impara le edizioni, Magazzino ricrea fornitori e lotto dei
   campi;
8. stampa la «fotografia» del risultato (conteggi e dati, senza orari) e la
   salva accanto al backup. Due giri di fila danno la stessa fotografia.

Da dove parte ogni storia:

| Storia | Dati preparati | Si comincia da |
|---|---|---|
| [Marco](../docs/demo-storia-marco.md) | niente: catalogo vuoto | il passo 1, crea la sua formulazione |
| [Elena](../docs/demo-storia-elena.md) | l'edizione d'autunno annunciata: 12 kg, 600 bottiglie, il suo piano; fornitori e lotto dei campi | il passo 3, l'ordine da 12 kg |
| [Giulia](../docs/demo-storia-giulia.md) | l'edizione d'estate in prelazione per 7 giorni, con l'antefatto delle 111 bottiglie | il passo 4, la carta rifiutata |

La prelazione dura 7 giorni da quando gira lo script: va lanciato nella
settimana della demo, meglio la mattina stessa. Gateway, front-end, Secret e
sessioni non si toccano: dopo, il login resta valido.

**Perché si svuotano anche i topic.** I consumer ripartono dall'offset salvato,
ma con `auto-offset-reset: earliest` (e `fromBeginning` in Notifiche) un gruppo
senza offset, o con l'offset scaduto dopo 7 giorni, rilegge il topic dall'inizio.
Con le tabelle `evento_elaborato` vuote, i vecchi `EdizioneCreata` e
`ConsegnaRegistrata` ricreerebbero piani e avvisi di edizioni cancellate.
`kafka-delete-records` sposta l'inizio di ogni partizione alla fine: i vecchi
messaggi non si possono più leggere, i topic e le loro configurazioni restano.

**Rimettere un backup**, a servizio fermo (esempio con edizioni):

```powershell
kubectl scale deployment/edizioni -n ginvault --replicas=0
$pod = kubectl get pod -n ginvault -l app.kubernetes.io/name=edizioni-db -o jsonpath='{.items[0].metadata.name}'
Set-Location $env:USERPROFILE\ginvault-backup\<data-ora>     # kubectl cp vuole un percorso locale relativo
kubectl cp edizioni.dump ginvault/${pod}:/tmp/edizioni.dump
kubectl exec -n ginvault $pod -- pg_restore -U edizioni -d edizioni --clean --if-exists /tmp/edizioni.dump
kubectl scale deployment/edizioni -n ginvault --replicas=1
```

## Demo per l'esame

**Self-healing**: il pod cancellato viene ricreato, con un altro nome.

```powershell
kubectl delete pod -n ginvault -l app.kubernetes.io/name=edizioni
kubectl get pods -n ginvault -w          # Ctrl+C per uscire
```

**Persistenza** dei dati del DB:

```powershell
kubectl exec -n ginvault deploy/edizioni-db -- psql -U edizioni -d edizioni -c "create table demo(t text); insert into demo values ('prima del riavvio')"
kubectl delete pod -n ginvault -l app.kubernetes.io/name=edizioni-db
kubectl get pods -n ginvault -w
kubectl exec -n ginvault deploy/edizioni-db -- psql -U edizioni -d edizioni -c "select * from demo; drop table demo"
```

**Readiness contro liveness**: senza DB edizioni esce dal Service ma non viene riavviato.

```powershell
kubectl scale deployment/edizioni-db -n ginvault --replicas=0
kubectl get pods -n ginvault -w          # edizioni passa a 1/2 (il sidecar è pronto, l'applicazione no), RESTARTS resta 0
kubectl get endpointslice -n ginvault -l kubernetes.io/service-name=edizioni
kubectl scale deployment/edizioni-db -n ginvault --replicas=1
```

**Scalabilità**: produzione ha due repliche; il Service divide le richieste,
Kafka le partizioni.

```powershell
kubectl get endpointslice -n ginvault -l kubernetes.io/service-name=produzione   # due IP
kubectl exec -n ginvault kafka-0 -- /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group produzione   # due HOST
```

**Rolling update** con una nuova versione dell'immagine:

```powershell
minikube image build -t ginvault/edizioni:<nuovo tag> .\edizioni
# cambiare il tag in k8s/edizioni.yaml, poi:
kubectl apply -k k8s/
kubectl rollout status deployment/edizioni -n ginvault   # il nuovo pod parte prima che il vecchio si spenga
kubectl rollout history deployment/edizioni -n ginvault
kubectl rollout undo deployment/edizioni -n ginvault     # torna alla versione precedente
```

**Il front-end non si ferma mai**: un PowerShell interroga la home ogni mezzo
secondo, un altro riavvia i pod. Il primo stampa solo `200`.

```powershell
1..40 | ForEach-Object { curl.exe -s -o NUL -w "%{http_code} " http://localhost/; Start-Sleep -Milliseconds 500 }
```

```powershell
kubectl rollout restart deployment/frontend -n ginvault
kubectl rollout status deployment/frontend -n ginvault    # i pod nuovi Ready prima che i vecchi si spengano
```

**Un Secret è solo base64** (con una chiave non riservata):

```powershell
$b64 = kubectl get secret edizioni-db -n ginvault -o jsonpath='{.data.POSTGRES_USER}'
[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64))   # -> edizioni
```

**Le altre demo:**
[consumer Kafka scalato](../docs/demo-kafka-scalato.md),
[Istio: mTLS e circuit breaker](../docs/demo-istio.md),
[identità e AuthorizationPolicy](../docs/demo-authz.md),
[outbox con Kafka spento](#transactional-outbox-con-kafka-spento).

## Problemi frequenti

| Sintomo | Causa | Rimedio |
|---|---|---|
| `ErrImageNeverPull` | Immagine non nel nodo, o tag diverso | `minikube image build ...`; `minikube image ls` |
| `docker build` di magazzino o produzione: `Could not resolve dependencies` … `it.ginvault:giacenze-api:jar:0.2.0 was not found in https://repo.maven.apache.org/maven2` | Docker riusa il passo `mvn install` di `giacenze-api` (`CACHED`), ma la cache di `/root/.m2` della build non ha più il jar: Maven lo cerca su Maven Central, dove non c'è | La build senza cache: `docker build --no-cache --build-context giacenze-api=giacenze-api -t ginvault/magazzino:0.4 magazzino` (e lo stesso per `produzione:0.7`), poi `minikube image load` |
| `CreateContainerConfigError` | Manca un Secret o una ConfigMap | `.\k8s\crea-secret.ps1`; `kubectl describe pod` |
| `CrashLoopBackOff` | L'applicazione termina all'avvio | `kubectl logs -n ginvault <pod> --previous` |
| Pod `1/2 Running` a lungo | Readiness che fallisce (DB giù?) o sidecar non pronto (istiod?) | `kubectl describe pod`; `kubectl get pods -n istio-system` |
| `http://localhost` non risponde | Tunnel chiuso | `minikube tunnel` da amministratore |
| La porta 80 è occupata | Stack Compose acceso | `docker compose down` |
| 404 di nginx | Aperto `127.0.0.1` invece di `localhost` | Usare `http://localhost` |
| 502/503 di nginx | Pod `frontend` non Ready | `kubectl get pods -n ginvault -l app.kubernetes.io/name=frontend` |
| 502 dopo `apply -k k8s/istio/` | Manca la 8080 `PERMISSIVE` di frontend o gateway | `kubectl get peerauthentication -n ginvault` |
| `redirect_uri_mismatch` | URI non registrato sull'app OAuth | [Prerequisiti](#prerequisiti-una-volta-sola) |
| `authorization_request_not_found` | Sessione persa (gateway riavviato, cambio di host) | Rifare il login |
| Dopo il login si finisce su `http://localhost:5173` | `FRONTEND_URL` dello sviluppo con Vite ([`frontend/README.md`](../frontend/README.md)) | `kubectl set env deployment/gateway -n ginvault FRONTEND_URL-` |
| `password authentication failed` | Secret del DB ricreato, il volume ricorda la vecchia password | Cancellare Secret e PVC insieme (si perdono i dati), poi script e `apply` |
| Cambiato `.env` o ConfigMap, nessun effetto | Le variabili si leggono solo all'avvio | `kubectl rollout restart deployment/<nome> -n ginvault` |
| `kubectl wait ... pod --all` non finisce | Il pod del Job è `Completed`, mai Ready | I due `kubectl wait` di [Avvio](#avvio-da-cluster-vuoto) |
| `Job.batch "kafka-topic" is invalid ... field is immutable` | Il Job vecchio esiste ancora (un'ora) | `kubectl delete job kafka-topic -n ginvault`, poi `apply` |
| Un servizio non raggiunge Kafka | Manca la label `ginvault/usa-kafka: "true"` | Aggiungerla nel template del Deployment |
| `UnknownTopicOrPartition` | Nome di topic sbagliato (creazione automatica spenta) | [`docs/eventi.md`](../docs/eventi.md) |
| Un servizio nuovo non verifica i JWT (timeout sulla JWKS) | Manca la label `app.kubernetes.io/component: microservizio` | Aggiungerla nel template |
| `POST /api/...` → 403 subito | Manca l'header CSRF `X-XSRF-TOKEN` | [`docs/demo-storia-marco.md`](../docs/demo-storia-marco.md) |
| `403 RBAC: access denied` tra due servizi | Chiamata non prevista, o ServiceAccount sbagliata | `istioctl x authz check <pod> -n ginvault` |
| Un servizio nuovo riceve solo 403 | `nega-tutto`: manca la sua `verso-<servizio>` | ServiceAccount e ALLOW in `istio/authorization-policy.yaml` |
| Dopo il login le API rispondono 401 | Il servizio non scarica la JWKS (il gateway gli dà 403) | La sua identità in `verso-gateway` |
| Edizioni → 503 `no healthy upstream` con ricette acceso | Circuito aperto | `istioctl proxy-config endpoint` di edizioni; si richiude dopo 30 s |
| Il `fault` del VirtualService non apre il circuito | Agisce nel sidecar di chi chiama | I guasti di `istio/demo/guasto-*.yaml` ([`docs/demo-istio.md`](../docs/demo-istio.md)) |
| Microservizio `1/1` invece di `2/2` | Pod nato prima di Istio, o namespace senza label | `kubectl rollout restart deployment/<nome> -n ginvault` |
| Nel test delle NetworkPolicy tutto `APERTO` | La prova passa da Envoy | `--labels=sidecar.istio.io/inject=false` su `kubectl run`, `-c istio-proxy` su `kubectl exec` |
| `Connection reset by peer` da un pod di prova | Pod senza sidecar e mTLS `STRICT`: è voluto | Provare da un altro microservizio o con `port-forward` |

In PowerShell 5.1 `curl` è un alias di `Invoke-WebRequest`: usare `curl.exe`.

## Pulizia

- `kubectl delete -k k8s/` cancella **tutto**, compresi Secret e dati (cancella il namespace).
- `minikube stop` ferma il cluster tenendo oggetti e dati; `minikube delete` lo distrugge.

## Scelte e limiti (per l'orale)

- **Gateway a una replica**: sessione e chiave RSA in memoria. Per scalare:
  sessione su Redis e chiave in un Secret.
- **Database come Deployment + PVC + `Recreate`**: va bene con una replica; il
  caso da manuale sarebbe lo StatefulSet.
- **Secret non cifrati**: in un cluster vero, cifratura di etcd o Sealed /
  External Secrets.
- **Niente HTTPS**: Google accetta redirect `http://` solo verso `localhost`.
  Con un dominio vero: TLS sull'Ingress (es. cert-manager).
- **NetworkPolicy sui database e sui punti d'ingresso** (front-end, gateway,
  Kafka, la porta gRPC di magazzino), come le reti private di Compose. A
  livello di rete i servizi tra loro non sono isolati: lo fanno le
  AuthorizationPolicy, per identità. Le NetworkPolicy si fidano delle label:
  chi crea un pod con la label giusta passa.
- **Database e Kafka fuori dal mesh**: niente mTLS né AuthorizationPolicy; li
  proteggono NetworkPolicy e password.
- **Kafka in chiaro**, senza TLS né autenticazione (SASL): lo protegge solo la
  NetworkPolicy `kafka-solo-da-chi-usa-kafka`, e fuori dal mesh nemmeno l'mTLS
  di Istio lo copre. In un cluster vero si aggiungono TLS e SASL.
- **AuthorizationPolicy per porta, non per percorso** (tranne la JWKS): il
  gateway può chiamare tutti i percorsi di un servizio, edizioni tutti quelli
  di ricette; i ruoli dell'utente li controlla il JWT. Le regole sono per
  servizio: un pod di edizioni compromesso può fare quello che fa edizioni.
- **La 8080 di frontend e gateway accetta il chiaro**, perché l'Ingress è nginx
  senza sidecar. Sul gateway può arrivarci in chiaro anche un pod con la label
  dei microservizi, trattato come un browser. Con l'ingress gateway di Istio, o
  con il sidecar nel controller, anche quel tratto sarebbe mTLS.
- **Circuit breaker solo verso Ricette, e deciso da ogni sidecar per sé**: la
  DestinationRule vale anche per il gateway, ma ogni Envoy conta i suoi errori,
  e un pod escluso da edizioni può ricevere ancora le chiamate del gateway. Le
  altre chiamate tra servizi (produzione → magazzino in gRPC, pagamenti →
  Stripe) restano con i default di Istio.
- **Il gateway verso Ricette ha i default di Istio** (route `altri`): nessun
  timeout e fino a 2 retry su connessione fallita e 503, anche per le POST dal
  browser.
- **Limiti del `connectionPool` bassi** (10 connessioni, 5 richieste in coda):
  bastano per il traffico di GinVault e rendono visibile la paratia nella
  demo, ma 25 richieste nello stesso istante ne fanno già traboccare qualcuna
  (503 subito). In un sistema vero si dimensionano sul traffico misurato.
- **I guasti della demo sono EnvoyFilter**, cioè configurazione di Envoy così
  com'è: un'API di basso livello, che può cambiare tra le versioni di Istio.
  Vanno bene per una demo, non per la configurazione di tutti i giorni.
- **Istio minimal**: niente ingress gateway, Kiali, Prometheus, Grafana, Jaeger
  (costerebbero 0,5-1 GiB su 8). Lo stato si legge con `istioctl` e le
  statistiche di Envoy.
- **Sidecar con un limite di memoria basso**: 256Mi e un solo thread di lavoro
  (`concurrency: 1`), contro 1 GiB di default. Il nodo dichiara la memoria
  della VM di Docker Desktop (circa 15,5 GiB), non gli 8 GiB del container
  minikube, quindi lo scheduler non ci protegge: i limiti bassi sì
  ([`istio/installazione.yaml`](istio/installazione.yaml)).
- **Solo requests di CPU, nessun limite** (tranne i sidecar): oltre la
  richiesta un container rallenta invece di fallire.
- **Stessa immagine del front-end per Compose e Kubernetes**: nginx contiene
  anche il proxy verso `gateway:8080`, che serve a Compose; qui quel proxy non
  riceve traffico, perché l'Ingress manda le API direttamente al gateway. nginx
  però risolve il nome `gateway` all'avvio, quindi il Service `gateway` deve
  esistere.
- **Il front-end non ha configurazione per ambiente**: le API sono relative
  (`/api/...`) e la stessa build va bene ovunque, purché pagine e API stiano
  sulla stessa origine.
- **Un nodo solo**: le repliche sopravvivono a un pod che cade, non a un nodo.
  Kafka con un broker (replication factor 1) e un quorum KRaft di un solo
  controller: se si ferma, gli eventi aspettano nell'outbox. In un cluster
  vero: 3 broker, replication factor 3, `min.insync.replicas=2`.
- **Consumer scalati solo dove è sicuro**: Produzione e Notifiche a due
  repliche, Edizioni (SAGA, scadenze delle prenotazioni) e Pagamenti a una. Al
  massimo 3 consumer per topic, quante sono le partizioni. In Produzione il
  ribilanciamento ferma per un attimo tutti i consumer del gruppo
  (l'assegnazione di default, `RangeAssignor`); con
  `CooperativeStickyAssignor` si sposterebbero solo le partizioni che cambiano
  pod.

## Da Docker Compose a Kubernetes

| Docker Compose | Kubernetes |
|---|---|
| un servizio (container) | Deployment → ReplicaSet → Pod |
| nome del servizio come hostname | Service (ClusterIP) + DNS del cluster |
| `environment:` | ConfigMap |
| `.env` con i segreti | Secret |
| volume con nome | PersistentVolumeClaim → PersistentVolume |
| `healthcheck:` | startup / readiness / liveness probe |
| `restart: unless-stopped` | il ReplicaSet ricrea il pod |
| servizio che fa un lavoro e termina (`kafka-topic`) | Job |
| volume e nome fisso di Kafka | StatefulSet con `volumeClaimTemplates` + Service headless |
| `depends_on: condition: service_healthy` | nessun equivalente: si riavvia finché le dipendenze non ci sono, e la readiness tiene il pod fuori dal Service |
| `ports: "80:8080"` del front-end | Ingress + `minikube tunnel` |
| nginx del front-end smista `/api`, `/login`... | regole per path dell'Ingress |
| reti private `<servizio>-db-net`, `frontend-net`, `kafka-net` | NetworkPolicy |
| `docker compose up --build` | `minikube image build` + `kubectl apply -k k8s/` |

## Comandi di verifica

Per mostrare all'orale che cosa fa ogni pezzo, oltre ai comandi delle sezioni
sopra. PowerShell 5.1, nella cartella del progetto, con il cluster acceso
(19 pod `Running`) e `istioctl` come in [Prerequisiti](#prerequisiti-una-volta-sola).
Leggono e basta, tranne il topic di prova di Kafka, che si cancella alla fine.

Due regole valgono per tutte le prove di rete:
- un pod con il sidecar fa passare le sue connessioni da Envoy, che le accetta
  sempre: `nc -z` direbbe APERTO anche verso un pod bloccato. Per questo si
  prova dal container `istio-proxy` (il suo traffico, utente 1337, non passa da
  Envoy) o da un pod con `--labels=sidecar.istio.io/inject=false`;
- gli strumenti di Kafka girano dentro `kafka-0`, che ha un limite di 1 GiB con
  il broker a 512 MiB: partono con `KAFKA_HEAP_OPTS=-Xmx128m`.

### Oggetti e risorse

```powershell
kubectl get svc,endpointslice -n ginvault
# Il Service magazzino: due porte con nome, http 8084 e grpc 9084
kubectl get svc magazzino -n ginvault -o custom-columns='PORTE:.spec.ports[*].name,NUMERI:.spec.ports[*].port'
kubectl get endpointslices -n ginvault -l kubernetes.io/service-name=magazzino
kubectl get ingress -n ginvault                        # host localhost
kubectl get ingressclass                               # nginx
# Un Service dal portatile, senza Ingress (in un'altra finestra; il port-forward passa dal kubelet)
kubectl port-forward -n ginvault svc/edizioni 18081:8081
curl.exe http://localhost:18081/health/readiness
kubectl port-forward -n ginvault svc/frontend 18080:80   # il front-end senza Ingress
kubectl logs -n ginvault deploy/gateway -f             # Ctrl+C per uscire
kubectl top pod -n ginvault                            # CPU e memoria (addon metrics-server)
kubectl top pods -n ginvault --containers | Select-String istio-proxy   # i sidecar, con il limite di 256Mi
kubectl describe secret pagamenti-stripe -n ginvault   # la chiave e quanti byte, non il valore
```

### Istio

```powershell
istioctl version                                  # client, control plane e data plane 1.31.4
# L'iniezione: istio-init (regole iptables) e istio-proxy (sidecar nativo)
kubectl get pod -n ginvault -l app.kubernetes.io/name=edizioni -o jsonpath='{.items[0].spec.initContainers[*].name}'          # istio-init istio-proxy
# Le probe riscritte: passano dall'agente del sidecar
kubectl get pod -n ginvault -l app.kubernetes.io/name=gateway -o jsonpath='{.items[0].spec.containers[0].readinessProbe.httpGet}'  # porta 15020
kubectl logs -n ginvault deploy/edizioni -c istio-proxy --tail=20
istioctl proxy-config cluster deploy/edizioni -n ginvault     # i Service che il sidecar di edizioni conosce
# Le richieste di edizioni a ricette, contate dal sidecar (metriche di Istio)
kubectl exec -n ginvault deploy/edizioni -c istio-proxy -- pilot-agent request GET stats/prometheus | Select-String 'istio_requests_total.*destination_service_name="ricette"'
```

Il circuit breaker su Ricette:

```powershell
kubectl get destinationrule,virtualservice -n ginvault          # ricette e ricette
kubectl get pods -n ginvault -l app.kubernetes.io/name=ricette  # due pod 2/2
# Che cosa è arrivato al sidecar di edizioni
istioctl proxy-config cluster deploy/edizioni -n ginvault --fqdn ricette.ginvault.svc.cluster.local -o json   # circuitBreakers (10 connessioni, 5 in coda), outlierDetection, "connectTimeout": "0.500s"
istioctl proxy-config route deploy/edizioni -n ginvault --name 8082 -o json   # route "da-edizioni": "timeout": "1.800s", retryPolicy
istioctl proxy-config route deploy/gateway -n ginvault --name 8082 -o json    # il gateway ha solo la route "altri"
# Venti chiamate da edizioni, poi le statistiche del suo sidecar e come si sono divise tra i pod
kubectl exec -n ginvault deploy/edizioni -c edizioni -- sh -c 'for i in $(seq 1 20); do wget -q -O /dev/null http://ricette:8082/health; done'
kubectl exec -n ginvault deploy/edizioni -c istio-proxy -- pilot-agent request GET stats 2>$null | Select-String 'ricette.*\.(outlier_detection\.ejections_active|upstream_rq_total|upstream_rq_retry|upstream_rq_per_try_timeout|upstream_rq_pending_overflow|upstream_cx_none_healthy|membership_healthy):'
kubectl get pod -n ginvault -l app.kubernetes.io/name=ricette -o name | ForEach-Object { $_; kubectl exec -n ginvault $_ -c istio-proxy -- pilot-agent request GET stats/prometheus 2>$null | Select-String 'istio_requests_total\{reporter="destination".*source_workload="edizioni"' | ForEach-Object { if ($_.Line -match 'response_code="(\d+)".*connection_security_policy="([^"]*)"\} (\d+)') { "  $($Matches[1]) $($Matches[2]): $($Matches[3])" } } }
```

Le statistiche sono contatori dall'avvio del sidecar: si guarda come cambiano.
`ejections_active` dice quanti pod sono esclusi adesso, `upstream_rq_pending_overflow`
quante richieste ha rifiutato la paratia.

### NetworkPolicy, dai pod

```powershell
kubectl describe networkpolicy gateway-da-ingress-e-servizi -n ginvault       # l'Ingress Controller e i pod "microservizio"
kubectl describe networkpolicy magazzino-grpc-solo-da-produzione -n ginvault  # 9084 solo da produzione, 8084 da tutti
# Ogni servizio: Kafka e il proprio database sì, quello di un altro no (produzione anche magazzino:9084)
kubectl exec -n ginvault deploy/produzione -c istio-proxy -- sh -c 'for s in kafka:9092 produzione-db:5432 magazzino-db:5432 magazzino:9084; do nc -z -w 3 ${s%:*} ${s#*:} 2>/dev/null && echo $s APERTO || echo $s BLOCCATO; done'
# Pagamenti e notifiche: anche la JWKS del gateway
kubectl exec -n ginvault deploy/pagamenti -c istio-proxy -- sh -c 'for s in kafka:9092 pagamenti-db:5432 notifiche-db:5432 edizioni-db:5432; do nc -z -w 3 ${s%:*} ${s#*:} 2>/dev/null && echo $s APERTO || echo $s BLOCCATO; done; curl -sf -o /dev/null -m 3 http://gateway:8080/.well-known/jwks.json && echo JWKS APERTO || echo JWKS BLOCCATO'
kubectl exec -n ginvault deploy/notifiche -c istio-proxy -- sh -c 'for s in kafka:9092 notifiche-db:5432 pagamenti-db:5432 edizioni-db:5432; do nc -z -w 3 ${s%:*} ${s#*:} 2>/dev/null && echo $s APERTO || echo $s BLOCCATO; done; curl -sf -o /dev/null -m 3 http://gateway:8080/.well-known/jwks.json && echo JWKS APERTO || echo JWKS BLOCCATO'
# La porta gRPC di magazzino: da edizioni e dal gateway BLOCCATA
kubectl exec -n ginvault deploy/edizioni -c istio-proxy -- sh -c 'nc -z -w 3 magazzino 9084 2>/dev/null && echo APERTO || echo BLOCCATO'
kubectl exec -n ginvault deploy/gateway -c istio-proxy -- sh -c 'nc -z -w 3 magazzino 9084 2>/dev/null && echo APERTO || echo BLOCCATO'
# Il falso positivo, per vederlo: dal container dell'applicazione la connessione la accetta
# Envoy, e nc dice APERTO anche verso Kafka, che per ricette è bloccato
kubectl exec -n ginvault deploy/ricette -c ricette -- sh -c 'nc -z -w 3 kafka 9092 && echo APERTO || echo BLOCCATO'
# Le NetworkPolicy filtrano solo l'entrata: pagamenti raggiunge Stripe (APERTO)
kubectl exec -n ginvault deploy/pagamenti -c istio-proxy -- sh -c 'nc -z -w 5 api.stripe.com 443 2>/dev/null && echo APERTO || echo BLOCCATO'
```

### AuthorizationPolicy e identità

```powershell
kubectl get serviceaccount -n ginvault                 # default più le otto dei microservizi
# Nel container dell'applicazione nessun token dell'API di Kubernetes (automountServiceAccountToken: false)...
kubectl exec -n ginvault deploy/edizioni -c edizioni -- ls /var/run/secrets/kubernetes.io/serviceaccount   # No such file or directory
# ...il sidecar ha il suo, per farsi firmare il certificato da istiod
kubectl exec -n ginvault deploy/edizioni -c istio-proxy -- ls /var/run/secrets/tokens                     # istio-token
# Dalla parte di chi riceve: chi ha chiamato ricette, e con quale identità (source_principal)
kubectl exec -n ginvault deploy/edizioni -c edizioni -- wget -qO /dev/null -T 5 http://ricette:8082/health
kubectl exec -n ginvault deploy/ricette -c istio-proxy -- pilot-agent request GET stats/prometheus 2>$null | Select-String 'istio_requests_total\{reporter="destination"' | ForEach-Object { if ($_.Line -match 'source_workload="([^"]*)".*source_principal="([^"]*)"') { '{0,-10} {1}' -f $Matches[1], $Matches[2] } }
#   edizioni   spiffe://cluster.local/ns/ginvault/sa/edizioni
kubectl describe authorizationpolicy verso-ricette -n ginvault   # gateway ed edizioni, porta 8082

# Una chiamata non prevista, da ricette a magazzino, con un container effimero con curl:
# esce dal sidecar di ricette con l'identità di ricette, e quello di magazzino risponde 403
$r = kubectl get pod -n ginvault -l app.kubernetes.io/name=ricette -o jsonpath='{.items[0].metadata.name}'
$c = "curl-$(Get-Random -Maximum 100000)"
kubectl debug -n ginvault $r --image=curlimages/curl:8.11.1 --container=$c --quiet -- sleep 600 | Out-Null
do { Start-Sleep -Seconds 1; kubectl exec -n ginvault $r -c $c -- true 2>$null } until ($LASTEXITCODE -eq 0)
kubectl exec -n ginvault $r -c $c -- curl -s -w ' %{http_code}' http://magazzino:8084/health   # RBAC: access denied 403
```

Il container effimero resta nella spec del pod (terminato) finché il pod non si
ricrea; ogni prova vuole un nome nuovo, per questo `Get-Random`.

### Kafka, dentro kafka-0

```powershell
kubectl get statefulset,pod,pvc,job -n ginvault -l 'app.kubernetes.io/name in (kafka,kafka-topic)'
kubectl top pod -n ginvault kafka-0
# KRaft a un nodo: un solo voter, che è anche il leader
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-metadata-quorum.sh --bootstrap-server localhost:9092 describe --status
# I consumer group di pagamenti e notifiche (produzione ed edizioni sono più sopra)
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group pagamenti
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group notifiche
# I dead letter topic: 3 partizioni come gli altri
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic produzione.dlt
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic edizioni.dlt
# I messaggi scartati, con gli header kafka_dlt-* (si ferma dopo 5 s senza messaggi)
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic produzione.dlt --from-beginning --timeout-ms 5000 --formatter-property print.headers=true
# Gli eventi di magazzino, con la chiave (la botanica)
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic magazzino.eventi --from-beginning --timeout-ms 5000 --formatter-property print.key=true
```

Chiave e partizione, su un topic di prova: i messaggi finti nei topic veri li
leggerebbero i consumer. I messaggi si scrivono dentro `kafka-0` (`echo`), non
dallo stdin di PowerShell 5.1, che aggiungerebbe un BOM e un `\r` a ogni riga.

```powershell
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic prova.chiavi --partitions 3 --replication-factor 1
kubectl exec -n ginvault kafka-0 -- sh -c 'for m in ed-1:uno ed-2:due ed-1:tre lavanda:quattro ed-1:cinque; do echo $m; done | KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic prova.chiavi --reader-property parse.key=true --reader-property key.separator=:'
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic prova.chiavi --from-beginning --timeout-ms 5000 --formatter-property print.key=true --formatter-property print.partition=true
#   ed-1 sempre nella stessa partizione, in ordine: uno, tre, cinque
kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic prova.chiavi
```

### Database

Le query leggono e basta; i nomi di tabelle e colonne sono quelli delle entità
JPA (e di `notifiche/src/database/schema.ts`).

```powershell
kubectl exec -n ginvault deploy/edizioni-db -- psql -U edizioni -d edizioni -c "\dt"
# Edizioni: gli eventi in uscita (outbox) e quelli già elaborati, con l'esito
kubectl exec -n ginvault deploy/edizioni-db -- psql -U edizioni -d edizioni -c 'select tipo, chiave, pubblicato_il, tentativi from outbox order by creato_il'
kubectl exec -n ginvault deploy/edizioni-db -- psql -U edizioni -d edizioni -c 'select event_id, tipo, esito, partizione, posizione from evento_elaborato'
kubectl logs -n ginvault deploy/edizioni --tail=30     # partizioni assegnate, rese applicate (INFO) e rifiutate (WARN)
# Produzione: i piani, gli eventi già elaborati, le integrazioni da magazzino (gRPC)
kubectl exec -n ginvault deploy/produzione-db -- psql -U produzione -d produzione -c "select edizione_id, botanica, kg_previsti, kg_disponibili from piano_di_produzione"
kubectl exec -n ginvault deploy/produzione-db -- psql -U produzione -d produzione -c "select event_id, tipo, topic, partizione, posizione from evento_elaborato"
kubectl exec -n ginvault deploy/produzione-db -- psql -U produzione -d produzione -c 'select piano_id, lotto_id, origine, kg, motivo from piano_integrazione'
# Magazzino: le riserve dei lotti. Una riserva annullata (compensazione) sparisce da
# qui e lascia un WARN 'Riserva annullata' nel log di magazzino
kubectl exec -n ginvault deploy/magazzino-db -- psql -U magazzino -d magazzino -c 'select lotto_id, piano_id, kg, riservata_da from lotto_riserva'
# Pagamenti: il metodo di GinVault (CARTA_INSERITA; CARTA_DI_PROVA e pm_card_visa nelle
# righe di prima), la carta della ricevuta e il riferimento presso Stripe (pi_...)
kubectl exec -n ginvault deploy/pagamenti-db -- psql -U pagamenti -d pagamenti -c 'select * from pagamento'
# Notifiche: gli avvisi salvati
kubectl exec -n ginvault deploy/notifiche-db -- psql -U notifiche -d notifiche -c 'select tipo, destinatario, titolo, creata_il, letta_il from notifica order by creata_il'
# Un pod di notifiche ripartito senza il suo database: nel log precedente c'è ECONNREFUSED
kubectl logs -n ginvault <pod notifiche> --previous --tail=5
```
