# GinVault · front-end

L'app React di GinVault: la home pubblica, il back-office di Marco, l'area
acquisti di Elena e l'area soci di Giulia.

React 19 + Vite 7 + TypeScript 5.9, con React Router 7 e
[motion](https://motion.dev) per le animazioni. I font (EB Garamond per i
titoli, Inter Tight per il testo) vengono dai pacchetti `@fontsource`, quindi
sono dentro la build, senza CDN.

**Indice:** [come parla con il backend](#come-parla-con-il-backend-bff) ·
[avvio in sviluppo](#avvio-in-sviluppo-contro-minikube) ·
[in produzione](#in-produzione-immagine-docker-con-nginx) ·
[le pagine](#back-office-del-distillatore-storia-di-marco) · [stile](#stile) ·
[immagini](#immagini) · [comandi](#comandi) · [struttura](#struttura)

## Come parla con il backend (BFF)

```mermaid
flowchart LR
  browser(["Browser"]) --> vite["dev server di Vite<br/>http://localhost:5173"]
  vite -->|"/, /profilo, /soci, ..."| app["app React"]
  vite -->|"/api /auth /login /oauth2 /logout<br/>proxy"| gateway["gateway :8080"]
  gateway -->|"JWT"| servizi["microservizi"]
```

- **Nessun token nel browser.** La sessione è il cookie `SESSION` del gateway
  (HttpOnly: JavaScript non lo vede). Il JWT verso i servizi lo aggiunge il gateway.
- **CSRF.** In POST, PUT e DELETE l'header `X-XSRF-TOKEN` riporta il valore del
  cookie `XSRF-TOKEN` ([`src/api/http.ts`](src/api/http.ts)), come la funzione
  `api` di [`docs/demo-storia-marco.md`](../docs/demo-storia-marco.md).
- **Chi sono.** `GET /auth/me` all'avvio
  ([`src/sessione/Sessione.tsx`](src/sessione/Sessione.tsx)). Menu e pagine
  protette dipendono dai ruoli ([`src/navigazione.ts`](src/navigazione.ts)): è
  solo comodità, la sicurezza vera resta nei servizi, che rispondono 403 a chi
  non ha il ruolo.
- **Login.** I pulsanti sono link a `/oauth2/authorization/google|github`. Dopo
  il login il gateway riporta il browser a `FRONTEND_URL`, e il front-end riapre
  la pagina che l'utente voleva vedere (salvata in `sessionStorage`).
- **Logout.** `POST /logout` con l'header CSRF.
- **Stessa origine, niente CORS.** L'unica origine la dà il proxy di Vite in
  sviluppo ([`vite.config.ts`](vite.config.ts)), nginx con Docker Compose
  ([`nginx/default.conf`](nginx/default.conf)), l'Ingress su Kubernetes.

## Avvio in sviluppo, contro Minikube

In locale gira solo il dev server di Vite; il backend è quello del cluster.
Procedura verificata, login compreso.

**Prerequisiti:** Node 20.19+ o 22.12+, e il cluster avviato come in
[`k8s/README.md`](../k8s/README.md).

1. **Terminale 1: il gateway del cluster su `localhost:8080`.** Lascialo aperto.

   ```powershell
   kubectl port-forward -n ginvault svc/gateway 8080:8080
   ```

   Se il pod del gateway viene sostituito (nuova immagine, `kubectl set env`,
   riavvio) il collegamento cade: rilancia il comando.

2. **Una volta sola: dopo login e logout il gateway deve rimandare al dev server.**

   ```powershell
   kubectl set env deployment/gateway -n ginvault FRONTEND_URL=http://localhost:5173
   ```

   Il pod del gateway riparte: rilancia il port-forward del punto 1 e rifai il
   login (le sessioni sono in memoria e si perdono).

3. **Terminale 2: il dev server.**

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

4. Apri **http://localhost:5173** e scegli **Accedi con GitHub** (l'account con
   il ruolo DISTILLATORE, o RESP_ACQUISTI per l'area acquisti). Torni alla home
   con il tuo nome in alto e il menu del tuo ruolo.

> **Quando hai finito con Vite, togli l'override:**
> `kubectl set env deployment/gateway -n ginvault FRONTEND_URL-`.
> Il front-end del cluster (`http://localhost` con `minikube tunnel`) vuole
> `FRONTEND_URL` = `/`, altrimenti dopo il login il browser finisce su
> `localhost:5173`. Non basta `kubectl apply -k k8s/`: la variabile aggiunta con
> `set env` non è nel file, e l'apply lascia stare quello che il file non nomina.

**Cosa succede durante il login:**

```mermaid
sequenceDiagram
  participant B as Browser
  participant V as Vite :5173
  participant G as gateway :8080 (port-forward)
  participant GH as github.com
  B->>V: /oauth2/authorization/github
  V->>G: proxy (Host: localhost:8080)
  G-->>B: 302 verso github.com
  Note right of G: redirect_uri =<br/>http://localhost:8080/login/oauth2/code/github
  B->>GH: l'utente autorizza GinVault
  GH-->>B: 302 verso il redirect_uri
  B->>G: /login/oauth2/code/github
  G-->>B: cookie SESSION + 302 verso FRONTEND_URL
  B->>V: http://localhost:5173/
  B->>V: GET /auth/me
  V->>G: proxy
  G-->>B: nome e ruoli
```

Il cookie `SESSION` viene impostato da `localhost:8080` ma vale anche per
`localhost:5173`: i browser non distinguono i cookie per porta.

**Altri comandi utili:**

| Per | Comando |
|---|---|
| controllare l'override di `FRONTEND_URL` | `kubectl set env deployment/gateway -n ginvault --list` |
| usare Docker Compose al posto di Minikube (il gateway è già sulla 8080) | `$env:FRONTEND_URL="http://localhost:5173"; docker compose up -d --build --wait` |
| passare dall'Ingress (porta 80) invece che dal port-forward, con `minikube tunnel` aperto | `$env:GINVAULT_GATEWAY="http://localhost"; npm run dev` |

## In produzione: immagine Docker con nginx

Il [`Dockerfile`](Dockerfile) ha due stadi:

1. **Node 24:** `npm ci`, test e build;
2. **nginx** (`nginxinc/nginx-unprivileged:1.30-alpine`) con la sola cartella
   `dist/`: niente Node, niente sorgenti. nginx gira come utente `nginx`
   (uid 101), non come root, e per questo ascolta sulla 8080.

Il Dockerfile cambia anche `worker_processes auto` in `worker_processes 2`: con
`auto` nginx avvia un processo per ogni CPU che vede (32 in Docker Desktop e
Minikube), e per dei file statici ne bastano 2.

Cosa risponde nginx ([`nginx/default.conf`](nginx/default.conf)):

| Path | Risposta |
|---|---|
| `/assets/...` | il file, in cache per un anno: il nome contiene l'impronta del contenuto (`index-CbeMtITL.js`), quindi non cambia mai. Se manca, 404 |
| `/api/...`, `/auth/...`, `/oauth2/...`, `/login`, `/logout` | proxy verso `gateway:8080`, con l'`Host` del browser (il gateway lo usa per il `redirect_uri` OAuth) e l'upgrade per i WebSocket. Serve con Docker Compose: su Kubernetes questi path li manda al gateway l'Ingress |
| tutto il resto (`/`, `/soci`, `/distilleria/...`) | `index.html`, senza cache: le pagine sono route di React Router |

Le pagine (non le risposte del gateway) hanno alcune intestazioni di sicurezza
([`nginx/intestazioni.conf`](nginx/intestazioni.conf)):

- `Content-Security-Policy`: script, stili, font e immagini solo da questa
  origine, richieste (fetch e WebSocket) solo verso questa origine, niente
  `'unsafe-inline'`, e la pagina non si apre dentro l'iframe di un altro sito.
  Le sole eccezioni sono i domini che la guida di Stripe chiede per il modulo
  della carta: `js.stripe.com`, `hooks.stripe.com` e `api.stripe.com`;
- `X-Content-Type-Options: nosniff` e `Referrer-Policy`.

### Con Docker Compose

Dalla cartella principale del repository:

```powershell
docker compose -f docker-compose.yml up -d --build --wait
```

poi si apre **http://localhost**. Il container `frontend` pubblica la porta 80
(dentro ascolta sulla 8080) e sta sulla rete `frontend-net`, condivisa solo con
il gateway: da nginx i servizi e i database non si raggiungono.

Per costruire solo l'immagine: `docker build -t ginvault/frontend:prova frontend`.

### Su Kubernetes

La stessa immagine, costruita nel nodo con
`minikube image build -t ginvault/frontend:0.10 .\frontend`, gira su Minikube
([`k8s/frontend.yaml`](../k8s/frontend.yaml)):

- **Deployment a 2 repliche:** il front-end non ha stato, se un pod cade
  risponde l'altro, e un aggiornamento toglie un pod vecchio solo quando il
  nuovo è Ready. Filesystem in sola lettura (nginx scrive solo in `/tmp`, un
  volume `emptyDir`), senza privilegi né capability;
- **Service `frontend`** (porta 80 → 8080 dei pod);
- l'**Ingress** manda `/api`, `/auth`, `/oauth2`, `/login` e `/logout` al
  gateway e tutto il resto al front-end: fa lui lo smistamento che con Compose
  fa nginx, quindi su Kubernetes il proxy di nginx non riceve traffico;
- una **NetworkPolicy** fa entrare nei pod del front-end solo il controller
  dell'Ingress.

Avvio, verifica e la storia di Marco dal front-end, passo per passo, sono nella
[Demo completa di `k8s/README.md`](../k8s/README.md#demo-completa).

## Back-office del distillatore (storia di Marco)

Pagine per il ruolo DISTILLATORE, con le API vere di Ricette ed Edizioni.

| Pagina | Cosa si fa | Chiamate (dal gateway) |
|---|---|---|
| `/distilleria/formulazioni` | elenco, filtro per stato (`?stato=SCELTA`) | `GET /api/ricette/formulazioni[?stato=]` |
| `/distilleria/formulazioni/nuova` | nome, botanica di stagione, dosi della prima prova | `POST /api/ricette/formulazioni` |
| `/distilleria/formulazioni/{id}` | prove con le dosi, nuova prova, scelta del panel, creazione dell'edizione (da SCELTA) | `GET …/{id}`, `POST …/{id}/versioni`, `POST …/{id}/scelta`, `POST /api/edizioni/edizioni` |
| `/distilleria/edizioni` | elenco con le quote in bottiglie | `GET /api/edizioni/edizioni` (+ nomi da `GET …/formulazioni?stato=USATA`) |
| `/distilleria/edizioni/{id}` | tiratura, quote in bottiglie, ricalcolo con il prima e il dopo (600 → 540) | `GET …/{id}`, `POST …/{id}/ricalcolo` |

- **Anteprime.** Mentre si scrive, tiratura e ricalcolo si calcolano con le
  regole del dominio ([`src/utilita/regole.ts`](src/utilita/regole.ts)):
  kg × 1000 / grammi, al massimo 600; ONLINE cala per primo, poi BAR, SOCI mai.
  Decide comunque il servizio: un ricalcolo impossibile si può inviare e
  Edizioni spiega perché (409).
- **Errori.** Titolo e dettaglio del Problem Detail del servizio, così come
  arrivano ([`src/componenti/ErroreOperazione.tsx`](src/componenti/ErroreOperazione.tsx)):
  409 «Tiratura non riducibile», 422 «Edizione non valida», 503 «Ricette non
  disponibile» (con Riprova), 400 con l'elenco dei campi. Dopo un 409 «Modifica
  concorrente» si possono ricaricare i dati; dopo un 401 si rientra e si torna
  alla stessa pagina.
- **Numeri** con la virgola (`10,8`), mostrati all'italiana.
- **Se Ricette è fermo** le pagine delle edizioni si aprono lo stesso: al posto
  del nome della formulazione compare la botanica.
- **Quote in bottiglie.** Ogni bottiglia disegnata ne vale 10
  ([`src/componenti/Bottiglie.tsx`](src/componenti/Bottiglie.tsx)). Dopo un
  ricalcolo le bottiglie tolte si svuotano una dopo l'altra e accanto al canale
  compare lo scarto (−60).

## Area acquisti e piano di produzione (storia di Elena)

Pagine con le API vere di Magazzino e Produzione (dal gateway
`/api/magazzino/**` e `/api/produzione/**`).

**Acquisti**, per Elena (RESP_ACQUISTI), con tre schede: ordini, lotti, fornitori.

| Pagina | Cosa si fa | Chiamate (dal gateway) |
|---|---|---|
| `/acquisti` | ordini da ricevere e consegnati, con la barra dei kg (pieni quelli arrivati, tratteggiati quelli che mancano) e le etichette: atteso da N giorni, ridotta, in ritardo | `GET /api/magazzino/ordini` |
| `/acquisti/ordini/nuovo` | edizione (scelta tra i piani di produzione), fornitore, kg, consegna attesa; avvisa se il fornitore ha un'origine diversa da quella dell'edizione | `GET /api/produzione/piani`, `GET /api/magazzino/fornitori`, `POST /api/magazzino/ordini` |
| `/acquisti/ordini/{id}` | registrazione della consegna: kg arrivati, giorno, scadenza del lotto, esito del controllo qualità, nota. Mentre si scrive compare l'avviso «Consegna ridotta: 10,8 su 12 kg», con i kg che non arriveranno e i giorni di ritardo | `GET …/ordini/{id}`, `POST …/ordini/{id}/consegne` |
| `/acquisti/lotti`, `/acquisti/lotti/{id}` | lotti con origine, scadenza, esito qualità e kg riservati per la produzione; filtro per botanica (`?botanica=lavanda`) | `GET /api/magazzino/lotti`, `GET …/lotti/{id}` |
| `/acquisti/fornitori`, `/acquisti/fornitori/{id}` | scheda del fornitore: consegne puntuali, in ritardo e ridotte, e lo storico dalla più recente | `GET /api/magazzino/fornitori`, `GET …/fornitori/{id}` |

**Produzione**, per Marco (DISTILLATORE):

| Pagina | Cosa si fa | Chiamate (dal gateway) |
|---|---|---|
| `/distilleria/piani` | un piano per edizione, con la barra dei kg: dalle consegne, integrati, attesi, mancanti | `GET /api/produzione/piani` |
| `/distilleria/piani/{id}` | kg previsti, disponibili e mancanti, bottiglie producibili, consegne, integrazioni e **Integra un lotto** | `GET …/piani/{id}`, `GET …/piani/{id}/lotti`, `POST …/piani/{id}/integrazioni` |

- **Quale edizione.** Elena non può leggere le edizioni (`GET /api/edizioni/...`
  è per DISTILLATORE e ADMIN), quindi l'edizione di un ordine si sceglie tra i
  piani di produzione, che hanno botanica, origine e kg mancanti. Il nome
  («Edizione d'estate 2026») viene dalla stagione in cui è nato il piano.
- **Il rifiuto spiegato.** Un lotto di un'altra origine si può scegliere: ha il
  bordo tratteggiato e l'anteprima dice già che Produzione lo rifiuterà. Il 409
  «Integrazione rifiutata» porta il `motivo`; con `ORIGINE_DIVERSA` la pagina
  mostra le due origini e dice che nessun kg è stato riservato, perché
  Produzione controlla la regola prima di chiamare il magazzino. Gli altri
  rifiuti (kg che non bastano, riserva rifiutata dal magazzino) e il 503 si
  vedono come gli altri errori.
- **Il lotto della consegna non si propone.** I lotti arrivati con le consegne
  del piano sono già nei suoi kg: Produzione non li restituisce in `GET …/lotti`
  e li rifiuta con `LOTTO_DELLA_CONSEGNA`.
- **Anteprime** ([`src/utilita/regole.ts`](src/utilita/regole.ts)): kg più di
  zero e non più di quelli ordinati; consegna non nel futuro (giorno di Roma) e
  scadenza dopo la consegna; nota al massimo di 500 caratteri; origini
  confrontate senza maiuscole e spazi, come `Origini.stessa` di Produzione.
- **Dopo la consegna** non serve altro: piano e tiratura cambiano con gli
  eventi. La pagina dell'edizione porta al suo piano.

## Area soci (storia di Giulia)

Pagine per il ruolo SOCIO, con i dati veri di Edizioni e gli avvisi di Notifiche.

| Pagina | Cosa si vede |
|---|---|
| `/soci` | gli avvisi del club non letti (in diretta), le prenotazioni con stato, scadenza e numeri delle bottiglie, le edizioni che si possono ancora prenotare (su schermo largo in una colonna a destra che resta in vista), le regole del club (dalle regole di vendita di Edizioni). Da cliente si chiama «Le tue bottiglie»: niente edizioni in prelazione e le regole della vendita online; nell'edizione la tracciabilità compare con una prenotazione confermata |
| `/soci/edizioni/{id}` | l'edizione vista dal socio, in tre passi (quantità, pagamento, conferma): prenota, paga con la carta nel modulo di Stripe o annulla, aspetta l'esito e legge la ricevuta; poi le bottiglie numerate con il cartellino, il ritiro (su schermo largo accanto alla propria prenotazione), la tracciabilità (ricetta, botanica e lotti con l'esito del controllo qualità, da Produzione) e la tiratura con le quote che calano. Prima di ogni prenotazione, anche in prelazione, chiede la conferma della maggiore età |

- **Prenotare.** In prelazione dalla quota dei soci, al massimo 2 bottiglie a
  45 €; dopo dalla quota online, al massimo 6 a 52 €. La regola è la stessa di
  Edizioni (`possibilita` in [`src/api/soci.ts`](src/api/soci.ts)): il modulo
  offre solo quante se ne possono ancora prenotare, ma decide il servizio (409
  con il motivo).
- **Pagare.** Il modulo è lo Stripe Payment Element, solo carte e senza Link
  ([`src/componenti/ModuloCarta.tsx`](src/componenti/ModuloCarta.tsx)), in
  modalità test. Il numero della carta si scrive in un iframe di Stripe e non
  passa da GinVault: il modulo dà un ConfirmationToken (`ctoken_...`) e a
  Edizioni arriva solo quello, come `metodoPagamento` opaco. La chiave
  pubblicabile arriva da `GET /api/pagamenti/configurazione`. Il pulsante si
  blocca al primo clic; Edizioni e Pagamenti rifiutano comunque un secondo
  addebito.
- **Annullare.** Finché il pagamento non è partito, «Annulla la prenotazione»
  libera le bottiglie. Se parte prima il pagamento, decide il suo esito.
- **Aspettare l'esito.** La POST risponde 202: il pagamento è una SAGA e l'esito
  arriva dopo. La pagina mostra «Pagamento in corso» e rilegge la prenotazione
  ogni 2 secondi (ogni 10 dopo il primo minuto), finché diventa confermata (con
  i numeri, es. 112 e 113) o annullata (carta rifiutata o tempo finito, con il
  perché). `fase()` decide cosa mostrare: da pagare, in pagamento, tempo finito,
  confermata, annullata. Il conto alla rovescia usa `useAdesso`.
- **Avvisi in diretta.** [`src/sessione/Avvisi.tsx`](src/sessione/Avvisi.tsx)
  avvolge tutto il sito: un solo WebSocket su `/api/notifiche/avvisi` (il
  gateway aggiunge il JWT, come per le API), aperto finché si agisce da socio o
  da cliente. Lo usano l'area soci e la **campanella** in alto
  ([`src/componenti/Campanella.tsx`](src/componenti/Campanella.tsx)), con i non
  letti e gli ultimi cinque avvisi.
  - A ogni `connesso` rilegge l'elenco con `GET /api/notifiche/notifiche`: così
    arrivano anche le notifiche nate mentre il WebSocket era chiuso.
  - Una `notifica` si aggiunge una volta sola (per id) e fa rileggere la pagina
    aperta, se riguarda la sua edizione: la tiratura scesa da 600 a 540 compare
    senza ricaricare.
  - Chiusura 4001 (JWT scaduto, dopo 5 minuti): si riapre subito. 4401
    (sessione finita): non si riapre. Il resto: dopo 1, 2, 5, 10 secondi, poi
    ogni 30.
  - Chiudere un avviso lo segna come letto (`POST .../{id}/letta`).
  - Le regole sono funzioni pure in [`src/api/notifiche.ts`](src/api/notifiche.ts),
    provate senza browser.
- **Tracciabilità** dai dati dell'edizione: la versione della ricetta e i
  grammi per bottiglia, la provenienza e i kg della botanica rispetto a quelli
  annunciati. Le dosi no: le ricette le vedono solo distillatore e
  amministratore.
  È un sentiero con un disegno per tappa
  ([`src/componenti/illustrazioni/Tappe.tsx`](src/componenti/illustrazioni/Tappe.tsx)),
  fino alle bottiglie di chi guarda.
- **La lista d'attesa non c'è** (decisione dell'11 novembre).

La home, dopo il login, mostra «Per te, oggi»: al massimo quattro cose da fare o
da sapere per il ruolo attivo, con le API di quel ruolo. Le regole sono funzioni
pure in [`src/utilita/perTe.ts`](src/utilita/perTe.ts).

## Stile

Un gin di montagna, luminoso: «classico moderno», con il paesaggio al posto di
riquadri e righe. Il back-office ha lo stesso marchio, più sobrio.

**Colori.** Nessun fondo scuro a tutta pagina, tranne il piè di pagina. Il testo
ha sempre un contrasto di almeno 4,5:1.

| Colore | Uso |
|---|---|
| neve `#F7F5F0` | fondo |
| avorio `#EFE9DC` | sezioni alterne |
| verde abete `#2F4A3A` | solo titoli, pulsanti e piè di pagina |
| salvia `#9DB4A0`, cielo alpino `#C9D8E3` | montagne |
| ottone `#B08A4A` | linee e dettagli; come testo diventa `#7A5B26` (5,7:1 sulla neve) |
| `#56685C` | testo secondario (5,4:1 sulla neve, 4,9:1 sull'avorio) |
| `#C9D3CB` | testo del piè di pagina sul verde (6,3:1) |
| lavanda `#B9A9F5` | riservata all'edizione d'estate; ogni stagione ha la sua tinta e il suo disegno ([`src/componenti/Stagione.tsx`](src/componenti/Stagione.tsx)) |

**Caratteri.** Titoli e numeri in EB Garamond, come il logo; testo in Inter Tight.

**Montagne.** Tra una sezione e l'altra ci sono tre crinali in SVG (cielo,
salvia e il colore della sezione che segue),
[`src/componenti/Montagne.tsx`](src/componenti/Montagne.tsx). Le sagome le
calcola `crinale()` in [`geometria.ts`](src/componenti/illustrazioni/geometria.ts):
piramidi con versanti di pendenza diversa più un frastaglio, con un caso a seme
fisso, quindi sempre uguali. Sul telefono il disegno resta largo e se ne vede il
centro, così le cime non si schiacciano.

**Home.** Paesaggio a tutto schermo con un velo chiaro; titolo e bottiglia
stanno dentro il paesaggio, e il crinale più vicino ne copre la base. Seguono i
numeri (600 bottiglie, 7 giorni, 3 canali), l'edizione d'estate (bottiglia,
lavanda e tiratura a bottigliette), la striscia delle botaniche (ginepro,
lavanda, genziana, pino mugo), come nasce un'edizione in tre passi lungo un
sentiero, il club dei soci. Chi è entrato trova nell'apertura solo un saluto: le
sue aree sono già nel menu in alto, e ripeterle come pulsanti faceva due menu
nella stessa schermata.

**Back-office.** Ogni pagina ha in cima una fascia avorio che scende sulla neve
con un crinale basso ([`TestataPagina.tsx`](src/componenti/TestataPagina.tsx)).
Sotto, schede bianche con un'ombra leggera e le quote a bottigliette (SOCI
abete, BAR ottone, ONLINE cielo). Nella pagina dell'edizione la bottiglia sta
nella fascia, con il cartellino che prende stagione e tiratura dall'edizione;
nel piano di produzione c'è la stessa bottiglia, con le bottiglie producibili.
L'alone è di lavanda solo d'estate. Nelle pagine a due colonne la colonna a
destra (ricalcolo, integrazione di un lotto, note delle prove) resta in vista
mentre si scorre.

**Movimento**, con motion ([`Movimento.tsx`](src/componenti/Movimento.tsx)):
parallasse leggero su foto, crinali e bottiglia dell'apertura; testi e immagini
che entrano con una dissolvenza la prima volta che arrivano sullo schermo;
numeri che contano; la striscia delle botaniche che scorre (si ferma fuori dallo
schermo, sotto il puntatore e con il pulsante «Ferma le botaniche»); le quote
dell'area soci che partono da quelle annunciate e calano quando arrivano sullo
schermo; il pallino del pagamento in corso che respira. Si animano solo
`opacity` e `transform`, e `LazyMotion` carica solo le funzioni usate; lo
svuotarsi delle bottiglie nel ricalcolo è un'animazione CSS. Con «riduci
movimento» attivo nel sistema tutto resta fermo: le botaniche diventano una
griglia, i numeri compaiono già contati e si vede subito il risultato.

## Immagini

**Logo e bottiglia.** Partono dalle immagini in [`docs/`](../docs/), con lo
sfondo tolto da uno script. Ognuna è in WebP più un PNG di riserva per i browser
senza WebP (`<picture>`), alla misura doppia di come appare, per gli schermi
retina.

| File | Larghezza | Dove |
|---|---|---|
| `logo.webp`, `logo.png` | 184 px | intestazione (logo largo al massimo 92 px) |
| `logo-chiaro.webp`, `logo-chiaro.png` | 400 px, color crema | piè di pagina (al massimo 200 px) |
| `bottiglia-262.webp`, `bottiglia-524.webp` (`srcset`) | 262 e 524 px | bottiglia |
| `bottiglia.png` | 262 px | PNG di riserva della bottiglia, con tutti i colori: la riduzione a 256 colori macchia il vetro |

Nessuna immagine supera i 200 kB, tranne il PNG di riserva della bottiglia
(270 kB), che scaricano solo i browser senza WebP.

**Fotografie.** Due foto da [Unsplash](https://unsplash.com), in
[`src/assets/foto/`](src/assets/foto/): WebP in più larghezze, scaricate da
Unsplash già alla misura e alla qualità giusta (sotto i 200 kB).
[`foto.ts`](src/assets/foto/foto.ts) le descrive, con il testo alternativo. La
foto della valle ha due tagli (`<picture>`): orizzontale da tablet in su,
verticale sul telefono.

| Foto | Autore | Dove |
|---|---|---|
| [Una valle tra le montagne](https://unsplash.com/photos/a-valley-between-mountains-YC-FvqEmKhI), Titlis, Engelberg (Svizzera) | [Laurin Vontobel](https://unsplash.com/@loraeng) | home (apertura), accesso, area soci |
| [Fiori di campo in un pascolo di montagna](https://unsplash.com/photos/wildflowers-in-a-mountain-meadow-under-a-clear-blue-sky-bT6TDi4kYnk), Kals am Großglockner (Austria) | [the iop](https://unsplash.com/@the_iop) | home, club dei soci |

Licenza: [Unsplash License](https://unsplash.com/license), uso libero anche
commerciale e senza obbligo di attribuzione (che diamo lo stesso).

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | dev server su http://localhost:5173, con il proxy verso il gateway |
| `npm test` | test con Vitest (vedi sotto) |
| `npm run build` | controllo dei tipi (`tsc -b`) e build di produzione in `dist/` |

I test coprono: CSRF ed errori di `api` (con i motivi del rifiuto di
un'integrazione); menu per ruolo e ritorno dopo il login; regole di tiratura e
ricalcolo e controllo delle dosi; regole di ordine, consegna e integrazione con i
dati di Elena; numeri, date, euro e scadenze all'italiana; schede dell'area
acquisti; fasi e limiti delle prenotazioni dei soci; messaggi e stato degli
avvisi in diretta.

## Struttura

```
Dockerfile              build con Node e immagine finale con nginx
nginx/                  default.conf (pagine, cache, proxy verso il gateway) e
                        intestazioni.conf (Content-Security-Policy e altre intestazioni)
src/
  api/                  http.ts (CSRF, JSON, ErroreApi), ricette.ts, edizioni.ts, magazzino.ts,
                        produzione.ts, errori.ts, soci.ts (prenotazioni e pagamento),
                        notifiche.ts (avvisi: REST, messaggi del WebSocket, ricollegamento)
  sessione/             utente da /auth/me, login, logout, pagina da riaprire dopo il login,
                        Avvisi.tsx (il WebSocket degli avvisi per l'area soci)
  navigazione.ts        pagine e ruoli: un solo posto per menu e route protette
  componenti/           intestazione, layout, avvisi, route protetta, errori, editor delle dosi,
                        bottiglie delle quote, ricette con i puntini, Bottiglia (foto e
                        cartellino), Montagne (divisori e crinali), Movimento (dissolvenze e
                        contatori), StrisciaBotaniche, TestataPagina (fascia e indicatori),
                        Acquisti (schede, etichette, barra dei kg, avviso di consegna ridotta)
  componenti/illustrazioni/  ginepro, lavanda, genziana e pino mugo al tratto, crinali delle
                        montagne (geometria.ts li calcola)
  assets/               logo, logo chiaro e bottiglia
  assets/foto/          le fotografie in WebP e foto.ts (srcset e testi alternativi)
  pagine/               home, accesso, profilo, pagina non trovata
  pagine/soci/          area soci ed edizione vista dal socio
  pagine/distilleria/   formulazioni, edizioni e piani di produzione (back-office del distillatore)
  pagine/acquisti/      ordini, consegne, lotti e fornitori (area acquisti)
  utilita/              numeri all'italiana, regole per le anteprime, useCaricamento,
                        useAdesso (l'ora che avanza, per le scadenze)
  stile.css             palette, tipografia, intestazione, montagne, home, accesso, piè di
                        pagina (si parte dal telefono)
  stile-distilleria.css fascia avorio, indicatori, schede, ricette, moduli e bottiglie del
                        back-office; barra dei kg, scelte e storico dell'area acquisti
  stile-soci.css        area soci: prenotazioni, regole, bottiglie numerate, foglio del
                        ritiro, tappe della tracciabilità
```

## Versioni

Le dipendenze sono fissate alle major React 19, Vite 7, React Router 7,
TypeScript 5.9 e Vitest 4. Esistono già Vite 8, TypeScript 7 e React Router 8:
l'aggiornamento si può fare in un secondo momento.
