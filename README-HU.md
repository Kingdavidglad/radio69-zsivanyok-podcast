# Rádió69 – teljes heti műsorrend az alkalmazásban és a weboldalon

Ez a csomag a weboldal jelenlegi heti műsorlistájából indul ki: 15 műsor, hét nap, 43 műsorblokk, ismétlések és két folyamatos zenei csatorna.

## Mit tartalmaz?

- Android-alkalmazás: napfüles heti műsorrend, műsorvezető, leírás, ismétlés- és szezonjelölés.
- Műsoronkénti emlékeztetőkapcsoló. Egy műsor bekapcsolása annak minden heti előfordulására beállítja a helyi telefonos értesítést.
- Központi Supabase-adatmodell: a műsorok külön táblában, a heti időpontok külön sorokban vannak, ezért egy műsor több napra és több időpontra is felvehető.
- Webes főszerkesztő: ugyanazokat a műsorokat és időpontokat lehet kezelni belőle.
- Nyilvános webes műsorrend és web push: szintén az új Supabase-táblákból tölti az adatokat.

A meglévő régi `radio69_weekly_schedule` táblát a SQL nem törli és nem módosítja. Az új rendszer két új táblát használ: `radio69_shows` és `radio69_schedule_slots`.

## Telepítési sorrend

### 1. Supabase adatbázis

A Supabase Dashboardon nyisd meg az SQL Editor menüt, és futtasd le a teljes `supabase/supabase-radio69-full-weekly-schedule.sql` fájlt.

A végén megjelenik egy ellenőrző eredmény napokra bontva. A kezdő adatok 43 heti időpontot tartalmaznak. A SQL `ON CONFLICT DO NOTHING` módszert használ, ezért ismételt futtatáskor nem írja felül a már meglévő műsor- és időpontmódosításokat.

A SQL a meglévő `public.current_radio69_role()` jogosultságfüggvényre és `editor_profiles` főszerkesztői szerepkörre támaszkodik.

### 2. Weboldal fájljai

A GitHub repository gyökerében cseréld le a következő fájlokat:

- `radio69-musorrend-szerkeszto.html` a csomag `website/radio69-musorrend-szerkeszto.html` fájljára.
- `musoraink.js` a csomag `website/musoraink.js` fájljára.

A meglévő `supabase-config.js`, `show-push-config.js`, `musoraink.css`, `style.css`, `radio69-show-push/service-worker.js` és a többi weboldalfájl maradjon meg.

A `musoraink.html` fájlban végezd el a `website/MUSORAINK-HTML-MODOSITAS.md` fájlban leírt gyorsítótár-verzió cserét.

A szerkesztő címe változatlan marad:

`https://radio69zsivanyok.hu/radio69-musorrend-szerkeszto.html`

A meglévő cikkműhely-főszerkesztői fiókkal lehet belépni. Új műsort lehet létrehozni, műsoradatokat módosítani, a heti időpontokat külön felvenni/szerkeszteni/törölni, illetve a műsort vagy az egyes időpontokat archiválni.

### 3. Web push értesítési háttérfunkció

A csomag `supabase/functions/radio69-show-reminders/index.ts` fájljával cseréld le a weboldal Supabase-projektjének azonos útvonalon lévő Edge Function fájlját.

Ezután telepítsd újra a `radio69-show-reminders` Edge Functiont a Supabase CLI-vel a weboldal/Supabase projekt mappájából:

```powershell
npx.cmd supabase functions deploy radio69-show-reminders
```

A projektnek korábban már linkelve kell lennie a Supabase CLI-hez, és a meglévő VAPID/cron titkokat változatlanul hagyhatod. A funkció mostantól az új központi táblákból olvassa a napi időpontokat és műsoronkénti értesítési előidőt. Hiba esetén a régi statikus JSON-t használja tartalékként.

### 4. Android-alkalmazás fájljai

A meglévő `C:\Users\david\radio69-app` projektben cseréld le ezt a két fájlt:

- `src/app/index.tsx` a csomag `android-app/src/app/index.tsx` fájljára.
- `src/lib/weekly-schedule.ts` a csomag `android-app/src/lib/weekly-schedule.ts` fájljára.

**Ne cseréld le** az `app.json`, `package.json`, `.env`, `android` mappát, `widgets` mappát vagy a korábbi widget-kattintás javító scriptet. Ezekre nincs szükség ennél a fejlesztésnél.

### 5. OTA-frissítés

Mivel az alkalmazás natív widgetje és a meglévő értesítési modul nem változik, az új heti műsorrend képernyő JavaScript-frissítésként publikálható, nem kell új APK:

```powershell
npx.cmd eas-cli update --channel preview --message "Teljes heti műsorrend és műsorértesítések" --environment preview --platform android
```

A telefonon az alkalmazás teljes bezárása és újbóli megnyitása után töltődik be az új verzió.

## Értesítések működése

- A kapcsoló műsoronként működik, nem egyetlen időpontra.
- Ha egy műsor több napon szerepel, bekapcsolás után minden aktív heti időpontjához értesítés készül.
- Az ismétlések is külön heti időpontként szerepelnek.
- Az előidő műsoronként beállítható; az induló érték 15 perc.
- Ha egy műsor inaktívvá válik vagy egy időpontot kikapcsolnak, a következő app-szinkron a már nem érvényes helyi emlékeztetőket is eltávolítja.
- A Hits és Remix folyamatos csatorna marad, időzített kezdési értesítés nélkül.

## Fontos

Ez egy telepítőcsomag, nem módosítja automatikusan a GitHub repositoryt vagy a Supabase-projektet. A fájlok feltöltése, az SQL futtatása és az Edge Function újratelepítése a fenti sorrendben szükséges. Az eredeti weboldal és app további funkciói nem szerepelnek a módosítások között.
