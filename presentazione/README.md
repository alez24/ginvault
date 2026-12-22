# Presentazioni di GinVault

| File | Cosa contiene |
|---|---|
| [`GinVault_Project_Review_1.pdf`](GinVault_Project_Review_1.pdf) | requisiti: business, value stream, user story, subdomain |
| [`GinVault_Project_Review_2.pdf`](GinVault_Project_Review_2.pdf) | design: bounded context, context map, architettura |
| [`GinVault_Discussione_finale.pptx`](GinVault_Discussione_finale.pptx) | la presentazione per la discussione, con le note per chi parla |
| [`GinVault_Discussione_finale.pdf`](GinVault_Discussione_finale.pdf) | la stessa, in PDF |
| [`font/`](font/) | EB Garamond e Inter Tight, i font dell'app (licenza OFL) |
| [`diagrammi/`](diagrammi/) | i diagrammi UML in Mermaid |

## La presentazione finale

Contiene quello che le linee guida del corso (esame da 9 CFU) chiedono:

- obiettivi e user story;
- DDD strategico;
- l'architettura completa: ingress, front-end, cosa è realizzato, mock o ignorato;
- il Tactical DDD di Edizioni;
- i diagrammi UML dove i servizi si parlano (sequence, collaboration, state machine);
- il diagramma di Kafka con topic, chiavi e consumer group.

Lo stile è quello dell'app: stessi font, stessa palette, le sagome delle
montagne, i disegni botanici e le bottiglie delle quote, generati dallo stesso
codice del front-end (`frontend/src/componenti/illustrazioni/geometria.ts`). I
diagrammi sono forme di PowerPoint, quindi si modificano direttamente nel file.
Le foto e i loro autori sono nell'ultima slide.

> **Prima di presentare, installa i font** della cartella `font/` (doppio clic su
> ogni `.ttf` → *Installa*). Senza, PowerPoint usa un altro carattere e alcune
> scritte possono cambiare larghezza.

## Diagrammi

- I file `.mmd` sono le versioni Mermaid dei diagrammi; in testa ognuno elenca
  i file sorgente da cui è ricavato.
- `per-slide/` contiene le versioni accorciate per le slide.
- `rendi.sh` (serve Node) li disegna in PNG su fondo bianco in `diagrammi/png/`.
