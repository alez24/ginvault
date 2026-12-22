# =============================================================================
# Crea (o aggiorna) i Secret di GinVault nel namespace "ginvault".
#
#   Uso, dalla cartella del progetto:   .\k8s\crea-secret.ps1
#
# I valori non stanno in nessun file del repository:
#   - gateway-segreti  client id/secret OAuth ed elenchi RUOLI_*, letti dal .env
#                      (senza le chiavi STRIPE_* e senza le *_DB_PASSWORD di Compose)
#   - pagamenti-stripe le due chiavi di test di Stripe, lette dal .env: la
#                      segreta (STRIPE_SECRET_KEY) e la pubblicabile
#                      (STRIPE_PUBLISHABLE_KEY, per il modulo di pagamento nel
#                      browser). Il pod di pagamenti non vede i segreti OAuth.
#                      Lo script dice se le chiavi ci sono e sono di test,
#                      senza stamparle
#   - edizioni-db,     utente e password di Postgres, uno per database. La
#     ricette-db,      password viene generata a caso la PRIMA volta e poi non
#     magazzino-db,    viene piu' toccata: il database, una volta inizializzato
#     produzione-db,   sul volume, ricorda la sua password. Per ripartire da zero
#     pagamenti-db,    vanno cancellati insieme il Secret e il volume (PVC).
#     notifiche-db
#
# Si puo' rilanciare dopo aver cambiato il .env: gateway-segreti e
# pagamenti-stripe vengono aggiornati. I pod leggono le variabili d'ambiente
# solo all'avvio, quindi poi vanno riavviati:
#   kubectl rollout restart deployment/gateway -n ginvault
#   kubectl rollout restart deployment/pagamenti -n ginvault
#
# Nota: un Secret NON e' cifrato, i valori sono solo in base64. Lo protegge il
# controllo degli accessi (RBAC): chi puo' leggere i Secret del namespace puo'
# leggerne i valori.
# =============================================================================

$ns = 'ginvault'
$envFile = Join-Path (Split-Path -Parent $PSScriptRoot) '.env'

if (-not (Test-Path $envFile)) {
    throw "Manca $envFile : copia .env.example in .env e compilalo"
}

# --- 1) Namespace (idempotente: se esiste gia' non cambia nulla) -------------
kubectl apply -f (Join-Path $PSScriptRoot 'namespace.yaml')
if ($LASTEXITCODE -ne 0) { throw 'Creazione del namespace fallita' }

# --- 2) gateway-segreti, dal .env --------------------------------------------
# "create ... --dry-run=client -o yaml" costruisce il Secret in locale SENZA
# inviarlo al cluster; "apply" lo crea se manca o lo aggiorna se esiste.
# --server-side: l'apply classico salverebbe una copia dell'oggetto (valori
# compresi) nell'annotazione last-applied-configuration, che "kubectl describe"
# mostra. Con il server-side apply questa copia non esiste.
# Al gateway vanno solo le sue righe: non le chiavi di Stripe (sono di
# pagamenti) ne' le password dei database di Compose (*_DB_PASSWORD). Le righe
# scelte finiscono in un file temporaneo, scritto in UTF-8 SENZA BOM (con il BOM
# kubectl leggerebbe male la prima riga), cancellato subito dopo.
$righeGateway = Get-Content $envFile | Where-Object { $_ -notmatch '^\s*(STRIPE_[A-Z_]+|[A-Z]+_DB_PASSWORD)\s*=' }
$envGateway = [System.IO.Path]::GetTempFileName()
try {
    [System.IO.File]::WriteAllLines($envGateway, [string[]]$righeGateway, (New-Object System.Text.UTF8Encoding $false))
    kubectl create secret generic gateway-segreti --namespace $ns --from-env-file $envGateway --dry-run=client -o yaml |
        kubectl apply --server-side --field-manager crea-secret -f -
    if ($LASTEXITCODE -ne 0) { throw 'Creazione di gateway-segreti fallita' }
} finally {
    Remove-Item $envGateway -ErrorAction SilentlyContinue
}
Remove-Variable righeGateway

# --- 3) pagamenti-stripe, dalle righe STRIPE_* del .env -----------------------
# Si leggono come fa Docker Compose: spazi e virgolette intorno al valore non
# contano. Se una riga manca o e' vuota il Secret si crea lo stesso, con la
# chiave vuota: pagamenti parte e lo segnala nel log.
function Read-RigaEnv([string]$nome) {
    $riga = Get-Content $envFile | Where-Object { $_ -match "^\s*$nome\s*=" } | Select-Object -Last 1
    if (-not $riga) { return $null }
    $valore = ($riga -split '=', 2)[1].Trim()
    if ($valore -match '^"(.*)"$' -or $valore -match "^'(.*)'$") {
        return $Matches[1]
    }
    return ($valore -replace '\s+#.*$', '').Trim()   # commento in fondo alla riga
}
$segreta = Read-RigaEnv 'STRIPE_SECRET_KEY'
$pubblicabile = Read-RigaEnv 'STRIPE_PUBLISHABLE_KEY'
kubectl create secret generic pagamenti-stripe --namespace $ns `
    --from-literal=STRIPE_SECRET_KEY=$([string]$segreta) `
    --from-literal=STRIPE_PUBLISHABLE_KEY=$([string]$pubblicabile) --dry-run=client -o yaml |
    kubectl apply --server-side --field-manager crea-secret -f -
if ($LASTEXITCODE -ne 0) { throw 'Creazione di pagamenti-stripe fallita' }
if ($null -eq $segreta) {
    Write-Warning 'Nel .env non c''e'' la riga STRIPE_SECRET_KEY: gli addebiti non passeranno (pagamenti.dlt)'
} elseif ($segreta -eq '') {
    Write-Warning 'STRIPE_SECRET_KEY nel .env e'' vuota: gli addebiti non passeranno (pagamenti.dlt)'
} elseif ($segreta -notmatch '^(sk|rk)_test_') {
    Write-Warning 'STRIPE_SECRET_KEY non comincia con sk_test_: pagamenti usa solo chiavi di test (una sk_live_ ne blocca l''avvio)'
} else {
    Write-Host 'secret/pagamenti-stripe: chiave segreta di test presente'
}
if ([string]::IsNullOrEmpty($pubblicabile)) {
    Write-Warning 'STRIPE_PUBLISHABLE_KEY manca nel .env: il modulo di pagamento non si mostra (si prenota, ma non si paga)'
} elseif ($pubblicabile -notmatch '^pk_test_') {
    Write-Warning 'STRIPE_PUBLISHABLE_KEY non comincia con pk_test_: pagamenti usa solo chiavi di test (una pk_live_ ne blocca l''avvio)'
} else {
    Write-Host 'secret/pagamenti-stripe: chiave pubblicabile di test presente'
}
Remove-Variable segreta, pubblicabile

# --- 4) Un Secret per database, solo se non esiste ancora --------------------
foreach ($servizio in @('edizioni', 'ricette', 'magazzino', 'produzione', 'pagamenti', 'notifiche')) {
    $nome = "$servizio-db"
    $esistente = kubectl get secret $nome --namespace $ns --ignore-not-found -o name
    if ($esistente) {
        Write-Host "secret/$nome esiste gia: password invariata"
    } else {
        # 24 byte casuali da un generatore crittografico -> base64 senza + / =
        $byte = New-Object byte[] 24
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($byte)
        $password = [Convert]::ToBase64String($byte) -replace '[+/=]', ''
        kubectl create secret generic $nome --namespace $ns `
            --from-literal=POSTGRES_USER=$servizio `
            --from-literal=POSTGRES_PASSWORD=$password
        if ($LASTEXITCODE -ne 0) { throw "Creazione di $nome fallita" }
    }
}

kubectl get secrets --namespace $ns
