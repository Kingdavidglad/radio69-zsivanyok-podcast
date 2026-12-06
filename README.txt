RÁDIÓ69 – NÉPSZERŰ MŰSOROK HELYREÁLLÍTÁSA

A csomag egyetlen teljes fájlt tartalmaz:
  radio69-app/src/app/index.tsx

MIT JAVÍT?
- Megőrzi a beépített műsorlistában szereplő ZeneDoboz, Magyar Rádiós TOP40 és Zsiványok Podcast kártyákat.
- Ha a Supabase heti műsorrendje tartalmaz hozzájuk időpontot, továbbra is azt jeleníti meg.
- Ha az online műsorrend üres vagy egy műsor nem szerepel benne, a kártyát nem rejti el, hanem a beépített műsoradatokkal mutatja.
- A Remix és Hits lejátszók, metaadatok, borítóképek, navigáció és az OTA-frissítéskezelő többi része változatlan marad.

TELEPÍTÉS
1. Készíts másolatot a jelenlegi src/app/index.tsx fájlról.
2. A ZIP-ben lévő radio69-app/src/app/index.tsx fájlt másold a projekted src/app/index.tsx helyére.
3. Más fájlt ne cserélj le.
4. A projekt főmappájában futtasd:
   npx.cmd eas-cli update --channel production --platform android --message "Népszerű műsorok visszaállítása"

A publikálás előtt ellenőrizd, hogy a projektben a production csatornát és a telefonon lévő 1.0.1 runtime-ot használod.
