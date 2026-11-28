# Votì

**Votì** è un'applicazione personale self-hosted per registrare i voti scolastici, seguire le medie e tenere sotto controllo i progressi. L'interfaccia è in italiano, responsive e installabile come PWA. I dati sono conservati in SQLite sul volume persistente del container.

## Funzionalità incluse

- Dashboard con media ponderata, materie, voti recenti e riepiloghi.
- Gestione CRUD di materie, voti, anni scolastici e periodi; obiettivi di media personalizzati per materia e conferma delle eliminazioni.
- Voti numerici, con segno (`7-`, `7+`), mezzo punto (`7½`) e annotazioni non numeriche.
- Pesi personalizzabili (25%, 50%, 75%, 100%, 150%, 200% e valori personalizzati).
- Anni scolastici, periodi personalizzati e associazione automatica del voto al periodo in base alla data.
- Statistiche, grafici e simulatore del voto necessario per raggiungere una media.
- Profilo personalizzabile, tema, colore avatar, tipologie, precisione decimale e obiettivi generale/per materia.
- Backup completo JSON versionato, ripristino e CSV.
- PWA con caching degli asset statici.

## Avvio rapido con Docker Compose

Servono Docker Engine e Docker Compose v2.

```bash
# Entra nella cartella del progetto dopo averla copiata sul server
cd voti
cp .env.example .env
docker compose up -d --build
```

Apri `http://IP-DEL-SERVER:8095`.

Per impostazione predefinita il database è salvato in `./data/voti.db`, montato nel container su `/app/data`. Non eliminare questa cartella quando aggiorni o ricrei il container.

### Installazione su ZimaOS / CasaOS / Portainer

1. Copia la cartella del progetto sul server oppure clonala tramite SSH.
2. Apri la sezione Docker/Compose e crea una nuova applicazione usando `docker-compose.yml`.
3. Imposta `VOTI_PORT` (ad esempio `8095`) e `VOTI_DATA_DIR` (ad esempio `/DATA/AppData/voti/data`).
4. Esegui il deploy/build.
5. Attendi che l'healthcheck risulti `healthy`, poi visita `http://IP-DEL-SERVER:8095`.

Esempio `.env`:

```env
VOTI_PORT=8095
VOTI_DATA_DIR=/DATA/AppData/voti/data
```

In Portainer puoi anche impostare direttamente il bind mount `/DATA/AppData/voti/data:/app/data` nella configurazione dello stack. Assicurati che la cartella host sia scrivibile dall'utente del container.

### Aggiornamento

```bash
docker compose down
docker compose up -d --build
```

Il database resta nel volume `VOTI_DATA_DIR`. Per maggiore sicurezza, esporta periodicamente un backup dalla pagina Profilo.

## Sviluppo locale

Requisiti: Node.js 22+ e npm 10+; per `better-sqlite3` su Linux possono servire Python, make e un compilatore C/C++.

```bash
npm install
npm run dev
```

Frontend Vite: `http://localhost:5173` (le chiamate `/api` vengono inoltrate al server tramite proxy).

Build e avvio in modalità produzione:

```bash
npm run build
npm start
```

L'app serve la UI e le API sulla porta `3000`.

## Test e controlli

```bash
npm test
npm run typecheck
npm run build
```

## Variabili d'ambiente

| Variabile | Default | Descrizione |
|---|---|---|
| `PORT` | `3000` | Porta HTTP interna |
| `DB_PATH` | `./data/voti.db` | Percorso del database SQLite |
| `NODE_ENV` | `development` | Ambiente Node |
| `TZ` | `Europe/Rome` | Fuso orario del container |
| `VOTI_PORT` | `8095` | Porta host in Docker Compose |
| `VOTI_DATA_DIR` | `./data` | Directory host per il database |

## Calcolo delle medie

Votì usa una media aritmetica ponderata:

`media = Σ(voto × peso) / Σ(peso)`

Il peso viene usato come incidenza: 75% pesa 0,75 rispetto a un voto normale. Il fattore percentuale si semplifica nella formula, quindi nel database il valore può essere memorizzato come 75 senza cambiare il risultato.

Conversione iniziale: `7- = 6,75`, `7 = 7,00`, `7+ = 7,25`, `7½ = 7,50`. I valori non numerici rimangono nello storico ma non partecipano alla media. La precisione viene conservata con Decimal.js e l'arrotondamento avviene soltanto in visualizzazione.

## Struttura

```text
voti/
├── client/                 # React, TypeScript, Vite, PWA
├── server/                 # Express, SQLite e API REST
├── shared/                 # Tipi e motore di calcolo condiviso
├── tests/                  # Unit test Vitest
├── data/                   # Database persistente (non versionato)
├── Dockerfile
└── docker-compose.yml
```

## Privacy

Votì non richiede account cloud, analytics o telemetria. Per scaricare e installare gli asset PWA basta la normale connessione usata per raggiungere il server; l'applicazione continua a funzionare nella rete locale una volta distribuita.
