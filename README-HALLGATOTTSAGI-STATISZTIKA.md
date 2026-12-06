# Rádió69 – részletes hallgatottsági statisztikák

A mobilalkalmazás a jelenlegi, élő Icecast-számláló mellett napi és heti történeti adatokat is megjelenít. A historikus statisztikák nem a GA4 weboldal-látogatottságából készülnek: a Supabase Edge Function 5 percenként lekéri az Icecast `/autodj` (Remix) és `/teszt` (Hits) mount aktuális hallgatószámát, majd szerveroldalon elmenti a mintát.

## Csomag tartalma

- `radio69-app/src/app/index.tsx` – a mobilalkalmazás új, kétnyelvű statisztikai oldala.
- `supabase/functions/radio69-listener-sampler/index.ts` – szerveroldali mintavételező Edge Function.
- `supabase/config.toml` – a függvény JWT-beállításának kiegészítése.
- `radio69-listener-statistics.sql` – adatbázistábla, publikus aggregáló RPC és két Cron feladat.

## Telepítés

1. A mobilprojektben cseréld le a `radio69-app/src/app/index.tsx` fájlt a ZIP-ben lévő fájlra. A korábbi fájlról készíts biztonsági másolatot.
2. A weboldal/Supabase projekt gyökerében másold be a `supabase/functions/radio69-listener-sampler/index.ts` fájlt, és egészítsd ki a `supabase/config.toml` fájlt a ZIP-ben található beállítással. A meglévő config-sorokat tartsd meg.
3. A projekt gyökeréből telepítsd a függvényt:

   ```powershell
   npx.cmd supabase functions deploy radio69-listener-sampler
   ```

4. A Supabase Dashboard SQL Editor felületén futtasd a `radio69-listener-statistics.sql` fájlt.

   A SQL a műsorértesítésekhez már korábban létrehozott Vault-titkokat használja: `radio69_cron_secret` és `radio69_supabase_secret_key`. Nem másol API-kulcsot a mobilalkalmazásba, és nem ad közvetlen hozzáférést a nyers mintatáblához.

5. Ha a deploy és az SQL is sikeres, publikáld az alkalmazás frissítését a projekt főmappájából:

   ```powershell
   npx.cmd eas-cli update --channel production --platform android --message "Hallgatottsagi statisztikak"
   ```

   A runtime maradjon `1.0.1`.

## Mikor jelennek meg az adatok?

- A mintavételező a Cron bekapcsolása után 5 percenként rögzít adatot.
- Az első napi adat az első sikeres mintákat követően jelenik meg.
- A napi átlag és csúcs csak a mintavételezés kezdete utáni időszakot mutatja; korábbi adatok nem rekonstruálhatók.
- A 7 és 30 napos nézetek a mintákból számított napi átlagot és csúcsot mutatják.
- Ha egy Icecast mount egy mintavételkor nem érhető el, arra a csatornára a minta `NULL` értéket tárol; ezt a statisztika nem számolja nullás hallgatottságnak.
- A nyers minták 400 nap után automatikusan törlődnek.

## Fontos ellenőrzés

A funkció deploymentje és az SQL telepítése még szükséges, mielőtt az app frissítését publikálod. Ha a Supabase Vaultban a két meglévő titok neve eltér a fentiektől, a SQL ütemező részében azokat a tényleges nevekre kell átírni.
