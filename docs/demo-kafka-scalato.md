# Demo: il consumer Kafka scalato

Che cosa mostra, su Minikube e senza toccare il codice:

- **un consumer group con più pod:** Kafka divide le partizioni di un topic
  tra i pod del gruppo, e ogni messaggio lo legge un pod solo;
- **Notifiche,** due pod: le sei partizioni dei suoi due topic, tre a pod;
- **Produzione,** due pod con un consumer per topic: delle tre partizioni di
  ogni topic, due a un pod e una all'altro;
- **la chiave sceglie la partizione:** le consegne di lavanda finiscono tutte
  nella stessa partizione, le legge un pod solo, e arrivano al piano di
  produzione nell'ordine in cui sono partite;
- **il ribilanciamento:** se un pod se ne va, l'altro prende anche le sue
  partizioni e riparte da dove era arrivato il primo. Nessuna consegna persa,
  nessuna doppia, l'ordine resta;
- **perché due repliche di Produzione sono sicure:** il publisher
  dell'outbox, i consumer idempotenti, la versione del piano.

È il plus 2 del piano ([`docs/piano.md`](piano.md)). Il piano lo metteva su
Edizioni; si è scelto Produzione: Edizioni ha la SAGA del pagamento e
l'outbox, e il rischio di scalarla non vale. Le regole sono le stesse.

Topic, chiavi e consumer group sono in [`docs/eventi.md`](eventi.md), la
configurazione di Kafka in
[`k8s/README.md`](../k8s/README.md#statefulset-service-headless-job-kafka), i
consumer di Produzione in
[Consumer di produzione](../k8s/README.md#consumer-di-produzione). I comandi
sono per PowerShell, nella cartella `ginvault`. Non serve il login. Ci vogliono
circa 10 minuti.

## 0. Prima di cominciare

Il cluster con GinVault, come in
[Avvio da cluster vuoto](../k8s/README.md#avvio-da-cluster-vuoto).

```powershell
kubectl get pods -n ginvault          # 19 pod: 2 produzione e 2 notifiche, tutti Running
kubectl get deployment produzione notifiche -n ginvault   # READY 2/2 tutti e due
```

**La demo fa la parte di Edizioni e di Magazzino**, come i test di
integrazione: scrive su `edizioni.eventi` e `magazzino.eventi` i messaggi che
scriverebbero loro, nella busta di [`docs/eventi.md`](eventi.md), con
`kafka-console-producer` dentro `kafka-0`.
- Le edizioni della demo hanno l'id che comincia con `00000000-0000-4000-8000-`:
  la pulizia (sezione 6) le ritrova e le toglie. Finché ci sono, si vedono
  anche nel back-office di Marco e nei nuovi ordini di Elena.
- Le consegne sono complete, 3 kg arrivati su 3 ordinati: la resa del piano
  resta 12 kg, quindi Produzione non manda nessuna `ResaRicalcolata` e
  Edizioni non viene toccata.

Le funzioni:

```powershell
# Uno strumento di Kafka dentro kafka-0, con un heap piccolo: il container ha
# un limite di 1 GiB e il broker ne usa già 512 MiB
function Kafka($strumento) {
  kubectl exec -n ginvault kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/$strumento --bootstrap-server localhost:9092 @args
}

# Le partizioni del consumer group <nome>: chi le legge (il pod, al posto
# dell'IP che stampa Kafka), fin dove è arrivato, dove finisce il topic, quanto manca
function Partizioni($nome) {
  $pod = @{}
  kubectl get pods -n ginvault -o custom-columns=IP:.status.podIP,POD:.metadata.name --no-headers | ForEach-Object {
    $ip, $nomePod = -split $_
    $pod["/$ip"] = $nomePod
  }
  Kafka kafka-consumer-groups.sh --describe --group $nome 2>$null | Where-Object { $_ -match "^$nome\s" } | ForEach-Object {
    $c = -split $_
    [pscustomobject]@{ Topic = $c[1]; Partizione = [int]$c[2]; Pod = $(if ($pod[$c[7]]) { $pod[$c[7]] } else { '(nessuno)' })
                       Letti = $c[3]; Fine = $c[4]; Lag = $c[5] }
  } | Sort-Object Topic, Partizione
}
function Gruppo($nome) { Partizioni $nome | Format-Table -AutoSize }

# Manda su <topic> i messaggi "chiave:valore" della pipeline. Passano in base64:
# dallo stdin di PowerShell 5.1 arriverebbero con un BOM davanti alla prima
# chiave e un \r in fondo a ogni riga
function Manda($topic) {
  $righe = @($input) -join "`n"
  $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("$righe`n"))
  kubectl exec -n ginvault kafka-0 -- sh -c 'echo $1 | base64 -d | KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic $0 --reader-property parse.key=true --reader-property key.separator=:' $topic $b64
}

# Un evento nella busta di docs/eventi.md, su una riga
function Busta($tipo, $payload) {
  [ordered]@{ eventId = [guid]::NewGuid().ToString(); tipo = $tipo; versione = 1
              occorsoIl = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ'); payload = $payload } | ConvertTo-Json -Compress -Depth 5
}

# Le edizioni della demo hanno l'id che comincia così: la pulizia le ritrova
$Prova = '00000000-0000-4000-8000-'

# EdizioneCreata, come la scrive Edizioni: Produzione ne fa un piano da 12 kg
# di lavanda. Aspetta che il piano ci sia e restituisce l'id dell'edizione
function NuovaEdizione {
  $edizione = $Prova + [guid]::NewGuid().ToString('N').Substring(0, 12)
  $payload = [ordered]@{ edizioneId = $edizione; formulazione = [ordered]@{ id = [guid]::NewGuid().ToString(); versione = 1 }
                         botanicaDiStagione = 'lavanda'; grammiPerBottiglia = 20.0; origineBotanica = 'Alta Val Varaita (Alpi Cozie)'
                         kgPrevisti = 12.0; tiratura = 600; quote = [ordered]@{ SOCI = 300; BAR = 150; ONLINE = 150 } }
  "${edizione}:$(Busta 'EdizioneCreata' $payload)" | Manda edizioni.eventi
  do {
    Start-Sleep -Seconds 1
    $piani = kubectl exec -n ginvault deploy/produzione-db -- psql -U produzione -d produzione -tAc "select count(*) from piano_di_produzione where edizione_id = '$edizione'"
  } until ($piani -eq 1)
  $edizione
}

# Una ConsegnaRegistrata da 3 kg, arrivati tutti, come la scrive Magazzino.
# Chiave: la botanica
function Consegna($edizione, $ordine) {
  $payload = [ordered]@{ ordineId = $ordine; edizioneId = $edizione; lottoId = [guid]::NewGuid().ToString()
                         fornitoreId = [guid]::NewGuid().ToString(); botanica = 'lavanda'; origine = 'Alta Val Varaita (Alpi Cozie)'
                         kgOrdinati = 3.0; kgArrivati = 3.0; esitoQualita = 'CONFORME'
                         consegnataIl = [DateTime]::UtcNow.ToString('yyyy-MM-dd') }
  "lavanda:$(Busta 'ConsegnaRegistrata' $payload)"
}

# Confronta gli ordini mandati con le consegne nel piano di <edizione>,
# nell'ordine in cui il piano le ha registrate
function Controlla($edizione, $ordini) {
  $nelPiano = @(kubectl exec -n ginvault deploy/produzione-db -- psql -U produzione -d produzione -tAc "select c.ordine_id from piano_consegna c join piano_di_produzione p on p.id = c.piano_id where p.edizione_id = '$edizione' order by c.posizione")
  [pscustomobject]@{ Mandate = $ordini.Count; NelPiano = $nelPiano.Count
                     Doppie = $nelPiano.Count - @($nelPiano | Select-Object -Unique).Count
                     StessoOrdine = ($nelPiano -join ',') -eq ($ordini -join ',') } | Format-Table -AutoSize
}

# Che cosa hanno scritto i pod di produzione sugli eventi di <edizione>:
# il pod, il tipo, da quale partizione e offset, l'ordine
function Elaborati($edizione) {
  kubectl logs -n ginvault -l app.kubernetes.io/name=produzione -c produzione --prefix --tail=-1 | Select-String $edizione | ForEach-Object {
    if ($_.Line -match '^\[pod/([^/]+)/.*?(EdizioneCreata|ConsegnaRegistrata) \S+ da (\S+): (ordine \S+)?') { '{0}  {1,-20} {2,-22} {3}' -f $Matches[1], $Matches[2], $Matches[3], $Matches[4] }
  }
}

# Toglie i piani e le edizioni della demo
function Pulizia {
  $dove = "edizione_id::text like '$Prova%'"
  kubectl exec -n ginvault deploy/produzione-db -- psql -U produzione -d produzione -c "delete from piano_consegna where piano_id in (select id from piano_di_produzione where $dove)" -c "delete from piano_integrazione where piano_id in (select id from piano_di_produzione where $dove)" -c "delete from piano_di_produzione where $dove"
  kubectl exec -n ginvault deploy/notifiche-db -- psql -U notifiche -d notifiche -c "delete from edizione where $dove"
}
```

## 1. Notifiche: due pod, sei partizioni

Notifiche (NestJS, KafkaJS) ha due repliche nel consumer group `notifiche`, e
legge due topic da 3 partizioni: `edizioni.eventi` e `pagamenti.esiti`.

```powershell
kubectl get pods -n ginvault -l app.kubernetes.io/name=notifiche -o custom-columns=POD:.metadata.name,IP:.status.podIP
Gruppo notifiche
kubectl logs -n ginvault -l app.kubernetes.io/name=notifiche --prefix --tail=-1 | Select-String 'Nel gruppo'
```

Atteso. I nomi dei pod cambiano, e `Letti` e `Fine` dipendono da quanti
messaggi sono già passati:

```
Topic           Partizione Pod                        Letti Fine Lag
-----           ---------- ---                        ----- ---- ---
edizioni.eventi          0 notifiche-6d47fbc8f5-hs8gr 4     4    0
edizioni.eventi          1 notifiche-6d47fbc8f5-zlf78 3     3    0
edizioni.eventi          2 notifiche-6d47fbc8f5-hs8gr 1     1    0
pagamenti.esiti          0 notifiche-6d47fbc8f5-zlf78 -     0    -
pagamenti.esiti          1 notifiche-6d47fbc8f5-hs8gr -     0    -
pagamenti.esiti          2 notifiche-6d47fbc8f5-zlf78 4     4    0

[pod/notifiche-6d47fbc8f5-hs8gr/notifiche] ... [ConsumerEventi] Nel gruppo "notifiche": edizioni.eventi [0,2], pagamenti.esiti [1]
[pod/notifiche-6d47fbc8f5-zlf78/notifiche] ... [ConsumerEventi] Nel gruppo "notifiche": edizioni.eventi [1], pagamenti.esiti [0,2]
```

- **Tre partizioni a pod,** contando i due topic insieme: ogni messaggio lo
  legge il pod che ha la sua partizione.
- **`Letti`** è l'offset salvato del gruppo, **`Fine`** quello dell'ultimo
  messaggio scritto, **`Lag`** quanti ne mancano. Un `-` vuol dire che nella
  partizione non è ancora arrivato niente.
- **Ogni avviso arriva a Giulia** anche se il suo WebSocket sta sull'altro
  pod: ogni avviso nuovo fa un `NOTIFY` su `notifiche-db`, e i due pod sono in
  `LISTEN` (vedi [k8s/README.md](../k8s/README.md#pagamenti-e-notifiche-storia-di-giulia)).

## 2. Produzione: due pod, un consumer per topic

[`k8s/produzione.yaml`](../k8s/produzione.yaml) ha `replicas: 2`, e nella
ConfigMap `SPRING_KAFKA_LISTENER_CONCURRENCY: "1"`: un consumer per topic in
ogni pod. In `application.yml` i consumer sono 3, per Docker Compose, dove il
container è uno solo. Con 3 consumer per pod il secondo pod resterebbe senza
partizioni: in un gruppo ogni partizione la legge un consumer solo.

```powershell
kubectl get configmap produzione-config -n ginvault -o jsonpath='{.data.SPRING_KAFKA_LISTENER_CONCURRENCY}'   # 1
Gruppo produzione
```

Atteso:

```
Topic            Partizione Pod                         Letti Fine Lag
-----            ---------- ---                         ----- ---- ---
edizioni.eventi           0 produzione-797ffb9854-c6csf 4     4    0
edizioni.eventi           1 produzione-797ffb9854-c6csf 3     3    0
edizioni.eventi           2 produzione-797ffb9854-kwcv6 1     1    0
magazzino.eventi          0 produzione-797ffb9854-c6csf -     0    -
magazzino.eventi          1 produzione-797ffb9854-c6csf 29    29   0
magazzino.eventi          2 produzione-797ffb9854-kwcv6 1     1    0
```

Per ogni topic due partizioni a un pod e una all'altro. Le due righe di un
topic con lo stesso pod sono un consumer solo, che legge due partizioni.

## 3. La chiave sceglie la partizione

La chiave di `ConsegnaRegistrata` è la botanica
([`docs/eventi.md`](eventi.md#consegnaregistrata-v1-magazzinoeventi)), e
un'edizione ha una botanica di stagione sola: tutte le consegne di
un'edizione hanno la stessa chiave. Il producer sceglie la partizione da un
hash della chiave, quindi finiscono tutte nella stessa partizione, e le legge
un consumer solo, una dopo l'altra.

```powershell
$e = NuovaEdizione                     # il piano da 12 kg di lavanda
$ordini = 1..5 | ForEach-Object { [guid]::NewGuid().ToString() }
$ordini | ForEach-Object { Consegna $e $_ } | Manda magazzino.eventi
Start-Sleep -Seconds 3
Elaborati $e
Controlla $e $ordini
```

Atteso:

```
produzione-797ffb9854-c6csf  EdizioneCreata       edizioni.eventi-0@4
produzione-797ffb9854-c6csf  ConsegnaRegistrata   magazzino.eventi-1@29  ordine 41b8e9fa-3973-41a5-851c-ae5cf5cb2b70
produzione-797ffb9854-c6csf  ConsegnaRegistrata   magazzino.eventi-1@30  ordine aabe17f3-9094-498f-9e60-bb059eaefcdc
produzione-797ffb9854-c6csf  ConsegnaRegistrata   magazzino.eventi-1@31  ordine ee461486-5fbf-4534-865a-2e5ae3350a43
produzione-797ffb9854-c6csf  ConsegnaRegistrata   magazzino.eventi-1@32  ordine d62c1dc2-4215-4540-8b6f-dcc28ea9645c
produzione-797ffb9854-c6csf  ConsegnaRegistrata   magazzino.eventi-1@33  ordine 0b0e3f4d-2cb1-4698-ac40-43f197722f22

Mandate NelPiano Doppie StessoOrdine
------- -------- ------ ------------
      5        5      0         True
```

- **Stessa partizione** (`magazzino.eventi-1`, con 3 partizioni `lavanda`
  finisce lì), **offset di fila**, **stesso pod**.
- **Stesso ordine:** il piano ha registrato le consegne nell'ordine in cui
  sono partite.
- **L'EdizioneCreata** ha come chiave l'id dell'edizione: la sua partizione
  dipende dall'edizione, e può leggerla l'altro pod.
- **Più avanti nella catena** l'ordine resta per lo stesso motivo: le
  `ResaRicalcolata` di un'edizione hanno come chiave l'id dell'edizione e
  arrivano a Edizioni in ordine.

## 4. Un pod se ne va: il ribilanciamento

Si mandano 20 consegne, una alla volta (ognuna circa 1,5 s), e dopo la sesta
si cancella il pod che legge `magazzino.eventi-1`.

```powershell
$e = NuovaEdizione
$chi = (Partizioni produzione | Where-Object { $_.Topic -eq 'magazzino.eventi' -and $_.Partizione -eq 1 }).Pod
"legge magazzino.eventi-1: $chi"
$ordini = 1..20 | ForEach-Object { [guid]::NewGuid().ToString() }
$i = 0
foreach ($o in $ordini) {
  $i++
  Consegna $e $o | Manda magazzino.eventi
  "consegna $i"
  if ($i -eq 6) { kubectl delete pod -n ginvault $chi --wait=false }
  if ($i -eq 8) { Gruppo produzione }
}
```

Atteso, a metà (dopo la consegna 8):

```
legge magazzino.eventi-1: produzione-797ffb9854-c6csf
...
pod "produzione-797ffb9854-c6csf" deleted from ginvault namespace
consegna 7
consegna 8

Topic            Partizione Pod                         Letti Fine Lag
-----            ---------- ---                         ----- ---- ---
edizioni.eventi           0 produzione-797ffb9854-kwcv6 5     5    0
edizioni.eventi           1 produzione-797ffb9854-kwcv6 3     3    0
edizioni.eventi           2 produzione-797ffb9854-kwcv6 2     2    0
magazzino.eventi          0 produzione-797ffb9854-kwcv6 -     0    -
magazzino.eventi          1 produzione-797ffb9854-kwcv6 42    42   0
magazzino.eventi          2 produzione-797ffb9854-kwcv6 1     1    0
```

Il pod rimasto legge tutte e 3 le partizioni di ogni topic, e il lag è 0.
Intanto il Deployment ha già creato un pod nuovo. Quando è pronto, entra nel
gruppo e le partizioni si dividono di nuovo:

```powershell
kubectl rollout status deployment/produzione -n ginvault
Start-Sleep -Seconds 5
Gruppo produzione
Controlla $e $ordini
# Il log del pod rimasto, il più vecchio dei due
$rimasto = kubectl get pods -n ginvault -l app.kubernetes.io/name=produzione --sort-by=.metadata.creationTimestamp -o name | Select-Object -First 1
kubectl logs -n ginvault $rimasto -c produzione --since=10m | Select-String 'partitions (assigned|revoked): \[magazzino'
```

Atteso:

```
Topic            Partizione Pod                         Letti Fine Lag
-----            ---------- ---                         ----- ---- ---
edizioni.eventi           0 produzione-797ffb9854-kwcv6 5     5    0
edizioni.eventi           1 produzione-797ffb9854-kwcv6 3     3    0
edizioni.eventi           2 produzione-797ffb9854-p7pgp 2     2    0
magazzino.eventi          0 produzione-797ffb9854-p7pgp -     0    -
magazzino.eventi          1 produzione-797ffb9854-p7pgp 54    54   0
magazzino.eventi          2 produzione-797ffb9854-kwcv6 1     1    0

Mandate NelPiano Doppie StessoOrdine
------- -------- ------ ------------
     20       20      0         True

... 22:11:19.473Z ... produzione: partitions assigned: [magazzino.eventi-2]
... 22:15:01.045Z ... produzione: partitions revoked: [magazzino.eventi-2]
... 22:15:01.159Z ... produzione: partitions assigned: [magazzino.eventi-0, magazzino.eventi-1, magazzino.eventi-2]
... 22:15:19.054Z ... produzione: partitions revoked: [magazzino.eventi-0, magazzino.eventi-1, magazzino.eventi-2]
... 22:15:19.286Z ... produzione: partitions assigned: [magazzino.eventi-2]
```

Nel log del pod rimasto:
- la prima riga è la sua partizione di prima;
- alle 22:15:01 il pod cancellato esce dal gruppo: in 0,1 s il rimasto ha
  tutte e 3 le partizioni;
- alle 22:15:19 entra il pod nuovo, e le partizioni si dividono di nuovo.

Che cosa è successo:
- **Il pod cancellato se ne va in ordine.** Riceve SIGTERM e Spring ferma i
  consumer: finisce il messaggio in corso, salva il suo offset
  (`ack-mode: record`, un offset per messaggio) ed esce dal gruppo.
- **Kafka ribilancia subito,** in meno di mezzo secondo: il pod rimasto lascia
  la sua partizione e le riceve tutte e 3. Riparte dall'offset salvato, quindi
  nessuna consegna saltata e nessuna letta due volte.
- **Le consegne arrivate intanto** aspettano nella partizione: Kafka le tiene
  anche se nessuno le legge.
- **Il pod nuovo entra nel gruppo** 10-20 s dopo, e c'è un secondo
  ribilanciamento. Qui la partizione di lavanda è passata al pod nuovo (in un
  altro giro è rimasta al vecchio: dipende dall'ordine in cui Kafka mette i
  consumer del gruppo). In tutti e due i casi l'ordine resta, perché una
  partizione la legge un consumer alla volta, dall'offset salvato.
- **Nel piano ci sono tutte e 20, in ordine, nessuna doppia.**

**Se un pod cade di colpo** (OOM, nodo spento) non esce dal gruppo: Kafka
aspetta il `session.timeout.ms` (45 s) prima di dare via le sue partizioni.
Un messaggio elaborato ma con l'offset non ancora salvato viene letto di nuovo
dall'altro pod, e `evento_elaborato` lo scarta: il consumer è idempotente
([`docs/eventi.md`](eventi.md#consumer-idempotenza-retry-e-dead-letter)).

## 5. Perché due repliche di Produzione sono sicure

- **Il publisher dell'outbox** (`PubblicatoreOutbox`) lavora una replica alla
  volta: ogni giro è una transazione con un blocco advisory di PostgreSQL
  (`pg_try_advisory_xact_lock`). La replica che non lo ottiene salta il giro.
  Il blocco si libera dopo il commit, quindi la replica successiva vede le
  righe già segnate come pubblicate, e non le manda di nuovo.
  - Il test `dueReplicheInsiemeMandanoOgniEventoDellOutboxUnaVoltaSolaEInOrdine`
    (`ProduzioneIntegrazioneTest`, con PostgreSQL e Kafka veri) fa partire due
    publisher insieme su 40 eventi: ognuno arriva su Kafka una volta sola, in
    ordine.
  - Senza il blocco lo stesso test fallisce: gli eventi partono due volte.
- **I consumer sono idempotenti:** l'`eventId` di ogni evento elaborato sta in
  `evento_elaborato`, nella stessa transazione dell'effetto. Un messaggio
  riletto dopo un ribilanciamento si scarta.
- **Il piano ha una versione** (`@Version`): due modifiche insieme allo
  stesso piano, per esempio una consegna su un pod e l'integrazione di un
  lotto sull'altro, non si sovrascrivono. La seconda si ripete.
- **Le chiamate REST** le distribuisce il Service tra i due pod: Produzione
  non ha sessione, l'utente arriva col JWT.
- **La porta gRPC di magazzino** la raggiungono tutti e due i pod: la
  NetworkPolicy guarda la label, l'AuthorizationPolicy la ServiceAccount
  ([demo](demo-authz.md)).

## 6. Pulizia

```powershell
Pulizia
#   DELETE 25   le consegne
#   DELETE 0
#   DELETE 2    i piani
#   DELETE 2    le edizioni nella proiezione di notifiche
kubectl get pods -n ginvault -l app.kubernetes.io/name=produzione    # di nuovo 2 pod, Running
```

I messaggi della demo restano nei topic (Kafka li tiene 7 giorni), già letti
da tutti i gruppi: non vengono rielaborati.

## Dove vederlo nella dashboard

- **Workloads → Deployments → produzione:** `2/2` pod. Dopo la sezione 4,
  negli eventi del Deployment e del suo Replica Set, il pod nuovo creato al
  posto di quello cancellato.
- **Workloads → Pods →** un pod di produzione, **i log** (il pulsante in alto
  a destra): `partitions assigned` e `partitions revoked` a ogni
  ribilanciamento, e una riga per ogni evento elaborato con partizione e
  offset (`da magazzino.eventi-1@5`).
- **Workloads → Pods →** un pod di notifiche, i log: `Nel gruppo "notifiche":
  ...` con le sue partizioni.
- **Config and Storage → Config Maps → produzione-config:**
  `SPRING_KAFKA_LISTENER_CONCURRENCY: 1`.
- **Il consumer group** (chi legge quale partizione, offset e lag) la
  dashboard non lo mostra: non è un oggetto di Kubernetes. Si legge con
  `kafka-consumer-groups.sh`, la funzione `Gruppo`.

## Riepilogo

| Prova | Risultato | Perché |
|---|---|---|
| `Gruppo notifiche` | 6 partizioni, 3 a pod | KafkaJS divide i due topic tra i due pod del gruppo |
| `Gruppo produzione` | per topic 2 partizioni a un pod, 1 all'altro | 2 repliche, 1 consumer per topic (`SPRING_KAFKA_LISTENER_CONCURRENCY`) |
| 5 consegne di lavanda | stessa partizione, offset di fila, stesso pod, nel piano in ordine | la chiave è la botanica |
| un pod cancellato durante 20 consegne | l'altro prende le 3 partizioni in meno di 1 s; 20 su 20 nel piano, in ordine, nessuna doppia | uscita ordinata dal gruppo, offset salvato dopo ogni messaggio |
| il pod nuovo | dopo 10-20 s le partizioni si dividono di nuovo | secondo ribilanciamento |
| due publisher dell'outbox insieme (test) | ogni evento una volta sola, in ordine | blocco advisory di PostgreSQL |

Verificato il 14 dicembre 2026.
