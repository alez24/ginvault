# Materiale per la discussione del 18/01/2027

| File | Cosa contiene |
|---|---|
| [`00_analisi.md`](00_analisi.md) | servizi, comunicazione, Kafka, security, deploy e plus, con i file sorgente |
| [`01_checklist_requisiti.md`](01_checklist_requisiti.md) | requisito → stato → dove si vede → come lo mostriamo → chi lo sa spiegare (da compilare) |
| [`02_indice_slide.md`](02_indice_slide.md) | le slide della presentazione finale: punti, diagramma, cosa dire |
| [`diagrammi/`](diagrammi/) | un file Mermaid per diagramma (`.mmd`, con le fonti in testa) e i PNG in `diagrammi/png/` |
| [`03_demo.md`](03_demo.md) | avvio da zero, dati di prova, passi della demo, dietro le quinte, piano B |
| [`04_domande_codice.md`](04_domande_codice.md) | mappa del codice e domande probabili con le risposte |
| [`05_da_sistemare.md`](05_da_sistemare.md) | cosa potrebbe notare la docente, cosa è già sistemato, diagrammi della PR2 da correggere |

I PNG si rigenerano dai `.mmd` con mermaid-cli:
`npx -p @mermaid-js/mermaid-cli mmdc -i diagrammi/<nome>.mmd -o diagrammi/png/<nome>.png -s 2 -b white`.
