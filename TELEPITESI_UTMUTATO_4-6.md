# Rádió69 – központi műsorrend és Android widget

Ez a módosítócsomag az eredeti `radio69-app` projektedre készült (Expo SDK 58). Csak a szükséges fájlokat tartalmazza, nem tartalmaz `node_modules`, `.env`, `google-services.json`, Android build-cache vagy EAS titkos adatokat.

## Telepítés a meglévő projektbe

1. Csomagold ki a ZIP tartalmát a meglévő `C:\Users\david\radio69-app` mappába, és engedélyezd a fájlok felülírását.
2. Ne töröld és ne nevezd át a meglévő `.env` és `google-services.json` fájlokat.
3. Nyiss PowerShellt a projekt gyökerében, majd futtasd:

```powershell
npm.cmd install
npx.cmd expo-doctor
npx.cmd expo prebuild --platform android
```

A `npm.cmd install` felveszi az `expo-widgets` SDK 58-as verzióját és frissíti a lockfájlt. Az Expo Doctor ellenőrzés célja továbbra is 20/20.

## Mi változik?

- A heti műsorrendet az app a `radio69_weekly_schedule` Supabase-táblából olvassa.
- Ha a hálózat vagy a tábla átmenetileg nem elérhető, a korábbi beépített műsorrend tartalékként megmarad.
- A főoldali műsorrend, a teljes műsorlista és a műsorkártyák a szerkesztőben mentett időpontokat jelenítik meg.
- Az app előtérbe kerülésekor újra lekéri a műsorrendet.
- A már engedélyezett helyi heti emlékeztetőket a szerkesztőben módosított kezdéshez és emlékeztető-előidőhöz igazítja. Az archivált vagy emlékeztető nélkülivé tett műsor korábbi értesítéseit eltávolítja.
- Androidon létrejön a „Rádió69 műsor” kezdőképernyős widget, amely az aktuális és a következő fix időpontú műsort mutatja.

## Android build

A widget csak natív buildben jelenik meg, Expo Go-ban vagy OTA-frissítéssel nem. A prebuild után új APK szükséges:

```powershell
npx.cmd eas-cli build --platform android --profile preview
```

Az EAS buildhez előbb legyen bejelentkezve az EAS CLI (`npx.cmd eas-cli login`). A `app.json`-ban a widgethez szükséges config plugin és az SDK 58 Android release obfuscation esetére vonatkozó Room/WorkManager keep-szabályok is szerepelnek.

Az APK telepítése után nyisd meg egyszer az appot, majd a telefon kezdőképernyőjén hosszan nyomj egy üres területre → Widgetek → „Rádió69 műsor”. Húzd ki a kezdőképernyőre.

## Widget-frissítés korlátja

Az Expo SDK 58 Android API-ja `updateSnapshot` pillanatképet biztosít; az iOS timeline funkciója Androidon nem érhető el. Ezért a widget az app megnyitásakor / előtérbe hozásakor frissül. Nem ígér percre pontos, háttérben önálló frissítést, amikor az app nem fut.

## Supabase és webes szerkesztő

A Supabase SQL migrációt már sikeresen lefuttattad, ezért normál esetben nem kell újra végrehajtani. A SQL fájl csak dokumentáció és új környezet esetére van a csomagban.

A webes szerkesztő a repository gyökerében már elérhető:

`https://radio69zsivanyok.hu/radio69-musorrend-szerkeszto.html`

Belépéshez a meglévő főszerkesztői hozzáférés kell. Közvetlenül csak a `chief_editor` szerepkör módosíthatja az adatokat.
