# giacenze-api

Il contratto gRPC del servizio **Giacenze**, che Magazzino offre a Produzione:
[`src/main/proto/giacenze.proto`](src/main/proto/giacenze.proto). Servizio,
errori e scelte (kg come stringhe decimali, JWT nel metadata, deadline di 2
secondi) sono spiegati in [docs/grpc.md](../docs/grpc.md).

## Cosa contiene

È un modulo Maven condiviso. A ogni build il `protobuf-maven-plugin` scarica
`protoc` e il plugin `protoc-gen-grpc-java` da Maven Central e genera le classi
Java:

- i messaggi (`RiservaLottoRequest`...);
- lo stub client (`GiacenzeGrpc.newBlockingStub`), usato da Produzione;
- la classe base del server (`GiacenzeGrpc.GiacenzeImplBase`), usata da Magazzino.

Magazzino e Produzione dipendono dal jar `it.ginvault:giacenze-api:0.2.0`: un
campo cambiato si vede in compilazione da entrambe le parti.

## Come si installa

Prima di compilare magazzino e produzione fuori da Docker (per esempio da
IntelliJ), installalo nel repository Maven locale:

```powershell
mvn -f giacenze-api/pom.xml install
```

I Dockerfile di magazzino e produzione lo installano da soli: lo ricevono come
secondo build context con nome (`--build-context giacenze-api=giacenze-api`, in
Compose `additional_contexts`).
