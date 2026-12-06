# Rádió69 1.0.5 – újévi betöltőképernyő

## Működés

- **December 31-én:** a betöltőképernyőn színes, animált tűzijáték jelenik meg.
- **Január 1-jén:** a tűzijáték mellett a „BOLDOG ÚJ ÉVET!” felirat is megjelenik.
- A dátumellenőrzés a telefon helyi naptárát használja, és nem tartalmaz rögzített évszámot, ezért minden évben automatikusan ismétlődik.
- December 31-én a karácsonyi logó helyett a normál Rádió69-logó jelenik meg.
- Más napokon a korábbi betöltőképernyő marad érvényben.

## Módosított fájlok

- `src/components/animated-icon.tsx` – tűzijáték-réteg és január 1-jei köszöntés.
- `src/lib/seasonal-splash.ts` – az évfüggetlen dátum- és szezonális logóellenőrzés.

Nem került be új npm-függőség.

## Verzióbeállítások

Az `app.json` verzióbeállításait nem módosítottam:
- `expo.version`: `1.0.5`
- `expo.runtimeVersion`: `1.0.5`
- Android `versionCode`: változatlan

## Ellenőrzés

- A módosított betöltőképernyő-komponens és dátumsegéd TypeScript-ellenőrzése sikeres.
- A dátumlogikát több év december 31-i és január 1-jei dátumával teszteltem.
- A teljes projekt TypeScript-ellenőrzése a csomagban már meglévő, ettől a módosítástól független hibákat is jelez az `index-hibas-backup.tsx` és `src/app/index.tsx` fájlokban; ezekhez nem nyúltam.

## Fejlesztés folytatása

A projekt gyökérmappájában futtasd:

```powershell
npm install
npx expo start
```

A ZIP nem tartalmazza a `node_modules`, `.git`, `.expo` és generált `dist` mappákat. Ezek helyben újragenerálhatók vagy telepíthetők.
