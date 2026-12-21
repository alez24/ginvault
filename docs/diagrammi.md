# GinVault: i diagrammi UML

I diagrammi chiesti per la discussione (passo 7 del piano), in
[Mermaid](https://mermaid.js.org): GitHub e IntelliJ li disegnano direttamente,
e per le slide si esportano da <https://mermaid.live>. Sono ricavati dal codice
di `main`: se il codice cambia, si aggiornano qui.

1. [Class diagram dell'aggregato Edizione](#1-class-diagram-dellaggregato-edizione)
2. [Sequence diagram: Edizioni → Ricette](#2-sequence-diagram-edizioni--ricette-storia-di-marco)
3. [Collaboration diagram: il raccolto scarso](#3-collaboration-diagram-il-raccolto-scarso)
4. [State machine di Prenotazione ed Edizione](#4-state-machine-di-prenotazione-ed-edizione)
5. [Kafka: topic, chiavi e consumer group](#5-kafka-topic-chiavi-e-consumer-group)
6. [gRPC: il contratto Giacenze](#6-grpc-il-contratto-giacenze)

## 1. Class diagram dell'aggregato Edizione

Tactical DDD di Edizioni. `Edizione` è la radice dell'aggregato: quote,
tiratura e numerazione cambiano solo attraverso i suoi metodi, in una
transazione con il blocco sulla riga (`EdizioneRepository.findPerModifica`).
`Prenotazione` è un aggregato a sé (ha il suo repository e il suo ciclo di
vita), che riferisce l'edizione per id; le operazioni che toccano tutte e due
(`prenota`, `pagamentoRiuscito`, `scadenza`) passano dall'Edizione, che tiene
le quote coerenti. Della formulazione di Ricette l'Edizione conserva solo il
riferimento: l'anticorruption layer è `CatalogoRicette`.

```mermaid
classDiagram
    direction LR

    class Edizione {
        <<Aggregate Root>>
        UUID id
        String botanicaDiStagione
        BigDecimal grammiPerBottiglia
        BigDecimal botanicaDisponibileKg
        String origineBotanica
        Instant creataIl
        Instant prelazioneFinoAl
        int bottiglieNumerate
        Long revisione
        +nuova(FormulazioneInCatalogo, versione, kg, quote)$ Edizione
        +ricalcola(kgDisponibili)
        +applicaResa(ResaDiProduzione) EsitoRicalcolo
        +stato(adesso) StatoEdizione
        +apriVendita(adesso)
        +prenota(Acquirente, bottiglie, sueAltre) Prenotazione
        +pagamentoRiuscito(Prenotazione, pagamentoId, riferimento) EsitoPrenotazione
        +pagamentoFallito(Prenotazione, spiegazione) EsitoPrenotazione
        +scadenza(Prenotazione, adesso) boolean
    }

    class RiferimentoFormulazione {
        <<Value Object>>
        UUID id
        int versione
    }

    class Tiratura {
        <<Value Object>>
        int bottiglie
        MASSIMA = 600$
        +da(kg, grammiPerBottiglia)$ Tiratura
    }

    class Quota {
        <<Value Object>>
        int bottiglie
        int prenotate
        +libere() int
    }

    class Canale {
        <<enumeration>>
        SOCI
        BAR
        ONLINE
    }

    class StatoEdizione {
        <<enumeration>>
        IN_PRELAZIONE
        IN_VENDITA
        ESAURITA
    }

    class Prenotazione {
        <<Aggregate Root>>
        UUID id
        UUID edizioneId
        String acquirente
        int bottiglie
        BigDecimal prezzoPerBottiglia
        Instant scadeIl
        String metodoPagamento
        UUID pagamentoId
        String riferimentoPagamento
        List~Integer~ numeriDiBottiglia
        +richiediPagamento(metodo, descrizione, adesso)
        +rimborsata(riferimento, adesso) EsitoPrenotazione
        +scaduta(adesso) boolean
        +totale() BigDecimal
    }

    class StatoPrenotazione {
        <<enumeration>>
        IN_ATTESA_PAGAMENTO
        CONFERMATA
        ANNULLATA
    }

    class CatalogoRicette {
        <<interface · ACL>>
        +trova(formulazioneId) Optional~FormulazioneInCatalogo~
        +segnaUsata(RiferimentoFormulazione, edizioneId)
    }

    class Club {
        <<interface · mock>>
        +durataPrelazione() Duration
        +bottigliePerSocio() int
        +ritiroPer(Edizione) Ritiro
    }

    class EventiDiDominio {
        <<Domain Events>>
        EdizioneCreata
        TiraturaRidotta / TiraturaAumentata
        RicalcoloRifiutato
        PagamentoRichiesto / RimborsoRichiesto
        PrenotazioneConfermata / PrenotazioneAnnullata
    }

    Edizione *-- "1" RiferimentoFormulazione : formulazione
    Edizione *-- "1" Tiratura
    Edizione *-- "3" Quota : quote per Canale
    Quota ..> Canale
    Edizione ..> StatoEdizione : stato(adesso)
    Prenotazione --> "1" Edizione : edizioneId
    Prenotazione --> StatoPrenotazione
    Prenotazione --> Canale
    Edizione ..> CatalogoRicette : creata solo da una formulazione SCELTA
    Edizione ..> Club : prelazione e ritiro
    Edizione ..> EventiDiDominio : pubblica (outbox)
    Prenotazione ..> EventiDiDominio : pubblica (outbox)
```

## 2. Sequence diagram: Edizioni → Ricette (storia di Marco)

Composition sincrona: Edizioni chiede a Ricette e combina il risultato. Il JWT
di Marco viaggia fino a Ricette (token relay), che applica le sue regole sui
ruoli. Su Kubernetes la chiamata passa dal sidecar Envoy, che fa da circuit
breaker (`k8s/istio/circuit-breaker-ricette.yaml`).

```mermaid
sequenceDiagram
    autonumber
    actor Marco as Marco (DISTILLATORE)
    participant FE as Front-end
    participant GW as Gateway BFF
    participant ED as Edizioni
    participant CB as Envoy (Istio)<br/>circuit breaker
    participant RI as Ricette

    Marco->>FE: Crea l'edizione (formulazione v2, 12 kg di lavanda, quote)
    FE->>GW: POST /api/edizioni/edizioni (cookie SESSION + XSRF)
    GW->>GW: sessione OAuth2 → JWT RS256 di 5 minuti
    GW->>ED: POST /edizioni (Bearer JWT)
    ED->>CB: GET /formulazioni/{id} (stesso JWT, timeout 2 s)
    alt Ricette sana
        CB->>RI: GET /formulazioni/{id}
        RI-->>CB: 200 FormulazioneVista (SCELTA, versione 2, dosi)
        CB-->>ED: 200
        ED->>ED: ACL: FormulazioneInCatalogo<br/>(id, versione, 20 g/bottiglia)
        ED->>ED: Edizione.nuova(): tiratura 600, quote
        ED->>CB: POST /formulazioni/{id}/utilizzo {edizioneId}
        CB->>RI: POST /formulazioni/{id}/utilizzo
        RI-->>ED: 204 (formulazione USATA)
        ED->>ED: INSERT edizione + outbox EdizioneCreata (una transazione)
        ED-->>GW: 201 EdizioneVista
        GW-->>FE: 201
        FE-->>Marco: edizione da 600 bottiglie
    else Ricette giù, lenta o circuito aperto
        CB-->>ED: 503 / 504 (o timeout di 2 s in Compose)
        ED-->>GW: 503 "Ricette non disponibile"
        GW-->>FE: 503
        FE-->>Marco: nessuna edizione a metà, riprova
    end
```

## 3. Collaboration diagram: il raccolto scarso

Le tre storie legate da un solo evento: arrivano 10,8 kg di lavanda invece di
12. È una *choreography*: ogni servizio reagisce all'evento del precedente,
senza un orchestratore. I messaggi sono numerati nell'ordine in cui accadono
(diagramma di comunicazione: oggetti e collegamenti, con i messaggi sui
collegamenti).

```mermaid
flowchart LR
    Elena(["Elena<br/>RESP_ACQUISTI"])
    Marco(["Marco<br/>DISTILLATORE"])
    Giulia(["Giulia<br/>SOCIO"])
    MAG["Magazzino"]
    PRO["Produzione"]
    EDI["Edizioni"]
    NOT["Notifiche"]

    Elena -- "1: registraConsegna(10,8 kg su 12)" --> MAG
    MAG -- "2: ConsegnaRegistrata<br/>(magazzino.eventi, chiave lavanda)" --> PRO
    PRO -- "3: ResaRicalcolata 10,8 kg<br/>(produzione.eventi, chiave edizione)" --> EDI
    EDI -- "4: applicaResa(): 600 → 540,<br/>−60 dalla quota ONLINE" --> EDI
    EDI -- "5: TiraturaRidotta<br/>(edizioni.eventi)" --> NOT
    NOT -- "6: avviso in diretta<br/>(WebSocket via gateway)" --> Giulia
    Marco -- "7: integra il lotto dei campi" --> PRO
    PRO -- "8: RiservaLotto (gRPC)" --> MAG
    MAG -- "9: RIFIUTATA: origine diversa" --> PRO
```

Se invece il lotto ha la stessa origine, al passo 9 la riserva riesce, la resa
risale e Edizioni pubblica `TiraturaAumentata` (540 → 600).

## 4. State machine di Prenotazione ed Edizione

### Prenotazione (la SAGA del pagamento)

Edizioni orchestra: manda il comando a Pagamenti e aspetta l'esito. La
compensazione è l'annullamento, che libera le bottiglie nella quota.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> IN_ATTESA_PAGAMENTO : prenota()<br/>bottiglie tolte dalla quota, 15 minuti per pagare
    IN_ATTESA_PAGAMENTO --> IN_ATTESA_PAGAMENTO : richiediPagamento(metodo)<br/>/ RichiestaPagamento su pagamenti.comandi
    IN_ATTESA_PAGAMENTO --> CONFERMATA : PagamentoRiuscito<br/>/ numeri di bottiglia, PrenotazioneConfermata
    IN_ATTESA_PAGAMENTO --> ANNULLATA : PagamentoFallito [PAGAMENTO_RIFIUTATO]<br/>/ bottiglie libere, PrenotazioneAnnullata
    IN_ATTESA_PAGAMENTO --> ANNULLATA : scadenza [SCADUTA]<br/>/ bottiglie libere, PrenotazioneAnnullata
    ANNULLATA --> ANNULLATA : PagamentoRiuscito in ritardo<br/>/ RichiestaRimborso
    ANNULLATA --> ANNULLATA : RimborsoEseguito<br/>/ rimborsataIl
    CONFERMATA --> [*]
    ANNULLATA --> [*]
```

### Edizione (la fase di vendita)

Lo stato si calcola dall'ora e dalle quote (`Edizione.stato(adesso)`): non è
salvato, quindi non può diventare incoerente.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> IN_PRELAZIONE : nuova()<br/>/ EdizioneCreata, prelazione di 7 giorni
    IN_PRELAZIONE --> IN_VENDITA : fine della prelazione,<br/>o apriVendita() del distillatore
    IN_VENDITA --> ESAURITA : quota ONLINE senza bottiglie libere
    ESAURITA --> IN_VENDITA : prenotazione annullata<br/>o TiraturaAumentata
    IN_VENDITA --> IN_VENDITA : TiraturaRidotta / TiraturaAumentata<br/>(ResaRicalcolata da Produzione)
    IN_PRELAZIONE --> IN_PRELAZIONE : TiraturaRidotta / TiraturaAumentata
```

## 5. Kafka: topic, chiavi e consumer group

Un topic per bounded context, scritto solo da chi lo possiede; i comandi per
Pagamenti stanno nel topic di Pagamenti. Tutti i topic hanno 3 partizioni: la
chiave sceglie la partizione, quindi i messaggi della stessa edizione (o
prenotazione, o botanica) arrivano in ordine. La tabella completa, con i
payload, è in [`eventi.md`](eventi.md).

```mermaid
flowchart LR
    subgraph Produttori
        EDp["Edizioni<br/>(outbox)"]
        MAGp["Magazzino<br/>(outbox)"]
        PROp["Produzione<br/>(outbox)"]
        PAGp["Pagamenti<br/>(outbox)"]
    end

    subgraph Kafka["Kafka 4.3 KRaft · 3 partizioni per topic"]
        T1[["edizioni.eventi<br/>chiave: id edizione"]]
        T2[["magazzino.eventi<br/>chiave: botanica"]]
        T3[["produzione.eventi<br/>chiave: id edizione"]]
        T4[["pagamenti.comandi<br/>chiave: id prenotazione"]]
        T5[["pagamenti.esiti<br/>chiave: id prenotazione"]]
        DLT[["*.dlt<br/>dead letter, uno per consumer"]]
    end

    subgraph Consumer["Consumer group"]
        CGpro["produzione<br/>(2 repliche)"]
        CGed["edizioni"]
        CGnot["notifiche<br/>(2 repliche)"]
        CGpag["pagamenti"]
    end

    EDp -- "EdizioneCreata, TiraturaRidotta/Aumentata,<br/>RicalcoloRifiutato, PrenotazioneConfermata/Annullata" --> T1
    EDp -- "RichiestaPagamento v2, RichiestaRimborso" --> T4
    MAGp -- "ConsegnaRegistrata" --> T2
    PROp -- "ResaRicalcolata" --> T3
    PAGp -- "PagamentoRiuscito v2, PagamentoFallito,<br/>RimborsoEseguito v2" --> T5

    T1 --> CGpro
    T1 --> CGnot
    T2 --> CGpro
    T3 --> CGed
    T4 --> CGpag
    T5 --> CGed
    T5 --> CGnot
    CGpro -. "dopo 4 tentativi" .-> DLT
    CGed -.-> DLT
    CGnot -.-> DLT
    CGpag -.-> DLT
```

## 6. gRPC: il contratto Giacenze

Partnership tra Magazzino e Produzione: un solo `.proto`
([`giacenze-api/src/main/proto/giacenze.proto`](../giacenze-api/src/main/proto/giacenze.proto)),
evoluto insieme dai due team. Spiegazione completa in [`grpc.md`](grpc.md).

```mermaid
classDiagram
    direction LR
    class Giacenze {
        <<gRPC service · magazzino:9084>>
        +Disponibilita(DisponibilitaRequest) DisponibilitaResponse
        +RiservaLotto(RiservaLottoRequest) RiservaLottoResponse
        +AnnullaRiserva(AnnullaRiservaRequest) AnnullaRiservaResponse
    }
    class ClientGiacenze {
        <<Produzione>>
        deadline 2 s
        JWT dell'utente nei metadata
    }
    class ServizioGiacenze {
        <<Magazzino>>
        AutenticazioneGrpc: ruoli per metodo
    }
    ClientGiacenze --> Giacenze : stub generato
    ServizioGiacenze ..|> Giacenze : implementa
```
