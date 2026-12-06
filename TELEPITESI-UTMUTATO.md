# Rádió69 – automatikus EAS → GitHub Releases feltöltés

A kiadási parancs a következő folyamatot végzi el:
1. Növeli az `expo.version` értékét az `app.json` fájlban.
2. A bare workflow-hoz illően ugyanarra a verzióra állítja a szöveges `expo.runtimeVersion` értéket.
3. Elindítja és megvárja az Android Production APK buildet az EAS felhőben.
4. Letölti az elkészült APK-t az EAS tárhelyéről.
5. Létrehozza a megfelelő GitHub Release-t, és feltölti `radio69-android.apk` néven.
6. A weboldal állandó `releases/latest/download/radio69-android.apk` címe ezután automatikusan a legújabb kiadásra mutat.

## 1. Szükséges GitHub-token létrehozása

1. Nyisd meg: https://github.com/settings/personal-access-tokens/new
2. Válaszd a **Fine-grained token** lehetőséget.
3. Resource owner: `Kingdavidglad`.
4. Repository access: **Only select repositories** → `radio69-zsivanyok-podcast`.
5. Repository permissions: **Contents → Read and write**. A Metadata olvasási jogosultságot a GitHub automatikusan hozzáadja.
6. Hozd létre a tokent, és másold ki. A tokent ne küldd el nekünk üzenetben.

## 2. Token elhelyezése a gépeden

1. A projekt gyökérmappájában másold le a `.env.local.example` fájlt `.env.local` néven.
2. Nyisd meg a `.env.local` fájlt.
3. A `GH_TOKEN=` után illeszd be a saját tokenedet.
4. Mentsd el.

A projekt meglévő `.gitignore` fájlja kizárja a `.env*.local` fájlokat, a `.easignore` pedig szintén kizárja őket az EAS feltöltésből. A token így nem kerül be a forráskódba vagy az EAS buildcsomagba.

## 3. A szkript telepítése

A ZIP-ből másold be a `scripts/radio69-release.js` fájlt a meglévő projekt `scripts` mappájába, felülírva a korábbi azonos nevű fájlt. A `package.json` fájlt nem kell lecserélni; a korábban beállított `release:patch`, `release:minor` és `release:major` parancsok változatlanok.

## 4. Ellenőrzés és használat

Először ellenőrző futtatást végezz:

```powershell
node .\scripts\radio69-release.js patch --dry-run
```

Ez nem módosít verziót, nem indít buildet, és nem tölt fel semmit.

Ha az ellenőrzés rendben van, a következő verzió kiadásához:

```powershell
npm run release:patch
```

A kiadás csak akkor számít befejezettnek, ha a terminál visszaírja, hogy az APK felkerült a GitHub Releases oldalra, és megjeleníti a stabil letöltési címet.

Ha az EAS build elkészült, de a GitHub-feltöltés valamiért megszakadt, ne növeld újra a verziót. A jelenlegi `app.json` verzió legutóbbi sikeres buildjének feltöltését így próbálhatod újra:

```powershell
node .\scripts\radio69-release.js publish
```

## Fontos

- A buildet továbbra is a gépeden futtatott egyetlen parancs indítja el, de maga az APK az EAS felhőben készül el, majd a szkript automatikusan átmásolja a GitHub Releases felhőtárhelyére.
- A weboldalnak nem kell minden kiadásnál módosulnia, ha már a `https://github.com/Kingdavidglad/radio69-zsivanyok-podcast/releases/latest/download/radio69-android.apk` címet használja.
- Ha a build sikerült, de a GitHub-feltöltés nem, ne futtasd újra a `release:patch` parancsot, mert újabb verziót növelne. Használd a fenti `publish` parancsot, amely új build nélkül a jelenlegi verzió legutóbbi sikeres APK-ját próbálja meg feltölteni.
- Ha a token kiszivárgott, vond vissza a GitHub beállításaiban, és készíts újat.
