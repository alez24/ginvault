<#
.SYNOPSIS
    Azzera i dati di GinVault sul cluster della demo e prepara le tre storie.

.DESCRIPTION
    Per la demo d'esame: dopo una conferma, con un backup prima di toccare
    qualcosa. In ordine:
      1. controlla di essere su minikube, con i database e Kafka pronti e
         Edizioni almeno alla 0.9 (la colonna "stagione");
      2. salva un pg_dump (formato custom) di ognuno dei 6 database in
         <Backup>\<data-ora>\, fuori dal repo;
      3. ferma i 6 servizi con un database (scale a 0) e aspetta che i pod
         spariscano: niente scritture né eventi mentre si cancella;
      4. svuota tutte le tabelle dei 6 database (TRUNCATE ... RESTART IDENTITY);
      5. svuota tutti i topic di Kafka (kafka-delete-records fino alla fine di
         ogni partizione): i vecchi eventi non si possono più rileggere, e un
         consumer che ripartisse da "earliest" non ricreerebbe i dati cancellati;
      6. scrive i dati di partenza delle storie, con id fissi:
           - Marco: niente, parte da zero (crea la sua formulazione);
           - Elena: l'edizione d'autunno annunciata (12 kg, 600 bottiglie);
           - Giulia: l'edizione d'estate in prelazione per 7 giorni, con
             l'antefatto delle 111 bottiglie già confermate;
         le due EdizioneCreata restano nell'outbox di Edizioni, da pubblicare;
      7. fa ripartire i servizi con le repliche di prima: Edizioni pubblica le
         EdizioneCreata, Produzione ne fa i piani, Notifiche impara le edizioni,
         Magazzino ricrea fornitori e lotto dei campi (DatiIniziali);
      8. aspetta la catena e scrive la "fotografia" del risultato (conteggi e
         dati senza orari), anche in <Backup>\<data-ora>\fotografia.txt: due
         giri danno la stessa fotografia.

    Non tocca gateway, front-end, Secret né sessioni: dopo, il login resta valido.

.PARAMETER Conferma
    Salta la domanda (per lanciarlo da uno script). Senza, bisogna scrivere AZZERA.

.PARAMETER Backup
    Dove salvare i backup. Predefinito: %USERPROFILE%\ginvault-backup.

.PARAMETER SoloBackup
    Fa solo il backup dei 6 database e si ferma: nessun dato cambia.

.EXAMPLE
    .\k8s\dati-demo.ps1
    .\k8s\dati-demo.ps1 -SoloBackup
#>
[CmdletBinding()]
param(
    [switch]$Conferma,
    [string]$Backup = (Join-Path $env:USERPROFILE 'ginvault-backup'),
    [switch]$SoloBackup
)

$ErrorActionPreference = 'Stop'
# kubectl, psql e i tool di Kafka parlano UTF-8 (lavanda d'estate, qualità)
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }

$ns = 'ginvault'
$repo = Split-Path -Parent $PSScriptRoot
$servizi = @('edizioni', 'ricette', 'produzione', 'magazzino', 'pagamenti', 'notifiche')
# Prima chi scrive gli eventi e i dati di partenza, poi chi li legge
$primaOndata = @('edizioni', 'ricette', 'magazzino')
$secondaOndata = @('produzione', 'pagamenti', 'notifiche')

$EDIZIONE_ELENA = '3d3c28c9-f9d6-4ca7-9c47-3ff5e2f4e225'
$EDIZIONE_GIULIA = '15837c08-5132-4ee6-88f3-42658baf517e'

function Write-Passo([string]$testo) {
    Write-Host ''
    Write-Host "== $testo" -ForegroundColor Cyan
}

function Invoke-Kubectl {
    # Attenzione: una funzione PowerShell si mangia un -- senza virgolette; per kubectl exec si scrive '--'
    $uscita = & kubectl.exe @args
    if ($LASTEXITCODE -ne 0) { throw "kubectl $($args -join ' ') è uscito con $LASTEXITCODE" }
    $uscita
}

function Invoke-Psql([string]$servizio, [string]$sql) {
    $uscita = & kubectl.exe exec -n $ns "deploy/$servizio-db" -- psql -U $servizio -d $servizio -v ON_ERROR_STOP=1 -Atqc $sql
    if ($LASTEXITCODE -ne 0) { throw "psql su $servizio-db è uscito con $LASTEXITCODE" }
    $uscita
}

function Invoke-PsqlFile([string]$servizio, [string]$file, [string[]]$variabili = @()) {
    $argomenti = @('exec', '-i', '-n', $ns, "deploy/$servizio-db", '--', 'psql', '-U', $servizio, '-d', $servizio,
        '-v', 'ON_ERROR_STOP=1', '-q', '-At')
    foreach ($v in $variabili) { $argomenti += @('-v', $v) }
    $uscita = Get-Content -Raw -Encoding UTF8 $file | & kubectl.exe @argomenti
    if ($LASTEXITCODE -ne 0) { throw "psql su $servizio-db con $file è uscito con $LASTEXITCODE" }
    $uscita
}

function Invoke-Kafka([string]$strumento, [string[]]$argomenti) {
    $uscita = & kubectl.exe exec -n $ns kafka-0 -- env KAFKA_HEAP_OPTS=-Xmx128m "/opt/kafka/bin/$strumento" `
        --bootstrap-server localhost:9092 @argomenti
    if ($LASTEXITCODE -ne 0) { throw "$strumento è uscito con $LASTEXITCODE" }
    $uscita
}

function Wait-Condizione([string]$cosa, [int]$secondi, [scriptblock]$vera) {
    $fine = (Get-Date).AddSeconds($secondi)
    while (-not (& $vera)) {
        if ((Get-Date) -gt $fine) { throw "Dopo $secondi secondi: $cosa non è ancora vero" }
        Start-Sleep -Seconds 3
    }
    Write-Host "  ok: $cosa"
}

# I topic con le loro partizioni: @{ Nome; Partizioni }
function Get-Topic {
    foreach ($riga in (Invoke-Kafka 'kafka-topics.sh' @('--describe', '--exclude-internal'))) {
        if ($riga -match '^Topic:\s*(\S+)\s.*PartitionCount:\s*(\d+)') {
            [pscustomobject]@{ Nome = $Matches[1]; Partizioni = [int]$Matches[2] }
        }
    }
}

# Messaggi che si possono ancora leggere in ogni topic: fine - inizio, sommati sulle partizioni
function Get-MessaggiPerTopic {
    $inizio = @{}
    foreach ($riga in (Invoke-Kafka 'kafka-get-offsets.sh' @('--time', '-2'))) {
        if ($riga -match '^(.+):(\d+):(\d+)$') { $inizio["$($Matches[1]):$($Matches[2])"] = [long]$Matches[3] }
    }
    $messaggi = @{}
    foreach ($riga in (Invoke-Kafka 'kafka-get-offsets.sh' @('--time', '-1'))) {
        if ($riga -match '^(.+):(\d+):(\d+)$') {
            $topic = $Matches[1]
            if ($topic.StartsWith('__')) { continue }
            $quanti = [long]$Matches[3] - $inizio["${topic}:$($Matches[2])"]
            if (-not $messaggi.ContainsKey($topic)) { $messaggi[$topic] = 0 }
            $messaggi[$topic] += $quanti
        }
    }
    $messaggi
}

# ---------------------------------------------------------------- 1. controlli

Write-Passo 'Controlli'
$contesto = (& kubectl.exe config current-context)
if ($contesto -ne 'minikube') {
    throw "kubectl punta a '$contesto', non a minikube: questo script cancella dati e lavora solo sul cluster della demo."
}
foreach ($s in $servizi) { Invoke-Kubectl rollout status "deployment/$s-db" -n $ns --timeout=60s | Out-Null }
Invoke-Kubectl rollout status statefulset/kafka -n $ns --timeout=60s | Out-Null
Write-Host "  ok: contesto minikube, 6 database e Kafka pronti"

if (-not $SoloBackup) {
    $colonna = Invoke-Psql edizioni "select count(*) from information_schema.columns where table_name = 'edizione' and column_name = 'stagione'"
    if ($colonna -ne '1') {
        throw 'Nel database di Edizioni manca la colonna "stagione": serve edizioni:0.9 o successiva (k8s/README.md, "Aggiornare un cluster che gira già").'
    }
    Write-Host '  ok: Edizioni ha la stagione (0.9 o successiva)'

    if (-not $Conferma) {
        Write-Host ''
        Write-Host "Questo script CANCELLA tutti i dati di GinVault sul cluster '$contesto':" -ForegroundColor Yellow
        Write-Host '  le tabelle dei 6 database e i messaggi di tutti i topic di Kafka.' -ForegroundColor Yellow
        Write-Host "  Prima salva un backup in $Backup." -ForegroundColor Yellow
        $risposta = Read-Host 'Per continuare scrivi AZZERA'
        if ($risposta -cne 'AZZERA') {
            Write-Host 'Fermo: nessun dato toccato.'
            exit 1
        }
    }
}

# ---------------------------------------------------------------- 2. backup

$cartella = Join-Path $Backup (Get-Date -Format 'yyyyMMdd-HHmmss')
Write-Passo "Backup dei 6 database in $cartella"
New-Item -ItemType Directory -Force -Path $cartella | Out-Null
foreach ($s in $servizi) {
    $pod = Invoke-Kubectl get pod -n $ns -l "app.kubernetes.io/name=$s-db" -o 'jsonpath={.items[0].metadata.name}'
    Invoke-Kubectl exec -n $ns $pod '--' pg_dump -U $s -d $s -Fc -f "/tmp/$s.dump" | Out-Null
    Push-Location $cartella
    try {
        # Percorso locale relativo: con "C:\..." kubectl cp prenderebbe "C" per un pod
        Invoke-Kubectl cp "$ns/${pod}:/tmp/$s.dump" "$s.dump" | Out-Null
    } finally {
        Pop-Location
    }
    Invoke-Kubectl exec -n $ns $pod '--' rm -f "/tmp/$s.dump" | Out-Null
    $file = Get-Item (Join-Path $cartella "$s.dump")
    if ($file.Length -lt 100) { throw "Il backup di $s è vuoto ($($file.Length) byte): mi fermo, nessun dato toccato." }
    Write-Host ('  {0,-11} {1,9:N0} byte' -f $s, $file.Length)
}
if ($SoloBackup) {
    Write-Host ''
    Write-Host "Backup fatto, nessun dato toccato. Per rimetterne uno: k8s/README.md, ""Dati demo""."
    exit 0
}

# ---------------------------------------------------------------- 3. servizi fermi

Write-Passo 'Fermo i 6 servizi con un database'
$repliche = @{}
foreach ($s in $servizi) {
    $n = [int](Invoke-Kubectl get deployment $s -n $ns -o 'jsonpath={.spec.replicas}')
    if ($n -lt 1) {
        # Un giro interrotto li ha lasciati a 0: valgono le repliche del manifest
        $m = Select-String -Path (Join-Path $PSScriptRoot "$s.yaml") -Pattern '^\s*replicas:\s*(\d+)' | Select-Object -First 1
        $n = [int]$m.Matches[0].Groups[1].Value
    }
    $repliche[$s] = $n
}
$repliche | Out-File -Encoding utf8 (Join-Path $cartella 'repliche.txt')
Invoke-Kubectl scale deployment -n $ns --replicas=0 @servizi | Out-Null
foreach ($s in $servizi) {
    Wait-Condizione "nessun pod di $s" 180 {
        -not (& kubectl.exe get pods -n $ns -l "app.kubernetes.io/name=$s" -o name)
    }
}

# ---------------------------------------------------------------- 4. tabelle vuote

Write-Passo 'Svuoto le tabelle'
$svuota = 'DO $$ DECLARE tabelle text; BEGIN ' +
    'SELECT string_agg(format(''%I'', tablename), '', '') INTO tabelle FROM pg_tables WHERE schemaname = ''public''; ' +
    'IF tabelle IS NOT NULL THEN EXECUTE ''TRUNCATE TABLE '' || tabelle || '' RESTART IDENTITY CASCADE''; END IF; END $$'
foreach ($s in $servizi) {
    Invoke-Psql $s $svuota | Out-Null
    Write-Host "  ok: $s"
}

# ---------------------------------------------------------------- 5. topic vuoti

Write-Passo 'Svuoto i topic di Kafka'
$topic = @(Get-Topic)
$partizioni = foreach ($t in $topic) {
    for ($p = 0; $p -lt $t.Partizioni; $p++) { '{"topic":"' + $t.Nome + '","partition":' + $p + ',"offset":-1}' }
}
$json = '{"version":1,"partitions":[' + ($partizioni -join ',') + ']}'
# offset -1 = fino alla fine della partizione (high watermark)
$json | & kubectl.exe exec -i -n $ns kafka-0 -- sh -c 'cat > /tmp/dati-demo.json && KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-delete-records.sh --bootstrap-server localhost:9092 --offset-json-file /tmp/dati-demo.json > /dev/null; esito=$?; rm -f /tmp/dati-demo.json; exit $esito'
if ($LASTEXITCODE -ne 0) { throw "kafka-delete-records è uscito con $LASTEXITCODE" }
$rimasti = Get-MessaggiPerTopic
$pieni = @($rimasti.Keys | Where-Object { $rimasti[$_] -ne 0 })
if ($pieni.Count -gt 0) { throw "Topic non vuoti dopo la cancellazione: $($pieni -join ', ')" }
Write-Host "  ok: $($topic.Count) topic, $(@($partizioni).Count) partizioni, nessun messaggio da rileggere"

# ---------------------------------------------------------------- 6. dati di partenza

Write-Passo 'Dati di partenza delle storie'
Invoke-PsqlFile ricette (Join-Path $PSScriptRoot 'dati-demo\ricette.sql') | Out-Null
Write-Host '  ok: Ricette, le formulazioni delle due edizioni'
Invoke-PsqlFile edizioni (Join-Path $PSScriptRoot 'dati-demo\edizioni.sql') | Out-Null
Write-Host "  ok: Edizioni, l'edizione d'autunno (Elena) e quella d'estate (Giulia), con EdizioneCreata nell'outbox"
$antefatto = Invoke-PsqlFile edizioni (Join-Path $repo 'docs\demo-storia-giulia-antefatto.sql') @("ed=$EDIZIONE_GIULIA")
Write-Host "  ok: l'antefatto di Giulia ($(@($antefatto)[-1]))"

# ---------------------------------------------------------------- 7. servizi di nuovo su

Write-Passo 'Riavvio i servizi'
foreach ($ondata in @($primaOndata, $secondaOndata)) {
    foreach ($s in $ondata) { Invoke-Kubectl scale deployment $s -n $ns "--replicas=$($repliche[$s])" | Out-Null }
    foreach ($s in $ondata) {
        Invoke-Kubectl rollout status "deployment/$s" -n $ns --timeout=300s | Out-Null
        Write-Host "  ok: $s ($($repliche[$s]) repliche)"
    }
}

# ---------------------------------------------------------------- 8. la catena e la fotografia

Write-Passo 'La catena degli eventi'
Wait-Condizione 'Edizioni ha pubblicato le due EdizioneCreata' 120 {
    (Invoke-Psql edizioni 'select count(*) from outbox where pubblicato_il is not null') -eq '2'
}
Wait-Condizione 'Produzione ha i piani delle due edizioni' 180 {
    (Invoke-Psql produzione 'select count(*) from piano_di_produzione') -eq '2'
}
Wait-Condizione 'Notifiche conosce le due edizioni' 180 {
    (Invoke-Psql notifiche 'select count(*) from edizione') -eq '2'
}
Wait-Condizione 'Magazzino ha i fornitori e il lotto dei campi' 120 {
    (Invoke-Psql magazzino 'select count(*) from lotto_di_botanica') -eq '1'
}

$foto = New-Object System.Collections.Generic.List[string]
$foto.Add('ricette    ' + (Invoke-Psql ricette "select count(*) || ' formulazioni (' || string_agg(nome || ' ' || stato, ', ' order by nome) || '), ' || (select count(*) from prova_di_assaggio) || ' prove, ' || (select count(*) from dose) || ' dosi' from formulazione"))
$foto.Add('edizioni   ' + (Invoke-Psql edizioni "select string_agg(e.id || ' ' || e.stagione || ' ' || e.tiratura || ' bottiglie, quote ' || (select string_agg(q.canale || ' ' || q.prenotate || '/' || q.bottiglie, ' ' order by q.canale) from quota q where q.edizione_id = e.id) || ', ' || e.bottiglie_numerate || ' numerate', '; ' order by e.id) from edizione e"))
$foto.Add('edizioni   ' + (Invoke-Psql edizioni "select count(*) || ' prenotazioni ' || coalesce(string_agg(distinct stato, ','), '-') || ', ' || coalesce(sum(bottiglie), 0) || ' bottiglie, id ' || coalesce(left(md5(string_agg(id::text, ',' order by id)), 12), '-') || ', ' || (select count(*) from bottiglia_numerata) || ' numeri (' || coalesce((select min(numero) || '-' || max(numero) from bottiglia_numerata), '-') || '), outbox ' || (select count(*) from outbox) || ' (' || (select count(*) from outbox where pubblicato_il is null) || ' da pubblicare)' from prenotazione"))
$foto.Add('produzione ' + (Invoke-Psql produzione "select string_agg(edizione_id || ' ' || stagione || ' ' || kg_previsti || ' kg ' || tiratura_prevista || ' bottiglie', '; ' order by edizione_id) || ', ' || (select count(*) from piano_consegna) || ' consegne' from piano_di_produzione"))
$foto.Add('magazzino  ' + (Invoke-Psql magazzino "select count(*) || ' fornitori, ' || (select count(*) from lotto_di_botanica) || ' lotti (' || (select string_agg(id || ' ' || kg, ', ') from lotto_di_botanica) || '), ' || (select count(*) from ordine_di_acquisto) || ' ordini' from fornitore"))
$foto.Add('pagamenti  ' + (Invoke-Psql pagamenti "select count(*) || ' pagamenti' from pagamento"))
$foto.Add('notifiche  ' + (Invoke-Psql notifiche "select count(*) || ' edizioni (' || string_agg(edizione_id::text, ', ' order by edizione_id) || '), ' || (select count(*) from notifica) || ' avvisi' from edizione"))
$messaggi = Get-MessaggiPerTopic
$foto.Add('kafka      ' + (($messaggi.Keys | Sort-Object | ForEach-Object { "$_ $($messaggi[$_])" }) -join ', '))
$foto | Out-File -Encoding utf8 (Join-Path $cartella 'fotografia.txt')

Write-Passo 'Fotografia'
$foto | ForEach-Object { Write-Host "  $_" }
$dlt = @($messaggi.Keys | Where-Object { $_.EndsWith('.dlt') -and $messaggi[$_] -ne 0 })
if ($dlt.Count -gt 0) { throw "Messaggi nelle dead letter: $($dlt -join ', ')" }

$fino = Invoke-Psql edizioni "select to_char(prelazione_fino_al at time zone 'Europe/Rome', 'DD/MM/YYYY HH24:MI') from edizione where id = '$EDIZIONE_GIULIA'"
Write-Host ''
Write-Host 'Pronto. Le tre storie partono da qui:' -ForegroundColor Green
Write-Host '  - Marco (docs/demo-storia-marco.md): da zero, crea la sua formulazione.'
Write-Host "  - Elena (docs/demo-storia-elena.md): dal passo 3, sull'edizione d'autunno (o su quella d'estate, dopo che Giulia ha pagato)."
Write-Host "  - Giulia (docs/demo-storia-giulia.md): dal passo 4, sull'edizione d'estate: prelazione fino al $fino."
Write-Host "Backup e fotografia: $cartella"
