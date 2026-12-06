RADIO69 1.0.5 - JAVITOTT OTA FRISSITO

A korabbi ellenorzo hibasan csak a FireworkBurst nevu komponenst kereste.
A projekt uj evi komponense NewYearFireworkBurst neven is szerepelhet.
Ez a verzio mindket nevet elfogadja, es nem keresi a fejlesztoi preview
valtozot, mert az nem resze a jelenlegi biztonsagos forrasvaltozatnak.

HASZNALAT:
1. Csomagold ki ezt a ZIP-et a radio69-app projekt gyoker mappajaba.
2. Ird felul a regi publish-radio69-ujevi-ota.ps1 fajlt.
3. Nyiss PowerShellt a projektbol, majd futtasd:

powershell -NoProfile -ExecutionPolicy Bypass -File .\publish-radio69-ujevi-ota.ps1

A szkript ellenorzi az app/runtime verziojat, a forrasfajlokat, az EAS
production Supabase valtozok neveit es az Android exportot. Csak az osszes
ellenorzes utan kerdez ra a publikacio engedelyezesere. Csak akkor ird be:
IGEN, ha elfogadod az OTA kikuldeset.

FONTOS: a sikeres export nem bizonyitja a telefonos futas hibamentesseget.
A publikacio utan a frissitest tesztelni kell egy telepitett Android appon.
