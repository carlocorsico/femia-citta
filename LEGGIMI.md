# Città di Femia

Piante delle città della campagna di Femia, collegate ai borghi della mappa di Azgaar (Fantasy Map Generator).

- Indice: https://carlocorsico.github.io/femia-citta/
- Ogni città: `https://carlocorsico.github.io/femia-citta/<Città>.html` (es. Grezia.html)

Le piante vengono da watabou (Medieval Fantasy City Generator), con lo stesso seme che usa Azgaar,
ridisegnate con i colori di Femia e i nomi dei quartieri di Obsidian.

## Come sono fatte le pagine (dal 10/12/2026)

- `<Città>.html`: pagina breve, sempre allo stesso indirizzo, che carica il visualizzatore comune.
- `visore/visore.js` e `visore/visore.css`: il visualizzatore, uguale per tutte le città.
- `dati/<Città>.json`: nome, abitanti, descrizione generale, quartieri (nome, descrizione, forme) e luoghi
  (nome, icona, immagine facoltativa, quartiere, descrizione, posizione).
- Clic su un quartiere: scheda con descrizione e luoghi a tendina. Clic fuori dai quartieri: descrizione della città.
- **Modifica (solo master):** apri una città con `?master=1` in fondo all'indirizzo (una volta, resta ricordato
  nel browser; `?master=0` lo toglie), poi "✎ Modifica". Le modifiche restano in bozza nel browser;
  "💾 Salva" le pubblica con un token GitHub (inserito in "⚙ GitHub"), "⬇ Esporta"/"⬆ Importa" scaricano o caricano il JSON.
- Tutto quello che si salva è pubblico: niente segreti del master.

Per cambiare la forma di una città: "✏ Apri in watabou" (solo in modalità master), modificala, poi "Export → JSON"
e salva il file in `E:\Femia Mappa\citta`; poi chiedi a Claude di aggiornare la pianta (i dati vanno in `dati/<Città>.json`).

## Calendario di Femia

- Pagina: https://carlocorsico.github.io/femia-citta/calendario.html
- `calendario-femiano.json`: export del plugin Calendarium di Obsidian (per aggiornarlo, sostituisci il file).
- `eventi-femia.json`: eventi della cronologia visibili ai giocatori (i segreti del master restano solo in locale).
- Giorno corrente nel link: `calendario.html?oggi=23-maggio-2512` oppure `?oggi=2512`; vista ridotta per Azgaar: aggiungi `&compatto=1`.
