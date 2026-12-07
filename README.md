# Officina 8.0

PWA statica. Per una verifica locale, eseguire `python3 -m http.server 8000` dalla radice.

## Protocollo ChatGPT

Con un connettore Supabase autorizzato nel progetto, leggere la riga di `public.officina_projects` con i campi `projects` e `updated_at`. Identificare un progetto attivo tramite ID stabile e confermare la corrispondenza dal nome. Recuperare unicamente il contesto pertinente. Per gli avanzamenti usare `journal`, per le voci strutturate `work`. Conservare campi sconosciuti, gli ID delle voci esistenti, i progetti archiviati e l'ordine dell'array.

Usare un ID stabile per ogni aggiornamento di diario e `origin: "chatgpt"`. Per una voce di laboratorio usare `id`, `type`, `values`, `state`, `time`, `archived`, `origin: "chatgpt"` ed eventualmente `externalId` come identificatore stabile della fonte. Cercare prima per ID o externalId, poi verificare semanticamente la corrispondenza con una voce già presente. Per segnare una voce superata usare uno stato previsto dal suo tipo o archiviarla se esplicitamente autorizzato. Registrare la motivazione e la data nel diario. Conservare i riferimenti bibliografici testuali e le relazioni `parent` e `sources`.

Limitare la scrittura al progetto identificato con un confronto atomico sul valore letto di `updated_at` e sul proprietario. Usare parametri SQL quando disponibili; in SQL testuale rappresentare JSON e valori come letterali correttamente escapati, evitando di interpolare testo grezzo. Se il confronto aggiorna zero righe, rileggere, riconciliare il cambiamento e riprovare solo in assenza di conflitti. Rileggere dopo la scrittura. Il trigger aggiorna la revisione e conserva la versione precedente. Una conversazione priva del connettore può preparare un pacchetto da importare tramite l'interfaccia. Nessuna conversazione viene acquisita automaticamente. L'app recupera gli aggiornamenti automaticamente quando inattiva e permette di riceverli su richiesta.

## Backup e rollback

La migrazione è in `supabase/officina8.sql`. Conserva copie delle modifiche per 90 giorni, copie giornaliere per 30 giorni e una copia di base; risiede nello stesso database. Una copia viene verificata con SHA-256 prima del recupero. Il recupero da Cronologia opera su un solo progetto e mantiene lo stato di archiviazione. Gli allegati rimangono nel bucket privato. Per una copia indipendente, scaricare l'archivio ZIP da Strumenti; include il JSON e i file originali. I vecchi ZIP restano utilizzabili tramite il flusso di importazione esistente.

Per ripristinare il sito, creare un commit che annulli le modifiche della 8.0 su main. Conservare prima un export completo e le copie database. La 7.4 può leggere il registro originale, ma può scartare i nuovi campi se si effettuano importazioni o ripristini dalla sua interfaccia. Il trigger può rimanere attivo. Per sospendere solo il job usare `select cron.unschedule('officina8-daily');`. Conservare la tabella delle copie per permettere il recupero dei dati; evitare il ripristino globale se basta recuperare un progetto.
