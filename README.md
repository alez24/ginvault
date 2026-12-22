<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/immagini/logo-chiaro.png">
    <img src="docs/immagini/logo.png" alt="GinVault" width="280">
  </picture>
</p>

<p align="center">
  <b>Una distilleria di gin di montagna, raccontata a microservizi.</b><br>
  Progetto d'esame per il corso <i>Tecniche e Architetture Avanzate per lo Sviluppo del Software</i> (TAASS)<br>
  Università di Torino · Anno accademico 2026/27<br>
  <a href="https://magistrale.informatica.unito.it/do/corsi.pl/Show?_id=9vyk">Scheda del corso</a> ·
  <a href="https://informatica.i-learn.unito.it/course/view.php?id=3771">Moodle</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" alt="Java 21">
  <img src="https://img.shields.io/badge/Spring_Boot-3.5-6DB33F?style=for-the-badge&logo=springboot&logoColor=white" alt="Spring Boot 3.5">
  <img src="https://img.shields.io/badge/Spring_Cloud_Gateway-2025.0-6DB33F?style=for-the-badge&logo=spring&logoColor=white" alt="Spring Cloud Gateway">
  <img src="https://img.shields.io/badge/NestJS-12-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" alt="NestJS 12">
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <br>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 7">
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 17">
  <img src="https://img.shields.io/badge/Apache_Kafka-4.3-231F20?style=for-the-badge&logo=apachekafka&logoColor=white" alt="Apache Kafka 4.3">
  <img src="https://img.shields.io/badge/gRPC-1.85-244C5A?style=for-the-badge" alt="gRPC">
  <br>
  <img src="https://img.shields.io/badge/Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose">
  <img src="https://img.shields.io/badge/Kubernetes-Minikube-326CE5?style=for-the-badge&logo=kubernetes&logoColor=white" alt="Kubernetes">
  <img src="https://img.shields.io/badge/Istio-1.31-466BB0?style=for-the-badge&logo=istio&logoColor=white" alt="Istio 1.31">
  <img src="https://img.shields.io/badge/OAuth2_%C2%B7_JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white" alt="OAuth2 e JWT">
  <img src="https://img.shields.io/badge/Stripe-test_mode-635BFF?style=for-the-badge&logo=stripe&logoColor=white" alt="Stripe">
</p>

---

## L'idea

GinVault vive di **edizioni limitate stagionali**: una botanica di stagione, al
massimo 600 bottiglie numerate, una settimana di prelazione per i soci del club.
Il bello (e il difficile) arriva quando il raccolto è più scarso del previsto:
la riduzione deve attraversare da sola magazzino, produzione ed edizioni, fino
all'avviso in diretta ai soci che hanno già prenotato.

Il prototipo segue tre persone:

- **Marco**, il distillatore, crea l'edizione a partire dalla ricetta scelta dal panel;
- **Elena**, agli acquisti, registra una consegna di lavanda ridotta: da 12 a 10,8 kg;
- **Giulia**, socia del club, prenota due bottiglie, paga e riceve l'avviso
  quando la tiratura scende da 600 a 540.

<p align="center">
  <img src="docs/immagini/anteprima-home.jpg" alt="La home pubblica di GinVault" width="49%">
  <img src="docs/immagini/anteprima-backoffice.jpg" alt="Il back-office di Marco con la tiratura ricalcolata" width="49%">
</p>
<p align="center"><sub>La home pubblica e il back-office di Marco, con la tiratura ricalcolata a 540 bottiglie.</sub></p>

## Com'è fatto

Sei microservizi, ognuno con il suo database PostgreSQL, dietro un gateway che
fa da **BFF**: il browser ha solo un cookie di sessione, i servizi ricevono un
JWT firmato dal gateway.

| Servizio | Cosa fa |
|---|---|
| **Ricette** | formulazioni versionate e prove di assaggio |
| **Edizioni** | tiratura, quote, prelazione, prenotazioni; orchestra la SAGA del pagamento |
| **Produzione** | piani di produzione e tracciabilità dei lotti |
| **Magazzino** | ordini, consegne e lotti di botanica; espone le giacenze in gRPC |
| **Pagamenti** | adattatore verso Stripe (modalità test) |
| **Notifiche** | avvisi in diretta su WebSocket, in NestJS |

I servizi si parlano in **REST** (Edizioni → Ricette), **gRPC** (Produzione →
Magazzino) e soprattutto con eventi su **Kafka**, con transactional outbox,
consumer idempotenti, retry e dead letter. Tutto gira con **Docker Compose** o
su **Kubernetes** con Istio (mTLS e circuit breaker).

Il dettaglio di ogni pezzo è nella [guida tecnica](docs/guida-tecnica.md).

## Le presentazioni

Il progetto è passato da due Project Review prima della discussione finale.
Tutto il materiale è nella cartella [`presentazione/`](presentazione/):

| | Cosa racconta |
|---|---|
| [**Project Review 1**](presentazione/GinVault_Project_Review_1.pdf) | il business della distilleria, i reparti, i value stream, le user story di Marco, Elena e Giulia, le prime entità e i subdomain |
| [**Project Review 2**](presentazione/GinVault_Project_Review_2.pdf) | bounded context, context map, il front-end, l'architettura a microservizi e i tre modi di collaborare (composition, choreography, orchestration) |
| [**Discussione finale**](presentazione/GinVault_Discussione_finale.pptx) ([PDF](presentazione/GinVault_Discussione_finale.pdf)) | il sistema realizzato: architettura completa, Tactical DDD di Edizioni, i diagrammi UML delle tre storie e Kafka, poi la demo |

Nella stessa cartella ci sono anche i diagrammi UML in Mermaid e i font della presentazione.

## Avvio rapido

### Cosa serve

| Strumento | Per cosa |
|---|---|
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) (con Compose v2) | **l'unica cosa indispensabile**: tutto si compila dentro i container. Lo stack usa circa 2 GB di RAM |
| Git | per clonare il repository |
| Node.js 24 e npm | solo per il front-end in sviluppo e per i test di Notifiche |
| JDK 21 e Maven 3.9 | solo per lavorare sui servizi da IntelliJ (i test girano anche in Docker) |
| Minikube ≥ 1.39, kubectl, istioctl 1.31 | solo per il deploy su Kubernetes |

Le dipendenze delle librerie stanno nei `pom.xml` (Maven) e nei `package.json`
(npm): si scaricano da sole alla prima build, non c'è niente da installare a mano.

### 1. Clona il progetto

```bash
git clone https://github.com/alez24/ginvault.git
cd ginvault
```

### 2. Prepara il file `.env`

Copia il modello e compilalo:

```bash
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
```

| Variabile | Cosa metterci |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | un client OAuth "Applicazione web" dalla [Google Cloud Console](https://console.cloud.google.com), con redirect `http://localhost/login/oauth2/code/google` e `http://localhost:8080/login/oauth2/code/google` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | una OAuth App di GitHub (*Settings → Developer settings*): homepage `http://localhost`, callback `http://localhost/login/oauth2/code/github` |
| `RUOLI_SOCIO`, `RUOLI_DISTILLATORE`, `RUOLI_RESP_ACQUISTI`, `RUOLI_ADMIN` | chi ha quale ruolo, separati da virgola: `google:<email>` o `github:<login>`. Chi non è in nessun elenco è CLIENTE |
| `STRIPE_SECRET_KEY` | una chiave **di test** (`sk_test_...`) dalla dashboard di Stripe |
| `EDIZIONI_DB_PASSWORD` … `NOTIFICHE_DB_PASSWORD` | sei password a piacere, una per database (per esempio `openssl rand -base64 18`) |

> Per provare tutte e tre le storie con un solo login, metti lo stesso account in
> `RUOLI_SOCIO`, `RUOLI_DISTILLATORE` e `RUOLI_RESP_ACQUISTI`: i ruoli si sommano.
> Il file `.env` non va mai committato (è nel `.gitignore`).

### 3. Avvia tutto

```bash
docker compose up -d --build --wait
```

Al primo avvio servono alcuni minuti per scaricare immagini e dipendenze. Quando
il comando torna, apri **http://localhost** e accedi con Google o GitHub.

Per la demo d'esame (senza le porte dei database aperte sul portatile):
`docker compose -f docker-compose.yml up -d --build --wait`.

```bash
docker compose ps             # tutti i servizi "healthy"
docker compose logs -f edizioni
docker compose down           # ferma tutto (i dati restano)
docker compose down -v        # ferma e cancella anche i database
```

### 4. Front-end in sviluppo (facoltativo)

Con lo stack avviato, il dev server di Vite usa il gateway sulla porta 8080:

```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

### 5. Test

```bash
# Front-end e Notifiche
cd frontend && npm install && npm test && cd ..
cd notifiche && npm install && npm test && cd ..   # serve Docker acceso

# Un servizio Java, senza Maven installato (da PowerShell, nella cartella ginvault)
docker run --rm -v "${PWD}/edizioni:/workspace" -v ginvault-m2:/root/.m2 -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -w /workspace maven:3.9-eclipse-temurin-21 mvn -B test
```

Magazzino e Produzione dipendono dal modulo `giacenze-api`: il comando per
loro è nella [guida tecnica](docs/guida-tecnica.md#test).

### Su Kubernetes

```bash
minikube start --driver=docker --cpus=4 --memory=8g
minikube addons enable ingress
```

Poi immagini, Secret, manifest e Istio passo per passo in [`k8s/README.md`](k8s/README.md).

> La porta 80 la usano sia Compose sia `minikube tunnel`: tieni acceso uno solo dei due.

## Documentazione

- [Guida tecnica](docs/guida-tecnica.md): architettura, sicurezza, ogni servizio, test e comandi utili
- [Eventi Kafka](docs/eventi.md) e [contratto gRPC](docs/grpc.md)
- Le demo delle storie: [Marco](docs/demo-storia-marco.md), [Elena](docs/demo-storia-elena.md), [Giulia](docs/demo-storia-giulia.md)
- Le demo di Kubernetes: [Istio e circuit breaker](docs/demo-istio.md), [AuthorizationPolicy](docs/demo-authz.md), [consumer Kafka scalato](docs/demo-kafka-scalato.md)
- [Front-end](frontend/README.md) e [Kubernetes](k8s/README.md)

<h2 align="center">Il gruppo</h2>

<table align="center" width="100%">
  <tr>
    <td align="center" width="25%">
      <a href="https://github.com/alez24"><img src="https://github.com/alez24.png" width="90" alt=""></a><br>
      <b>Alessandro Olivero</b><br>
      <a href="https://github.com/alez24">@alez24</a><br>
      <a href="mailto:alessandro.oliver666@edu.unito.it"><sub>alessandro.oliver666@edu.unito.it</sub></a>
    </td>
    <td align="center" width="25%">
      <a href="https://github.com/bobby023"><img src="https://github.com/bobby023.png" width="90" alt=""></a><br>
      <b>Andrea Franco</b><br>
      <a href="https://github.com/bobby023">@bobby023</a><br>
      <a href="mailto:andrea.franco538@edu.unito.it"><sub>andrea.franco538@edu.unito.it</sub></a>
    </td>
    <td align="center" width="25%">
      <a href="https://github.com/GiovanniGrillo"><img src="https://github.com/GiovanniGrillo.png" width="90" alt=""></a><br>
      <b>Giovanni Grillo</b><br>
      <a href="https://github.com/GiovanniGrillo">@GiovanniGrillo</a><br>
      <a href="mailto:giovanni.grillo@edu.unito.it"><sub>giovanni.grillo@edu.unito.it</sub></a>
    </td>
    <td align="center" width="25%">
      <a href="https://github.com/samu1103"><img src="https://github.com/samu1103.png" width="90" alt=""></a><br>
      <b>Samuele Iudice</b><br>
      <a href="https://github.com/samu1103">@samu1103</a><br>
      <a href="mailto:samuele.iudice@edu.unito.it"><sub>samuele.iudice@edu.unito.it</sub></a>
    </td>
  </tr>
</table>
