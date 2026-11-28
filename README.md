# Votì

**Votì** è un'applicazione personale self-hosted per registrare i voti scolastici, seguire le medie e tenere sotto controllo i progressi. L'interfaccia è in italiano, responsive e installabile come PWA. I dati sono conservati in SQLite sul volume persistente del container.

## Interfaccia

L’interfaccia principale è ottimizzata per smartphone e riprende la grafica Votì della preview: palette crema/lime/viola, schede colorate per le materie e navigazione flottante. Da PC viene mostrata una schermata informativa con il messaggio **“Votì funziona solo su telefono”**; il servizio Docker, le API e il database SQLite restano attivi normalmente.

## Correzioni UI/PWA (v6)

- Icone PWA ricentrate e ingrandite; manifest con icone separate per `any` e `maskable`.
- Barra di stato e area di navigazione Android allineate alla palette chiara/scura e supporto `viewport-fit=cover`.
- Mascotte con battito di ciglia e animazioni leggere di ingresso per pagine, schede e navigazione; rispettata l'impostazione di sistema per la riduzione del movimento.

Dopo l'aggiornamento dell'immagine Docker, disinstalla la vecchia PWA dal telefono e installala di nuovo per aggiornare anche l'icona memorizzata da Android.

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
docker compose up -d
```

Apri `http://IP-DEL-SERVER:8095`.

Per impostazione predefinita il database è salvato in `./data/voti.db`, montato nel container su `/app/data`. Non eliminare questa cartella quando aggiorni o ricrei il container.

### Installazione su ZimaOS / CasaOS / Portainer

1. Pubblica il repository su GitHub e attendi il completamento del workflow **Actions → Build e pubblica immagine Docker (Votì)**.
2. In ZimaOS crea una nuova app Compose usando `docker-compose.yml` oppure incolla il contenuto nello stack.
3. Imposta `VOTI_IMAGE` con l'immagine GHCR del tuo repository (nel caso preconfigurato: `ghcr.io/andreacannone2012-sketch/votidocker:latest`), `VOTI_PORT=8095` e `VOTI_DATA_DIR=/DATA/AppData/voti/data`.
4. Esegui il deploy senza build locale: ZimaOS deve effettuare il pull dell'immagine già pubblicata.
5. Attendi che l'healthcheck risulti `healthy`, poi visita `http://IP-DEL-SERVER:8095`.

Esempio `.env`:

```env
VOTI_IMAGE=ghcr.io/andreacannone2012-sketch/votidocker:latest
VOTI_PORT=8095
VOTI_DATA_DIR=/DATA/AppData/voti/data
```

Il Compose usa il bind mount `/DATA/AppData/voti/data:/app/data`. Il container prepara la cartella dati all'avvio; assicurati che il percorso host esista e sia accessibile al Docker daemon.

### Aggiornamento

```bash
docker compose pull
docker compose up -d --force-recreate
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

## PWA Android: barre di sistema e icona monocromatica

La PWA include icone separate per `any`, `maskable` e `monochrome`. L'icona monocromatica usa uno sfondo trasparente e una sagoma basata sull'alpha, così launcher Android come Nothing OS possono applicare il colore del tema senza tingere un quadrato colorato. Il tema predefinito del manifest e lo splash screen sono coordinati con la palette scura; la pagina aggiorna anche il meta `theme-color` quando cambia il tema dell'app.

La navigazione mobile lascia spazio aggiuntivo dopo il contenuto, in modo che l'ultima azione delle pagine materia non venga coperta dalla barra flottante. Dopo un aggiornamento degli asset PWA, disinstalla la vecchia icona e reinstalla l'app dal browser per aggiornare anche le risorse che Android ha memorizzato.

## Privacy

Votì non richiede account cloud, analytics o telemetria. Per scaricare e installare gli asset PWA basta la normale connessione usata per raggiungere il server; l'applicazione continua a funzionare nella rete locale una volta distribuita.

## Build e pubblicazione automatica su GitHub Container Registry (GHCR)

Il workflow `.github/workflows/docker-publish.yml` compila e pubblica automaticamente l'immagine Docker su GHCR:

- a ogni push sul branch `main`, se cambia un file incluso nei filtri `paths`;
- quando viene pubblicato un tag Git che inizia con `v` (ad esempio `v1.2.0`);
- manualmente dalla scheda **Actions** di GitHub, con l'opzione `no_cache` per forzare una build senza cache.

Il workflow pubblica questi tag:

- `latest` sul branch predefinito;
- `sha-<commit>` per ogni build;
- il numero di versione per i tag Git semver (ad esempio `1.2.0` per `v1.2.0`).

Le immagini sono multi-architettura: `linux/amd64` e `linux/arm64`. Per abilitarlo non servono chiavi aggiuntive: il workflow usa `GITHUB_TOKEN` con il permesso `packages: write`.
La build Docker esegue anche un controllo esplicito delle dipendenze runtime (`better-sqlite3`, `cors`, `decimal.js`, `express`, `morgan` e `nanoid`) dopo `npm prune --omit=dev`. Se una dipendenza necessaria manca, la build fallisce prima della pubblicazione invece di produrre un container che va in riavvio continuo.

### Attivazione

1. Crea un repository GitHub e carica il progetto sul branch `main`.
2. In **Settings → Actions → General**, verifica che le GitHub Actions siano abilitate.
3. In **Settings → Actions → General → Workflow permissions**, il token deve poter accedere ai contenuti; il workflow dichiara già `packages: write` per pubblicare su GHCR.
4. Fai push sul branch `main`, oppure apri **Actions → Build e pubblica immagine Docker (Votì) → Run workflow**.
5. Al termine, l'immagine sarà disponibile come `ghcr.io/OWNER/REPOSITORY:latest` (sostituisci i due valori con quelli reali del repository GitHub).

### Deploy su ZimaOS usando l'immagine GHCR

Dopo che il workflow ha pubblicato l'immagine, modifica `.env` sul server e imposta il nome effettivo del repository:

```env
VOTI_PORT=8095
VOTI_DATA_DIR=/DATA/AppData/voti/data
VOTI_IMAGE=ghcr.io/OWNER/REPOSITORY:latest
```

Poi esegui:

```bash
docker compose pull
docker compose up -d
```

Per aggiornare Votì dopo una nuova pubblicazione:

```bash
docker compose pull
docker compose up -d
```

Il bind mount `VOTI_DATA_DIR:/app/data` resta invariato: aggiornare l'immagine non elimina il database SQLite. Se il package GHCR è privato, prima del pull effettua l'accesso al registry sul server con `docker login ghcr.io` usando un token GitHub con permesso di lettura dei package (`read:packages`).

Per continuare a compilare localmente, lascia `VOTI_IMAGE=voti:latest` e usa `docker compose up -d`.
