# 03 · Script della demo

La demo d'esame racconta **il raccolto scarso** con le tre storie: Marco crea
l'edizione, Giulia prenota e paga, Elena registra la consegna ridotta, la
tiratura scende da sola e Giulia riceve l'avviso. Poi, se c'è tempo,
Kubernetes con Istio.

I passi dettagliati, con l'output atteso, sono già nel repository; qui c'è
l'ordine da seguire e cosa mostrare «dietro le quinte».

| Storia | Documento con i passi |
|---|---|
| Marco | `docs/demo-storia-marco.md` |
| Elena | `docs/demo-storia-elena.md` |
| Giulia | `docs/demo-storia-giulia.md` |
| Istio e circuit breaker | `docs/demo-istio.md` |
| AuthorizationPolicy | `docs/demo-authz.md` |
| Consumer Kafka scalato | `docs/demo-kafka-scalato.md` |

## 1. Prerequisiti

- **Docker Desktop** acceso; per Kubernetes anche Minikube (8 GiB,
  `k8s/README.md`).
- **Porte libere:** 80 (front-end) e 8080 (gateway). Compose e
  `minikube tunnel` usano tutti e due la porta 80: **mai insieme**.
- **File `.env`** nella cartella `ginvault/`, copiato da `.env.example`:
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`,
    `GITHUB_CLIENT_SECRET`; redirect URI registrati
    `http://localhost/login/oauth2/code/{google,github}` (README, «Configurare il login»);
  - `RUOLI_*`: **lo stesso account in `RUOLI_SOCIO`, `RUOLI_DISTILLATORE` e
    `RUOLI_RESP_ACQUISTI`** (i ruoli si sommano), così un solo login fa Marco,
    Elena e Giulia; un secondo account in nessun elenco mostra il ruolo CLIENTE e i 403;
  - `STRIPE_SECRET_KEY`: chiave **di test** `sk_test_...`;
  - le 6 `<SERVIZIO>_DB_PASSWORD` (nuove dal 21/12). Con volumi già esistenti
    la password è il nome del servizio, oppure si riparte da zero con
    `docker compose down -v`.
- **Account di prova:** DA CHIEDERE AL GRUPPO (quali account Google/GitHub
  usiamo in aula, e chi li ha nel browser).

## 2. Avvio da zero con Docker Compose (production mode)

PowerShell, nella cartella `ginvault`:

```powershell
docker compose down -v                                   # solo se si vuole ripartire da DB vuoti
docker compose -f docker-compose.yml up -d --build --wait
docker compose ps                                        # tutti healthy; kafka-topic "exited (0)"
```

`-f docker-compose.yml` legge solo il file principale: niente porte dei DB
sull'host. `--wait` termina quando il front-end è healthy, cioè quando tutto il
sistema risponde (`depends_on: service_healthy`).

Poi `http://localhost` e login.

**Dietro le quinte da mostrare subito** (Docker Desktop):
- i container con lo stato *healthy* (healthcheck su `/health`);
- **Networks**: `ginvault_frontend-net`, `ginvault_backend`, `ginvault_kafka-net`
  e le sei `*-db-net` (chi vede chi: `docker-compose.yml`, commento in testa);
- **Volumes**: i sei `*-db-data` e `kafka-data`.

## 3. Dati di prova

- **Magazzino** crea all'avvio il raccoglitore della Val Varaita e i campi
  GinVault con un lotto di lavanda da 2 kg (`magazzino/.../datiiniziali/DatiIniziali.java`).
- Le formulazioni, l'edizione e gli ordini si creano durante la demo, dal browser.
- **Antefatto di Giulia** (facoltativo): 111 bottiglie già confermate, così le
  sue sono la 112 e la 113 (`docs/demo-storia-giulia-antefatto.sql`). Con Compose:

  ```powershell
  Get-Content docs\demo-storia-giulia-antefatto.sql | docker compose exec -T edizioni-db psql -U edizioni -d edizioni -v ON_ERROR_STOP=1 -v ed=<id edizione>
  ```

## 4. La demo, passo per passo

| # | Chi | Dal browser | Dietro le quinte |
|---|---|---|---|
| 1 | Marco | Formulazioni: tre prove, il panel sceglie la seconda | `docker compose logs ricette` |
| 2 | Marco | Edizioni: nuova edizione, 12 kg di lavanda → **600 bottiglie** | log di edizioni: GET e POST verso Ricette; `edizioni.eventi` con `EdizioneCreata` (comando sotto) |
| 3 | Marco | Ricette spento (`docker compose stop ricette`), nuova edizione → **503** chiaro; `start ricette` | spiegare timeout 2 s e la creazione idempotente |
| 4 | Giulia | Area soci: prenota 2 bottiglie in prelazione, paga con «Carta rifiutata» → **annullata**, bottiglie libere | `pagamenti.comandi` / `pagamenti.esiti`; compensazione nella SAGA |
| 5 | Giulia | Prenota di nuovo e paga con «Visa di prova» → **confermata, 112 e 113** | dashboard di Stripe (test mode): il PaymentIntent con `prenotazioneId` nei metadata |
| 6 | Elena | Acquisti: ordina 12 kg, registra la consegna da **10,8 kg** | `magazzino.eventi` → `produzione.eventi` → `edizioni.eventi` |
| 7 | — | L'edizione scende da sola a **540** (−60 ONLINE) | Giulia riceve **l'avviso in diretta** (WebSocket, DevTools → Network → WS) |
| 8 | Marco | Produzione → piano → «Integra un lotto»: il lotto dei campi → **409 origine diversa** (gRPC) | log di produzione e magazzino: `Disponibilita`, nessuna `RiservaLotto` |
| 9 | — | Utente CLIENTE su `/api/ricette/prova` → **403** | `@PreAuthorize` in `ricette/.../sicurezza/ProvaController.java` |

Comandi utili (PowerShell, **non** Git Bash: trasforma i percorsi `/opt/...`):

```powershell
# I messaggi di un topic con chiave e partizione
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic edizioni.eventi --from-beginning --property print.key=true --property print.partition=true
# Consumer group: partizioni, offset, lag
docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group produzione
# I dead letter topic devono essere vuoti
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic edizioni.dlt --from-beginning --timeout-ms 3000
# Le prenotazioni e i numeri
docker compose exec edizioni-db psql -U edizioni -d edizioni -c "select stato, bottiglie, causa_annullamento from prenotazione order by prenotata_il"
# L'outbox: righe pubblicate
docker compose exec magazzino-db psql -U magazzino -d magazzino -c "select tipo, creato_il, pubblicato_il, tentativi from outbox order by creato_il"
```

Colonne dell'outbox: `magazzino/.../infrastruttura/eventi/RigaOutbox.java`
(`pubblicato_il` vuoto = evento non ancora partito).

### Prove «in più» se la docente le chiede

- **Outbox con Kafka spento:** `docker compose stop kafka`, Elena registra
  una consegna (201), poi `start kafka` e l'evento parte
  (`docs/demo-storia-elena.md` §9).
- **Idempotenza:** offset indietro di uno, lo stesso evento è scartato
  (`docs/demo-storia-elena.md` §8).

## 5. Kubernetes e Istio (se c'è tempo)

```powershell
docker compose down                      # libera la porta 80
minikube start
kubectl apply -k k8s/                    # e k8s/istio/ come in k8s/README.md
kubectl get pods -n ginvault             # 19 pod
minikube tunnel                          # PowerShell da amministratore
```

Da mostrare: `minikube dashboard` (Deployment, repliche, Ingress, Secret
senza mostrare i valori); il circuit breaker (`docs/demo-istio.md` §4-6: senza
circuit breaker attesa e 503; con circuit breaker 503 subito e Ricette che non
riceve chiamate; dopo 30 s si richiude); il consumer scalato
(`kafka-consumer-groups.sh --describe --group produzione`: due pod, partizioni divise).

## 6. Piano B

| Problema | Cosa fare |
|---|---|
| `required variable ... is missing` | manca una riga nel `.env` (anche le `*_DB_PASSWORD`) |
| Un DB `unhealthy` o errori di password | volume creato con un'altra password: usare la vecchia o `docker compose down -v` |
| `bind: address already in use` sulla 80 | `minikube tunnel` aperto o un altro server: chiuderlo |
| Login che non torna | redirect URI su Google/GitHub; orologio del PC |
| Pagamento che resta «in corso» | `STRIPE_SECRET_KEY` vuota o sbagliata: il comando finisce in `pagamenti.dlt` (`docker compose logs pagamenti`); la prenotazione scade dopo 15 minuti |
| Rete del laboratorio senza Internet | niente OAuth né Stripe: **DA CHIEDERE AL GRUPPO** se registrare prima un video della demo |
| Build lenta | fare `docker compose build` la sera prima: le immagini restano in cache |
| Qualcosa non parte durante l'esame | mostrare i test verdi (`docker run ... mvn test`, README «Comandi») e i log |
