# Demo: identità e AuthorizationPolicy

Che cosa mostra, su Minikube e senza toccare il codice:

- **ogni microservizio ha la sua identità** nel mesh, scritta nel certificato
  del suo sidecar;
- **deny-by-default:** passano solo le chiamate previste. Le altre ricevono
  dal sidecar di chi è chiamato `403 RBAC: access denied`, senza arrivare
  all'applicazione;
- **la label non basta:** un pod che si dà la label dei microservizi passa
  le NetworkPolicy, ma senza l'identità giusta riceve 403;
- **due livelli:** le NetworkPolicy fermano la connessione, le
  AuthorizationPolicy la richiesta;
- **l'Ingress Controller,** che non ha il sidecar né un'identità, arriva in
  chiaro solo a frontend e gateway, sulla porta 8080;
- **le probe** continuano a passare, e le demo di Marco, Elena, Giulia e
  Istio funzionano come prima.

La configurazione è spiegata in [`k8s/README.md`](../k8s/README.md), sezione
[Istio: identità e AuthorizationPolicy](../k8s/README.md#istio-identità-e-authorizationpolicy).
I comandi sono per PowerShell, nella cartella `ginvault`. Non serve il login:
le chiamate vanno a `/health`, alla JWKS e all'handshake del WebSocket. Ci
vogliono circa 15 minuti.

## 0. Prima di cominciare

Il cluster con GinVault e Istio, come in
[Avvio da cluster vuoto](../k8s/README.md#avvio-da-cluster-vuoto), compreso
`kubectl apply -k k8s/istio/`.

```powershell
Set-Alias istioctl "$HOME\istio\1.31.4\istioctl.exe"   # per questa finestra
kubectl get pods -n ginvault                            # 18 pod: 2/2 i servizi e il front-end, 1/1 i DB e kafka-0
kubectl get serviceaccount -n ginvault                  # default più le otto dei microservizi
kubectl get authorizationpolicy -n ginvault             # nega-tutto e le otto verso-<servizio>
```

**I client della demo** sono container effimeri con `curl`, uno nel pod di
ogni servizio da cui si chiama. Le loro richieste escono dal sidecar del pod,
quindi con l'identità di quel servizio: una chiamata dal container effimero
nel pod di ricette è, per il mesh, una chiamata di ricette. I container si
fermano dopo un'ora e restano, terminati, nella spec del pod finché il pod non
si ricrea.

```powershell
# Il container effimero con curl nel pod di <servizio>: uno per servizio, riusato
$CurlIn = @{}
function Client($servizio) {
  if (-not $CurlIn[$servizio]) {
    $pod = kubectl get pod -n ginvault -l app.kubernetes.io/name=$servizio -o jsonpath='{.items[0].metadata.name}'
    $c = "curl-$(Get-Random -Maximum 100000)"
    kubectl debug -n ginvault $pod --image=curlimages/curl:8.11.1 --container=$c --quiet -- sleep 3600 | Out-Null
    do { Start-Sleep -Seconds 1; kubectl exec -n ginvault $pod -c $c -- true 2>$null } until ($LASTEXITCODE -eq 0)
    $CurlIn[$servizio] = @($pod, $c)
  }
  $CurlIn[$servizio]
}

# Chiama <da> <url>: il codice HTTP e l'inizio della risposta.
# "prova" è il pod di prova della sezione 4
function Chiama($da, $url) {
  if ($da -eq 'prova') { $p = 'prova-authz'; $c = 'curl' } else { $p, $c = Client $da }
  $r = kubectl exec -n ginvault $p -c $c -- sh -c "rm -f /tmp/r; curl -s -m 12 -o /tmp/r -w %{http_code} $url; printf ' '; head -c 60 /tmp/r | tr '\n' ' '"
  '{0,-10} -> {1,-52} {2}' -f $da, $url, $r
}

# Una chiamata gRPC a magazzino:9084, senza JWT. grpc-status 16 (UNAUTHENTICATED)
# vuol dire che è arrivata a magazzino; 7 (PERMISSION_DENIED) con "RBAC: access
# denied" che l'ha fermata il sidecar di magazzino
function Grpc($da) {
  if ($da -eq 'prova') { $p = 'prova-authz'; $c = 'curl' } elseif ($da -eq 'finta') { $p = 'prova-finta-produzione'; $c = 'curl' } else { $p, $c = Client $da }
  $r = kubectl exec -n ginvault $p -c $c -- sh -c "printf '\0\0\0\0\0' > /tmp/v; curl -s -i -m 40 --http2-prior-knowledge -H 'content-type: application/grpc' -H 'te: trailers' --data-binary @/tmp/v http://magazzino:9084/ginvault.giacenze.v1.Giacenze/Disponibilita | grep -i -E '^HTTP|^grpc-status|^grpc-message' | tr -d '\r' | tr '\n' ' '"
  '{0,-10} -> {1,-52} {2}' -f $da, 'gRPC magazzino:9084', $r
}

# L'handshake del WebSocket degli avvisi di notifiche: 101 vuol dire arrivato
function WebSocket($da) {
  if ($da -eq 'prova') { $p = 'prova-authz'; $c = 'curl' } else { $p, $c = Client $da }
  $r = kubectl exec -n ginvault $p -c $c -- sh -c "curl -s -i -m 3 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' http://notifiche:8086/avvisi | grep -a -E '^HTTP|RBAC' | tr -d '\r' | tr '\n' ' '"
  '{0,-10} -> {1,-52} {2}' -f $da, 'WebSocket notifiche:8086/avvisi', $r
}

# Le richieste negate dal sidecar di <servizio>, dalle metriche di Istio:
# codice 403 e identità di chi ha chiamato
function Negate($servizio) {
  foreach ($p in (kubectl get pod -n ginvault -l app.kubernetes.io/name=$servizio -o name)) {
    kubectl exec -n ginvault $p -c istio-proxy -- pilot-agent request GET stats/prometheus 2>$null | Select-String 'istio_requests_total\{reporter="destination"' | ForEach-Object {
      if ($_.Line -match 'response_code="403"' -and $_.Line -match 'source_principal="([^"]*)".*\} (\d+)$') { '{0,-40} 403 x{1}  da {2}' -f $p, $Matches[2], $Matches[1] }
    }
  }
}
```

La prima chiamata da un servizio crea il suo container effimero: ci vogliono
alcuni secondi.

## 1. Le identità

Ogni microservizio ha la sua ServiceAccount
([`k8s/serviceaccount.yaml`](../k8s/serviceaccount.yaml)), e istiod firma il
certificato del sidecar con il suo ID SPIFFE. La funzione `Identita`, che lo
legge con `istioctl proxy-config secret`, è in
[k8s/README.md](../k8s/README.md#istio-identità-e-authorizationpolicy):

```powershell
kubectl get pod -n ginvault -o custom-columns=POD:.metadata.name,SA:.spec.serviceAccountName
Identita
#   gateway-7fb75dd9d-jsdhv      URL=spiffe://cluster.local/ns/ginvault/sa/gateway
#   frontend-c64c6748f-mh7jq     URL=spiffe://cluster.local/ns/ginvault/sa/frontend
#   edizioni-748d9ffdc8-4z6bf    URL=spiffe://cluster.local/ns/ginvault/sa/edizioni
#   ricette-894dffccc-74lr6      URL=spiffe://cluster.local/ns/ginvault/sa/ricette
#   ...
```

## 2. Le policy

In [`k8s/istio/authorization-policy.yaml`](../k8s/istio/authorization-policy.yaml):
`nega-tutto`, senza regole, e una ALLOW per ogni servizio.

```powershell
kubectl get authorizationpolicy -n ginvault
kubectl get authorizationpolicy verso-ricette -n ginvault -o yaml     # gateway ed edizioni, porta 8082
$r = kubectl get pod -n ginvault -l app.kubernetes.io/name=ricette -o jsonpath='{.items[0].metadata.name}'
istioctl x authz check $r -n ginvault
#   ACTION   AuthorizationPolicy      RULES
#   ALLOW    nega-tutto.ginvault      1
#   ALLOW    verso-ricette.ginvault   1
```

`nega-tutto` vale per tutti i pod con il sidecar e non permette niente. Le
ALLOW aggiungono quello che serve: per ogni pod passa una richiesta che
corrisponde ad almeno una regola.

## 3. Le chiamate previste passano

```powershell
Chiama edizioni http://ricette:8082/health              # Marco: edizioni legge la formulazione
Chiama gateway  http://ricette:8082/health
Chiama gateway  http://edizioni:8081/health
Chiama gateway  http://produzione:8083/health
Chiama gateway  http://magazzino:8084/health
Chiama gateway  http://pagamenti:8085/health
Chiama gateway  http://notifiche:8086/health
foreach ($s in 'edizioni','ricette','produzione','magazzino','pagamenti','notifiche') { Chiama $s http://gateway:8080/.well-known/jwks.json }
Grpc produzione                                          # Elena: produzione riserva la botanica
WebSocket gateway                                        # Giulia: gli avvisi in diretta
```

Atteso:

```
edizioni   -> http://ricette:8082/health                           200 {"status":"UP","groups":["liveness","readiness"]}
gateway    -> http://ricette:8082/health                           200 {"status":"UP","groups":["liveness","readiness"]}
...
gateway    -> http://notifiche:8086/health                         200 {"status":"UP","database":"UP","kafka":"IN_ASCOLTO"}
edizioni   -> http://gateway:8080/.well-known/jwks.json            200 {"keys":[{"kty":"RSA","e":"AQAB","use":"sig","kid":"...
...
produzione -> gRPC magazzino:9084                                  HTTP/2 200  grpc-status: 16 grpc-message: Serve il JWT dell'utente nel metadata authorization (Bearer <jwt>)
gateway    -> WebSocket notifiche:8086/avvisi                      HTTP/1.1 101 Switching Protocols
```

Il gRPC risponde `UNAUTHENTICATED` perché manca il JWT: è magazzino che
risponde, quindi la chiamata è passata dal suo sidecar. Il WebSocket riceve
`101`, poi notifiche lo chiude con 4401, perché manca il token.

## 4. Le chiamate non previste: 403

```powershell
Chiama ricette    http://magazzino:8084/health         # ricette non chiama magazzino
Chiama produzione http://magazzino:8084/health         # produzione sì, ma solo in gRPC sulla 9084
Chiama ricette    http://edizioni:8081/health          # edizioni la chiama solo il gateway
Chiama edizioni   http://notifiche:8086/health
WebSocket edizioni                                     # il WebSocket solo dal gateway
Chiama edizioni   http://gateway:8080/api/ricette/health   # dal gateway i servizi prendono solo la JWKS
```

Atteso, tutte subito:

```
ricette    -> http://magazzino:8084/health                         403 RBAC: access denied
produzione -> http://magazzino:8084/health                         403 RBAC: access denied
ricette    -> http://edizioni:8081/health                          403 RBAC: access denied
edizioni   -> http://notifiche:8086/health                         403 RBAC: access denied
edizioni   -> WebSocket notifiche:8086/avvisi                      HTTP/1.1 403 Forbidden RBAC: access denied
edizioni   -> http://gateway:8080/api/ricette/health               403 RBAC: access denied
```

Il 403 lo dà il sidecar di chi è chiamato: l'applicazione non vede la
richiesta. Le metriche di Istio lo registrano con l'identità di chi ha
chiamato:

```powershell
Negate magazzino
Negate edizioni
#   pod/magazzino-6cc9df9485-grb58           403 x1  da spiffe://cluster.local/ns/ginvault/sa/produzione
#   pod/magazzino-6cc9df9485-grb58           403 x1  da spiffe://cluster.local/ns/ginvault/sa/ricette
#   pod/edizioni-748d9ffdc8-4z6bf            403 x1  da spiffe://cluster.local/ns/ginvault/sa/ricette
```

**Un pod con il sidecar e una ServiceAccount di prova.**
[`k8s/istio/demo/pod-di-prova.yaml`](../k8s/istio/demo/pod-di-prova.yaml)
crea la ServiceAccount `prova` e un pod con `curl` che la usa. Il pod ha
apposta la label dei microservizi, `app.kubernetes.io/component: microservizio`:
la NetworkPolicy del gateway, che si fida delle label, lo lascia passare.

```powershell
kubectl apply -f k8s/istio/demo/pod-di-prova.yaml
kubectl wait pod/prova-authz -n ginvault --for=condition=Ready --timeout=120s
Chiama prova http://edizioni:8081/health
Chiama prova http://ricette:8082/health
Chiama prova http://gateway:8080/.well-known/jwks.json     # la NetworkPolicy lo lascia passare, il sidecar no
```

Atteso:

```
prova      -> http://edizioni:8081/health                          403 RBAC: access denied
prova      -> http://ricette:8082/health                           403 RBAC: access denied
prova      -> http://gateway:8080/.well-known/jwks.json            403 RBAC: access denied
```

La label la può mettere chiunque crei un pod; il certificato con
`.../sa/prova` lo firma istiod, e non è tra le identità permesse.

## 5. Due livelli: NetworkPolicy e AuthorizationPolicy

La porta gRPC di magazzino ha tutte e due le protezioni: la NetworkPolicy fa
entrare solo i pod con la label di produzione, l'AuthorizationPolicy solo
l'identità di produzione.

```powershell
Grpc ricette          # fermato dalla NetworkPolicy: la connessione non si apre
```

Atteso, dopo circa **30 secondi**:

```
ricette    -> gRPC magazzino:9084                                  HTTP/2 200  grpc-status: 14 grpc-message: upstream connect error or disconnect/reset before headers. retried and the latest reset reason: connection timeout
```

Il sidecar di ricette accetta la richiesta e prova ad aprire la connessione
verso magazzino, ma la rete la scarta: tre tentativi da 10 s (quello iniziale
e i due retry di default di Istio), poi `UNAVAILABLE`. Magazzino non sa
niente.

Ora un pod che si finge produzione: ha la sua label, ma l'identità `prova`
([`finta-produzione.yaml`](../k8s/istio/demo/finta-produzione.yaml); la sua
readiness fallisce sempre, così non entra nel Service di produzione):

```powershell
kubectl apply -f k8s/istio/demo/finta-produzione.yaml
do { Start-Sleep -Seconds 2; kubectl exec -n ginvault prova-finta-produzione -c curl -- true 2>$null } until ($LASTEXITCODE -eq 0)
Grpc finta            # passa la NetworkPolicy, lo ferma il sidecar di magazzino
kubectl delete -f k8s/istio/demo/finta-produzione.yaml
```

Atteso, subito:

```
finta      -> gRPC magazzino:9084                                  HTTP/2 200  grpc-status: 7 grpc-message: RBAC: access denied
```

Per una chiamata gRPC Envoy risponde con un errore gRPC: `PERMISSION_DENIED`
invece di 403.

| | NetworkPolicy | AuthorizationPolicy |
|---|---|---|
| Che cosa ferma | la connessione | la richiesta |
| Come se ne accorge chi chiama | timeout (qui 30 s, poi 503 o `UNAVAILABLE`) | subito, `403 RBAC: access denied` (gRPC: `PERMISSION_DENIED`) |
| Di che cosa si fida | label e namespace dei pod | identità del certificato mTLS |

## 6. L'Ingress Controller, senza identità

ingress-nginx non ha il sidecar: arriva a frontend e gateway in chiaro, sulla
porta 8080, l'unica in `PERMISSIVE`. Lì le policy accettano le richieste senza
identità (`notPrincipals: ["*"]`); le NetworkPolicy garantiscono che a quella
porta arrivi l'Ingress Controller.

```powershell
# In un'altra finestra, se non c'è già minikube tunnel o il port-forward sulla porta 80:
#   kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller --address 127.0.0.1 80:80
foreach ($u in '/', '/soci', '/api/edizioni/health', '/api/ricette/health', '/api/magazzino/health', '/api/produzione/health', '/api/pagamenti/health', '/api/notifiche/health', '/api/edizioni/regole-di-vendita') { $code = curl.exe -s -o NUL -w '%{http_code}' -m 5 "http://localhost$u"; "$code $u" }
#   200 /   200 /soci   200 per i sei /health   401 /api/edizioni/regole-di-vendita (senza login)
```

Un servizio non può usare la stessa strada per arrivare a un altro servizio:
i servizi accettano solo l'identità del gateway (e ricette anche quella di
edizioni), mai una richiesta senza identità.

## 7. Le probe

Il kubelet non passa da Envoy: Istio riscrive le probe HTTP verso l'agente
(porta 15020), che chiama l'applicazione da `127.0.0.6`. Le AuthorizationPolicy
non le vedono. Per provarlo si fanno ripartire i pod di Ricette:

```powershell
kubectl get pod -n ginvault -l app.kubernetes.io/name=ricette -o jsonpath='{.items[0].spec.containers[0].readinessProbe.httpGet.port} {.items[0].spec.containers[0].readinessProbe.httpGet.path}'
#   15020 /app-health/ricette/readyz
kubectl rollout restart deployment/ricette -n ginvault
kubectl rollout status deployment/ricette -n ginvault      # i pod nuovi diventano Ready
kubectl get pods -n ginvault                               # tutti Running e Ready, nessun riavvio
```

## 8. Le demo di Marco, Elena, Giulia e Istio

Senza login si provano le chiamate tra i servizi che usano:

| Demo | Chiamate | Prova |
|---|---|---|
| [Marco](demo-storia-marco.md) | browser → Ingress → gateway → edizioni → ricette | sezione 6 e `Chiama edizioni http://ricette:8082/health` |
| [Elena](demo-storia-elena.md) | gateway → produzione → magazzino:9084 (gRPC); gateway → magazzino:8084 | `Grpc produzione`, `Chiama gateway http://magazzino:8084/health` |
| [Giulia](demo-storia-giulia.md) | gateway → edizioni e pagamenti; WebSocket gateway → notifiche | `WebSocket gateway`, `Chiama gateway http://pagamenti:8085/health` |
| tutte | ogni servizio verifica il JWT con le chiavi del gateway | la JWKS da ognuno, sezione 3 |
| [Istio](demo-istio.md) | edizioni → ricette, con i guasti | le sezioni 3 e 5 della demo, con il client nel pod di edizioni |

Kafka e i database non passano da Istio: hanno le loro NetworkPolicy e il test
busybox ([k8s/README.md](../k8s/README.md#networkpolicy)). Il giro completo dal
browser, con il login, è nelle demo.

## 9. Pulizia

```powershell
kubectl delete -f k8s/istio/demo/finta-produzione.yaml --ignore-not-found
kubectl delete -f k8s/istio/demo/pod-di-prova.yaml --ignore-not-found
kubectl get pods -n ginvault                   # i 18 pod di GinVault
```

I container effimeri si fermano da soli dopo un'ora. Restano, terminati,
nella spec dei pod finché i pod non si ricreano
(`kubectl rollout restart deployment/<servizio> -n ginvault`).

## Riepilogo

| Chiamata | Risultato | Chi decide |
|---|---|---|
| Ingress → frontend, gateway (in chiaro, 8080) | passa | `verso-frontend`, `verso-gateway`: senza identità, solo la 8080 |
| gateway → i sei servizi | passa | `verso-<servizio>`: identità `sa/gateway` |
| edizioni → ricette | passa | `verso-ricette`: identità `sa/edizioni` |
| produzione → magazzino:9084 (gRPC) | passa | `verso-magazzino`: identità `sa/produzione`, porta 9084 |
| i servizi → gateway, `GET /.well-known/jwks.json` | passa | `verso-gateway`: le sei identità, solo quel percorso |
| ricette → magazzino:8084, ricette → edizioni, edizioni → notifiche | 403 `RBAC: access denied`, subito | nessuna ALLOW corrisponde |
| edizioni → gateway, `/api/...` | 403 | solo la JWKS |
| pod `prova` (label dei microservizi) → edizioni, ricette, gateway | 403 | l'identità `sa/prova` non è permessa |
| pod con la label di produzione e l'identità `prova` → magazzino:9084 | `grpc-status 7`, subito | la NetworkPolicy passa, l'AuthorizationPolicy no |
| ricette → magazzino:9084 | `grpc-status 14` dopo 30 s | la NetworkPolicy: la connessione non si apre |
| probe del kubelet | passano | non passano da Envoy |
| database, Kafka | come prima | NetworkPolicy: non hanno il sidecar |

Verificato il 3 dicembre 2026, con Istio 1.31.4.
