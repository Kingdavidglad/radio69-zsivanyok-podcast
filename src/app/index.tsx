import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import * as Application from 'expo-application';
import { Children, createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import Radio69ScheduleWidget from '../../widgets/Radio69ScheduleWidget';
import {
  DEFAULT_WEEKLY_SCHEDULE,
  fetchWeeklySchedule,
  getScheduleWidgetProps,
  type WeeklyScheduleItem,
} from '../lib/weekly-schedule';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  Dimensions,
  Image as NativeImage,
  Linking,
  NativeModules,
  Platform,
  Pressable as NativePressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch as NativeSwitch,
  Text as NativeText,
  TextInput as NativeTextInput,
  View,
  type GestureResponderEvent,
  type TextProps as NativeTextProps,
  type TextInputProps as NativeTextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getPublishedArticles, type RadioArticle } from '../lib/articles';
import {
  registerAndSavePushNotificationsAsync,
  syncSavedPushTokenWithPreferences,
} from '../lib/notifications';
import { supabase } from '../lib/supabase';

type NativePressableProps = ComponentProps<typeof NativePressable>;
type NativeSwitchProps = ComponentProps<typeof NativeSwitch>;
type NativeImageProps = ComponentProps<typeof NativeImage>;


// A ténylegesen telepített natív Android-alkalmazás verziója. Az OTA app.json verzióját nem használjuk itt.
const APP_VERSION = Application.nativeApplicationVersion ?? '—';

const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/Kingdavidglad/radio69-zsivanyok-podcast/releases/latest';
const APK_RELEASE_ASSET_NAME = 'radio69-android.apk';
const APK_UPDATE_LAST_CHECK_KEY = 'radio69_apk_update_last_check_v1';
const APK_UPDATE_LAST_PROMPT_KEY = 'radio69_apk_update_last_prompt_v1';
const APK_UPDATE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
const APK_UPDATE_PROMPT_INTERVAL_MS = 24 * 60 * 60 * 1000;

type GithubLatestRelease = {
  tag_name?: string;
  name?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
    state?: string;
  }>;
};

function getComparableVersionParts(version: string): number[] | null {
  const match = version.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareAppVersions(currentVersion: string, latestVersion: string): number | null {
  const current = getComparableVersionParts(currentVersion);
  const latest = getComparableVersionParts(latestVersion);
  if (!current || !latest) return null;

  for (let index = 0; index < 3; index += 1) {
    if (latest[index] > current[index]) return 1;
    if (latest[index] < current[index]) return -1;
  }
  return 0;
}


type AppLanguage = 'hu' | 'en';
const LANGUAGE_STORAGE_KEY = 'radio69_app_language_v1';
const LanguageContext = createContext<AppLanguage>('hu');

const APP_TRANSLATIONS_EN: Record<string, string> = {
  "Hétfő": "Monday",
  "Kedd": "Tuesday",
  "Szerda": "Wednesday",
  "Csütörtök": "Thursday",
  "Péntek": "Friday",
  "Szombat": "Saturday",
  "Vasárnap": "Sunday",
  "HÉ": "MON",
  "KE": "TUE",
  "SZE": "WED",
  "CS": "THU",
  "PÉ": "FRI",
  "SZO": "SAT",
  "VA": "SUN",
  "Rádió69 Remix": "Rádió69 Remix",
  "Rádió69 Hits": "Rádió69 Hits",
  "Elektronikus és remix hangulat": "Electronic and remix vibes",
  "A legjobb slágerek": "The best hits",
  "Válassz egy élő adást a kezdőlapon.": "Choose a live stream on the home screen.",
  "A Remix zeneszámadatai még nem töltődtek be.": "Remix track information has not loaded yet.",
  "A Hits zeneszámadatai még nem töltődtek be.": "Hits track information has not loaded yet.",
  "ONLINE RÁDIÓ": "ONLINE RADIO",
  "Autós mód": "Car mode",
  "Nagy, könnyen kezelhető vezérlők vezetéshez.": "Large, easy-to-use controls for driving.",
  "VEZETÉSI MÓD": "DRIVING MODE",
  "Kilépés": "Exit",
  "MOST SZÓL": "NOW PLAYING",
  "Következő műsor": "Next show",
  "Jelenleg nincs további meghirdetett műsor.": "No upcoming show is currently scheduled.",
  "Csatornaváltás": "Change station",
  "Hangerő csökkentése": "Decrease volume",
  "Hangerő növelése": "Increase volume",
  "Online hallgatók": "Listeners online",
  "Állítsd be indulás előtt; vezetés közben ne kezeld a telefont.": "Set it up before driving; do not operate your phone while driving.",
  "CSATORNAVÁLTÁS": "CHANGE STATION",
  "KÖVETKEZŐ MŰSOR": "NEXT SHOW",
  "HANGERŐSZABÁLYZÓ": "VOLUME CONTROL",
  "CSATORNA HANGEREJE": "CHANNEL VOLUME",
  "Hangerő": "Volume",
  "Rádió69 élő adás": "Rádió69 live stream",
  "Élő online rádió": "Live online radio",
  "ÉLŐ ADÁS · MOST SZÓL": "LIVE · NOW PLAYING",
  "ÉLŐ ADÁS · LEJÁTSZÁS": "LIVE · PLAYING",
  "ÚJRACSATLAKOZÁS…": "RECONNECTING…",
  "LEJÁTSZÁSI HIBA": "PLAYBACK ERROR",
  "KAPCSOLÓDÁS…": "CONNECTING…",
  "SZÜNETELTETVE": "PAUSED",
  "VÁLASZD KI A CSATORNÁT": "SELECT A CHANNEL",
  "A lejátszás szünetel.": "Playback is paused.",
  "Az alvásidőzítő lejárt. A rádió leállt.": "The sleep timer has ended. The radio has stopped.",
  "Az alvásidőzítő kikapcsolva.": "Sleep timer turned off.",
  "A rádió automatikusan leáll": "The radio will stop automatically",
  "Kikapcsolás": "Turn off",
  "perc": "minutes",
  "A rádió megpróbál automatikusan újracsatlakozni.": "The radio will try to reconnect automatically.",
  "Ha az adás nem indul el, ellenőrizd az internetkapcsolatot, majd indítsd újra ezt a csatornát.": "If the stream does not start, check your internet connection and restart this channel.",
  "Rádió69 élő adás hallgatása": "Listen to Rádió69 live",
  "A TE HANGOD · A TE RÁDIÓD": "YOUR VOICE · YOUR RADIO",
  "A TE RÁDIÓD": "YOUR RADIO",
  "Kezdőlap": "Home",
  "Keresés": "Search",
  "Bezárás": "Close",
  "Történetek,": "Stories,",
  "amik összehoznak.": "that bring us together.",
  "Műsorinfók, zenei ajánlók és a Zsiványok Podcast kulisszái – minden egy helyen.": "Show updates, music recommendations and behind-the-scenes stories from Zsiványok Podcast — all in one place.",
  "Két világ, egy közösség.": "Two worlds, one community.",
  "Élő adás": "Live radio",
  "Összes": "View all",
  "Heti műsorrend": "Weekly schedule",
  "Teljes műsorrend": "Full schedule",
  "Népszerű műsorok": "Popular shows",
  "Friss cikkek": "Latest articles",
  "Cikkek betöltése…": "Loading articles…",
  "A friss cikkeket most nem sikerült betölteni.": "Could not load the latest articles right now.",
  "Jelenleg nincs megjeleníthető friss cikk.": "There are no latest articles to display right now.",
  "Őszinte sztorik. Zsivány hangulat.": "Honest stories. A rebellious spirit.",
  "Műsorok": "Shows",
  "Fedezd fel a Rádió69 műsorait és podcastjait.": "Discover Rádió69 shows and podcasts.",
  "Műsor keresése…": "Search shows…",
  "Műsor keresése": "Search shows",
  "Kategóriák": "Categories",
  "Mind": "All",
  "Zenei műsorok": "Music shows",
  "Slágerlista": "Music chart",
  "Podcastok": "Podcasts",
  "Nincs találat": "No results",
  "Próbálj másik műsornevet vagy keresőkifejezést.": "Try another show name or search term.",
  "Keresés törlése": "Clear search",
  "Műsorok felfedezése": "Explore shows",
  "Hamarosan élő adás": "LIVE SOON",
  "ZENE · ELŐADÓK": "MUSIC · ARTISTS",
  "Dalok, előadók és történetek – egy műsorban.": "Songs, artists and stories — all in one show.",
  "Hétfőnként a Rádió69-en": "Mondays on Rádió69",
  "SLÁGERLISTA": "MUSIC CHART",
  "A legjobb magyar slágerek és a heti ranglista.": "The best Hungarian hits and the weekly chart.",
  "Podcast · új epizódok": "Podcast · new episodes",
  "Podcast archívum": "Podcast archive",
  "Visszahallgatható adások": "Watch previous episodes",
  "A hivatalos csatorna videói és lejátszási listái. Az új epizódok a YouTube-ra feltöltés után itt is elérhetők.": "Videos and playlists from the official channel. New episodes are available here after they are uploaded to YouTube.",
  "Csatorna": "Channel",
  "Zsiványok Podcast – hivatalos YouTube-csatorna": "Zsiványok Podcast – official YouTube channel",
  "A teljes adásokat és a legújabb videókat a Zsiványok Podcast hivatalos YouTube-csatornáján találod. A feltöltések automatikusan frissülnek.": "Find full episodes and the latest videos on the official Zsiványok Podcast YouTube channel. New uploads appear automatically.",
  "Adások megnyitása YouTube-on": "Watch episodes on YouTube",
  "Lejátszási listák": "Playlists",
  "Csatorna megnyitása": "Open channel",
  "A YouTube most nem nyitható meg. Ellenőrizd az internetkapcsolatot, majd próbáld újra.": "YouTube could not be opened. Check your internet connection and try again.",
  "PODCAST · RÁDIÓ69": "PODCAST · RÁDIÓ69",
  "ZENE · TÖRTÉNETEK · ELŐADÓK": "MUSIC · STORIES · ARTISTS",
  "MAGYAR SLÁGEREK": "HUNGARIAN HITS",
  "A HETI RANGLISTA": "THE WEEKLY CHART",
  "HANGOLÓDJ RÁ": "TUNE IN",
  "Kedvencekhez adás": "Add to favourites",
  "Kedvencek": "Favourites",
  "mentett": "saved",
  "Itt találod az elmentett műsoraidat.": "Your saved shows are here.",
  "Kedvencek betöltése…": "Loading favourites…",
  "Még nincs kedvenced": "You have no favourites yet.",
  "A műsorok melletti szívvel elmentheted a kedvenceidet, hogy később könnyen megtaláld őket.": "Tap the heart next to a show to save it and find it here later.",
  "RÁDIÓ69 · ZENEELŐZMÉNYEK": "RÁDIÓ69 · LISTENING HISTORY",
  "‹ Vissza a menühöz": "‹ Back to menu",
  "Korábban játszott zenék": "Recently played",
  "Itt találod a Remix és a Hits rádió legutóbb felismert zeneszámait. Csatornánként az utolsó 20 számot őrizzük meg ezen a készüléken.": "Here you can find the latest tracks detected on Rádió69 Remix and Hits. The last 20 tracks from each channel are saved on this device.",
  "Legutóbbi zeneszámok": "Recently played tracks",
  "Előzmények betöltése…": "Loading history…",
  "Még nincsenek zeneszámok": "No tracks yet",
  "Hallgasd a": "Listen to",
  "adását, és a felismert dalok automatikusan megjelennek itt.": "stream, and detected songs will appear here automatically.",
  "Az előzmények helyben, ezen a telefonon tárolódnak. Nem osztjuk meg őket másokkal.": "Your history is stored locally on this phone and is not shared with anyone.",
  "Előzmények törlése": "Clear history",
  "Mégse": "Cancel",
  "Törlés": "Delete",
  "Hírek és cikkek": "News and articles",
  "Olvasd el a Rádió69 legfrissebb történeteit és híreit.": "Read the latest stories and news from Rádió69.",
  "Cikk keresése…": "Search articles…",
  "Cikk keresése": "Search articles",
  "A cikkeket most nem sikerült betölteni.": "Could not load articles right now.",
  "Próbálj másik keresőkifejezést vagy válassz másik kategóriát.": "Try a different search term or choose another category.",
  "‹ Vissza a cikkekhez": "‹ Back to articles",
  "olvasás": "read",
  "A cikk teljes szövege jelenleg nem érhető el.": "The full article text is currently unavailable.",
  "KAPCSOLÓDÓ FORRÁSOK": "RELATED SOURCES",
  "← Vissza a friss cikkekhez": "← Back to latest articles",
  "Értesítések": "Notifications",
  "Válaszd ki, milyen Rádió69-es hírekről szeretnél értesítést kapni.": "Choose which Rádió69 updates you would like to receive.",
  "Te döntöd el, mi érdekel": "You choose what interests you",
  "A témaköröket bármikor szabadon be- és kikapcsolhatod.": "You can turn these topics on or off at any time.",
  "Értesítési témák": "Notification topics",
  "Új cikkek": "New articles",
  "Értesítés, amikor új cikk jelenik meg a Rádió69 weboldalán.": "Get notified when a new article is published on the Rádió69 website.",
  "Műsorok és adások": "Shows and broadcasts",
  "Hírek a ZeneDobozról, a Magyar TOP40-ről és más műsorokról.": "News about ZeneDoboz, Magyar TOP40 and other shows.",
  "Fontos rádiós hírek": "Important radio news",
  "Kiemelt bejelentések és fontos Rádió69-es információk.": "Featured announcements and important Rádió69 updates.",
  "Összes értesítés kikapcsolása": "Turn off all notifications",
  "Minden értesítés bekapcsolása": "Turn on all notifications",
  "Telefonos értesítések aktiválása": "Enable phone notifications",
  "Regisztráció folyamatban…": "Registration in progress…",
  "Sikeres regisztráció! Ez a telefon megkapja a kiválasztott Rádió69-es értesítéseket.": "Registration successful! This phone will receive your selected Rádió69 notifications.",
  "A böngészős előnézetben nem lehet telefonos push tokent regisztrálni. Ehhez Android- vagy iPhone-fejlesztői verzió szükséges.": "A phone push token cannot be registered in the browser preview. An installed Android or iPhone app is required.",
  "A push értesítések regisztrálásához valódi Android- vagy iPhone-készülékre van szükség.": "A real Android or iPhone device is required to register for push notifications.",
  "Az értesítési engedélyt nem kaptuk meg. A telefon beállításaiban később is engedélyezheted.": "Notification permission was not granted. You can enable it later in your phone settings.",
  "A beállítások automatikusan mentődnek.": "Settings are saved automatically.",
  "Beállítások betöltése…": "Loading settings…",
  "Fontos tudnivaló": "Important information",
  "A témaválasztásaid automatikusan mentődnek. A telefonos push regisztrációhoz telepített Android- vagy iPhone-fejlesztői verzió szükséges; a böngészős előnézetben ez a funkció nem aktiválható.": "Your topic choices are saved automatically. Push registration requires an installed Android or iPhone app; this feature is not available in the browser preview.",
  "RÁDIÓ69 · HETI PROGRAM": "RÁDIÓ69 · WEEKLY SCHEDULE",
  "Műsoraink": "Our shows",
  "Fedezd fel a Rádió69 heti műsorait, és állíts be emlékeztetőt a kedvenceidhez.": "Explore Rádió69’s weekly schedule and set reminders for your favourite shows.",
  "Ne maradj le a kedvenceidről!": "Never miss your favourite shows!",
  "A pontos időponttal rendelkező műsorokhoz heti értesítést kapcsolhatsz be, a szerkesztőség által beállított előidővel.": "You can enable a weekly reminder for shows with an exact start time. The reminder lead time is set by the editorial team.",
  "HÉTFŐTŐL VASÁRNAPIG": "MONDAY TO SUNDAY",
  "A teljes heti műsorrend.": "The full weekly schedule.",
  "Minden nap külön blokkban, az adások kezdési időpont szerint rendezve.": "Each day has its own section, with shows ordered by start time.",
  "EMLÉKEZTETŐ ELÉRHETŐ": "REMINDER AVAILABLE",
  "Műsoremlékeztető": "Show reminder",
  "Hetente,": "Every week,",
  "perccel a kezdés előtt": "minutes before the start",
  "Telefonon állítható": "Available on phone",
  "Erre a napra jelenleg nincs meghirdetett adás.": "No shows are currently scheduled for this day.",
  "EGÉSZ NAP, MINDEN NAP": "ALL DAY, EVERY DAY",
  "Folyamatos zenei kínálat.": "Non-stop music selection.",
  "Ezek a zenei csatornák fix műsorkezdési időpont nélkül szólnak, ezért nem tartozik hozzájuk időzített műsorkezdési értesítés.": "These music channels play continuously without a fixed programme start time, so scheduled start reminders are not available for them.",
  "Csak zene! Csak a legjobbak! Éjjel-nappal.": "Just music! Only the best! Day and night.",
  "Folyamatosan frissülő zenei kínálat, egész nap.": "A constantly refreshed music selection, all day long.",
  "A műsorrend változhat. Az emlékeztetők a telefon helyi értesítései. A böngészős előnézetben csak a műsorrend látható; az emlékeztetők telepített Android- vagy iPhone-alkalmazásban kapcsolhatók be. A pontos nap és kezdési idő nélkül meghirdetett műsorokhoz nem állítható heti emlékeztető.": "The schedule may change. Reminders are local phone notifications. The browser preview only displays the schedule; reminders can be enabled in the installed Android or iPhone app. A weekly reminder cannot be set for shows without an exact day and start time.",
  "Kérj egy dalt!": "Request a song!",
  "Írd meg, melyik előadótól és melyik számot hallanád szívesen a Rádió69-en. A kérésed eljut a szerkesztőséghez.": "Tell us which artist and song you would like to hear on Rádió69. Your request will reach our editorial team.",
  "ELŐADÓ *": "ARTIST *",
  "Előadó neve": "Artist name",
  "DAL CÍME *": "SONG TITLE *",
  "A dal címe": "Song title",
  "NEVED (NEM KÖTELEZŐ)": "YOUR NAME (OPTIONAL)",
  "Hogyan szólíthatunk?": "What should we call you?",
  "E-MAIL-CÍMED (NEM KÖTELEZŐ)": "EMAIL ADDRESS (OPTIONAL)",
  "ÜZENET / AJÁNLÁS (NEM KÖTELEZŐ)": "MESSAGE / DEDICATION (OPTIONAL)",
  "Kinek vagy milyen alkalomból kéred?": "Who is it for, or what is the occasion?",
  "DALKÉRÉS BEKÜLDÉSE ↗": "SUBMIT SONG REQUEST ↗",
  "Üzenj a műsorvezetőknek!": "Message the hosts!",
  "Kérdést, témajavaslatot, podcastvendég-ajánlást vagy egyéb üzenetet is küldhetsz.": "Send a question, topic suggestion, podcast guest recommendation or any other message.",
  "ÜZENET TÍPUSA": "MESSAGE TYPE",
  "Kérdés": "Question",
  "Témaötlet": "Topic suggestion",
  "Vendégajánlás": "Guest recommendation",
  "Egyéb üzenet": "Other message",
  "Neved": "Your name",
  "TÁRGY (NEM KÖTELEZŐ)": "SUBJECT (OPTIONAL)",
  "Miről szól az üzenet?": "What is your message about?",
  "ÜZENET *": "MESSAGE *",
  "Írd ide az üzenetedet…": "Write your message here…",
  "/1500 karakter · minimum 10": "/1500 characters · minimum 10",
  "ÜZENET BEKÜLDÉSE ↗": "SUBMIT MESSAGE ↗",
  "Szavazások betöltése…": "Loading polls…",
  "Hamarosan új szavazás!": "A new poll is coming soon!",
  "Most nincs aktív közönségszavazás. Nézz vissza később!": "There is no active community poll right now. Please check back later!",
  "RÁDIÓ69 · KÖZÖNSÉGSZAVAZÁS": "RÁDIÓ69 · COMMUNITY POLL",
  "szavazat": "votes",
  "A te szavazatod": "Your vote",
  "Köszönjük a szavazatodat! Az eredmények az aktuális állapotot mutatják.": "Thank you for your vote! The results show the current totals.",
  "SZAVAZAT LEADÁSA": "SUBMIT VOTE",
  "Összes szavazat:": "Total votes:",
  "Szavazások frissítése ↻": "Refresh polls ↻",
  "RÁDIÓ69 · KÖZÖSSÉG": "RÁDIÓ69 · COMMUNITY",
  "Hallgatói közösség": "Listener community",
  "Kérj dalt, üzenj a műsorvezetőknek, vagy mondd el a véleményed szavazással!": "Request a song, message the hosts or share your opinion in a poll!",
  "Dalkérés": "Song request",
  "Üzenet": "Message",
  "Szavazás": "Poll",
  "Közösségi irányelvek": "Community guidelines",
  "A beküldött dalokat és üzeneteket a Rádió69 szerkesztősége ellenőrzi. A beküldés nem garantálja, hogy a kért dal adásba kerül. Személyes adatot csak a szükséges mezőkben adj meg.": "Songs and messages are reviewed by the Rádió69 editorial team. Submitting a request does not guarantee that the song will be played. Only provide personal information in the required fields.",
  "Elolvastam és elfogadom az adatvédelmi tájékoztatót.": "I have read and accept the privacy notice.",
  "Adatvédelmi tájékoztató megnyitása ↗": "Open privacy notice ↗",
  "Menü": "Menu",
  "Minden, ami a Rádió69-hez kapcsolódik.": "Everything related to Rádió69.",
  "A múlt és a jelen.": "The past and the present.",
  "Egy helyen.": "In one place.",
  "Zene, történetek, műsorok és közösség – fedezd fel a Rádió69 világát!": "Music, stories, shows and community — discover the world of Rádió69!",
  "Tudj meg többet": "Find out more",
  "Rólunk és kapcsolat": "About and contact",
  "Rólunk": "About us",
  "Ismerd meg a Rádió69 és a Zsiványok világát.": "Discover the world of Rádió69 and Zsiványok.",
  "Kapcsolat": "Contact",
  "Üzenj nekünk a hivatalos kapcsolati oldalon.": "Send us a message through our official contact page.",
  "Médiaajánlat": "Media kit",
  "Hirdetési lehetőségek és együttműködés.": "Advertising opportunities and partnerships.",
  "Weboldal megnyitása": "Open website",
  "Kövess minket": "Follow us",
  "Találkozzunk a közösségi oldalakon is!": "Follow us on social media too!",
  "Facebook": "Facebook",
  "Hírek és bejegyzések": "News and posts",
  "Instagram": "Instagram",
  "Képek és pillanatok": "Photos and moments",
  "YouTube": "YouTube",
  "Videók és rádiós tartalmak": "Videos and radio content",
  "TikTok": "TikTok",
  "Rövid videók és kulisszatitkok": "Short videos and behind-the-scenes moments",
  "X": "X",
  "A Rádió69 hivatalos profilja": "The official Rádió69 profile",
  "Alkalmazás": "App",
  "Az utolsó 20 szám külön a Remix és a Hits rádióból.": "The last 20 tracks from Rádió69 Remix and Hits.",
  "Dalkérés, üzenetküldés és közönségszavazás.": "Song requests, messages and community polls.",
  "Műsorrend": "Schedule",
  "Heti adások és műsoremlékeztetők.": "Weekly shows and reminders.",
  "Olvasd el a legfrissebb tartalmakat.": "Read the latest content.",
  "Állítsd be, milyen hírekről szeretnél értesítést kapni.": "Choose which updates you would like to receive.",
  "Alkalmazás megosztása": "Share the app",
  "Ajánld a Rádió69-et ismerőseidnek.": "Recommend Rádió69 to your friends.",
  "Alkalmazás adatai": "App information",
  "Verzió és információk": "Version and information",
  "Köszönjük, hogy velünk tartasz! 💜": "Thank you for being with us! 💜",
  "Nyelv": "Language",
  "Alkalmazás nyelve": "App language",
  "Válaszd ki a kívánt nyelvet.": "Choose your preferred language.",
  "🇭🇺 Magyar": "🇭🇺 Hungarian",
  "🇬🇧 English": "🇬🇧 English",
  "Vissza": "Back",
  "Lejátszó megnyitása": "Open player",
  "Adás megosztása": "Share stream",
  "RÁDIÓ69 OFFICIAL": "RÁDIÓ69 OFFICIAL",
  "DIGITAL RADIO · 24/7": "DIGITAL RADIO · 24/7",
  "MOST SZÓL": "NOW PLAYING",
  "24/7 · ONLINE": "24/7 · ONLINE",
  "ALVÁSIDŐZÍTŐ": "SLEEP TIMER",
  "A műsorról": "About the show",
  "A műsorhoz kapcsolódó friss hírek, adások és további tartalmak a Rádió69 alkalmazásban kapnak helyet.": "Latest news, broadcasts and more about this show are available in the Rádió69 app.",
  "Weboldal": "Website",
  "Megosztás": "Share",
  "A megosztás most nem érhető el.": "Sharing is not available right now.",
  "Nem sikerült megnyitni": "Could not open",
  "A forrás hivatkozása most nem nyitható meg.": "The source link cannot be opened right now.",
  "Nem indult el a rádió": "The radio did not start",
  "Ellenőrizd az internetkapcsolatot, majd próbáld újra.": "Check your internet connection and try again.",
  "LEJÁTSZÁS": "PLAY",
  "Szüneteltetés": "Pause",
  "Lejátszás": "Play",
  "Rádió szüneteltetése": "Pause radio",
  "Rádió indítása": "Start radio",
  "Eltávolítás a kedvencekből": "Remove from favourites",
  "Hozzáadás a kedvencekhez": "Add to favourites",
  "PODCAST": "PODCAST",
  "RÁDIÓ69 ALKALMAZÁS": "RÁDIÓ69 APP",
  "A beállítások még töltődnek. Próbáld újra egy pillanat múlva.": "Settings are still loading. Please try again in a moment.",
  "Először kapcsolj be legalább egy értesítési témát.": "Enable at least one notification topic first.",
  "Értesítési regisztráció folyamatban…": "Registering for notifications…",
  "A műsoremlékeztetőket telepített Android- vagy iPhone-alkalmazásban lehet aktiválni.": "Show reminders can be enabled in the installed Android or iPhone app.",
  "Ehhez a műsorhoz nincs pontos heti kezdési időpont.": "There is no exact weekly start time for this show.",
  "Az értesítési engedélyt nem kaptuk meg. A telefon beállításaiban engedélyezheted.": "Notification permission was not granted. You can enable it in your phone settings.",
  "A műsoremlékeztető beállítása nem sikerült:": "Could not set the show reminder:",
  "A műsoremlékeztetők szinkronizálása nem sikerült:": "Could not sync show reminders:",
  "Ismeretlen értesítési hiba.": "Unknown notification error.",
  "Bekapcsolva: minden héten": "Enabled: every week",
  "perc múlva kezdődik a Rádió69-en. Kezdés:": "starts in minutes on Rádió69. Starts at:",
  "HALLGATÁS": "LISTEN",
  "HAMAROSAN ÉLŐ ADÁS": "LIVE SOON",
  "RÁDIÓ69 · BEÁLLÍTÁSOK": "RÁDIÓ69 · SETTINGS",
  "Jelenleg nincs meghirdetett műsor": "No show is currently scheduled",
  "Ehhez a műsorhoz jelenleg nincs heti emlékeztető.": "No weekly reminder is currently available for this show.",
  "Mentve": "Saved",
  "Mentés": "Save",
  "‹  Vissza": "‹  Back",
  "Olvasd el a teljes cikket a Rádió69 alkalmazásában.": "Read the full article in the Rádió69 app.",
  "Forrás": "Source",
  "Több": "More",
  "Rádió69 és Zsiványok Podcast": "Rádió69 and Zsiványok Podcast",
  "Tovább": "Continue",
  "live": "Live",
  "remix": "Remix",
  "hits": "Hits",
  "Alvásidőzítő": "Sleep timer",
  "ALVÁSIDŐZÍTŐ": "SLEEP TIMER",
  "Fokozatos halkítás": "Gradual fade-out",
  "Az utolsó 30 másodpercben halkít, majd leállítja a rádiót.": "Fades out during the final 30 seconds, then stops the radio.",
  "ÉLŐ HALLGATOTTSÁG": "LIVE LISTENERS",
  "Hallgatók most": "Listeners now",
  "Összesen": "Total",
  "Frissítve": "Updated",
  "A hallgatószám most nem érhető el.": "Listener counts are currently unavailable.",
  "Értesítési előzmények": "Notification history",
  "Olvasatlan": "Unread",
  "Mindet olvasottnak jelöl": "Mark all as read",
  "Még nincs megjeleníthető értesítés.": "There are no notifications to show yet.",
  "Az előzmények az alkalmazásban előtérben érkező vagy megnyitott értesítéseket tartalmazzák.": "History includes notifications received while the app is open or notifications opened from the phone tray.",
  "Értesítési előzmények törlése": "Clear notification history",
  "Biztosan törlöd az összes mentett értesítést?": "Are you sure you want to delete all saved notifications?",
  "Hamarosan kezdődik": "Coming up",
  "A központi műsorrend most nem érhető el. A mentett alapműsorrendet mutatjuk.": "The central schedule is unavailable right now. Showing the saved default schedule.",
  "Az üzenet biztonságos beküldése folyamatban…": "Securely submitting your message…",
  "A szavazat rögzítése folyamatban…": "Recording your vote…",
  "Köszönjük! A szavazatodat rögzítettük.": "Thank you! Your vote has been recorded.",
  "Köszönjük! Az üzeneted megérkezett a Rádió69 szerkesztőségéhez.": "Thank you! Your message has reached the Rádió69 editorial team.",
  "Köszönjük! A dalkérésed megérkezett a Rádió69 szerkesztőségéhez.": "Thank you! Your song request has reached the Rádió69 editorial team.",
  "A mentett kedvencek betöltése nem sikerült:": "Could not load saved favourites:",
  "A kedvencek mentése nem sikerült:": "Could not save favourites:",
  "A műsorrend változhat.": "The schedule may change.",
  "Műsorok keresése": "Search shows",
  "Keresés bezárása": "Close search",
  "Cikkkeresés bezárása": "Close article search",
  "Cikkek keresése": "Search articles",
  "Rádió69 hivatalos logó": "Official Rádió69 logo",
  "A jelenlegi zeneszám borítóképe": "Current track cover art",
  "‹ Vissza": "‹ Back",
  "Rádiós ébresztő": "Radio alarm clock",
  "RÁDIÓ69 · ÉBRESZTŐÓRA": "RÁDIÓ69 · RADIO ALARM",
  "‹  Vissza a menühöz": "‹  Back to menu",
  "Állítsd be, mely napokon és melyik rádió szólaljon meg ébredéskor.": "Choose the days and radio station that should wake you up.",
  "Ébresztési hiba": "Alarm error",
  "Az Android értesítési engedélye nélkül a leállító értesítés nem biztos, hogy megjelenik.": "Without Android notification permission, the stop notification may not appear.",
  "Ébresztési idő": "Wake-up time",
  "Ismétlés napjai": "Repeat days",
  "Ébresztő csatornája": "Wake-up station",
  "Fokozatos hangerőemelés": "Gradual volume increase",
  "Az ébresztés időpontjában a rádió automatikusan elindul, akkor is, ha az alkalmazás nincs megnyitva.": "At the selected time, the radio starts automatically, even when the app is closed.",
  "Ébredj a Rádió69 Remix vagy Hits adására.": "Wake up to Rádió69 Remix or Hits.",
  "Rádiós ébresztőóra": "Radio alarm clock",
  "Ébresztés beállítása": "Set alarm",
  "Ébresztés kikapcsolása": "Turn off alarm",
  "Pontos ébresztési engedély megadása": "Allow exact alarms",
  "Válassz legalább egy napot.": "Choose at least one day.",
  "Az ébresztés elmentve.": "Alarm saved.",
  "Az ébresztés kikapcsolva.": "Alarm turned off.",
  "A most szóló ébresztő leállítva.": "The ringing alarm has been stopped.",
  "Nincs beállított ébresztés.": "No alarm is set.",
  "Aktív ébresztés": "Active alarm",
  "Az Android pontos ébresztési engedélyét külön engedélyezni kell. Az ébresztés hetente ismétlődik a kiválasztott napokon. A készülék kikapcsolt állapotában a rádió nem tud elindulni.": "Android exact-alarm access must be granted. The alarm repeats weekly on selected days. The radio cannot start when the device is powered off.",
  "A rádiós ébresztő használatához telepítsd a legfrissebb Rádió69 alkalmazást.": "Install the latest Rádió69 app version to use the radio alarm.",
  "Az ébresztőóra csak Androidon használható.": "The alarm clock is available on Android only.",
  "Hétköznapok": "Weekdays",
  "Hétvége": "Weekend",
  "Minden nap": "Every day",
  "Pontos ébresztési engedély szükséges.": "Exact alarm permission is required.",
  "Engedélyezd a pontos ébresztéseket az Android beállításaiban, majd térj vissza és mentsd el az ébresztést.": "Allow exact alarms in Android settings, then return and save the alarm."
};

function translateUIString(value: string, language: AppLanguage): string {
  if (language !== 'en') return value;
  const leading = value.match(/^\s*/)?.[0] ?? '';
  const trailing = value.match(/\s*$/)?.[0] ?? '';
  const core = value.slice(leading.length, value.length - trailing.length);
  const exact = APP_TRANSLATIONS_EN[core];
  if (exact !== undefined) return `${leading}${exact}${trailing}`;

  const showHeadingCount = core.match(/^Műsorok · (\d+)$/);
  if (showHeadingCount) return `${leading}Shows · ${showHeadingCount[1]}${trailing}`;
  const scheduledCount = core.match(/^(\d+) meghirdetett műsor$/);
  if (scheduledCount) return `${leading}${scheduledCount[1]} scheduled show${scheduledCount[1] === '1' ? '' : 's'}${trailing}`;
  const savedCount = core.match(/^(\d+) mentett$/);
  if (savedCount) return `${leading}${savedCount[1]} saved${trailing}`;
  const readTime = core.match(/^(\d+) perc olvasás$/);
  if (readTime) return `${leading}${readTime[1]} min read${trailing}`;
  const dayAndTime = core.match(/^(Hétfő|Kedd|Szerda|Csütörtök|Péntek|Szombat|Vasárnap)( · .+)$/);
  if (dayAndTime) return `${leading}${APP_TRANSLATIONS_EN[dayAndTime[1]]}${dayAndTime[2]}${trailing}`;
  const enabledReminder = core.match(/^Bekapcsolva: minden héten (.+), (\d+) perccel a kezdés előtt\.$/);
  if (enabledReminder) return `${leading}Enabled: every ${translateUIString(enabledReminder[1], 'en')}, ${enabledReminder[2]} minutes before the start.${trailing}`;
  const disabledReminder = core.match(/^A\(z\) (.+) emlékeztetője kikapcsolva\.$/);
  if (disabledReminder) return `${leading}The reminder for ${disabledReminder[1]} has been turned off.${trailing}`;
  const showCount = core.match(/^(\d+) mentett$/);
  if (showCount) return `${leading}${showCount[1]} saved${trailing}`;
  const reminderStarts = core.match(/^(\d+) perc múlva kezdődik a Rádió69-en\. Kezdés: (.+)\.$/);
  if (reminderStarts) return `${leading}Starts in ${reminderStarts[1]} minutes on Rádió69. Start time: ${reminderStarts[2]}.${trailing}`;
  const reminderError = core.match(/^Nem sikerült beállítani az emlékeztetőt: (.+)$/);
  if (reminderError) return `${leading}Could not set the reminder: ${reminderError[1]}${trailing}`;
  const communityError = core.match(/^Nem sikerült elküldeni a dalkérést\. (.+)$/);
  if (communityError) return `${leading}Could not send the song request. ${communityError[1]}${trailing}`;
  const messageError = core.match(/^Nem sikerült elküldeni az üzenetet\. (.+)$/);
  if (messageError) return `${leading}Could not send the message. ${messageError[1]}${trailing}`;
  const dataUpdated = core.match(/^(Remix|Hits)-adatok frissítve · (.+)$/);
  if (dataUpdated) return `${leading}${dataUpdated[1]} data updated · ${dataUpdated[2]}${trailing}`;
  return value;
}

function Text({ children, ...props }: NativeTextProps) {
  const language = useContext(LanguageContext);
  const translatedChildren = Children.map(children, (child) =>
    typeof child === 'string' ? translateUIString(child, language) : child
  );
  return <NativeText {...props}>{translatedChildren}</NativeText>;
}

function TextInput(props: NativeTextInputProps) {
  const language = useContext(LanguageContext);
  return (
    <NativeTextInput
      {...props}
      placeholder={typeof props.placeholder === 'string' ? translateUIString(props.placeholder, language) : props.placeholder}
      accessibilityLabel={typeof props.accessibilityLabel === 'string' ? translateUIString(props.accessibilityLabel, language) : props.accessibilityLabel}
    />
  );
}

function Pressable(props: NativePressableProps) {
  const language = useContext(LanguageContext);
  return (
    <NativePressable
      {...props}
      accessibilityLabel={typeof props.accessibilityLabel === 'string' ? translateUIString(props.accessibilityLabel, language) : props.accessibilityLabel}
    />
  );
}

function Switch(props: NativeSwitchProps) {
  const language = useContext(LanguageContext);
  return (
    <NativeSwitch
      {...props}
      accessibilityLabel={typeof props.accessibilityLabel === 'string' ? translateUIString(props.accessibilityLabel, language) : props.accessibilityLabel}
    />
  );
}

function Image(props: NativeImageProps) {
  const language = useContext(LanguageContext);
  return (
    <NativeImage
      {...props}
      accessibilityLabel={typeof props.accessibilityLabel === 'string' ? translateUIString(props.accessibilityLabel, language) : props.accessibilityLabel}
    />
  );
}


type Radio69AlarmState = {
  enabled: boolean;
  hour: number;
  minute: number;
  days: number[];
  station: RadioChannelId;
  fadeInSeconds: number;
  exactAlarmPermission?: boolean;
};
type Radio69AlarmBridge = {
  hasExactAlarmPermission: () => Promise<boolean>;
  requestExactAlarmPermission: () => Promise<boolean>;
  getAlarmState: () => Promise<Radio69AlarmState>;
  scheduleAlarm: (hour: number, minute: number, days: number[], station: RadioChannelId, fadeInSeconds: number) => Promise<Radio69AlarmState>;
  cancelAlarm: () => Promise<boolean>;
  stopAlarmPlayback: () => Promise<boolean>;
};

type TabKey = 'home' | 'waves' | 'saved' | 'more' | 'articles' | 'notifications' | 'schedule' | 'community' | 'history';
type ShowVariant = 'live' | 'music' | 'top40' | 'podcast';
type ShowFilter = 'Mind' | 'Élő adás' | 'Zenei műsorok' | 'Slágerlista' | 'Podcastok';
type ShowItem = {
  id: string;
  name: string;
  category: string;
  description: string;
  schedule: string;
  mark: string;
  variant: ShowVariant;
};

type CommunitySection = 'song' | 'message' | 'polls';
type CommunityMessageType = 'topic_suggestion' | 'question' | 'guest_recommendation' | 'editorial_message';
type CommunityPollOption = { id: string; label: string; sort_order: number };
type CommunityPollResult = { option_id: string; vote_count: number | string };
type CommunityPoll = {
  id: string;
  title: string;
  description: string | null;
  options: CommunityPollOption[];
  results: CommunityPollResult[];
  myVote: string | null;
};

const COMMUNITY_VISITOR_TOKEN_KEY = 'radio69_community_visitor_token_v1';

function createCommunityVisitorToken(): string {
  // Opaque installation token; it does not contain personal information.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

async function getCommunityVisitorToken(): Promise<string> {
  const stored = await AsyncStorage.getItem(COMMUNITY_VISITOR_TOKEN_KEY);
  if (stored && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored)) {
    return stored;
  }
  const created = createCommunityVisitorToken();
  await AsyncStorage.setItem(COMMUNITY_VISITOR_TOKEN_KEY, created);
  return created;
}

type RadioChannelId = 'remix' | 'hits';
type RadioChannel = {
  id: RadioChannelId;
  name: string;
  streamUrl: string;
  subtitle: string;
  accent: string;
};

type PlayedTrackHistoryItem = {
  id: string;
  channelId: RadioChannelId;
  rawTitle: string;
  artist: string;
  title: string;
  artworkUrl?: string;
  playedAt: number;
};

const PLAYED_TRACK_HISTORY_KEY = 'radio69_played_track_history_v1';
const PLAYED_TRACK_HISTORY_LIMIT_PER_CHANNEL = 20;
const NOTIFICATION_HISTORY_STORAGE_KEY = 'radio69_notification_history_v1';
const NOTIFICATION_HISTORY_LIMIT = 50;
const SLEEP_TIMER_FADE_SECONDS = 30;
const SLEEP_TIMER_FADE_STORAGE_KEY = 'radio69_sleep_timer_fade_enabled_v1';

type NotificationHistoryEntry = {
  id: string;
  title: string;
  body: string;
  receivedAt: number;
  read: boolean;
};

const RADIO_CHANNELS: Record<RadioChannelId, RadioChannel> = {
  remix: {
    id: 'remix',
    name: 'Rádió69 Remix',
    streamUrl: 'http://s03.diazol.hu:7160/stream',
    subtitle: 'Elektronikus és remix hangulat',
    accent: '#B58AFF',
  },
  hits: {
    id: 'hits',
    name: 'Rádió69 Hits',
    streamUrl: 'https://s03.diazol.hu:7162/teszt',
    subtitle: 'A legjobb slágerek',
    accent: '#62E9F1',
  },
};

// A Remix saját Icecast metaadatforrása. A Hits adatfolyamát ez a lekérés nem érinti.
const REMIX_METADATA_URL = 'https://s03.diazol.hu:7162/status-json.xsl';
const REMIX_METADATA_MOUNT = '/autodj';
const REMIX_METADATA_REFRESH_MS = 15000;

// A Hits külön a /teszt mount adatait olvassa ugyanarról a működő HTTPS státuszvégpontról.
// A rádió stream URL-jéhez nem nyúlunk.
const HITS_METADATA_URL = 'https://s03.diazol.hu:7162/status-json.xsl';
const HITS_METADATA_MOUNT = '/teszt';
const HITS_METADATA_REFRESH_MS = 15000;

function extractIcecastListenerCounts(payload: unknown): { remix: number | null; hits: number | null } {
  if (!payload || typeof payload !== 'object') return { remix: null, hits: null };
  const root = payload as Record<string, unknown>;
  const iceStats = root.icestats;
  if (!iceStats || typeof iceStats !== 'object') return { remix: null, hits: null };
  const rawSources = (iceStats as Record<string, unknown>).source;
  const sources: IcecastSource[] = Array.isArray(rawSources)
    ? rawSources.filter((item): item is IcecastSource => Boolean(item) && typeof item === 'object')
    : rawSources && typeof rawSources === 'object'
      ? [rawSources as IcecastSource]
      : [];

  const getCount = (mountName: string): number | null => {
    const expected = mountName.toLocaleLowerCase('en-US').replace(/^\/+|\/+$/g, '');
    const source = sources.find((candidate) => {
      const mountFields = ['listenurl', 'listen_url', 'mount', '@mount', 'mountpoint', 'stream_url']
        .map((field) => readStringField(candidate, [field]))
        .filter(Boolean);
      return mountFields.some((value) => {
        const normalized = value.toLocaleLowerCase('en-US').split(/[?#]/)[0].replace(/\/+$/, '');
        return normalized === expected || normalized.endsWith(`/${expected}`);
      });
    });
    if (!source) return null;
    const rawCount = source.listeners ?? source.listener_count ?? source.connected;
    const count = typeof rawCount === 'number' ? rawCount : Number(rawCount);
    return Number.isFinite(count) && count >= 0 ? Math.floor(count) : null;
  };

  return { remix: getCount('autodj'), hits: getCount('teszt') };
}

type RemixTrackMetadata = {
  rawTitle: string;
  artist: string;
  title: string;
};

type IcecastSource = Record<string, unknown>;

function readStringField(source: IcecastSource, fields: string[]): string {
  for (const field of fields) {
    const value = source[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function extractRemixTrackMetadata(payload: unknown): RemixTrackMetadata | null {
  if (!payload || typeof payload !== 'object') return null;

  const root = payload as Record<string, unknown>;
  const iceStats = root.icestats;
  if (!iceStats || typeof iceStats !== 'object') return null;

  const rawSources = (iceStats as Record<string, unknown>).source;
  const sources: IcecastSource[] = Array.isArray(rawSources)
    ? rawSources.filter((item): item is IcecastSource => Boolean(item) && typeof item === 'object')
    : rawSources && typeof rawSources === 'object'
      ? [rawSources as IcecastSource]
      : [];

  // Szándékosan csak az /autodj mountot fogadjuk el. Nem választjuk ki
  // automatikusan az első forrást, mert az akár a másik adatfolyam is lehet.
  const remixSource = sources.find((source) => {
    const mountFields = ['listenurl', 'listen_url', 'mount', 'mountpoint', 'stream_url']
      .map((field) => readStringField(source, [field]))
      .filter(Boolean);
    return mountFields.some((value) => {
      const normalized = value.toLocaleLowerCase('en-US').split('?')[0].replace(/\/$/, '');
      return normalized === 'autodj' || normalized.endsWith(REMIX_METADATA_MOUNT);
    });
  });

  if (!remixSource) return null;

  const rawTitle = readStringField(remixSource, [
    'title',
    'yp_currently_playing',
    'stream_title',
    'song',
    'track',
  ]);
  if (!rawTitle) return null;

  const explicitArtist = readStringField(remixSource, ['artist', 'performer', 'creator']);
  if (explicitArtist) {
    return { rawTitle, artist: explicitArtist, title: rawTitle };
  }

  // Az Icecast általában egyetlen title mezőt ad vissza (Előadó - Cím).
  // Több előadói rész esetén az utolsó gondolatjel előtti részt tartjuk meg előadónak.
  const separators = [' – ', ' — ', ' - '];
  let splitAt = -1;
  let splitLength = 0;
  for (const separator of separators) {
    const index = rawTitle.lastIndexOf(separator);
    if (index > splitAt) {
      splitAt = index;
      splitLength = separator.length;
    }
  }

  if (splitAt > 0 && splitAt + splitLength < rawTitle.length) {
    return {
      rawTitle,
      artist: rawTitle.slice(0, splitAt).trim(),
      title: rawTitle.slice(splitAt + splitLength).trim(),
    };
  }

  return { rawTitle, artist: 'Rádió69 Remix', title: rawTitle };
}

type HitsTrackMetadata = RemixTrackMetadata;

function extractHitsTrackMetadata(payload: unknown): HitsTrackMetadata | null {
  if (!payload || typeof payload !== 'object') return null;

  const root = payload as Record<string, unknown>;
  const iceStats = root.icestats;
  if (!iceStats || typeof iceStats !== 'object') return null;

  const rawSources = (iceStats as Record<string, unknown>).source;
  const sources: IcecastSource[] = Array.isArray(rawSources)
    ? rawSources.filter((item): item is IcecastSource => Boolean(item) && typeof item === 'object')
    : rawSources && typeof rawSources === 'object'
      ? [rawSources as IcecastSource]
      : [];

  // Csak a Hits /teszt mountját választjuk ki, a Remix /autodj adatát nem.
  const expectedMount = HITS_METADATA_MOUNT.toLocaleLowerCase('en-US').replace(/^\/+|\/+$/g, '');
  const hitsSource = sources.find((source) => {
    const mountFields = ['listenurl', 'listen_url', 'mount', '@mount', 'mountpoint', 'stream_url']
      .map((field) => readStringField(source, [field]))
      .filter(Boolean);
    return mountFields.some((value) => {
      const normalized = value.toLocaleLowerCase('en-US').split(/[?#]/)[0].replace(/\/+$/, '');
      return normalized === expectedMount || normalized.endsWith(`/${expectedMount}`);
    });
  });

  if (!hitsSource) return null;

  // A kapott Icecast JSON title mezője az elsődleges; a yp_currently_playing tartalék.
  const rawTitle = readStringField(hitsSource, [
    'title', 'stream_title', 'song', 'track', 'yp_currently_playing',
  ]);
  if (!rawTitle) return null;

  const explicitArtist = readStringField(hitsSource, ['artist', 'performer', 'creator']);
  if (explicitArtist) return { rawTitle, artist: explicitArtist, title: rawTitle };

  // Az első előadó–cím elválasztásnál bontunk, hogy a cím további kötőjelei megmaradjanak.
  const separators = [' – ', ' — ', ' - '];
  let splitAt = -1;
  let splitLength = 0;
  for (const separator of separators) {
    const index = rawTitle.indexOf(separator);
    if (index > 0 && (splitAt < 0 || index < splitAt)) {
      splitAt = index;
      splitLength = separator.length;
    }
  }

  if (splitAt > 0 && splitAt + splitLength < rawTitle.length) {
    return {
      rawTitle,
      artist: rawTitle.slice(0, splitAt).trim(),
      title: rawTitle.slice(splitAt + splitLength).trim(),
    };
  }

  return { rawTitle, artist: 'Rádió69 Hits', title: rawTitle };
}

// A telefon lejátszójának (lezárt képernyő / médiaértesítés) hivatalos borítóképe.
const RADIO69_ARTWORK_URL =
  'https://raw.githubusercontent.com/Kingdavidglad/radio69-zsivanyok-podcast/main/assets/pwa-512.png';

function formatCountdown(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60).toString().padStart(2, '0');
  const remainder = (safeSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

type NotificationPreferenceKey = 'articles' | 'shows' | 'importantNews';
type NotificationPreferences = Record<NotificationPreferenceKey, boolean>;

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  articles: false,
  shows: false,
  importantNews: false,
};

type ShowReminderKey = string;
type ShowReminderPreferences = Record<string, boolean>;

const DEFAULT_SHOW_REMINDERS: ShowReminderPreferences = {
  'magyar-top40': false,
  'zenedoboz': false,
};

const SHOW_REMINDER_CHANNEL_ID = 'radio69-show-reminders';

const SCHEDULE_DAYS = [
  { dayOfWeek: 1, label: 'Hétfő', shortLabel: 'HÉ' },
  { dayOfWeek: 2, label: 'Kedd', shortLabel: 'KE' },
  { dayOfWeek: 3, label: 'Szerda', shortLabel: 'SZE' },
  { dayOfWeek: 4, label: 'Csütörtök', shortLabel: 'CS' },
  { dayOfWeek: 5, label: 'Péntek', shortLabel: 'PÉ' },
  { dayOfWeek: 6, label: 'Szombat', shortLabel: 'SZO' },
  { dayOfWeek: 0, label: 'Vasárnap', shortLabel: 'VA' },
] as const;

const C = {
  bg: '#090912',
  surface: '#12121F',
  card: '#141321',
  cardSoft: '#191629',
  line: 'rgba(255,255,255,0.105)',
  text: '#F7F6FC',
  muted: '#A8A6BD',
  dim: '#77758E',
  purple: '#8C6BE6',
  purpleBright: '#B58AFF',
  pink: '#F35CAE',
  aqua: '#62E9F1',
};

const ZSIVANYOK_PODCAST_CHANNEL_URL = 'https://www.youtube.com/@zsiv%C3%A1nyokpodcast';
const ZSIVANYOK_PODCAST_VIDEOS_URL = `${ZSIVANYOK_PODCAST_CHANNEL_URL}/videos`;
const ZSIVANYOK_PODCAST_PLAYLISTS_URL = `${ZSIVANYOK_PODCAST_CHANNEL_URL}/playlists`;

const shows: ShowItem[] = [
  {
    id: 'live',
    name: 'Rádió69 élő adás',
    category: 'ONLINE RÁDIÓ',
    description: 'A Rádió69 hangulata, zenéi és műsorai egy helyen.',
    schedule: 'Hamarosan élő adás',
    mark: '69',
    variant: 'live',
  },
  {
    id: 'zenedoboz',
    name: 'ZeneDoboz',
    category: 'ZENE · ELŐADÓK',
    description: 'Dalok, előadók és történetek – egy műsorban.',
    schedule: 'Hétfőnként a Rádió69-en',
    mark: '♫',
    variant: 'music',
  },
  {
    id: 'top40',
    name: 'Magyar Rádiós TOP40',
    category: 'SLÁGERLISTA',
    description: 'A legjobb magyar slágerek és a heti ranglista.',
    schedule: 'Vasárnap · 12:00–15:00',
    mark: '40',
    variant: 'top40',
  },
  {
    id: 'zsivanyok',
    name: 'Zsiványok Podcast',
    category: 'PODCAST',
    description: 'Őszinte sztorik. Zsivány hangulat.',
    schedule: 'Podcast · új epizódok',
    mark: 'ZP',
    variant: 'podcast',
  },
];

const art: Record<ShowVariant, { base: string; glow: string; accent: string; kicker: string; title: string; subtitle: string }> = {
  live: {
    base: '#171323', glow: '#8E36FF', accent: '#62E9F1', kicker: 'A TE HANGOD · A TE RÁDIÓD', title: 'RÁDIÓ69', subtitle: 'A TE RÁDIÓD',
  },
  music: {
    base: '#08A985', glow: '#16D1A0', accent: '#D7FFEF', kicker: 'ZENE · TÖRTÉNETEK · ELŐADÓK', title: 'ZENE\nDOBOZ', subtitle: 'HANGOLÓDJ RÁ',
  },
  top40: {
    base: '#101A36', glow: '#6538C9', accent: '#39C6E4', kicker: 'MAGYAR SLÁGEREK', title: 'TOP 40', subtitle: 'A HETI RANGLISTA',
  },
  podcast: {
    base: '#250D27', glow: '#C02B9D', accent: '#F48BD7', kicker: 'PODCAST · RÁDIÓ69', title: 'ZSIVÁNYOK', subtitle: 'ŐSZINTE SZTORIK',
  },
};

function MagnifierIcon({ small = false }: { small?: boolean }) {
  return (
    <View style={[styles.magnifierIcon, small && styles.magnifierIconSmall]} accessibilityElementsHidden>
      <View style={styles.magnifierLens} />
      <View style={styles.magnifierHandle} />
    </View>
  );
}

function WaveLogo() {
  return (
    <View style={styles.brandLockup} accessibilityLabel="Rádió69 és Zsiványok Podcast">
      <Image
        source={require('../../assets/images/icon.png')}
        style={styles.brandLogo}
        resizeMode="contain"
        accessibilityLabel="Rádió69 logó"
      />
      <View style={styles.brandDivider} />
      <View style={styles.brandNameWrap}>
        <Text style={styles.brandName}>RÁDIÓ<Text style={styles.brandNumber}>69</Text></Text>
        <Text style={styles.brandSubtitle}>× ZSIVÁNYOK</Text>
      </View>
    </View>
  );
}

function Artwork({ item, height = 160, compact = false }: { item: ShowItem; height?: number; compact?: boolean }) {
  const palette = art[item.variant];
  return (
    <View style={[styles.artwork, { height, backgroundColor: palette.base }]}>
      <View style={[styles.artGlow, { backgroundColor: palette.glow }]} />
      <View style={[styles.artRing, { borderColor: palette.accent }]} />
      <View style={styles.artTopLine}>
        <Text style={styles.artKicker}>{palette.kicker}</Text>
        <Text style={styles.artBrand}>69</Text>
      </View>
      <View style={styles.artCenter}>
        <Text style={[styles.artMark, compact && styles.artMarkCompact, item.variant === 'music' && styles.artMarkMusic]}>{palette.title}</Text>
        <Text style={[styles.artSubtitle, { color: palette.accent }]}>{palette.subtitle}</Text>
      </View>
      <View style={styles.artBottomLine}>
        <Text style={styles.artBottomText}>RÁDIÓ69 · ZSIVÁNYOK</Text>
        <View style={[styles.artAccent, { backgroundColor: palette.accent }]} />
      </View>
    </View>
  );
}

function SectionHeading({ title, actionLabel = 'Több', onMore }: { title: string; actionLabel?: string; onMore?: () => void }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onMore ? (
        <Pressable onPress={onMore} hitSlop={8} style={styles.viewMoreButton}>
          <Text style={styles.viewMore}>{actionLabel}</Text>
          <Text style={styles.viewMoreArrow}>›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function BottomTab({
  label,
  symbol,
  active,
  onPress,
}: {
  label: string;
  symbol: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.tabButton} accessibilityRole="tab" accessibilityState={{ selected: active }}>
      <Text style={[styles.tabSymbol, active && styles.tabSymbolActive]}>{symbol}</Text>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
      <View style={[styles.tabActiveMark, !active && styles.tabMarkHidden]} />
    </Pressable>
  );
}

function VolumeSlider({
  value,
  accent,
  onValueChange,
}: {
  value: number;
  accent: string;
  onValueChange: (nextValue: number) => void;
}) {
  const [sliderWidth, setSliderWidth] = useState(0);
  const safeValue = Math.max(0, Math.min(1, value));

  const updateFromEvent = (event: GestureResponderEvent) => {
    if (sliderWidth <= 0) return;
    const x = Math.max(0, Math.min(sliderWidth, event.nativeEvent.locationX));
    onValueChange(Math.round((x / sliderWidth) * 100) / 100);
  };

  return (
    <View style={[styles.volumePanel, { borderColor: `${accent}35` }]}>
      <View style={styles.volumeHeader}>
        <View style={styles.volumeHeadingGroup}>
          <Text style={[styles.volumeHeadingIcon, { color: accent }]}>◖))</Text>
          <View>
            <Text style={styles.volumeTitle}>HANGERŐSZABÁLYZÓ</Text>
            <Text style={styles.volumeSubtitle}>CSATORNA HANGEREJE</Text>
          </View>
        </View>
        <Text style={[styles.volumePercentage, { color: accent }]}>{Math.round(safeValue * 100)}%</Text>
      </View>
      <View style={styles.volumeSliderRow}>
        <Text style={[styles.volumeMinIcon, safeValue === 0 && styles.volumeMutedIcon]}>{safeValue === 0 ? '×' : '◖'}</Text>
        <View
          style={styles.volumeSliderTouchArea}
          onLayout={(event) => setSliderWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={updateFromEvent}
          onResponderMove={updateFromEvent}
          onResponderTerminationRequest={() => false}
          accessibilityRole="adjustable"
          accessibilityLabel="Hangerő"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(safeValue * 100) }}
        >
          <View pointerEvents="none" style={styles.volumeTrack}>
            <View style={[styles.volumeFill, { width: `${safeValue * 100}%`, backgroundColor: accent, shadowColor: accent }]} />
            <View style={[styles.volumeThumb, { left: `${safeValue * 100}%`, borderColor: accent, shadowColor: accent }]} />
          </View>
        </View>
        <Text style={[styles.volumeMaxIcon, { color: accent }]}>◖)))</Text>
      </View>
    </View>
  );
}

function getNextScheduledShow(items: WeeklyScheduleItem[], referenceDate: Date) {
  const now = new Date(referenceDate);
  const candidates = items.flatMap((item) => {
    if (item.seasonActive === false) return [];
    const time = String(item.startTime || item.time || '').slice(0, 5);
    const match = /^(\d{1,2}):(\d{2})$/.exec(time);
    if (!match) return [];
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return [];

    const date = new Date(now);
    const dayOffset = ((item.dayOfWeek - now.getDay()) % 7 + 7) % 7;
    date.setDate(date.getDate() + dayOffset);
    date.setHours(hour, minute, 0, 0);
    if (date.getTime() <= now.getTime()) date.setDate(date.getDate() + 7);
    return [{ item, startAt: date }];
  });

  candidates.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  return candidates[0] ?? null;
}

export default function IndexScreen() {
  const radioPlayer = useAudioPlayer(null, {
    updateInterval: 1000,
    keepAudioSessionActive: true,
  });
  const radioStatus = useAudioPlayerStatus(radioPlayer);
  const [selectedRadioChannel, setSelectedRadioChannel] = useState<RadioChannelId>('remix');
  const [channelVolumes, setChannelVolumes] = useState<Record<RadioChannelId, number>>({ remix: 0.8, hits: 0.8 });
  const [hasRadioSource, setHasRadioSource] = useState(false);
  const [radioMessage, setRadioMessage] = useState('Válassz egy élő adást a kezdőlapon.');
  const [remixTrack, setRemixTrack] = useState<RemixTrackMetadata | null>(null);
  const [remixMetadataStatus, setRemixMetadataStatus] = useState('A Remix zeneszámadatai még nem töltődtek be.');
  const [remixArtworkUrl, setRemixArtworkUrl] = useState<string | null>(null);
  const [hitsTrack, setHitsTrack] = useState<HitsTrackMetadata | null>(null);
  const [hitsMetadataStatus, setHitsMetadataStatus] = useState('A Hits zeneszámadatai még nem töltődtek be.');
  const [hitsArtworkUrl, setHitsArtworkUrl] = useState<string | null>(null);
  const [playedHistory, setPlayedHistory] = useState<PlayedTrackHistoryItem[]>([]);
  const [playedHistoryLoaded, setPlayedHistoryLoaded] = useState(false);
  const [historyChannel, setHistoryChannel] = useState<RadioChannelId>('remix');
  const playedHistoryRef = useRef<PlayedTrackHistoryItem[]>([]);
  const lastRecordedRemixTitleRef = useRef<string | null>(null);
  const lastRecordedHitsTitleRef = useRef<string | null>(null);
  const [language, setLanguage] = useState<AppLanguage>('hu');
  const [languageLoaded, setLanguageLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then((stored) => {
        if (active && (stored === 'hu' || stored === 'en')) setLanguage(stored);
      })
      .catch((error) => console.warn('Az alkalmazás nyelvi beállítását nem sikerült betölteni:', error))
      .finally(() => { if (active) setLanguageLoaded(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!languageLoaded) return;
    AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, language).catch((error) => {
      console.warn('Az alkalmazás nyelvi beállítását nem sikerült menteni:', error);
    });
  }, [language, languageLoaded]);

  const apkUpdateCheckInProgressRef = useRef(false);

  // Android APK-kiadás ellenőrzése GitHub Releases alapján.
  // Az OTA-frissítésektől független: csak új, telepíthető APK esetén jelez.
  useEffect(() => {
    if (!languageLoaded || Platform.OS !== 'android' || __DEV__) return;

    let effectActive = true;
    let previousAppState = AppState.currentState;

    const checkForApkUpdate = async () => {
      if (!effectActive || apkUpdateCheckInProgressRef.current) return;

      const installedVersion = String(APP_VERSION || '').trim();
      if (!installedVersion || installedVersion === '—') return;

      apkUpdateCheckInProgressRef.current = true;
      try {
        const now = Date.now();
        const lastCheckValue = await AsyncStorage.getItem(APK_UPDATE_LAST_CHECK_KEY);
        const lastCheckAt = Number(lastCheckValue || 0);
        if (lastCheckAt > 0 && now - lastCheckAt < APK_UPDATE_CHECK_INTERVAL_MS) return;

        const response = await fetch(GITHUB_LATEST_RELEASE_API, {
          method: 'GET',
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!response.ok) {
          throw new Error(`GitHub Releases API: HTTP ${response.status}`);
        }

        // Sikeres lekérés után mentjük az időpontot; hálózati hiba esetén később újra próbálkozhat.
        await AsyncStorage.setItem(APK_UPDATE_LAST_CHECK_KEY, String(now));

        const release = (await response.json()) as GithubLatestRelease;
        if (!effectActive || release.draft || release.prerelease) return;

        const latestVersion = String(release.tag_name || release.name || '').trim().replace(/^v/i, '');
        if (!latestVersion || compareAppVersions(installedVersion, latestVersion) !== 1) return;

        const apkAsset = release.assets?.find(
          (asset) => asset.name === APK_RELEASE_ASSET_NAME && asset.state !== 'starter' &&
            typeof asset.browser_download_url === 'string' && asset.browser_download_url.startsWith('https://'),
        );
        if (!apkAsset?.browser_download_url) {
          console.warn('[Rádió69 frissítés] Az új GitHub-kiadáshoz nem található a radio69-android.apk fájl.');
          return;
        }

        const lastPromptValue = await AsyncStorage.getItem(APK_UPDATE_LAST_PROMPT_KEY);
        const lastPromptAt = Number(lastPromptValue || 0);
        if (lastPromptAt > 0 && now - lastPromptAt < APK_UPDATE_PROMPT_INTERVAL_MS) return;

        await AsyncStorage.setItem(APK_UPDATE_LAST_PROMPT_KEY, String(now));
        if (!effectActive) return;

        const english = language === 'en';
        Alert.alert(
          english ? 'A new Rádió69 update is available' : 'Új Rádió69-frissítés érhető el',
          english
            ? `Installed version: ${installedVersion}\nAvailable version: ${latestVersion}\n\nDownload the APK, then open it and follow Android's installation steps. This update requires manual installation.`
            : `Telepített verzió: ${installedVersion}\nElérhető verzió: ${latestVersion}\n\nTöltsd le az APK-t, majd nyisd meg a fájlt, és kövesd az Android telepítési lépéseit. Ezt a frissítést kézzel kell telepíteni.`,
          [
            {
              text: english ? 'Later' : 'Később',
              style: 'cancel',
            },
            {
              text: english ? 'Download APK' : 'APK letöltése',
              onPress: () => {
                void Linking.openURL(apkAsset.browser_download_url!).catch((error) => {
                  console.warn('[Rádió69 frissítés] Az APK-letöltési link nem nyitható meg:', error);
                  Alert.alert(
                    english ? 'Download unavailable' : 'A letöltés nem indítható el',
                    english
                      ? 'Please try again later or download the latest version from radio69zsivanyok.hu.'
                      : 'Próbáld meg később, vagy töltsd le a legújabb verziót a radio69zsivanyok.hu oldalról.',
                  );
                });
              },
            },
          ],
        );
      } catch (error) {
        console.warn('[Rádió69 frissítés] Az APK-verzió ellenőrzése nem sikerült:', error);
      } finally {
        apkUpdateCheckInProgressRef.current = false;
      }
    };

    const startupTimer = setTimeout(() => {
      void checkForApkUpdate();
    }, 3500);

    const subscription = AppState.addEventListener('change', (nextState) => {
      const returnedToForeground = previousAppState !== 'active' && nextState === 'active';
      previousAppState = nextState;
      if (returnedToForeground) void checkForApkUpdate();
    });

    return () => {
      effectActive = false;
      clearTimeout(startupTimer);
      subscription.remove();
    };
  }, [language, languageLoaded]);


  const [tab, setTab] = useState<TabKey>('home');
  const [selectedShow, setSelectedShow] = useState<ShowItem | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<RadioArticle | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [notificationPreferencesLoaded, setNotificationPreferencesLoaded] = useState(false);
  const [notificationHistory, setNotificationHistory] = useState<NotificationHistoryEntry[]>([]);
  const [notificationHistoryLoaded, setNotificationHistoryLoaded] = useState(false);
  const notificationHistoryRef = useRef<NotificationHistoryEntry[]>([]);
  const [showReminders, setShowReminders] = useState<ShowReminderPreferences>(DEFAULT_SHOW_REMINDERS);
  const [showRemindersLoaded, setShowRemindersLoaded] = useState(false);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleItem[]>(DEFAULT_WEEKLY_SCHEDULE);
  const [weeklyScheduleLoaded, setWeeklyScheduleLoaded] = useState(false);
  const [weeklyScheduleMessage, setWeeklyScheduleMessage] = useState('');
  const [reminderBusyKey, setReminderBusyKey] = useState<string | null>(null);
  const [showReminderMessage, setShowReminderMessage] = useState('');
  const [pushRegistrationBusy, setPushRegistrationBusy] = useState(false);
  const [pushRegistrationMessage, setPushRegistrationMessage] = useState('');
  const [showFilter, setShowFilter] = useState<ShowFilter>('Mind');
  const [showSearchOpen, setShowSearchOpen] = useState(false);
  const [showSearchQuery, setShowSearchQuery] = useState('');
  const [articles, setArticles] = useState<RadioArticle[]>([]);
  const [articlesLoading, setArticlesLoading] = useState(true);
  const [articlesError, setArticlesError] = useState(false);
  const [articleSearchOpen, setArticleSearchOpen] = useState(false);
  const [articleSearchQuery, setArticleSearchQuery] = useState('');
  const [articleFilter, setArticleFilter] = useState('Mind');
  const [playerOpen, setPlayerOpen] = useState(false);
  const [drivingModeOpen, setDrivingModeOpen] = useState(false);
  const [alarmClockOpen, setAlarmClockOpen] = useState(false);
  const [alarmClockHour, setAlarmClockHour] = useState(7);
  const [alarmClockMinute, setAlarmClockMinute] = useState(0);
  const [alarmClockDays, setAlarmClockDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [alarmClockStation, setAlarmClockStation] = useState<RadioChannelId>('remix');
  const [alarmClockFadeInSeconds, setAlarmClockFadeInSeconds] = useState(30);
  const [alarmClockEnabled, setAlarmClockEnabled] = useState(false);
  const [alarmClockExactPermission, setAlarmClockExactPermission] = useState(false);
  const [alarmClockBusy, setAlarmClockBusy] = useState(false);
  const [alarmClockMessage, setAlarmClockMessage] = useState('');
  const [drivingModeClock, setDrivingModeClock] = useState(Date.now());
  const drivingModeAnim = useRef(new Animated.Value(0)).current;
  const drivingModeClosingRef = useRef(false);
  const playerSlideAnim = useRef(new Animated.Value(Dimensions.get('window').height)).current;
  const playerClosingRef = useRef(false);
  const [playerItem, setPlayerItem] = useState<ShowItem>(shows[0]);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [sleepTimerRemainingSeconds, setSleepTimerRemainingSeconds] = useState<number | null>(null);
  const [sleepTimerFadeEnabled, setSleepTimerFadeEnabled] = useState(true);
  const [sleepTimerFadeLoaded, setSleepTimerFadeLoaded] = useState(false);
  const [listenerCounts, setListenerCounts] = useState<{ remix: number | null; hits: number | null }>({ remix: null, hits: null });
  const [listenerCountsUpdatedAt, setListenerCountsUpdatedAt] = useState<number | null>(null);
  const [isAutoReconnecting, setIsAutoReconnecting] = useState(false);
  const [reconnectCycle, setReconnectCycle] = useState(0);
  const playbackRequestedRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [communitySection, setCommunitySection] = useState<CommunitySection>('song');
  const [communityBusy, setCommunityBusy] = useState<'song' | 'message' | null>(null);
  const [communityFeedback, setCommunityFeedback] = useState('');
  const [communityFeedbackIsError, setCommunityFeedbackIsError] = useState(false);

  const [songArtist, setSongArtist] = useState('');
  const [songTitle, setSongTitle] = useState('');
  const [songRequesterName, setSongRequesterName] = useState('');
  const [songRequesterEmail, setSongRequesterEmail] = useState('');
  const [songDedication, setSongDedication] = useState('');
  const [songPrivacyAccepted, setSongPrivacyAccepted] = useState(false);

  const [audienceMessageType, setAudienceMessageType] = useState<CommunityMessageType>('question');
  const [audienceName, setAudienceName] = useState('');
  const [audienceEmail, setAudienceEmail] = useState('');
  const [audienceSubject, setAudienceSubject] = useState('');
  const [audienceMessage, setAudienceMessage] = useState('');
  const [audiencePrivacyAccepted, setAudiencePrivacyAccepted] = useState(false);

  const [communityPolls, setCommunityPolls] = useState<CommunityPoll[]>([]);
  const [communityPollsLoading, setCommunityPollsLoading] = useState(false);
  const [communityPollsError, setCommunityPollsError] = useState('');
  const [communityPollRefreshKey, setCommunityPollRefreshKey] = useState(0);
  const [communityVisitorToken, setCommunityVisitorToken] = useState('');
  const [selectedPollOptions, setSelectedPollOptions] = useState<Record<string, string>>({});
  const [pollVoteBusyId, setPollVoteBusyId] = useState<string | null>(null);

  // A lejátszási előzmény kizárólag ezen az eszközön tárolódik.
  // Csatornánként legfeljebb 20 különböző legutóbbi zeneszámot őrzünk meg.
  useEffect(() => {
    let active = true;

    const loadPlayedHistory = async () => {
      let loadedItems: PlayedTrackHistoryItem[] = [];
      try {
        const stored = await AsyncStorage.getItem(PLAYED_TRACK_HISTORY_KEY);
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((item): item is PlayedTrackHistoryItem => {
              if (!item || typeof item !== 'object') return false;
              const value = item as Record<string, unknown>;
              return (value.channelId === 'remix' || value.channelId === 'hits')
                && typeof value.rawTitle === 'string'
                && typeof value.artist === 'string'
                && typeof value.title === 'string'
                && typeof value.playedAt === 'number';
            });
            const remixItems = valid.filter((item) => item.channelId === 'remix').slice(0, PLAYED_TRACK_HISTORY_LIMIT_PER_CHANNEL);
            const hitsItems = valid.filter((item) => item.channelId === 'hits').slice(0, PLAYED_TRACK_HISTORY_LIMIT_PER_CHANNEL);
            loadedItems = [...remixItems, ...hitsItems].sort((a, b) => b.playedAt - a.playedAt);
          }
        }
      } catch (error) {
        console.warn('A korábban játszott zeneszámok betöltése nem sikerült:', error);
      }

      if (!active) return;
      playedHistoryRef.current = loadedItems;
      lastRecordedRemixTitleRef.current = loadedItems.find((item) => item.channelId === 'remix')?.rawTitle ?? null;
      lastRecordedHitsTitleRef.current = loadedItems.find((item) => item.channelId === 'hits')?.rawTitle ?? null;
      setPlayedHistory(loadedItems);
      setPlayedHistoryLoaded(true);
    };

    void loadPlayedHistory();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!playedHistoryLoaded) return;
    AsyncStorage.setItem(PLAYED_TRACK_HISTORY_KEY, JSON.stringify(playedHistory)).catch((error) => {
      console.warn('A korábban játszott zeneszámok mentése nem sikerült:', error);
    });
  }, [playedHistory, playedHistoryLoaded]);

  // Értesítési előzmények: az alkalmazás előterében érkező, illetve a telefon
  // értesítési tálcájáról megnyitott értesítéseket helyben megőrizzük.
  useEffect(() => {
    let active = true;
    let receivedSubscription: ReturnType<typeof Notifications.addNotificationReceivedListener> | null = null;
    let responseSubscription: ReturnType<typeof Notifications.addNotificationResponseReceivedListener> | null = null;
    let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;

    const recordNotification = (notification: Notifications.Notification) => {
      const content = notification.request.content;
      const receivedAt = typeof notification.date === 'number' ? notification.date : Date.now();
      const requestId = notification.request.identifier || 'radio69-notification';
      const entry: NotificationHistoryEntry = {
        id: `${requestId}-${receivedAt}`,
        title: typeof content.title === 'string' && content.title.trim() ? content.title.trim() : 'Rádió69',
        body: typeof content.body === 'string' ? content.body.trim() : '',
        receivedAt,
        read: false,
      };
      const current = notificationHistoryRef.current;
      if (current.some((item) => item.id === entry.id)) return;
      const next = [entry, ...current].sort((a, b) => b.receivedAt - a.receivedAt).slice(0, NOTIFICATION_HISTORY_LIMIT);
      notificationHistoryRef.current = next;
      setNotificationHistory(next);
      AsyncStorage.setItem(NOTIFICATION_HISTORY_STORAGE_KEY, JSON.stringify(next)).catch((error) => {
        console.warn('Az értesítési előzmény mentése nem sikerült:', error);
      });
    };

    const initializeNotificationHistory = async () => {
      try {
        const stored = await AsyncStorage.getItem(NOTIFICATION_HISTORY_STORAGE_KEY);
        let loaded: NotificationHistoryEntry[] = [];
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            loaded = parsed.filter((item): item is NotificationHistoryEntry => {
              if (!item || typeof item !== 'object') return false;
              const value = item as Record<string, unknown>;
              return typeof value.id === 'string'
                && typeof value.title === 'string'
                && typeof value.body === 'string'
                && typeof value.receivedAt === 'number'
                && typeof value.read === 'boolean';
            }).slice(0, NOTIFICATION_HISTORY_LIMIT);
          }
        }
        if (!active) return;
        notificationHistoryRef.current = loaded;
        setNotificationHistory(loaded);
      } catch (error) {
        console.warn('Az értesítési előzmények betöltése nem sikerült:', error);
      } finally {
        if (active) setNotificationHistoryLoaded(true);
      }

      if (!active) return;
      receivedSubscription = Notifications.addNotificationReceivedListener(recordNotification);
      responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
        recordNotification(response.notification);
      });

      const syncPresentedNotifications = async () => {
        try {
          const presented = await Notifications.getPresentedNotificationsAsync();
          if (!active) return;
          presented.forEach((item) => recordNotification(item));
        } catch (error) {
          console.warn('A telefonon megjelenített értesítések lekérdezése nem sikerült:', error);
        }
      };

      try {
        const lastResponse = await Notifications.getLastNotificationResponseAsync();
        if (active && lastResponse?.notification) recordNotification(lastResponse.notification);
      } catch (error) {
        console.warn('A legutóbb megnyitott értesítés lekérdezése nem sikerült:', error);
      }

      await syncPresentedNotifications();
      appStateSubscription = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') void syncPresentedNotifications();
      });
    };

    void initializeNotificationHistory();
    return () => {
      active = false;
      receivedSubscription?.remove();
      responseSubscription?.remove();
      appStateSubscription?.remove();
    };
  }, []);

  const markNotificationHistoryRead = (id: string) => {
    const next = notificationHistoryRef.current.map((item) => item.id === id ? { ...item, read: true } : item);
    notificationHistoryRef.current = next;
    setNotificationHistory(next);
    AsyncStorage.setItem(NOTIFICATION_HISTORY_STORAGE_KEY, JSON.stringify(next)).catch((error) => {
      console.warn('Az értesítési előzmény frissítése nem sikerült:', error);
    });
  };

  const markAllNotificationHistoryRead = () => {
    const next = notificationHistoryRef.current.map((item) => ({ ...item, read: true }));
    notificationHistoryRef.current = next;
    setNotificationHistory(next);
    AsyncStorage.setItem(NOTIFICATION_HISTORY_STORAGE_KEY, JSON.stringify(next)).catch((error) => {
      console.warn('Az értesítési előzmények frissítése nem sikerült:', error);
    });
  };

  const clearNotificationHistory = () => {
    Alert.alert(
      translateUIString('Értesítési előzmények törlése', language),
      translateUIString('Biztosan törlöd az összes mentett értesítést?', language),
      [
        { text: translateUIString('Mégse', language), style: 'cancel' },
        {
          text: translateUIString('Törlés', language),
          style: 'destructive',
          onPress: () => {
            notificationHistoryRef.current = [];
            setNotificationHistory([]);
            AsyncStorage.removeItem(NOTIFICATION_HISTORY_STORAGE_KEY).catch((error) => {
              console.warn('Az értesítési előzmények törlése nem sikerült:', error);
            });
          },
        },
      ]
    );
  };

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(SLEEP_TIMER_FADE_STORAGE_KEY)
      .then((stored) => {
        if (active && stored === 'false') setSleepTimerFadeEnabled(false);
      })
      .catch((error) => console.warn('A fokozatos halkítás beállítását nem sikerült betölteni:', error))
      .finally(() => { if (active) setSleepTimerFadeLoaded(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!sleepTimerFadeLoaded) return;
    AsyncStorage.setItem(SLEEP_TIMER_FADE_STORAGE_KEY, String(sleepTimerFadeEnabled)).catch((error) => {
      console.warn('A fokozatos halkítás beállítását nem sikerült menteni:', error);
    });
  }, [sleepTimerFadeEnabled, sleepTimerFadeLoaded]);

  const recordPlayedTrack = (channelId: RadioChannelId, track: RemixTrackMetadata) => {
    const current = playedHistoryRef.current;
    const latestForChannel = current.find((item) => item.channelId === channelId);
    if (latestForChannel?.rawTitle === track.rawTitle) return;

    const item: PlayedTrackHistoryItem = {
      id: `${channelId}-${Date.now()}`,
      channelId,
      rawTitle: track.rawTitle,
      artist: track.artist,
      title: track.title,
      playedAt: Date.now(),
    };
    const currentChannelItems = [
      item,
      ...current.filter((entry) => entry.channelId === channelId && entry.rawTitle !== track.rawTitle),
    ].slice(0, PLAYED_TRACK_HISTORY_LIMIT_PER_CHANNEL);
    const otherChannelItems = current.filter((entry) => entry.channelId !== channelId);
    const next = [...currentChannelItems, ...otherChannelItems].sort((a, b) => b.playedAt - a.playedAt);

    playedHistoryRef.current = next;
    setPlayedHistory(next);
  };

  const updatePlayedHistoryArtwork = (channelId: RadioChannelId, rawTitle: string, artworkUrl: string) => {
    const current = playedHistoryRef.current;
    let changed = false;
    const next = current.map((item) => {
      if (item.channelId === channelId && item.rawTitle === rawTitle && item.artworkUrl !== artworkUrl) {
        changed = true;
        return { ...item, artworkUrl };
      }
      return item;
    });
    if (changed) {
      playedHistoryRef.current = next;
      setPlayedHistory(next);
    }
  };

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error) => {
      console.error('A rádió hangmódjának beállítása nem sikerült:', error);
    });
  }, []);

  useEffect(() => {
    if (radioStatus.error) {
      setRadioMessage('Nem sikerült elindítani az adást. Ellenőrizd a streamkapcsolatot.');
      console.error('Rádiólejátszási hiba:', radioStatus.error);
    } else if (radioStatus.isBuffering) {
      setRadioMessage('Kapcsolódás a Rádió69 adásához…');
    } else if (radioStatus.playing) {
      setRadioMessage('ÉLŐ ADÁS · MOST SZÓL');
    } else if (hasRadioSource) {
      setRadioMessage('A lejátszás szünetel.');
    }
  }, [radioStatus.error, radioStatus.isBuffering, radioStatus.playing, hasRadioSource]);

  // Az alvásidőzítő utolsó 30 másodpercében fokozatosan csökkentjük a
  // lejátszó hangerejét az adott csatorna felhasználói hangerő-beállításához képest.
  useEffect(() => {
    const normalVolume = channelVolumes[selectedRadioChannel] ?? 0.8;
    if (sleepTimerEndsAt === null || !sleepTimerFadeEnabled) {
      if (sleepTimerEndsAt !== null) radioPlayer.volume = normalVolume;
      return;
    }

    const applyFadeOut = () => {
      const remainingMs = sleepTimerEndsAt - Date.now();
      if (remainingMs <= 0) {
        radioPlayer.volume = normalVolume;
        return;
      }
      const fadeWindowMs = SLEEP_TIMER_FADE_SECONDS * 1000;
      const factor = remainingMs >= fadeWindowMs ? 1 : Math.max(0, Math.min(1, remainingMs / fadeWindowMs));
      radioPlayer.volume = normalVolume * factor;
    };

    applyFadeOut();
    const interval = setInterval(applyFadeOut, 250);
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') applyFadeOut();
    });
    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
    };
  }, [sleepTimerEndsAt, sleepTimerFadeEnabled, channelVolumes, selectedRadioChannel, radioPlayer]);

  // Az alvásidőzítő abszolút lejárati időt tárol, ezért az alkalmazás
  // visszatérésekor is a ténylegesen hátralévő időt mutatja.
  useEffect(() => {
    if (sleepTimerEndsAt === null) {
      setSleepTimerRemainingSeconds(null);
      return;
    }

    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((sleepTimerEndsAt - Date.now()) / 1000));
      setSleepTimerRemainingSeconds(remaining);

      if (remaining <= 0) {
        playbackRequestedRef.current = false;
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
        reconnectAttemptsRef.current = 0;
        setIsAutoReconnecting(false);
        setSleepTimerEndsAt(null);
        setSleepTimerMinutes(null);
        setHasRadioSource(false);
        radioPlayer.volume = channelVolumes[selectedRadioChannel] ?? 0.8;
        radioPlayer.pause();
        setRadioMessage('Az alvásidőzítő lejárt. A rádió leállt.');
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') updateCountdown();
    });
    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
    };
  }, [sleepTimerEndsAt, radioPlayer, channelVolumes, selectedRadioChannel]);

  // Ha az élő stream hibát jelez vagy tartósan pufferel, legfeljebb öt
  // alkalommal automatikusan újracsatlakozunk. A kézi szüneteltetés letiltja.
  useEffect(() => {
    if (!playbackRequestedRef.current) return;

    if (radioStatus.playing) {
      reconnectAttemptsRef.current = 0;
      setIsAutoReconnecting(false);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      return;
    }

    const connectionProblem = Boolean(radioStatus.error) || radioStatus.isBuffering || hasRadioSource;
    if (!connectionProblem || reconnectTimeoutRef.current) return;

    if (reconnectAttemptsRef.current >= 5) {
      playbackRequestedRef.current = false;
      setIsAutoReconnecting(false);
      setRadioMessage('A rádió öt újracsatlakozási kísérlet után sem érhető el. Próbáld újra a lejátszás gombbal.');
      return;
    }

    const attempt = reconnectAttemptsRef.current + 1;
    const retryDelays = [5, 10, 20, 30, 30];
    const delaySeconds = radioStatus.error ? retryDelays[attempt - 1] : 20;
    setIsAutoReconnecting(true);
    setRadioMessage(`A kapcsolat megszakadt. Újracsatlakozás ${delaySeconds} másodperc múlva (${attempt}/5)…`);

    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectTimeoutRef.current = null;
      if (!playbackRequestedRef.current) return;

      reconnectAttemptsRef.current = attempt;
      try {
        radioPlayer.replace(RADIO_CHANNELS[selectedRadioChannel].streamUrl);
        radioPlayer.play();
        setRadioMessage(`Újracsatlakozás folyamatban… (${attempt}/5)`);
      } catch (error) {
        console.warn('Automatikus rádió-újracsatlakozás sikertelen:', error);
      }
      setReconnectCycle((current) => current + 1);
    }, delaySeconds * 1000);
  }, [radioStatus.error, radioStatus.isBuffering, radioStatus.playing, hasRadioSource, selectedRadioChannel, reconnectCycle, radioPlayer]);

  // A komponens eltávolításakor ne maradjon függőben újracsatlakozási időzítő.
  useEffect(() => {
    return () => {
      playbackRequestedRef.current = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, []);

  // Az Icecast státuszvégpontból 15 másodpercenként lekérjük mindkét csatorna
  // aktuális hallgatószámát. A historikus napi/heti adatokhoz szerveroldali naplózás kell.
  useEffect(() => {
    let active = true;
    let requestInProgress = false;

    const refreshListenerCounts = async () => {
      if (requestInProgress) return;
      requestInProgress = true;
      try {
        const response = await fetch(REMIX_METADATA_URL, {
          headers: { Accept: 'application/json', 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload: unknown = await response.json();
        const counts = extractIcecastListenerCounts(payload);
        if (!active) return;
        if (counts.remix !== null || counts.hits !== null) {
          setListenerCounts(counts);
          setListenerCountsUpdatedAt(Date.now());
        }
      } catch (error) {
        if (active) console.warn('Az élő hallgatószámok lekérése nem sikerült:', error);
      } finally {
        requestInProgress = false;
      }
    };

    void refreshListenerCounts();
    const interval = setInterval(() => { void refreshListenerCounts(); }, 15000);
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void refreshListenerCounts();
    });
    return () => {
      active = false;
      clearInterval(interval);
      appStateSubscription.remove();
    };
  }, []);

  // Csak akkor kérünk metaadatot, amikor a Remix csatorna van kiválasztva.
  // A /autodj mount szűrése megakadályozza, hogy másik Icecast mount adata jelenjen meg.
  useEffect(() => {
    if (selectedRadioChannel !== 'remix' || !hasRadioSource || !playedHistoryLoaded) return;

    let active = true;
    let requestInProgress = false;

    const refreshRemixMetadata = async () => {
      if (requestInProgress) return;
      requestInProgress = true;

      try {
        const response = await fetch(REMIX_METADATA_URL, {
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        });

        if (!response.ok) {
          throw new Error(`A metaadat-szerver HTTP ${response.status} hibát adott.`);
        }

        const payload: unknown = await response.json();
        const track = extractRemixTrackMetadata(payload);

        if (!active) return;

        if (!track) {
          setRemixMetadataStatus('A 7162-es JSON válasza nem tartalmaz felismerhető /autodj zeneszámadatot.');
          return;
        }

        if (radioStatus.playing && lastRecordedRemixTitleRef.current !== track.rawTitle) {
          lastRecordedRemixTitleRef.current = track.rawTitle;
          recordPlayedTrack('remix', track);
        }
        setRemixTrack((current) => current?.rawTitle === track.rawTitle ? current : track);
        setRemixMetadataStatus(`Remix-adatok frissítve · ${new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'hu-HU')}`);
      } catch (error) {
        if (!active) return;
        const detail = error instanceof Error ? error.message : 'Ismeretlen hálózati hiba.';
        if (Platform.OS === 'web') {
          setRemixMetadataStatus('A böngészős előnézet nem tudta elérni a metaadatot (CORS- vagy hálózati korlátozás). Az Android-verzióban is tesztelni kell.');
        } else {
          setRemixMetadataStatus(`A Remix metaadatai nem érhetők el: ${detail}`);
        }
        console.warn('Rádió69 Remix metaadat-lekérési hiba:', error);
      } finally {
        requestInProgress = false;
      }
    };

    void refreshRemixMetadata();
    const interval = setInterval(() => { void refreshRemixMetadata(); }, REMIX_METADATA_REFRESH_MS);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selectedRadioChannel, hasRadioSource, playedHistoryLoaded, radioStatus.playing]);

  // A Hits külön, elkülönített metaadat-lekérése. A Remix lekérdezését nem módosítja.
  useEffect(() => {
    if (selectedRadioChannel !== 'hits' || !hasRadioSource || !playedHistoryLoaded) return;

    let active = true;
    let requestInProgress = false;

    const refreshHitsMetadata = async () => {
      if (requestInProgress) return;
      requestInProgress = true;

      try {
        const response = await fetch(HITS_METADATA_URL, {
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        });

        if (!response.ok) {
          throw new Error(`A Hits metaadat-szerver HTTP ${response.status} hibát adott.`);
        }

        const payload: unknown = await response.json();
        const track = extractHitsTrackMetadata(payload);

        if (!active) return;

        if (!track) {
          setHitsMetadataStatus('A 7162-es JSON válaszában nem található felismerhető /teszt zeneszámadat.');
          return;
        }

        if (radioStatus.playing && lastRecordedHitsTitleRef.current !== track.rawTitle) {
          lastRecordedHitsTitleRef.current = track.rawTitle;
          recordPlayedTrack('hits', track);
        }
        setHitsTrack((current) => current?.rawTitle === track.rawTitle ? current : track);
        setHitsMetadataStatus(`Hits-adatok frissítve · ${new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'hu-HU')}`);
      } catch (error) {
        if (!active) return;
        const detail = error instanceof Error ? error.message : 'Ismeretlen hálózati hiba.';
        if (Platform.OS === 'web') {
          setHitsMetadataStatus('A böngészős előnézet nem tudta elérni a Hits metaadatát (CORS- vagy hálózati korlátozás). Az Android-verzióban kell tesztelni.');
        } else {
          setHitsMetadataStatus(`A Hits metaadatai nem érhetők el: ${detail}`);
        }
        console.warn('Rádió69 Hits metaadat-lekérési hiba:', error);
      } finally {
        requestInProgress = false;
      }
    };

    void refreshHitsMetadata();
    const interval = setInterval(() => { void refreshHitsMetadata(); }, HITS_METADATA_REFRESH_MS);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selectedRadioChannel, hasRadioSource, playedHistoryLoaded, radioStatus.playing]);

  // A Hits borítóképét külön keressük az előadó és a dalcím alapján.
  // Csak olyan találatot használunk, amelynél mindkettő egyezik.
  useEffect(() => {
    if (selectedRadioChannel !== 'hits' || !hitsTrack) {
      setHitsArtworkUrl(null);
      return;
    }

    let active = true;
    setHitsArtworkUrl(null);

    const normalizeSearchText = (value: string) => value
      .toLocaleLowerCase('hu-HU')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    const lookupHitsArtwork = async () => {
      try {
        const searchTerm = `${hitsTrack.artist} ${hitsTrack.title}`.trim();
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&entity=song&media=music&limit=10`;
        const response = await fetch(url);
        if (!response.ok) return;

        const data = await response.json() as {
          results?: Array<{
            artistName?: string;
            trackName?: string;
            artworkUrl600?: string;
            artworkUrl100?: string;
          }>;
        };

        const wantedArtist = normalizeSearchText(hitsTrack.artist);
        const wantedTitle = normalizeSearchText(hitsTrack.title);
        const results = Array.isArray(data.results) ? data.results : [];
        const matchingResult = results.find((result) => {
          const resultArtist = normalizeSearchText(result.artistName || '');
          const resultTitle = normalizeSearchText(result.trackName || '');
          const artistMatches = Boolean(resultArtist && wantedArtist && (
            resultArtist.includes(wantedArtist) || wantedArtist.includes(resultArtist)
          ));
          const titleMatches = Boolean(resultTitle && wantedTitle && (
            resultTitle.includes(wantedTitle) || wantedTitle.includes(resultTitle)
          ));
          return artistMatches && titleMatches;
        });

        const artwork = matchingResult?.artworkUrl600
          || matchingResult?.artworkUrl100?.replace('100x100bb', '600x600bb')
          || matchingResult?.artworkUrl100;

        if (active && artwork) {
          setHitsArtworkUrl(artwork);
          updatePlayedHistoryArtwork('hits', hitsTrack.rawTitle, artwork);
        }
      } catch (error) {
        console.warn('A Hits zeneszám borítóképének keresése nem sikerült:', error);
      }
    };

    void lookupHitsArtwork();
    return () => { active = false; };
  }, [selectedRadioChannel, hitsTrack?.rawTitle]);

  // Zeneszám-borítókép keresése. Ha nincs találat vagy a keresés nem sikerül,
  // a lejátszó a helyi Rádió69-logót használja tartalékként.
  useEffect(() => {
    if (selectedRadioChannel !== 'remix' || !remixTrack) {
      setRemixArtworkUrl(null);
      return;
    }

    let active = true;
    setRemixArtworkUrl(null);

    const lookupArtwork = async () => {
      try {
        const searchTerm = `${remixTrack.artist} ${remixTrack.title}`.trim();
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&entity=song&limit=1`;
        const response = await fetch(url);
        if (!response.ok) return;

        const data = await response.json() as {
          results?: Array<{ artworkUrl600?: string; artworkUrl100?: string }>;
        };
        const result = data.results?.[0];
        const artwork = result?.artworkUrl600
          || result?.artworkUrl100?.replace('100x100bb', '600x600bb')
          || result?.artworkUrl100;

        if (active && artwork) {
          setRemixArtworkUrl(artwork);
          updatePlayedHistoryArtwork('remix', remixTrack.rawTitle, artwork);
        }
      } catch (error) {
        console.warn('A zeneszám borítóképének keresése nem sikerült:', error);
      }
    };

    void lookupArtwork();
    return () => { active = false; };
  }, [selectedRadioChannel, remixTrack?.rawTitle]);

  // Active public polls are loaded from Supabase. One anonymous installation token
  // is retained locally so the database can enforce one vote per poll per install.
  useEffect(() => {
    if (tab !== 'community' || communitySection !== 'polls') return;

    let active = true;
    const loadPolls = async () => {
      setCommunityPollsLoading(true);
      setCommunityPollsError('');
      try {
        const visitorToken = await getCommunityVisitorToken();
        if (!active) return;
        setCommunityVisitorToken(visitorToken);

        const { data, error } = await supabase
          .from('radio69_polls')
          .select('id,title,description,created_at,options:radio69_poll_options(id,label,sort_order)')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(10);
        if (error) throw error;

        const polls = await Promise.all((data ?? []).map(async (rawPoll: any) => {
          const [resultsResponse, voteResponse] = await Promise.all([
            supabase.rpc('get_radio69_poll_results', { p_poll_id: rawPoll.id }),
            supabase.rpc('get_radio69_poll_my_vote', {
              p_poll_id: rawPoll.id,
              p_visitor_token: visitorToken,
            }),
          ]);
          if (resultsResponse.error) throw resultsResponse.error;
          if (voteResponse.error) throw voteResponse.error;

          const options: CommunityPollOption[] = Array.isArray(rawPoll.options) ? rawPoll.options : [];
          options.sort((a, b) => a.sort_order - b.sort_order);
          return {
            id: rawPoll.id,
            title: rawPoll.title,
            description: rawPoll.description || null,
            options,
            results: Array.isArray(resultsResponse.data) ? resultsResponse.data : [],
            myVote: typeof voteResponse.data === 'string' ? voteResponse.data : null,
          } as CommunityPoll;
        }));

        if (active) setCommunityPolls(polls);
      } catch (error) {
        if (!active) return;
        const detail = error instanceof Error ? error.message : 'Ismeretlen adatbázishiba.';
        console.error('A Rádió69 közösségi szavazások betöltése nem sikerült:', error);
        setCommunityPollsError(`A szavazásokat most nem sikerült betölteni. ${detail}`);
      } finally {
        if (active) setCommunityPollsLoading(false);
      }
    };

    void loadPolls();
    return () => { active = false; };
  }, [tab, communitySection, communityPollRefreshKey]);

  // Androidon a zárolt képernyő metaadatait is frissítjük, ha új dal érkezik.
  useEffect(() => {
    if (Platform.OS === 'web' || selectedRadioChannel !== 'remix' || !radioStatus.playing || !remixTrack) return;

    try {
      radioPlayer.setActiveForLockScreen(
        true,
        {
          title: remixTrack.title,
          artist: remixTrack.artist,
          albumTitle: 'Rádió69 Remix',
          artworkUrl: remixArtworkUrl || RADIO69_ARTWORK_URL,
        },
        {
          isLiveStream: true,
          showNextTrack: false,
          showPreviousTrack: false,
          showSeekBackward: false,
          showSeekForward: false,
        }
      );
    } catch (error) {
      console.warn('A zárolt képernyős zeneszámadatok frissítése nem sikerült:', error);
    }
  }, [radioPlayer, radioStatus.playing, selectedRadioChannel, remixTrack, remixArtworkUrl]);

  useEffect(() => {
    let mounted = true;

    const loadSavedShows = async () => {
      try {
        const stored = await AsyncStorage.getItem('radio69_saved_shows_v1');
        if (mounted && stored) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const validIds = parsed.filter((id): id is string => typeof id === 'string');
            setSavedIds(validIds);
          }
        }
      } catch (error) {
        console.error('A mentett kedvencek betöltése nem sikerült:', error);
      } finally {
        if (mounted) setSavedLoaded(true);
      }
    };

    void loadSavedShows();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!savedLoaded) return;

    AsyncStorage.setItem('radio69_saved_shows_v1', JSON.stringify(savedIds)).catch((error) => {
      console.error('A kedvencek mentése nem sikerült:', error);
    });
  }, [savedIds, savedLoaded]);

  useEffect(() => {
    let mounted = true;

    const loadNotificationPreferences = async () => {
      try {
        const stored = await AsyncStorage.getItem('radio69_notification_preferences_v1');
        if (mounted && stored) {
          const parsed: unknown = JSON.parse(stored);
          if (parsed && typeof parsed === 'object') {
            const value = parsed as Partial<NotificationPreferences>;
            setNotificationPreferences({
              articles: value.articles === true,
              shows: value.shows === true,
              importantNews: value.importantNews === true,
            });
          }
        }
      } catch (error) {
        console.error('Az értesítési beállítások betöltése nem sikerült:', error);
      } finally {
        if (mounted) setNotificationPreferencesLoaded(true);
      }
    };

    void loadNotificationPreferences();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!notificationPreferencesLoaded) return;

    AsyncStorage.setItem(
      'radio69_notification_preferences_v1',
      JSON.stringify(notificationPreferences)
    ).catch((error) => {
      console.error('Az értesítési beállítások mentése nem sikerült:', error);
    });
  }, [notificationPreferences, notificationPreferencesLoaded]);

  useEffect(() => {
    let mounted = true;

    const loadShowReminders = async () => {
      try {
        const stored = await AsyncStorage.getItem('radio69_show_reminders_v1');
        if (mounted && stored) {
          const parsed: unknown = JSON.parse(stored);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const validPreferences = Object.fromEntries(
              Object.entries(parsed as Record<string, unknown>)
                .filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean')
            );
            setShowReminders(validPreferences);
          }
        }
      } catch (error) {
        console.error('A műsoremlékeztetők betöltése nem sikerült:', error);
      } finally {
        if (mounted) setShowRemindersLoaded(true);
      }
    };

    void loadShowReminders();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!showRemindersLoaded) return;

    AsyncStorage.setItem('radio69_show_reminders_v1', JSON.stringify(showReminders)).catch((error) => {
      console.error('A műsoremlékeztetők mentése nem sikerült:', error);
    });
  }, [showReminders, showRemindersLoaded]);

  // A heti műsorrend központi Supabase-adatbázisból érkezik. Hálózati hiba
  // esetén a korábbi beépített alapműsorrend marad használatban.
  useEffect(() => {
    let mounted = true;
    let requestInProgress = false;

    const refreshWeeklySchedule = async () => {
      if (requestInProgress) return;
      requestInProgress = true;
      try {
        const latestSchedule = await fetchWeeklySchedule();
        if (mounted) {
          setWeeklySchedule(latestSchedule);
          setWeeklyScheduleMessage('');
        }
      } catch (error) {
        console.warn('A központi Rádió69 műsorrend nem tölthető be:', error);
        if (mounted) {
          setWeeklyScheduleMessage('A központi műsorrend most nem érhető el. A mentett alapműsorrendet mutatjuk.');
        }
      } finally {
        requestInProgress = false;
        if (mounted) setWeeklyScheduleLoaded(true);
      }
    };

    void refreshWeeklySchedule();
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void refreshWeeklySchedule();
    });

    return () => {
      mounted = false;
      appStateSubscription.remove();
    };
  }, []);

  // Android főképernyős widget: az aktuális és a következő műsor pillanatképét
  // frissítjük a központi műsorrend betöltésekor és az app előtérbe kerülésekor.
  useEffect(() => {
    if (Platform.OS !== 'android' || !weeklyScheduleLoaded) return;
    try {
      Radio69ScheduleWidget.updateSnapshot(getScheduleWidgetProps(weeklySchedule));
    } catch (error) {
      console.warn('A Rádió69 főképernyős widget frissítése nem sikerült:', error);
    }
  }, [weeklySchedule, weeklyScheduleLoaded]);

  // Régebbi verzióból megmaradt Dave Show-emlékeztető törlése.
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const removeLegacyDaveShowReminder = async () => {
      try {
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        const legacyReminders = scheduled.filter(
          (notification) => notification.content.data?.radio69ReminderKey === 'dave-show'
        );
        await Promise.all(
          legacyReminders.map((notification) =>
            Notifications.cancelScheduledNotificationAsync(notification.identifier)
          )
        );
      } catch (error) {
        console.warn('A korábbi Dave Show-emlékeztető törlése nem sikerült:', error);
      }
    };

    void removeLegacyDaveShowReminder();
  }, []);

  // Ha ez a készülék már regisztrált push tokent, a témakapcsolók módosítását
  // a szerveroldali Supabase-függvénybe is továbbítjuk.
  useEffect(() => {
    if (!notificationPreferencesLoaded) return;

    syncSavedPushTokenWithPreferences(notificationPreferences).catch((error) => {
      console.error('A telefonos értesítési beállítások szinkronizálása nem sikerült:', error);
    });
  }, [notificationPreferences, notificationPreferencesLoaded]);

  useEffect(() => {
    let mounted = true;
    const loadArticles = async () => {
      try {
        const result = await getPublishedArticles(50);
        if (mounted) {
          setArticles(result);
          setArticlesError(false);
        }
      } catch (error) {
        if (mounted) {
          setArticlesError(true);
          console.error('A Rádió69 cikkek betöltése nem sikerült:', error);
        }
      } finally {
        if (mounted) setArticlesLoading(false);
      }
    };
    void loadArticles();
    return () => { mounted = false; };
  }, []);

  const scheduledShows = useMemo(() => {
    const scheduleKeyByShowId: Record<string, string> = {
      top40: 'magyar-top40',
      zenedoboz: 'zenedoboz',
      zsivanyok: 'zsivanyok-podcast',
    };

    // A beépített műsorlista önálló alaplista: egy üres vagy átmenetileg
    // hiányos online műsorrend nem tüntetheti el a Népszerű műsorok kártyáit.
    // Ha van hozzájuk online időpont, azt használjuk; különben a beépített
    // műsor saját leírása és időpontja marad látható.
    return shows.map((show) => {
      if (show.id === 'live') return show;
      const scheduleKey = scheduleKeyByShowId[show.id];
      const scheduleItem = scheduleKey
        ? weeklySchedule.find((item) => item.id === scheduleKey)
        : undefined;

      if (!scheduleItem) return show;

      return {
        ...show,
        schedule: `${scheduleItem.day} · ${scheduleItem.time}`,
        description: scheduleItem.description || show.description,
      };
    });
  }, [weeklySchedule]);

  // A weboldalhoz hasonlóan a teljes hét egyetlen, görgethető listában jelenik meg.
  // A napok sorrendje hétfőtől vasárnapig tart, az egyes adások kezdési idő szerint rendezettek.
  const scheduleDayGroups = useMemo(
    () => SCHEDULE_DAYS.map((day) => ({
      ...day,
      items: weeklySchedule
        .filter((item) => typeof item.dayOfWeek === 'number' && item.dayOfWeek === day.dayOfWeek)
        .slice()
        .sort((a, b) => (a.startTime || a.time || '').localeCompare(b.startTime || b.time || '')),
    })),
    [weeklySchedule],
  );

  const savedShows = useMemo(() => scheduledShows.filter((show) => savedIds.includes(show.id)), [scheduledShows, savedIds]);

  const goToTab = (next: TabKey) => {
    setPlayerOpen(false);
    setAlarmClockOpen(false);
    setSelectedShow(null);
    setSelectedArticle(null);
    setTab(next);
  };

  const openShowSearch = () => {
    setSelectedShow(null);
    setSelectedArticle(null);
    setTab('waves');
    setShowSearchOpen(true);
  };

  const toggleSaved = (id: string) => {
    setSavedIds((current) => current.includes(id) ? current.filter((savedId) => savedId !== id) : [...current, id]);
  };

  const setSleepTimer = (minutes: number) => {
    setSleepTimerMinutes(minutes);
    setSleepTimerEndsAt(Date.now() + minutes * 60 * 1000);
    setSleepTimerRemainingSeconds(minutes * 60);
    setRadioMessage(`Az alvásidőzítő ${minutes} percre beállítva.`);
  };

  const cancelSleepTimer = () => {
    radioPlayer.volume = channelVolumes[selectedRadioChannel] ?? 0.8;
    setSleepTimerMinutes(null);
    setSleepTimerEndsAt(null);
    setSleepTimerRemainingSeconds(null);
    setRadioMessage('Az alvásidőzítő kikapcsolva.');
  };

  const startRadioChannel = async (channelId: RadioChannelId) => {
    const channel = RADIO_CHANNELS[channelId];
    playbackRequestedRef.current = true;
    reconnectAttemptsRef.current = 0;
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    setIsAutoReconnecting(false);
    setSelectedRadioChannel(channelId);
    setHasRadioSource(true);
    setRadioMessage(`${channel.name} betöltése…`);

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      });

      radioPlayer.volume = channelVolumes[channelId] ?? 0.8;
      radioPlayer.replace(channel.streamUrl);

      if (Platform.OS !== 'web') {
        try {
          radioPlayer.setActiveForLockScreen(
            true,
            {
              title: channel.name,
              artist: 'Rádió69',
              albumTitle: 'Élő online rádió',
              artworkUrl: RADIO69_ARTWORK_URL,
            },
            {
              isLiveStream: true,
              showNextTrack: false,
              showPreviousTrack: false,
              showSeekBackward: false,
              showSeekForward: false,
            }
          );
        } catch (lockScreenError) {
          console.warn('A zárolt képernyős vezérlés nem érhető el:', lockScreenError);
        }
      }

      radioPlayer.play();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ismeretlen lejátszási hiba.';
      setRadioMessage(`Nem sikerült elindítani: ${message}`);
      Alert.alert(translateUIString('Nem indult el a rádió', language), translateUIString(message, language));
    }
  };

  const changeRadioVolume = (nextValue: number) => {
    const nextVolume = Math.max(0, Math.min(1, nextValue));
    radioPlayer.volume = nextVolume;
    setChannelVolumes((current) => ({ ...current, [selectedRadioChannel]: nextVolume }));
  };

  const toggleRadioPlayback = () => {
    if (radioStatus.playing) {
      playbackRequestedRef.current = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      setIsAutoReconnecting(false);
      radioPlayer.pause();
      setRadioMessage('A lejátszás szünetel.');
      return;
    }

    if (hasRadioSource && !radioStatus.error) {
      playbackRequestedRef.current = true;
      reconnectAttemptsRef.current = 0;
      setIsAutoReconnecting(false);
      setRadioMessage('Kapcsolódás a Rádió69 adásához…');
      radioPlayer.play();
      return;
    }

    void startRadioChannel(selectedRadioChannel);
  };

  const closePlayer = () => {
    if (!playerOpen || playerClosingRef.current) return;
    playerClosingRef.current = true;
    Animated.timing(playerSlideAnim, {
      toValue: Dimensions.get('window').height,
      duration: 280,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setPlayerOpen(false);
      playerClosingRef.current = false;
    });
  };

  useEffect(() => {
    if (!playerOpen) return;
    playerClosingRef.current = false;
    Animated.spring(playerSlideAnim, {
      toValue: 0,
      damping: 28,
      stiffness: 220,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [playerOpen, playerSlideAnim]);

  useEffect(() => {
    if (!drivingModeOpen) return;
    const interval = setInterval(() => setDrivingModeClock(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, [drivingModeOpen]);

  useEffect(() => {
    if (!drivingModeOpen) return;
    drivingModeClosingRef.current = false;
    Animated.timing(drivingModeAnim, {
      toValue: 1,
      duration: 210,
      useNativeDriver: true,
    }).start();
  }, [drivingModeOpen, drivingModeAnim]);

  useEffect(() => {
    if (!alarmClockOpen || Platform.OS !== 'android') return;
    let active = true;
    const bridge = NativeModules.Radio69Alarm as Radio69AlarmBridge | undefined;
    const loadAlarmSettings = async () => {
      if (!bridge) {
        setAlarmClockMessage(language === 'en' ? 'The alarm module is not available in this installed app version.' : 'Az ébresztő modul ebben az alkalmazásverzióban nem érhető el.');
        return;
      }
      try {
        const [stored, permission] = await Promise.all([bridge.getAlarmState(), bridge.hasExactAlarmPermission()]);
        if (!active) return;
        if (stored && typeof stored === 'object') {
          setAlarmClockHour(Number.isInteger(stored.hour) ? stored.hour : 7);
          setAlarmClockMinute(Number.isInteger(stored.minute) ? stored.minute : 0);
          const savedDays = Array.isArray(stored.days) ? stored.days.filter((day) => Number.isInteger(day) && day >= 1 && day <= 7) : [];
          setAlarmClockDays(savedDays.length ? savedDays : (stored.enabled ? [] : [1, 2, 3, 4, 5]));
          setAlarmClockStation(stored.station === 'hits' ? 'hits' : 'remix');
          setAlarmClockFadeInSeconds([0, 15, 30, 60].includes(stored.fadeInSeconds) ? stored.fadeInSeconds : 30);
          setAlarmClockEnabled(Boolean(stored.enabled));
        }
        setAlarmClockExactPermission(Boolean(permission));
      } catch (error) {
        if (active) setAlarmClockMessage(error instanceof Error ? error.message : (language === 'en' ? 'Could not load alarm settings.' : 'Nem sikerült betölteni az ébresztő beállításait.'));
      }
    };
    void loadAlarmSettings();
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void loadAlarmSettings();
    });
    return () => { active = false; appStateSubscription.remove(); };
  }, [alarmClockOpen, language]);

  useEffect(() => {
    if (!playerOpen && !drivingModeOpen && !alarmClockOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (drivingModeOpen) {
        closeDrivingMode();
        return true;
      }
      if (playerOpen) {
        closePlayer();
        return true;
      }
      if (alarmClockOpen) {
        setAlarmClockOpen(false);
        setAlarmClockMessage('');
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [playerOpen, drivingModeOpen, alarmClockOpen]);

  const openDrivingMode = () => {
    drivingModeAnim.setValue(0);
    setDrivingModeOpen(true);
  };

  const closeDrivingMode = () => {
    if (!drivingModeOpen || drivingModeClosingRef.current) return;
    drivingModeClosingRef.current = true;
    Animated.timing(drivingModeAnim, {
      toValue: 0,
      duration: 170,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setDrivingModeOpen(false);
      drivingModeClosingRef.current = false;
    });
  };

  const openPlayer = (item: ShowItem = shows[0], autoStart = false) => {
    setPlayerItem(item);
    setPlayerOpen(true);
    if (autoStart) {
      void startRadioChannel(selectedRadioChannel);
    }
  };

  const openRadioChannel = (channelId: RadioChannelId) => {
    setSelectedShow(null);
    setSelectedArticle(null);
    setPlayerItem(shows[0]);
    setPlayerOpen(true);
    void startRadioChannel(channelId);
  };

  const openArticle = (article: RadioArticle) => {
    setSelectedShow(null);
    setSelectedArticle(article);
  };

  const getArticleImageUrl = (value: string | null | undefined) => {
    const image = String(value || '').trim();
    if (!image) return '';
    if (/^https?:\/\//i.test(image)) return image;
    if (image.startsWith('/')) return `https://radio69zsivanyok.hu${image}`;
    return `https://radio69zsivanyok.hu/${image}`;
  };

  const getArticleParagraphs = (article: RadioArticle) => {
    if (Array.isArray(article.body)) {
      return article.body.map((part: any) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') return String(part.text || part.content || part.paragraph || '');
        return '';
      }).filter(Boolean);
    }
    if (typeof article.body === 'string') return article.body.split(/\r?\n/).map((part) => part.trim()).filter(Boolean);
    return [];
  };

  const renderArticleCard = (article: RadioArticle) => {
    const imageUrl = getArticleImageUrl(article.image_url);
    return (
      <Pressable key={article.id} onPress={() => openArticle(article)} style={styles.articleCard}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.articleImage} resizeMode="cover" />
        ) : (
          <View style={[styles.articleImage, styles.articleImageFallback]}><Text style={styles.articleFallbackText}>69</Text></View>
        )}
        <View style={styles.articleInfo}>
          <Text style={styles.articleCategory} numberOfLines={1}>{article.category || 'RÁDIÓ69'}</Text>
          <Text style={styles.articleTitle} numberOfLines={2}>{article.title}</Text>
          <Text style={styles.articleExcerpt} numberOfLines={2}>{article.excerpt || article.intro || 'Olvasd el a teljes cikket a Rádió69 alkalmazásában.'}</Text>
        </View>
        <Text style={styles.articleArrow}>›</Text>
      </Pressable>
    );
  };

  const renderArticleDetail = () => {
    if (!selectedArticle) return null;
    const imageUrl = getArticleImageUrl(selectedArticle.image_url);
    const paragraphs = getArticleParagraphs(selectedArticle);
    const sources = Array.isArray(selectedArticle.sources) ? selectedArticle.sources : [];

    return (
      <>
        <Pressable onPress={() => setSelectedArticle(null)} style={styles.backButton}>
          <Text style={styles.backButtonText}>‹  Vissza a cikkekhez</Text>
        </Pressable>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.articleHeroImage} resizeMode="cover" />
        ) : (
          <View style={[styles.articleHeroImage, styles.articleHeroFallback]}><Text style={styles.articleFallbackText}>RÁDIÓ69</Text></View>
        )}
        <Text style={styles.articleDetailCategory}>{(selectedArticle.category || 'RÁDIÓ69').toLocaleUpperCase('hu-HU')}</Text>
        <Text style={styles.articleDetailTitle}>{selectedArticle.title}</Text>
        <Text style={styles.articleDetailMeta}>
          {selectedArticle.published_at ? `${selectedArticle.published_at}  ·  ` : ''}{language === 'en' ? `${(selectedArticle.read_time || '3 perc').replace(' perc', ' min')} read` : `${selectedArticle.read_time || '3 perc'} olvasás`}
        </Text>
        {selectedArticle.excerpt ? <Text style={styles.articleDetailExcerpt}>{selectedArticle.excerpt}</Text> : null}
        {selectedArticle.intro ? <Text style={styles.articleDetailIntro}>{selectedArticle.intro}</Text> : null}
        <View style={styles.articleDetailDivider} />
        {paragraphs.map((paragraph, index) => (
          <Text key={`${selectedArticle.id}-paragraph-${index}`} style={styles.articleBodyText}>{paragraph}</Text>
        ))}
        {!selectedArticle.intro && paragraphs.length === 0 ? <Text style={styles.articleBodyText}>A cikk teljes szövege jelenleg nem érhető el.</Text> : null}
        {selectedArticle.image_caption ? <Text style={styles.articleImageCaption}>{selectedArticle.image_caption}</Text> : null}
        {sources.length ? (
          <View style={styles.articleSourcesPanel}>
            <Text style={styles.articleSourcesTitle}>KAPCSOLÓDÓ FORRÁSOK</Text>
            {sources.map((source, index) => (
              <Pressable
                key={`${selectedArticle.id}-source-${index}`}
                onPress={() => {
                  if (source?.url) Linking.openURL(source.url).catch(() => Alert.alert(translateUIString('Nem sikerült megnyitni', language), translateUIString('A forrás hivatkozása most nem nyitható meg.', language)));
                }}
                style={styles.articleSourceRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.articleSourceLabel}>{source?.label || source?.url || 'Forrás'}</Text>
                  {source?.note ? <Text style={styles.articleSourceNote}>{source.note}</Text> : null}
                </View>
                <Text style={styles.articleSourceArrow}>↗</Text>
              </Pressable>
            ))}
            {selectedArticle.source_note ? <Text style={styles.articleSourceNote}>{selectedArticle.source_note}</Text> : null}
          </View>
        ) : null}
        <Pressable onPress={() => setSelectedArticle(null)} style={styles.articleBackBottom}>
          <Text style={styles.articleBackBottomText}>← Vissza a friss cikkekhez</Text>
        </Pressable>
      </>
    );
  };

  const renderLiveCard = (item: ShowItem) => (
    <Pressable key={item.id} onPress={() => setSelectedShow(item)} style={styles.liveCard}>
      <View style={styles.liveArtworkWrap}>
        {item.id === 'live' ? (
          <View style={styles.liveRadioCardArtwork}>
            <Image
              source={require('../../assets/images/icon.png')}
              style={styles.liveRadioCardArtworkImage}
              resizeMode="contain"
              accessibilityLabel="Rádió69 hivatalos logó"
            />
          </View>
        ) : (
          <Artwork item={item} height={160} />
        )}
        <Pressable onPress={(event) => { event.stopPropagation(); openPlayer(item, true); }} style={styles.cardPlayButton} accessibilityRole="button" accessibilityLabel="Lejátszó megnyitása">
          <Text style={styles.cardPlayGlyph}>▶</Text>
        </Pressable>
      </View>
      <View style={styles.liveCardInfo}>
        <Text style={styles.cardTitle} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.cardDescription} numberOfLines={2}>{item.description}</Text>
        <View style={styles.cardMetaRow}>
          <Text style={styles.cardMetaGlyph}>◖))</Text>
          <Text style={styles.cardMetaText}>{item.id === 'live' ? 'HAMAROSAN ÉLŐ ADÁS' : translateUIString(item.schedule, language).toLocaleUpperCase(language === 'en' ? 'en-US' : 'hu-HU')}</Text>
        </View>
      </View>
    </Pressable>
  );

  const renderRadioChannelCard = (channelId: RadioChannelId) => {
    const channel = RADIO_CHANNELS[channelId];

    return (
      <Pressable
        key={channel.id}
        onPress={() => openRadioChannel(channel.id)}
        style={styles.radioHomeCard}
        accessibilityRole="button"
        accessibilityLabel={`${channel.name} élő adás indítása`}
      >
        <View style={styles.radioHomeArtwork}>
          <Image
            source={require('../../assets/images/icon.png')}
            style={styles.radioHomeArtworkImage}
            resizeMode="contain"
            accessibilityLabel="Rádió69 hivatalos logó"
          />
          <View style={[styles.radioHomeAccent, { backgroundColor: channel.accent }]} />
        </View>
        <View style={styles.radioHomeCardInfo}>
          <Text style={styles.radioHomeCardTitle} numberOfLines={1}>{channel.name}</Text>
          <Text style={styles.radioHomeCardSubtitle} numberOfLines={2}>{channel.subtitle}</Text>
          <View style={styles.radioHomeCardAction}>
            <Text style={[styles.radioHomeCardPlay, { color: channel.accent }]}>▶</Text>
            <Text style={styles.radioHomeCardActionText}>HALLGATÁS</Text>
          </View>
        </View>
      </Pressable>
    );
  };

  const renderPopularRow = (item: ShowItem) => (
    <View key={item.id} style={styles.popularRow}>
      <Pressable onPress={() => setSelectedShow(item)} style={styles.popularMain}>
        <View style={styles.popularCover}><Artwork item={item} height={54} compact /></View>
        <View style={styles.popularInfo}>
          <Text style={styles.popularTitle} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.popularSubtitle} numberOfLines={1}>{item.category} · Rádió69</Text>
        </View>
      </Pressable>
      <Pressable onPress={() => toggleSaved(item.id)} style={styles.heartButton} hitSlop={8} accessibilityLabel="Kedvencekhez adás">
        <Text style={[styles.heartGlyph, savedIds.includes(item.id) && styles.heartGlyphActive]}>{savedIds.includes(item.id) ? '♥' : '♡'}</Text>
      </Pressable>
    </View>
  );

  const renderListenerStats = () => {
    const locale = language === 'en' ? 'en-US' : 'hu-HU';
    const total = listenerCounts.remix !== null && listenerCounts.hits !== null
      ? listenerCounts.remix + listenerCounts.hits
      : null;
    const formatCount = (value: number | null) => value === null ? '—' : value.toLocaleString(locale);
    return (
      <View style={styles.listenerStatsPanel}>
        <View style={styles.listenerStatsHeader}>
          <View style={styles.listenerStatsTitleWrap}>
            <View style={styles.listenerStatsLiveDot} />
            <Text style={styles.listenerStatsTitle}>ÉLŐ HALLGATOTTSÁG</Text>
          </View>
          <View style={styles.listenerStatsTotalWrap}>
            <Text style={styles.listenerStatsTotalLabel}>Összesen</Text>
            <Text style={styles.listenerStatsTotalValue}>{formatCount(total)}</Text>
          </View>
        </View>
        <View style={styles.listenerStatsChannels}>
          <View style={[styles.listenerStatsChannelCard, { borderColor: `${RADIO_CHANNELS.remix.accent}44` }]}>
            <Text style={[styles.listenerStatsChannelName, { color: RADIO_CHANNELS.remix.accent }]}>REMIX</Text>
            <Text style={styles.listenerStatsChannelValue}>{formatCount(listenerCounts.remix)}</Text>
          </View>
          <View style={[styles.listenerStatsChannelCard, { borderColor: `${RADIO_CHANNELS.hits.accent}44` }]}>
            <Text style={[styles.listenerStatsChannelName, { color: RADIO_CHANNELS.hits.accent }]}>HITS</Text>
            <Text style={styles.listenerStatsChannelValue}>{formatCount(listenerCounts.hits)}</Text>
          </View>
        </View>
        <Text style={styles.listenerStatsFooter}>
          {listenerCountsUpdatedAt
            ? `${translateUIString('Frissítve', language)} · ${new Date(listenerCountsUpdatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`
            : translateUIString('A hallgatószám most nem érhető el.', language)}
        </Text>
      </View>
    );
  };

  const renderHome = () => (
    <>
      <View style={styles.pageTopLine}>
        <WaveLogo />
        <View style={styles.headerActions}>
          <Pressable
            onPress={openShowSearch}
            style={styles.headerSearchButton}
            accessibilityRole="button"
            accessibilityLabel="Műsorok keresése"
          >
            <MagnifierIcon />
            <Text style={styles.headerSearchButtonText}>Keresés</Text>
          </Pressable>
          <Pressable onPress={() => goToTab('notifications')} style={styles.headerIconButton} accessibilityRole="button" accessibilityLabel="Értesítési beállítások">
            <Text style={styles.headerIcon}>♧</Text>
            <View style={styles.notificationDot} />
          </Pressable>
        </View>
      </View>
      <View style={styles.homeHero}>
        <View style={styles.homeHeroGlowPurple} />
        <View style={styles.homeHeroGlowCyan} />
        <View style={styles.homeHeroEyebrow}>
          <View style={styles.homeHeroDot} />
          <Text style={styles.homeHeroEyebrowText}>RÁDIÓ69 × ZSIVÁNYOK PODCAST</Text>
        </View>
        <Text style={styles.homeHeroTitle}>Történetek,</Text>
        <Text style={styles.homeHeroAccentTitle}>amik összehoznak.</Text>
        <Text style={styles.homeHeroDescription}>
          Műsorinfók, zenei ajánlók és a Zsiványok Podcast kulisszái – minden egy helyen.
        </Text>
        <View style={styles.homeHeroProof}>
          <Text style={styles.homeHeroProofMark}>✦</Text>
          <Text style={styles.homeHeroProofText}>Két világ, egy közösség.</Text>
        </View>
      </View>
      <SectionHeading title="Élő adás" actionLabel="Összes" onMore={() => goToTab('waves')} />
      <View style={styles.radioHomeCards}>
        {(['remix', 'hits'] as const).map(renderRadioChannelCard)}
      </View>
      {renderListenerStats()}
      <SectionHeading title="Heti műsorrend" actionLabel="Teljes műsorrend" onMore={() => goToTab('schedule')} />
      <View style={styles.schedulePreviewGroup}>
        {weeklySchedule.slice(0, 2).map((item) => (
          <Pressable key={item.id} onPress={() => goToTab('schedule')} style={styles.schedulePreviewRow}>
            <View style={styles.schedulePreviewDay}><Text style={styles.schedulePreviewDayText}>{item.day.toUpperCase()}</Text></View>
            <View style={styles.schedulePreviewInfo}>
              <Text style={styles.schedulePreviewTitle}>{item.name}</Text>
              <Text style={styles.schedulePreviewTime}>{item.time}</Text>
            </View>
            <Text style={styles.showChevron}>›</Text>
          </Pressable>
        ))}
      </View>
      <SectionHeading title="Népszerű műsorok" actionLabel="Összes" onMore={() => goToTab('waves')} />
      <View style={styles.popularList}>{scheduledShows.filter((show) => show.id !== 'live').slice(0, 3).map(renderPopularRow)}</View>
      <SectionHeading title="Friss cikkek" actionLabel="Összes" onMore={() => goToTab('articles')} />
      {articlesLoading ? (
        <View style={styles.articlesLoading}>
          <ActivityIndicator size="small" color={C.purpleBright} />
          <Text style={styles.articlesStatus}>Cikkek betöltése…</Text>
        </View>
      ) : articlesError ? (
        <View style={styles.articlesMessage}><Text style={styles.articlesStatus}>A friss cikkeket most nem sikerült betölteni.</Text></View>
      ) : articles.length ? (
        <View style={styles.articlesList}>{articles.slice(0, 5).map(renderArticleCard)}</View>
      ) : (
        <View style={styles.articlesMessage}><Text style={styles.articlesStatus}>Jelenleg nincs megjeleníthető friss cikk.</Text></View>
      )}
      <View style={styles.footer}>
        <Text style={styles.footerBrand}>RÁDIÓ69</Text>
        <Text style={styles.footerText}>Őszinte sztorik. Zsivány hangulat.</Text>
      </View>
    </>
  );

  const renderWaves = () => {
    const searchTerm = showSearchQuery.trim().toLocaleLowerCase('hu-HU');
    const filtered = scheduledShows.filter((item) => {
      const matchesCategory = showFilter === 'Mind'
        ? true
        : showFilter === 'Élő adás'
          ? item.variant === 'live'
          : showFilter === 'Zenei műsorok'
            ? item.variant === 'music'
            : showFilter === 'Slágerlista'
              ? item.variant === 'top40'
              : item.variant === 'podcast';
      const searchableText = `${item.name} ${item.category} ${item.description}`.toLocaleLowerCase('hu-HU');
      return matchesCategory && (!searchTerm || searchableText.includes(searchTerm));
    });
    return (
      <>
        <View style={styles.pageTopLine}>
          <WaveLogo />
          <Pressable
            onPress={() => {
              setShowSearchOpen((current) => !current);
              if (showSearchOpen) setShowSearchQuery('');
            }}
            style={[styles.headerSearchButton, showSearchOpen && styles.headerSearchButtonActive]}
            accessibilityRole="button"
            accessibilityLabel={showSearchOpen ? 'Keresés bezárása' : 'Műsorok keresése'}
          >
            {showSearchOpen ? <Text style={styles.searchCloseGlyph}>×</Text> : <MagnifierIcon />}
            <Text style={styles.headerSearchButtonText}>{showSearchOpen ? 'Bezárás' : 'Keresés'}</Text>
          </Pressable>
        </View>
        <Text style={styles.pageTitle}>Műsorok</Text>
        <Text style={styles.pageSubtitle}>Fedezd fel a Rádió69 műsorait és podcastjait.</Text>
        {showSearchOpen ? (
          <View style={styles.searchBar}>
            <MagnifierIcon small />
            <TextInput
              value={showSearchQuery}
              onChangeText={setShowSearchQuery}
              placeholder="Műsor keresése…"
              placeholderTextColor={C.dim}
              autoCorrect={false}
              returnKeyType="search"
              style={styles.searchInput}
              accessibilityLabel="Műsor keresése"
            />
            {showSearchQuery.length > 0 ? (
              <Pressable onPress={() => setShowSearchQuery('')} style={styles.searchClearButton} accessibilityLabel="Keresés törlése">
                <Text style={styles.searchClearText}>×</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <SectionHeading title="Kategóriák" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoryScroll}
          contentContainerStyle={styles.filterRow}
        >
          {(['Mind', 'Élő adás', 'Zenei műsorok', 'Slágerlista', 'Podcastok'] as const).map((filter) => (
            <Pressable key={filter} onPress={() => setShowFilter(filter)} style={[styles.filterChip, showFilter === filter && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, showFilter === filter && styles.filterChipTextActive]}>{filter}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <SectionHeading title={`Műsorok · ${filtered.length}`} />
        {filtered.length ? filtered.map((item) => (
          <Pressable key={item.id} onPress={() => setSelectedShow(item)} style={styles.showListCard}>
            <View style={styles.showListArtwork}><Artwork item={item} height={84} compact /></View>
            <View style={styles.showListInfo}>
              <Text style={styles.showCategory}>{item.category}</Text>
              <Text style={styles.showListTitle}>{item.name}</Text>
              <Text style={styles.showListDescription} numberOfLines={2}>{item.description}</Text>
              <Text style={styles.showSchedule}>{item.schedule}</Text>
            </View>
            <Text style={styles.showChevron}>›</Text>
          </Pressable>
        )) : (
          <View style={styles.searchEmpty}>
            <Text style={styles.searchEmptyTitle}>Nincs találat</Text>
            <Text style={styles.searchEmptyText}>Próbálj másik műsornevet vagy keresőkifejezést.</Text>
          </View>
        )}
      </>
    );
  };

  const renderSaved = () => (
    <>
      <View style={styles.pageTopLine}>
        <WaveLogo />
        <Text style={styles.savedCount}>{savedIds.length} mentett</Text>
      </View>
      <Text style={styles.pageTitle}>Kedvencek</Text>
      <Text style={styles.pageSubtitle}>Itt találod az elmentett műsoraidat.</Text>
      {!savedLoaded ? (
        <View style={styles.articlesLoading}>
          <ActivityIndicator size="small" color={C.purpleBright} />
          <Text style={styles.articlesStatus}>Kedvencek betöltése…</Text>
        </View>
      ) : savedShows.length ? savedShows.map(renderPopularRow) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyHeart}>♡</Text>
          <Text style={styles.emptyTitle}>Még nincs kedvenced</Text>
          <Text style={styles.emptyText}>A műsorok melletti szívvel elmentheted a kedvenceidet, hogy később könnyen megtaláld őket.</Text>
          <Pressable onPress={() => goToTab('waves')} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Műsorok felfedezése</Text></Pressable>
        </View>
      )}
    </>
  );

  const renderHistory = () => {
    const channelItems = playedHistory
      .filter((item) => item.channelId === historyChannel)
      .sort((a, b) => b.playedAt - a.playedAt);
    const clearSelectedHistory = () => {
      const channelName = RADIO_CHANNELS[historyChannel].name;
      Alert.alert(
        language === 'en' ? 'Clear history' : 'Előzmények törlése',
        language === 'en'
          ? `Are you sure you want to clear the previously played tracks from ${channelName}?`
          : `Biztosan törlöd a ${channelName} korábban játszott zeneszámait?`,
        [
          { text: language === 'en' ? 'Cancel' : 'Mégse', style: 'cancel' },
          {
            text: language === 'en' ? 'Delete' : 'Törlés',
            style: 'destructive',
            onPress: () => {
              const next = playedHistoryRef.current.filter((item) => item.channelId !== historyChannel);
              playedHistoryRef.current = next;
              setPlayedHistory(next);
            },
          },
        ],
      );
    };

    return (
      <>
        <View style={styles.pageTopLine}>
          <WaveLogo />
          <Text style={styles.menuTopEyebrow}>RÁDIÓ69 · ZENEELŐZMÉNYEK</Text>
        </View>
        <Pressable onPress={() => goToTab('more')} style={styles.backButton}>
          <Text style={styles.backButtonText}>‹  Vissza a menühöz</Text>
        </Pressable>
        <Text style={styles.pageTitle}>Korábban játszott zenék</Text>
        <Text style={styles.pageSubtitle}>Itt találod a Remix és a Hits rádió legutóbb felismert zeneszámait. Csatornánként az utolsó 20 számot őrizzük meg ezen a készüléken.</Text>

        <View style={styles.historyChannelRow}>
          {(['remix', 'hits'] as const).map((channelId) => {
            const count = playedHistory.filter((item) => item.channelId === channelId).length;
            const active = historyChannel === channelId;
            return (
              <Pressable
                key={channelId}
                onPress={() => setHistoryChannel(channelId)}
                style={[styles.historyChannelButton, active && styles.historyChannelButtonActive, { borderColor: active ? `${RADIO_CHANNELS[channelId].accent}90` : C.line }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.historyChannelButtonText, active && styles.historyChannelButtonTextActive, active && { color: RADIO_CHANNELS[channelId].accent }]}>
                  {channelId === 'remix' ? 'REMIX' : 'HITS'}
                </Text>
                <Text style={styles.historyChannelCount}>{count} / 20</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.historyListHeading}>
          <Text style={styles.sectionTitle}>Legutóbbi zeneszámok</Text>
          <Pressable onPress={clearSelectedHistory} disabled={channelItems.length === 0} style={styles.historyClearButton}>
            <Text style={[styles.historyClearButtonText, channelItems.length === 0 && styles.historyDisabledText]}>Előzmények törlése</Text>
          </Pressable>
        </View>

        {!playedHistoryLoaded ? (
          <View style={styles.articlesLoading}>
            <ActivityIndicator size="small" color={C.purpleBright} />
            <Text style={styles.articlesStatus}>Előzmények betöltése…</Text>
          </View>
        ) : channelItems.length ? (
          <View style={styles.historyTrackList}>
            {channelItems.map((item, index) => (
              <View key={item.id || `${item.channelId}-${item.rawTitle}-${item.playedAt}`} style={styles.historyTrackRow}>
                <View style={styles.historyTrackArtworkWrap}>
                  <Image
                    source={item.artworkUrl ? { uri: item.artworkUrl } : require('../../assets/images/icon.png')}
                    style={styles.historyTrackArtwork}
                    resizeMode={item.artworkUrl ? 'cover' : 'contain'}
                    accessibilityLabel={`${item.title} borítóképe`}
                  />
                </View>
                <View style={styles.historyTrackInfo}>
                  <Text style={styles.historyTrackTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.historyTrackArtist} numberOfLines={1}>{item.artist}</Text>
                  <Text style={styles.historyTrackDate}>{new Date(item.playedAt).toLocaleString(language === 'en' ? 'en-US' : 'hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>
                </View>
                <Text style={styles.historyTrackNumber}>{String(index + 1).padStart(2, '0')}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.historyEmptyState}>
            <Text style={styles.historyEmptyGlyph}>♫</Text>
            <Text style={styles.historyEmptyTitle}>Még nincsenek zeneszámok</Text>
            <Text style={styles.historyEmptyText}>Hallgasd a {RADIO_CHANNELS[historyChannel].name} adását, és a felismert dalok automatikusan megjelennek itt.</Text>
          </View>
        )}
        <Text style={styles.historyFootnote}>Az előzmények helyben, ezen a telefonon tárolódnak. Nem osztjuk meg őket másokkal.</Text>
      </>
    );
  };

  const renderArticles = () => {
    const searchTerm = articleSearchQuery.trim().toLocaleLowerCase('hu-HU');
    const filteredArticles = articles.filter((article) => {
      const matchesCategory = articleFilter === 'Mind' || (article.category || 'Egyéb') === articleFilter;
      const searchableText = `${article.title} ${article.category || ''} ${article.tag || ''} ${article.excerpt || ''} ${article.intro || ''}`.toLocaleLowerCase('hu-HU');
      return matchesCategory && (!searchTerm || searchableText.includes(searchTerm));
    });
    const categories = ['Mind', ...Array.from(new Set(articles.map((article) => (article.category || '').trim()).filter(Boolean)))];

    return (
      <>
        <View style={styles.pageTopLine}>
          <WaveLogo />
          <Pressable
            onPress={() => {
              setArticleSearchOpen((current) => !current);
              if (articleSearchOpen) setArticleSearchQuery('');
            }}
            style={[styles.headerSearchButton, articleSearchOpen && styles.headerSearchButtonActive]}
            accessibilityRole="button"
            accessibilityLabel={articleSearchOpen ? 'Cikkkeresés bezárása' : 'Cikkek keresése'}
          >
            {articleSearchOpen ? <Text style={styles.searchCloseGlyph}>×</Text> : <MagnifierIcon />}
            <Text style={styles.headerSearchButtonText}>{articleSearchOpen ? 'Bezárás' : 'Keresés'}</Text>
          </Pressable>
        </View>
        <Text style={styles.pageTitle}>Hírek és cikkek</Text>
        <Text style={styles.pageSubtitle}>Olvasd el a Rádió69 legfrissebb történeteit és híreit.</Text>
        {articleSearchOpen ? (
          <View style={styles.searchBar}>
            <MagnifierIcon small />
            <TextInput
              value={articleSearchQuery}
              onChangeText={setArticleSearchQuery}
              placeholder="Cikk keresése…"
              placeholderTextColor={C.dim}
              autoCorrect={false}
              returnKeyType="search"
              style={styles.searchInput}
              accessibilityLabel="Cikk keresése"
            />
            {articleSearchQuery.length > 0 ? (
              <Pressable onPress={() => setArticleSearchQuery('')} style={styles.searchClearButton} accessibilityLabel="Keresés törlése">
                <Text style={styles.searchClearText}>×</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <SectionHeading title="Kategóriák" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll} contentContainerStyle={styles.filterRow}>
          {categories.map((category) => (
            <Pressable key={category} onPress={() => setArticleFilter(category)} style={[styles.filterChip, articleFilter === category && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, articleFilter === category && styles.filterChipTextActive]}>{category}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <SectionHeading title={`Cikkek · ${filteredArticles.length}`} />
        {articlesLoading ? (
          <View style={styles.articlesLoading}>
            <ActivityIndicator size="small" color={C.purpleBright} />
            <Text style={styles.articlesStatus}>Cikkek betöltése…</Text>
          </View>
        ) : articlesError ? (
          <View style={styles.articlesMessage}><Text style={styles.articlesStatus}>A cikkeket most nem sikerült betölteni.</Text></View>
        ) : filteredArticles.length ? (
          <View style={styles.articlesList}>{filteredArticles.map(renderArticleCard)}</View>
        ) : (
          <View style={styles.searchEmpty}>
            <Text style={styles.searchEmptyTitle}>Nincs találat</Text>
            <Text style={styles.searchEmptyText}>Próbálj másik keresőkifejezést vagy válassz másik kategóriát.</Text>
          </View>
        )}
      </>
    );
  };

  const openExternalLink = (url: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert(translateUIString('Nem sikerült megnyitni', language), translateUIString('Ellenőrizd az internetkapcsolatot, majd próbáld újra.', language));
    });
  };

  const updateNotificationPreference = (key: NotificationPreferenceKey, value: boolean) => {
    setNotificationPreferences((current) => ({ ...current, [key]: value }));
  };

  const setAllNotificationPreferences = (value: boolean) => {
    setNotificationPreferences({ articles: value, shows: value, importantNews: value });
  };

  const cancelScheduledShowReminder = async (reminderKey: ShowReminderKey) => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const matching = scheduled.filter((notification) =>
      notification.content.data?.radio69ReminderKey === reminderKey
    );
    await Promise.all(
      matching.map((notification) =>
        Notifications.cancelScheduledNotificationAsync(notification.identifier)
      )
    );
  };

  const toggleShowReminder = async (reminderKey: ShowReminderKey, enabled: boolean) => {
    if (Platform.OS === 'web') {
      setShowReminderMessage('A műsoremlékeztetőket telepített Android- vagy iPhone-alkalmazásban lehet aktiválni.');
      return;
    }

    const scheduleItem = weeklySchedule.find((item) => item.reminderKey === reminderKey);
    if (!scheduleItem || typeof scheduleItem.reminderWeekday !== 'number' ||
      typeof scheduleItem.reminderHour !== 'number' || typeof scheduleItem.reminderMinute !== 'number') {
      setShowReminderMessage('Ehhez a műsorhoz nincs pontos heti kezdési időpont.');
      return;
    }

    setReminderBusyKey(reminderKey);
    setShowReminderMessage('');

    try {
      if (!enabled) {
        await cancelScheduledShowReminder(reminderKey);
        setShowReminders((current) => ({ ...current, [reminderKey]: false }));
        setShowReminderMessage(`A(z) ${scheduleItem.name} emlékeztetője kikapcsolva.`);
        return;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(SHOW_REMINDER_CHANNEL_ID, {
          name: language === 'en' ? 'Show reminders' : 'Műsoremlékeztetők',
          importance: Notifications.AndroidImportance.DEFAULT,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#B58AFF',
        });
      }

      let permission = await Notifications.getPermissionsAsync() as unknown as { granted: boolean };
      if (!permission.granted) {
        permission = await Notifications.requestPermissionsAsync() as unknown as { granted: boolean };
      }
      if (!permission.granted) {
        setShowReminderMessage('Az értesítési engedélyt nem kaptuk meg. A telefon beállításaiban engedélyezheted.');
        return;
      }

      // A tényleges heti értesítést a szinkronizáló effect állítja be a
      // Supabase-ben tárolt kezdési idő és emlékeztető-előidő alapján.
      setShowReminders((current) => ({ ...current, [reminderKey]: true }));
      const lead = scheduleItem.reminderLeadMinutes ?? 15;
      setShowReminderMessage(language === 'en'
        ? `Enabled: every ${translateUIString(scheduleItem.day, 'en')}, ${lead} minutes before the start.`
        : `Bekapcsolva: minden héten ${scheduleItem.day.toLocaleLowerCase('hu-HU')}, ${lead} perccel a kezdés előtt.`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Ismeretlen értesítési hiba.';
      console.error('A műsoremlékeztető beállítása nem sikerült:', error);
      setShowReminderMessage(`Nem sikerült beállítani az emlékeztetőt: ${detail}`);
    } finally {
      setReminderBusyKey(null);
    }
  };

  // Az aktív műsoremlékeztetőket minden heti idősávra külön ütemezzük.
  // Egy műsor több napon/időpontban is szerepelhet, ezért előbb egyszer
  // töröljük a korábbi saját értesítéseket, majd az összes aktív idősávot felvesszük.
  useEffect(() => {
    if (Platform.OS === 'web' || !weeklyScheduleLoaded || !showRemindersLoaded) return;

    let cancelled = false;
    const syncScheduledShowReminders = async () => {
      const desiredItems = weeklySchedule.filter((item) =>
        item.reminderKey &&
        showReminders[item.reminderKey] === true &&
        item.reminderEnabled !== false &&
        typeof item.reminderWeekday === 'number' &&
        typeof item.reminderHour === 'number' &&
        typeof item.reminderMinute === 'number'
      );
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();

      // Csak a Rádió69 műsoremlékeztetőit kezeljük, más értesítésekhez nem nyúlunk.
      const existingShowReminders = scheduled.filter((notification) =>
        typeof notification.content.data?.radio69ReminderKey === 'string'
      );
      await Promise.all(existingShowReminders.map((notification) =>
        Notifications.cancelScheduledNotificationAsync(notification.identifier)
      ));

      if (cancelled || !desiredItems.length) return;

      const permission = await Notifications.getPermissionsAsync();
      if (permission.status !== 'granted') return;

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(SHOW_REMINDER_CHANNEL_ID, {
          name: language === 'en' ? 'Show reminders' : 'Műsoremlékeztetők',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#B58AFF',
        });
      }

      for (const item of desiredItems) {
        if (cancelled) return;
        if (!item.reminderKey ||
          typeof item.reminderWeekday !== 'number' ||
          typeof item.reminderHour !== 'number' ||
          typeof item.reminderMinute !== 'number') continue;

        const lead = Math.max(0, item.reminderLeadMinutes ?? 15);
        await Notifications.scheduleNotificationAsync({
          content: {
            title: language === 'en' ? `Coming up: ${item.name}` : `Hamarosan kezdődik: ${item.name}`,
            body: language === 'en'
              ? `Starts in ${lead} minutes on Rádió69. Start time: ${item.startTime || item.time}.`
              : `${lead} perc múlva kezdődik a Rádió69-en. Kezdés: ${item.startTime || item.time}.`,
            sound: 'default',
            data: {
              radio69ReminderKey: item.reminderKey,
              radio69ScheduleItemId: item.id,
              screen: 'schedule',
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: item.reminderWeekday,
            hour: item.reminderHour,
            minute: item.reminderMinute,
            channelId: SHOW_REMINDER_CHANNEL_ID,
          },
        });
      }
    };

    void syncScheduledShowReminders().catch((error) => {
      console.warn('A műsoremlékeztetők szinkronizálása nem sikerült:', error);
    });

    return () => { cancelled = true; };
  }, [weeklySchedule, weeklyScheduleLoaded, showReminders, showRemindersLoaded, language]);

  const activatePushNotifications = async () => {
    if (!notificationPreferencesLoaded) {
      setPushRegistrationMessage('A beállítások még töltődnek. Próbáld újra egy pillanat múlva.');
      return;
    }

    if (!Object.values(notificationPreferences).some(Boolean)) {
      setPushRegistrationMessage('Először kapcsolj be legalább egy értesítési témát.');
      return;
    }

    setPushRegistrationBusy(true);
    setPushRegistrationMessage('Értesítési regisztráció folyamatban…');

    try {
      const result = await registerAndSavePushNotificationsAsync(notificationPreferences);

      if (result.status === 'registered') {
        setPushRegistrationMessage('Sikeres regisztráció! Ez a telefon megkapja a kiválasztott Rádió69-es értesítéseket.');
      } else if (result.status === 'web') {
        setPushRegistrationMessage('A böngészős előnézetben nem lehet telefonos push tokent regisztrálni. Ehhez Android- vagy iPhone-fejlesztői verzió szükséges.');
      } else if (result.status === 'simulator') {
        setPushRegistrationMessage('A push értesítések regisztrálásához valódi Android- vagy iPhone-készülékre van szükség.');
      } else {
        setPushRegistrationMessage('Az értesítési engedélyt nem kaptuk meg. A telefon beállításaiban később is engedélyezheted.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ismeretlen hiba történt.';
      console.error('A mobilos push regisztráció nem sikerült:', error);
      setPushRegistrationMessage(`A regisztráció nem sikerült: ${message}`);
    } finally {
      setPushRegistrationBusy(false);
    }
  };

  const renderNotifications = () => {
    const options: Array<{
      key: NotificationPreferenceKey;
      icon: string;
      title: string;
      description: string;
    }> = [
      {
        key: 'articles',
        icon: '▤',
        title: 'Új cikkek',
        description: 'Értesítés, amikor új cikk jelenik meg a Rádió69 weboldalán.',
      },
      {
        key: 'shows',
        icon: '♫',
        title: 'Műsorok és adások',
        description: 'Hírek a ZeneDobozról, a Magyar TOP40-ről és más műsorokról.',
      },
      {
        key: 'importantNews',
        icon: '✦',
        title: 'Fontos rádiós hírek',
        description: 'Kiemelt bejelentések és fontos Rádió69-es információk.',
      },
    ];

    const allEnabled = Object.values(notificationPreferences).every(Boolean);

    return (
      <>
        <View style={styles.pageTopLine}>
          <WaveLogo />
          <Text style={styles.menuTopEyebrow}>RÁDIÓ69 · BEÁLLÍTÁSOK</Text>
        </View>
        <Pressable onPress={() => goToTab('more')} style={styles.backButton}>
          <Text style={styles.backButtonText}>‹  Vissza a menühöz</Text>
        </Pressable>
        <Text style={styles.pageTitle}>Értesítések</Text>
        <Text style={styles.pageSubtitle}>Válaszd ki, milyen Rádió69-es hírekről szeretnél értesítést kapni.</Text>

        <View style={styles.notificationIntroCard}>
          <View style={styles.notificationIntroIcon}>
            <Text style={styles.notificationIntroGlyph}>♧</Text>
          </View>
          <View style={styles.notificationIntroTextWrap}>
            <Text style={styles.notificationIntroTitle}>Te döntöd el, mi érdekel</Text>
            <Text style={styles.notificationIntroText}>A témaköröket bármikor szabadon be- és kikapcsolhatod.</Text>
          </View>
        </View>

        <View style={styles.notificationHistorySection}>
          <View style={styles.notificationHistoryHeadingRow}>
            <View style={styles.notificationHistoryHeadingText}>
              <Text style={styles.notificationHistoryEyebrow}>Értesítési előzmények</Text>
              <Text style={styles.notificationHistoryCount}>
                {language === 'en'
                  ? `${notificationHistory.filter((item) => !item.read).length} · Unread`
                  : `${notificationHistory.filter((item) => !item.read).length} · Olvasatlan`}
              </Text>
            </View>
            {notificationHistory.some((item) => !item.read) ? (
              <Pressable onPress={markAllNotificationHistoryRead} style={styles.notificationHistoryAction}>
                <Text style={styles.notificationHistoryActionText}>Mindet olvasottnak jelöl</Text>
              </Pressable>
            ) : null}
          </View>
          {notificationHistoryLoaded ? (
            notificationHistory.length ? (
              <View style={styles.notificationHistoryList}>
                {notificationHistory.slice(0, 20).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => markNotificationHistoryRead(item.id)}
                    style={[styles.notificationHistoryItem, !item.read && styles.notificationHistoryItemUnread]}
                    accessibilityRole="button"
                  >
                    <View style={[styles.notificationHistoryStatusDot, !item.read && styles.notificationHistoryStatusDotUnread]} />
                    <View style={styles.notificationHistoryItemText}>
                      <Text style={styles.notificationHistoryItemTitle}>{item.title}</Text>
                      {item.body ? <Text style={styles.notificationHistoryItemBody}>{item.body}</Text> : null}
                      <Text style={styles.notificationHistoryItemDate}>
                        {new Date(item.receivedAt).toLocaleString(language === 'en' ? 'en-US' : 'hu-HU')}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={styles.notificationHistoryEmpty}>Még nincs megjeleníthető értesítés.</Text>
            )
          ) : (
            <View style={styles.notificationHistoryLoading}><ActivityIndicator color={C.purpleBright} size="small" /></View>
          )}
          <Text style={styles.notificationHistoryFootnote}>Az előzmények az alkalmazásban előtérben érkező vagy megnyitott értesítéseket tartalmazzák.</Text>
          {notificationHistory.length ? (
            <Pressable onPress={clearNotificationHistory} style={styles.notificationHistoryClearButton}>
              <Text style={styles.notificationHistoryClearText}>Előzmények törlése</Text>
            </Pressable>
          ) : null}
        </View>

        <SectionHeading title="Értesítési témák" />
        <View style={styles.notificationSettingsGroup}>
          {options.map((option, index) => (
            <View
              key={option.key}
              style={[
                styles.notificationSettingRow,
                index === options.length - 1 && styles.notificationSettingRowLast,
              ]}
            >
              <View style={styles.notificationSettingIcon}>
                <Text style={styles.notificationSettingGlyph}>{option.icon}</Text>
              </View>
              <View style={styles.notificationSettingTextWrap}>
                <Text style={styles.notificationSettingTitle}>{option.title}</Text>
                <Text style={styles.notificationSettingDescription}>{option.description}</Text>
              </View>
              <Switch
                value={notificationPreferences[option.key]}
                onValueChange={(value) => updateNotificationPreference(option.key, value)}
                trackColor={{ false: '#39344B', true: 'rgba(181,138,255,0.78)' }}
                thumbColor={notificationPreferences[option.key] ? '#F0E8FF' : '#B8B3C5'}
                ios_backgroundColor="#39343D"
                accessibilityLabel={`${option.title} értesítés`}
              />
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => setAllNotificationPreferences(!allEnabled)}
          style={styles.notificationAllButton}
        >
          <Text style={styles.notificationAllButtonText}>
            {allEnabled ? 'Összes értesítés kikapcsolása' : 'Minden értesítés bekapcsolása'}
          </Text>
        </Pressable>

        <Pressable
          onPress={activatePushNotifications}
          disabled={pushRegistrationBusy}
          style={[styles.notificationActivateButton, pushRegistrationBusy && styles.notificationActivateButtonDisabled]}
          accessibilityRole="button"
        >
          {pushRegistrationBusy ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.notificationActivateButtonGlyph}>♧</Text>
          )}
          <Text style={styles.notificationActivateButtonText}>
            {pushRegistrationBusy ? 'Regisztráció folyamatban…' : 'Telefonos értesítések aktiválása'}
          </Text>
        </Pressable>
        {pushRegistrationMessage ? (
          <Text style={styles.notificationRegistrationMessage}>{pushRegistrationMessage}</Text>
        ) : null}

        <View style={styles.notificationNotice}>
          <Text style={styles.notificationNoticeTitle}>Fontos tudnivaló</Text>
          <Text style={styles.notificationNoticeText}>
            A témaválasztásaid automatikusan mentődnek. A telefonos push regisztrációhoz telepített Android- vagy iPhone-fejlesztői verzió szükséges; a böngészős előnézetben ez a funkció nem aktiválható.
          </Text>
        </View>
        <Text style={styles.notificationSavedHint}>
          {notificationPreferencesLoaded ? 'A beállítások automatikusan mentődnek.' : 'Beállítások betöltése…'}
        </Text>
      </>
    );
  };

  const renderSchedule = () => (
    <>
      <View style={styles.pageTopLine}>
        <WaveLogo />
        <Text style={styles.menuTopEyebrow}>RÁDIÓ69 · HETI PROGRAM</Text>
      </View>
      <Pressable onPress={() => goToTab('more')} style={styles.backButton}>
        <Text style={styles.backButtonText}>‹  Vissza a menühöz</Text>
      </Pressable>
      <Text style={styles.pageTitle}>Műsoraink</Text>
      <Text style={styles.pageSubtitle}>Fedezd fel a Rádió69 heti műsorait, és állíts be emlékeztetőt a kedvenceidhez.</Text>
      {weeklyScheduleMessage ? (
        <Text style={styles.scheduleReminderMessage}>{weeklyScheduleMessage}</Text>
      ) : null}

      <View style={styles.scheduleIntroCard}>
        <View style={styles.scheduleIntroIcon}>
          <Text style={styles.scheduleIntroGlyph}>♫</Text>
        </View>
        <View style={styles.scheduleIntroText}>
          <Text style={styles.scheduleIntroTitle}>Ne maradj le a kedvenceidről!</Text>
          <Text style={styles.scheduleIntroDescription}>A pontos időponttal rendelkező műsorokhoz heti értesítést kapcsolhatsz be, a szerkesztőség által beállított előidővel.</Text>
        </View>
      </View>

      <View style={styles.scheduleSectionHeading}>
        <Text style={styles.scheduleSectionEyebrow}>HÉTFŐTŐL VASÁRNAPIG</Text>
        <Text style={styles.scheduleSectionTitle}>A teljes heti műsorrend.</Text>
        <Text style={styles.scheduleSectionDescription}>Minden nap külön blokkban, az adások kezdési időpont szerint rendezve.</Text>
      </View>

      {scheduleDayGroups.map((dayGroup) => (
        <View key={dayGroup.dayOfWeek} style={styles.scheduleDaySection}>
          <View style={styles.scheduleDaySectionHeader}>
            <View style={styles.scheduleDayHeaderMark}>
              <Text style={styles.scheduleDayHeaderMarkText}>{dayGroup.shortLabel}</Text>
            </View>
            <View style={styles.scheduleDayHeaderTextWrap}>
              <Text style={styles.scheduleDaySectionTitle}>{dayGroup.label}</Text>
              <Text style={styles.scheduleDaySectionMeta}>
                {dayGroup.items.length > 0 ? `${dayGroup.items.length} meghirdetett műsor` : 'Jelenleg nincs meghirdetett műsor'}
              </Text>
            </View>
            <View style={styles.scheduleDayCountPill}>
              <Text style={styles.scheduleDayCountPillText}>{dayGroup.items.length}</Text>
            </View>
          </View>

          {dayGroup.items.length > 0 ? (
            <View style={styles.scheduleList}>
              {dayGroup.items.map((item, index) => {
                const reminderKey = item.reminderKey || null;
                const hasReminder = Boolean(reminderKey);
                const reminderEnabled = reminderKey ? showReminders[reminderKey] === true : false;
                const reminderBusy = reminderKey ? reminderBusyKey === reminderKey : false;

                return (
                  <View key={item.id} style={styles.scheduleCard}>
                    <View style={styles.scheduleCardHeader}>
                      <View style={styles.scheduleTimeBadge}>
                        <Text style={styles.scheduleTimeBadgeText}>{item.time}</Text>
                      </View>
                      {item.reminderLeadMinutes ? (
                        <Text style={styles.scheduleTimeHint}>EMLÉKEZTETŐ ELÉRHETŐ</Text>
                      ) : null}
                    </View>
                    <Text style={styles.scheduleCardTitle}>{item.name}</Text>
                    <Text style={styles.scheduleCardDescription}>{item.description}</Text>
                    {hasReminder && reminderKey ? (
                      <View style={[styles.scheduleReminderRow, index === dayGroup.items.length - 1 && styles.scheduleReminderRowLast]}>
                        <View style={styles.scheduleReminderTextWrap}>
                          <Text style={styles.scheduleReminderTitle}>Műsoremlékeztető</Text>
                          <Text style={styles.scheduleReminderDescription}>Hetente, {item.reminderLeadMinutes ?? 15} perccel a kezdés előtt</Text>
                        </View>
                        {Platform.OS === 'web' ? (
                          <Text style={styles.scheduleMobileOnly}>Telefonon állítható</Text>
                        ) : (
                          <Switch
                            value={reminderEnabled}
                            onValueChange={(value) => { void toggleShowReminder(reminderKey, value); }}
                            disabled={reminderBusy || !showRemindersLoaded}
                            trackColor={{ false: '#39344B', true: 'rgba(181,138,255,0.78)' }}
                            thumbColor={reminderEnabled ? '#F0E8FF' : '#B8B3C5'}
                            ios_backgroundColor="#39343D"
                            accessibilityLabel={`${item.name} műsoremlékeztető`}
                          />
                        )}
                      </View>
                    ) : (
                      <View style={styles.scheduleReminderUnavailable}>
                        <Text style={styles.scheduleReminderUnavailableText}>{item.reminderNote || 'Ehhez a műsorhoz jelenleg nincs heti emlékeztető.'}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.scheduleEmptyCompact}>
              <Text style={styles.scheduleEmptyCompactText}>Erre a napra jelenleg nincs meghirdetett adás.</Text>
            </View>
          )}
        </View>
      ))}

      <View style={styles.scheduleContinuousSection}>
        <Text style={styles.scheduleSectionEyebrow}>EGÉSZ NAP, MINDEN NAP</Text>
        <Text style={styles.scheduleSectionTitle}>Folyamatos zenei kínálat.</Text>
        <Text style={styles.scheduleSectionDescription}>Ezek a zenei csatornák fix műsorkezdési időpont nélkül szólnak, ezért nem tartozik hozzájuk időzített műsorkezdési értesítés.</Text>
        <Pressable onPress={() => openRadioChannel('hits')} style={styles.scheduleContinuousCard} accessibilityRole="button" accessibilityLabel="Rádió69 Hits hallgatása">
          <View style={[styles.scheduleContinuousIcon, { backgroundColor: 'rgba(98,233,241,0.13)' }]}>
            <Text style={[styles.scheduleContinuousIconText, { color: '#62E9F1' }]}>♫</Text>
          </View>
          <View style={styles.scheduleContinuousTextWrap}>
            <Text style={styles.scheduleContinuousTitle}>Rádió69 Hits</Text>
            <Text style={styles.scheduleContinuousDescription}>Csak zene! Csak a legjobbak! Éjjel-nappal.</Text>
          </View>
          <Text style={[styles.scheduleContinuousPlay, { color: '#62E9F1' }]}>▶</Text>
        </Pressable>
        <Pressable onPress={() => openRadioChannel('remix')} style={styles.scheduleContinuousCard} accessibilityRole="button" accessibilityLabel="Rádió69 Remix hallgatása">
          <View style={[styles.scheduleContinuousIcon, { backgroundColor: 'rgba(181,138,255,0.14)' }]}>
            <Text style={[styles.scheduleContinuousIconText, { color: C.purpleBright }]}>♫</Text>
          </View>
          <View style={styles.scheduleContinuousTextWrap}>
            <Text style={styles.scheduleContinuousTitle}>Rádió69 Remix</Text>
            <Text style={styles.scheduleContinuousDescription}>Folyamatosan frissülő zenei kínálat, egész nap.</Text>
          </View>
          <Text style={[styles.scheduleContinuousPlay, { color: C.purpleBright }]}>▶</Text>
        </Pressable>
      </View>

      {showReminderMessage ? (
        <Text style={styles.scheduleReminderMessage}>{showReminderMessage}</Text>
      ) : null}

      <View style={styles.scheduleNotice}>
        <Text style={styles.scheduleNoticeTitle}>Fontos tudnivaló</Text>
        <Text style={styles.scheduleNoticeText}>A műsorrend változhat. Az emlékeztetők a telefon helyi értesítései. A böngészős előnézetben csak a műsorrend látható; az emlékeztetők telepített Android- vagy iPhone-alkalmazásban kapcsolhatók be. A pontos nap és kezdési idő nélkül meghirdetett műsorokhoz nem állítható heti emlékeztető.</Text>
      </View>
    </>
  );

  const submitSongRequest = async () => {
    const artist = songArtist.trim();
    const title = songTitle.trim();
    const name = songRequesterName.trim();
    const email = songRequesterEmail.trim();
    const dedication = songDedication.trim();

    if (artist.length < 2 || artist.length > 120) {
      setCommunityFeedback('Az előadó neve legalább 2, legfeljebb 120 karakter legyen.');
      setCommunityFeedbackIsError(true);
      return;
    }
    if (title.length < 2 || title.length > 120) {
      setCommunityFeedback('A dal címe legalább 2, legfeljebb 120 karakter legyen.');
      setCommunityFeedbackIsError(true);
      return;
    }
    if (email && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      setCommunityFeedback('Kérjük, érvényes e-mail-címet adj meg.');
      setCommunityFeedbackIsError(true);
      return;
    }
    if (!songPrivacyAccepted) {
      setCommunityFeedback('A beküldéshez kérjük, fogadd el az adatvédelmi tájékoztatót.');
      setCommunityFeedbackIsError(true);
      return;
    }

    setCommunityBusy('song');
    setCommunityFeedback('A dalkérés beküldése folyamatban…');
    setCommunityFeedbackIsError(false);
    try {
      const message = [
        'Dalkérés a Rádió69 mobilalkalmazásból',
        `Előadó: ${artist}`,
        `Dal címe: ${title}`,
        dedication ? `Üzenet / ajánlás: ${dedication}` : '',
      ].filter(Boolean).join('\n');

      // Reuse the site's existing audience_messages inbox and moderation flow.
      const { error } = await supabase.from('audience_messages').insert({
        message_type: 'question',
        name: name || null,
        email: email || null,
        subject: `Dalkérés: ${artist.slice(0, 68)} – ${title.slice(0, 68)}`,
        message,
        privacy_acknowledged: true,
      });
      if (error) throw error;

      setSongArtist('');
      setSongTitle('');
      setSongRequesterName('');
      setSongRequesterEmail('');
      setSongDedication('');
      setSongPrivacyAccepted(false);
      setCommunityFeedback('Köszönjük! A dalkérésed megérkezett a Rádió69 szerkesztőségéhez.');
      setCommunityFeedbackIsError(false);
    } catch (error) {
      console.error('Rádió69 dalkérés beküldési hiba:', error);
      const detail = error instanceof Error ? error.message : 'Ismeretlen hiba.';
      setCommunityFeedback(`Nem sikerült elküldeni a dalkérést. ${detail}`);
      setCommunityFeedbackIsError(true);
    } finally {
      setCommunityBusy(null);
    }
  };

  const submitAudienceMessage = async () => {
    const name = audienceName.trim();
    const email = audienceEmail.trim();
    const subject = audienceSubject.trim();
    const message = audienceMessage.trim();

    if (email && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      setCommunityFeedback('Kérjük, érvényes e-mail-címet adj meg.');
      setCommunityFeedbackIsError(true);
      return;
    }
    if (subject.length > 160) {
      setCommunityFeedback('A tárgy legfeljebb 160 karakter lehet.');
      setCommunityFeedbackIsError(true);
      return;
    }
    if (message.length < 10 || message.length > 1500) {
      setCommunityFeedback('Az üzenet legalább 10, legfeljebb 1500 karakter legyen.');
      setCommunityFeedbackIsError(true);
      return;
    }
    if (!audiencePrivacyAccepted) {
      setCommunityFeedback('A beküldéshez kérjük, fogadd el az adatvédelmi tájékoztatót.');
      setCommunityFeedbackIsError(true);
      return;
    }

    setCommunityBusy('message');
    setCommunityFeedback('Az üzenet biztonságos beküldése folyamatban…');
    setCommunityFeedbackIsError(false);
    try {
      const { error } = await supabase.from('audience_messages').insert({
        message_type: audienceMessageType,
        name: name || null,
        email: email || null,
        subject: subject || null,
        message,
        privacy_acknowledged: true,
      });
      if (error) throw error;

      setAudienceName('');
      setAudienceEmail('');
      setAudienceSubject('');
      setAudienceMessage('');
      setAudiencePrivacyAccepted(false);
      setCommunityFeedback('Köszönjük! Az üzeneted megérkezett a Rádió69 szerkesztőségéhez.');
      setCommunityFeedbackIsError(false);
    } catch (error) {
      console.error('Rádió69 közönségüzenet beküldési hiba:', error);
      const detail = error instanceof Error ? error.message : 'Ismeretlen hiba.';
      setCommunityFeedback(`Nem sikerült elküldeni az üzenetet. ${detail}`);
      setCommunityFeedbackIsError(true);
    } finally {
      setCommunityBusy(null);
    }
  };

  const castCommunityVote = async (poll: CommunityPoll) => {
    const optionId = selectedPollOptions[poll.id];
    if (!optionId || poll.myVote || pollVoteBusyId) return;

    setPollVoteBusyId(poll.id);
    setCommunityFeedback('A szavazat rögzítése folyamatban…');
    setCommunityFeedbackIsError(false);
    try {
      const visitorToken = communityVisitorToken || await getCommunityVisitorToken();
      if (!communityVisitorToken) setCommunityVisitorToken(visitorToken);

      const { error } = await supabase.rpc('submit_radio69_poll_vote', {
        p_poll_id: poll.id,
        p_option_id: optionId,
        p_visitor_token: visitorToken,
      });
      if (error) throw error;

      const [resultsResponse, voteResponse] = await Promise.all([
        supabase.rpc('get_radio69_poll_results', { p_poll_id: poll.id }),
        supabase.rpc('get_radio69_poll_my_vote', {
          p_poll_id: poll.id,
          p_visitor_token: visitorToken,
        }),
      ]);
      if (resultsResponse.error) throw resultsResponse.error;
      if (voteResponse.error) throw voteResponse.error;

      setCommunityPolls((current) => current.map((item) => item.id === poll.id ? {
        ...item,
        results: Array.isArray(resultsResponse.data) ? resultsResponse.data : item.results,
        myVote: typeof voteResponse.data === 'string' ? voteResponse.data : optionId,
      } : item));
      setCommunityFeedback('Köszönjük! A szavazatodat rögzítettük.');
      setCommunityFeedbackIsError(false);
    } catch (error) {
      console.error('Rádió69 szavazat leadási hiba:', error);
      const detail = error instanceof Error ? error.message : 'Ismeretlen hiba.';
      const alreadyVoted = /már szavaztál|already|duplicate|unique/i.test(detail);
      setCommunityFeedback(alreadyVoted ? 'Erről a szavazásról erről a készülékről már szavaztál.' : `Nem sikerült rögzíteni a szavazatot. ${detail}`);
      setCommunityFeedbackIsError(!alreadyVoted);
    } finally {
      setPollVoteBusyId(null);
    }
  };

  const renderCommunityPrivacyRow = (accepted: boolean, onChange: (value: boolean) => void) => (
    <View style={styles.communityPrivacyRow}>
      <Switch
        value={accepted}
        onValueChange={onChange}
        trackColor={{ false: '#39344B', true: 'rgba(181,138,255,0.78)' }}
        thumbColor={accepted ? '#F0E8FF' : '#B8B3C5'}
        accessibilityLabel="Adatvédelmi tájékoztató elfogadása"
      />
      <View style={styles.communityPrivacyTextWrap}>
        <Text style={styles.communityPrivacyText}>Elolvastam és elfogadom az adatvédelmi tájékoztatót.</Text>
        <Pressable onPress={() => openExternalLink('https://radio69zsivanyok.hu/adatvedelem.html')}>
          <Text style={styles.communityPrivacyLink}>Adatvédelmi tájékoztató megnyitása ↗</Text>
        </Pressable>
      </View>
    </View>
  );

  const renderCommunitySongRequest = () => (
    <View style={styles.communityCard}>
      <Text style={styles.communityCardTitle}>Kérj egy dalt!</Text>
      <Text style={styles.communityCardDescription}>Írd meg, melyik előadótól és melyik számot hallanád szívesen a Rádió69-en. A kérésed eljut a szerkesztőséghez.</Text>

      <Text style={styles.communityFieldLabel}>ELŐADÓ *</Text>
      <TextInput value={songArtist} onChangeText={setSongArtist} style={styles.communityInput} placeholder="Előadó neve" placeholderTextColor={C.dim} maxLength={120} returnKeyType="next" />

      <Text style={styles.communityFieldLabel}>DAL CÍME *</Text>
      <TextInput value={songTitle} onChangeText={setSongTitle} style={styles.communityInput} placeholder="A dal címe" placeholderTextColor={C.dim} maxLength={120} returnKeyType="next" />

      <Text style={styles.communityFieldLabel}>NEVED (NEM KÖTELEZŐ)</Text>
      <TextInput value={songRequesterName} onChangeText={setSongRequesterName} style={styles.communityInput} placeholder="Hogyan szólíthatunk?" placeholderTextColor={C.dim} maxLength={80} />

      <Text style={styles.communityFieldLabel}>E-MAIL-CÍMED (NEM KÖTELEZŐ)</Text>
      <TextInput value={songRequesterEmail} onChangeText={setSongRequesterEmail} style={styles.communityInput} placeholder="nev@email.hu" placeholderTextColor={C.dim} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={160} />

      <Text style={styles.communityFieldLabel}>ÜZENET / AJÁNLÁS (NEM KÖTELEZŐ)</Text>
      <TextInput value={songDedication} onChangeText={setSongDedication} style={[styles.communityInput, styles.communityTextArea]} placeholder="Kinek vagy milyen alkalomból kéred?" placeholderTextColor={C.dim} multiline textAlignVertical="top" maxLength={300} />

      {renderCommunityPrivacyRow(songPrivacyAccepted, setSongPrivacyAccepted)}
      <Pressable onPress={submitSongRequest} disabled={communityBusy !== null} style={[styles.communitySubmitButton, communityBusy !== null && styles.communitySubmitButtonDisabled]}>
        {communityBusy === 'song' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.communitySubmitButtonText}>DALKÉRÉS BEKÜLDÉSE ↗</Text>}
      </Pressable>
    </View>
  );

  const renderCommunityMessageForm = () => {
    const messageTypes: Array<{ value: CommunityMessageType; label: string }> = [
      { value: 'question', label: 'Kérdés' },
      { value: 'topic_suggestion', label: 'Témaötlet' },
      { value: 'guest_recommendation', label: 'Vendégajánlás' },
      { value: 'editorial_message', label: 'Egyéb üzenet' },
    ];

    return (
      <View style={styles.communityCard}>
        <Text style={styles.communityCardTitle}>Üzenj a műsorvezetőknek!</Text>
        <Text style={styles.communityCardDescription}>Kérdést, témajavaslatot, podcastvendég-ajánlást vagy egyéb üzenetet is küldhetsz.</Text>
        <Text style={styles.communityFieldLabel}>ÜZENET TÍPUSA</Text>
        <View style={styles.communityChoiceWrap}>
          {messageTypes.map((item) => (
            <Pressable key={item.value} onPress={() => setAudienceMessageType(item.value)} style={[styles.communityChoiceChip, audienceMessageType === item.value && styles.communityChoiceChipActive]}>
              <Text style={[styles.communityChoiceText, audienceMessageType === item.value && styles.communityChoiceTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.communityFieldLabel}>NEVED (NEM KÖTELEZŐ)</Text>
        <TextInput value={audienceName} onChangeText={setAudienceName} style={styles.communityInput} placeholder="Neved" placeholderTextColor={C.dim} maxLength={100} />
        <Text style={styles.communityFieldLabel}>E-MAIL-CÍMED (NEM KÖTELEZŐ)</Text>
        <TextInput value={audienceEmail} onChangeText={setAudienceEmail} style={styles.communityInput} placeholder="nev@email.hu" placeholderTextColor={C.dim} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={160} />
        <Text style={styles.communityFieldLabel}>TÁRGY (NEM KÖTELEZŐ)</Text>
        <TextInput value={audienceSubject} onChangeText={setAudienceSubject} style={styles.communityInput} placeholder="Miről szól az üzenet?" placeholderTextColor={C.dim} maxLength={160} />
        <Text style={styles.communityFieldLabel}>ÜZENET *</Text>
        <TextInput value={audienceMessage} onChangeText={setAudienceMessage} style={[styles.communityInput, styles.communityTextArea]} placeholder="Írd ide az üzenetedet…" placeholderTextColor={C.dim} multiline textAlignVertical="top" maxLength={1500} />
        <Text style={styles.communityCharacterCount}>{audienceMessage.trim().length}/1500 karakter · minimum 10</Text>

        {renderCommunityPrivacyRow(audiencePrivacyAccepted, setAudiencePrivacyAccepted)}
        <Pressable onPress={submitAudienceMessage} disabled={communityBusy !== null} style={[styles.communitySubmitButton, communityBusy !== null && styles.communitySubmitButtonDisabled]}>
          {communityBusy === 'message' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.communitySubmitButtonText}>ÜZENET BEKÜLDÉSE ↗</Text>}
        </Pressable>
      </View>
    );
  };

  const renderCommunityPolls = () => (
    <View style={styles.communityPollList}>
      {communityPollsLoading ? (
        <View style={styles.articlesLoading}><ActivityIndicator size="small" color={C.purpleBright} /><Text style={styles.articlesStatus}>Szavazások betöltése…</Text></View>
      ) : communityPollsError ? (
        <View style={styles.articlesMessage}><Text style={styles.articlesStatus}>{communityPollsError}</Text></View>
      ) : communityPolls.length === 0 ? (
        <View style={styles.communityCard}>
          <Text style={styles.communityCardTitle}>Hamarosan új szavazás!</Text>
          <Text style={styles.communityCardDescription}>Most nincs aktív közönségszavazás. Nézz vissza később!</Text>
        </View>
      ) : communityPolls.map((poll) => {
        const totalVotes = poll.results.reduce((sum, result) => sum + Number(result.vote_count || 0), 0);
        const selectedOptionId = selectedPollOptions[poll.id] || '';
        return (
          <View key={poll.id} style={styles.communityCard}>
            <Text style={styles.communityPollEyebrow}>RÁDIÓ69 · KÖZÖNSÉGSZAVAZÁS</Text>
            <Text style={styles.communityCardTitle}>{poll.title}</Text>
            {poll.description ? <Text style={styles.communityCardDescription}>{poll.description}</Text> : null}
            <View style={styles.communityPollOptions}>
              {poll.options.map((option) => {
                const result = poll.results.find((item) => item.option_id === option.id);
                const count = Number(result?.vote_count || 0);
                const percentage = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const isSelected = selectedOptionId === option.id;
                const isMyVote = poll.myVote === option.id;
                return (
                  <Pressable key={option.id} onPress={() => !poll.myVote && setSelectedPollOptions((current) => ({ ...current, [poll.id]: option.id }))} disabled={Boolean(poll.myVote)} style={[styles.communityPollOption, isSelected && styles.communityPollOptionSelected]}>
                    <View style={styles.communityPollOptionTop}>
                      <Text style={[styles.communityPollOptionLabel, (isSelected || isMyVote) && styles.communityPollOptionLabelActive]}>{option.label}</Text>
                      {poll.myVote ? <Text style={styles.communityPollPercent}>{percentage}% · {count} szavazat</Text> : <Text style={styles.communityPollRadio}>{isSelected ? '●' : '○'}</Text>}
                    </View>
                    {poll.myVote ? <View style={styles.communityPollBarTrack}><View style={[styles.communityPollBarFill, { width: `${percentage}%` }]} /></View> : null}
                    {isMyVote ? <Text style={styles.communityPollYourVote}>A te szavazatod</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            {poll.myVote ? (
              <Text style={styles.communityPollFootnote}>Köszönjük a szavazatodat! Az eredmények az aktuális állapotot mutatják.</Text>
            ) : (
              <Pressable onPress={() => castCommunityVote(poll)} disabled={!selectedOptionId || pollVoteBusyId !== null} style={[styles.communitySubmitButton, (!selectedOptionId || pollVoteBusyId !== null) && styles.communitySubmitButtonDisabled]}>
                {pollVoteBusyId === poll.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.communitySubmitButtonText}>SZAVAZAT LEADÁSA</Text>}
              </Pressable>
            )}
            <Text style={styles.communityPollTotal}>Összes szavazat: {totalVotes}</Text>
          </View>
        );
      })}
      <Pressable onPress={() => {
        setCommunityPollsError('');
        setCommunityPollRefreshKey((current) => current + 1);
      }} style={styles.communityRefreshButton}>
        <Text style={styles.communityRefreshText}>Szavazások frissítése ↻</Text>
      </Pressable>
    </View>
  );

  const renderCommunity = () => (
    <>
      <View style={styles.pageTopLine}>
        <WaveLogo />
        <Text style={styles.menuTopEyebrow}>RÁDIÓ69 · KÖZÖSSÉG</Text>
      </View>
      <Pressable onPress={() => goToTab('more')} style={styles.backButton}><Text style={styles.backButtonText}>‹  Vissza a menühöz</Text></Pressable>
      <Text style={styles.pageTitle}>Hallgatói közösség</Text>
      <Text style={styles.pageSubtitle}>Kérj dalt, üzenj a műsorvezetőknek, vagy mondd el a véleményed szavazással!</Text>

      <View style={styles.communityTabRow}>
        {([
          { key: 'song', label: 'Dalkérés', symbol: '♫' },
          { key: 'message', label: 'Üzenet', symbol: '✉' },
          { key: 'polls', label: 'Szavazás', symbol: '◉' },
        ] as const).map((item) => (
          <Pressable key={item.key} onPress={() => {
            setCommunitySection(item.key);
            setCommunityFeedback('');
            setCommunityFeedbackIsError(false);
          }} style={[styles.communityTab, communitySection === item.key && styles.communityTabActive]}>
            <Text style={[styles.communityTabSymbol, communitySection === item.key && styles.communityTabTextActive]}>{item.symbol}</Text>
            <Text style={[styles.communityTabText, communitySection === item.key && styles.communityTabTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {communityFeedback ? <Text style={[styles.communityFeedback, communityFeedbackIsError && styles.communityFeedbackError]}>{communityFeedback}</Text> : null}
      {communitySection === 'song' ? renderCommunitySongRequest() : null}
      {communitySection === 'message' ? renderCommunityMessageForm() : null}
      {communitySection === 'polls' ? renderCommunityPolls() : null}
      <View style={styles.communityNotice}>
        <Text style={styles.communityNoticeTitle}>Közösségi irányelvek</Text>
        <Text style={styles.communityNoticeText}>A beküldött dalokat és üzeneteket a Rádió69 szerkesztősége ellenőrzi. A beküldés nem garantálja, hogy a kért dal adásba kerül. Személyes adatot csak a szükséges mezőkben adj meg.</Text>
      </View>
    </>
  );

  const openRadioAlarm = () => {
    setSelectedShow(null);
    setSelectedArticle(null);
    setTab('more');
    setAlarmClockMessage('');
    setAlarmClockOpen(true);
  };

  const changeAlarmTime = (target: 'hour' | 'minute', delta: number) => {
    if (target === 'hour') setAlarmClockHour((current) => (current + delta + 24) % 24);
    else {
      const total = (alarmClockHour * 60 + alarmClockMinute + delta + 1440) % 1440;
      setAlarmClockHour(Math.floor(total / 60));
      setAlarmClockMinute(total % 60);
    }
  };

  const toggleAlarmDay = (day: number) => {
    setAlarmClockDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((a, b) => a - b));
  };

  const requestAlarmPermission = async () => {
    const bridge = NativeModules.Radio69Alarm as Radio69AlarmBridge | undefined;
    if (!bridge) return;
    try {
      await bridge.requestExactAlarmPermission();
      setAlarmClockMessage(translateUIString('Engedélyezd a pontos ébresztéseket az Android beállításaiban, majd térj vissza és mentsd el az ébresztést.', language));
    } catch (error) {
      setAlarmClockMessage(error instanceof Error ? error.message : translateUIString('Pontos ébresztési engedély szükséges.', language));
    }
  };

  const saveRadioAlarm = async () => {
    if (Platform.OS !== 'android') {
      Alert.alert(translateUIString('Rádiós ébresztő', language), translateUIString('Az ébresztőóra csak Androidon használható.', language));
      return;
    }
    if (!alarmClockDays.length) {
      setAlarmClockMessage(translateUIString('Válassz legalább egy napot.', language));
      return;
    }
    const bridge = NativeModules.Radio69Alarm as Radio69AlarmBridge | undefined;
    if (!bridge) {
      setAlarmClockMessage(translateUIString('A rádiós ébresztő használatához telepítsd a legfrissebb Rádió69 alkalmazást.', language));
      return;
    }
    setAlarmClockBusy(true);
    setAlarmClockMessage('');
    try {
      const permission = await bridge.hasExactAlarmPermission();
      setAlarmClockExactPermission(permission);
      if (!permission) {
        await requestAlarmPermission();
        return;
      }
      let notificationPermissionGranted = true;
      try {
        let notificationPermission = await Notifications.getPermissionsAsync();
        if (!notificationPermission.granted) notificationPermission = await Notifications.requestPermissionsAsync();
        notificationPermissionGranted = Boolean(notificationPermission.granted);
      } catch {
        notificationPermissionGranted = false;
      }
      const state = await bridge.scheduleAlarm(alarmClockHour, alarmClockMinute, alarmClockDays, alarmClockStation, alarmClockFadeInSeconds);
      setAlarmClockEnabled(Boolean(state?.enabled ?? true));
      setAlarmClockMessage(notificationPermissionGranted
        ? translateUIString('Az ébresztés elmentve.', language)
        : `${translateUIString('Az ébresztés elmentve.', language)} ${translateUIString('Az Android értesítési engedélye nélkül a leállító értesítés nem biztos, hogy megjelenik.', language)}`);
    } catch (error) {
      setAlarmClockMessage(error instanceof Error ? error.message : translateUIString('Ébresztési hiba', language));
    } finally {
      setAlarmClockBusy(false);
    }
  };

  const cancelRadioAlarm = async () => {
    const bridge = NativeModules.Radio69Alarm as Radio69AlarmBridge | undefined;
    if (!bridge) return;
    setAlarmClockBusy(true);
    try {
      await bridge.cancelAlarm();
      await bridge.stopAlarmPlayback();
      setAlarmClockEnabled(false);
      setAlarmClockMessage(translateUIString('Az ébresztés kikapcsolva.', language));
    } catch (error) {
      setAlarmClockMessage(error instanceof Error ? error.message : translateUIString('Ébresztési hiba', language));
    } finally {
      setAlarmClockBusy(false);
    }
  };

  const stopRingingAlarm = async () => {
    const bridge = NativeModules.Radio69Alarm as Radio69AlarmBridge | undefined;
    if (!bridge) return;
    try {
      await bridge.stopAlarmPlayback();
      setAlarmClockMessage(translateUIString('A most szóló ébresztő leállítva.', language));
    } catch (error) {
      setAlarmClockMessage(error instanceof Error ? error.message : translateUIString('Ébresztési hiba', language));
    }
  };

  const renderRadioAlarm = () => {
    const dayChoices = [
      { day: 1, short: language === 'en' ? 'MON' : 'H', label: 'Hétfő' },
      { day: 2, short: language === 'en' ? 'TUE' : 'K', label: 'Kedd' },
      { day: 3, short: language === 'en' ? 'WED' : 'Sze', label: 'Szerda' },
      { day: 4, short: language === 'en' ? 'THU' : 'Cs', label: 'Csütörtök' },
      { day: 5, short: language === 'en' ? 'FRI' : 'P', label: 'Péntek' },
      { day: 6, short: language === 'en' ? 'SAT' : 'Szo', label: 'Szombat' },
      { day: 7, short: language === 'en' ? 'SUN' : 'V', label: 'Vasárnap' },
    ];
    return (
      <>
        <View style={styles.pageTopLine}>
          <WaveLogo />
          <Text style={styles.menuTopEyebrow}>RÁDIÓ69 · ÉBRESZTŐÓRA</Text>
        </View>
        <Pressable onPress={() => setAlarmClockOpen(false)} style={styles.backButton}>
          <Text style={styles.backButtonText}>‹  Vissza a menühöz</Text>
        </Pressable>
        <Text style={styles.pageTitle}>Rádiós ébresztő</Text>
        <Text style={styles.pageSubtitle}>Állítsd be, mely napokon és melyik rádió szólaljon meg ébredéskor.</Text>

        <View style={styles.alarmClockCard}>
          <Text style={styles.alarmClockSectionTitle}>Ébresztési idő</Text>
          <View style={styles.alarmClockTimeRow}>
            <View style={styles.alarmClockTimeColumn}>
              <Pressable onPress={() => changeAlarmTime('hour', 1)} style={styles.alarmClockTimeAdjust}><Text style={styles.alarmClockTimeAdjustText}>＋</Text></Pressable>
              <Text style={styles.alarmClockTimeValue}>{String(alarmClockHour).padStart(2, '0')}</Text>
              <Pressable onPress={() => changeAlarmTime('hour', -1)} style={styles.alarmClockTimeAdjust}><Text style={styles.alarmClockTimeAdjustText}>－</Text></Pressable>
              <Text style={styles.alarmClockTimeCaption}>{language === 'en' ? 'HOUR' : 'ÓRA'}</Text>
            </View>
            <Text style={styles.alarmClockTimeColon}>:</Text>
            <View style={styles.alarmClockTimeColumn}>
              <Pressable onPress={() => changeAlarmTime('minute', 5)} style={styles.alarmClockTimeAdjust}><Text style={styles.alarmClockTimeAdjustText}>＋</Text></Pressable>
              <Text style={styles.alarmClockTimeValue}>{String(alarmClockMinute).padStart(2, '0')}</Text>
              <Pressable onPress={() => changeAlarmTime('minute', -5)} style={styles.alarmClockTimeAdjust}><Text style={styles.alarmClockTimeAdjustText}>－</Text></Pressable>
              <Text style={styles.alarmClockTimeCaption}>{language === 'en' ? 'MINUTE' : 'PERC'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.alarmClockCard}>
          <Text style={styles.alarmClockSectionTitle}>Ismétlés napjai</Text>
          <View style={styles.alarmClockDayRow}>
            {dayChoices.map((item) => {
              const selected = alarmClockDays.includes(item.day);
              return (
                <Pressable key={item.day} onPress={() => toggleAlarmDay(item.day)} style={[styles.alarmClockDayButton, selected && styles.alarmClockDayButtonActive]} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={item.label}>
                  <Text style={[styles.alarmClockDayText, selected && styles.alarmClockDayTextActive]}>{item.short}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.alarmClockQuickDays}>
            <Pressable onPress={() => setAlarmClockDays([1, 2, 3, 4, 5])} style={styles.alarmClockQuickButton}><Text style={styles.alarmClockQuickText}>{language === 'en' ? 'Weekdays' : 'Hétköznapok'}</Text></Pressable>
            <Pressable onPress={() => setAlarmClockDays([6, 7])} style={styles.alarmClockQuickButton}><Text style={styles.alarmClockQuickText}>{language === 'en' ? 'Weekend' : 'Hétvége'}</Text></Pressable>
            <Pressable onPress={() => setAlarmClockDays([1, 2, 3, 4, 5, 6, 7])} style={styles.alarmClockQuickButton}><Text style={styles.alarmClockQuickText}>{language === 'en' ? 'Every day' : 'Minden nap'}</Text></Pressable>
          </View>
        </View>

        <View style={styles.alarmClockCard}>
          <Text style={styles.alarmClockSectionTitle}>Ébresztő csatornája</Text>
          <View style={styles.alarmClockStationRow}>
            <Pressable onPress={() => setAlarmClockStation('remix')} style={[styles.alarmClockStationButton, alarmClockStation === 'remix' && styles.alarmClockStationButtonRemix]}>
              <Text style={[styles.alarmClockStationText, alarmClockStation === 'remix' && styles.alarmClockStationTextActive]}>RÁDIÓ69 REMIX</Text>
            </Pressable>
            <Pressable onPress={() => setAlarmClockStation('hits')} style={[styles.alarmClockStationButton, alarmClockStation === 'hits' && styles.alarmClockStationButtonHits]}>
              <Text style={[styles.alarmClockStationText, alarmClockStation === 'hits' && styles.alarmClockStationTextActive]}>RÁDIÓ69 HITS</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.alarmClockCard}>
          <Text style={styles.alarmClockSectionTitle}>Fokozatos hangerőemelés</Text>
          <View style={styles.alarmClockFadeRow}>
            {[0, 15, 30, 60].map((seconds) => (
              <Pressable key={seconds} onPress={() => setAlarmClockFadeInSeconds(seconds)} style={[styles.alarmClockFadeButton, alarmClockFadeInSeconds === seconds && styles.alarmClockFadeButtonActive]}>
                <Text style={[styles.alarmClockFadeText, alarmClockFadeInSeconds === seconds && styles.alarmClockFadeTextActive]}>{seconds === 0 ? (language === 'en' ? 'Off' : 'Ki') : `${seconds} ${language === 'en' ? 'sec' : 'mp'}`}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.alarmClockDescription}>Az ébresztés időpontjában a rádió automatikusan elindul, akkor is, ha az alkalmazás nincs megnyitva.</Text>
        </View>

        <View style={styles.alarmClockPermissionCard}>
          <View style={styles.alarmClockStatusDot} />
          <View style={styles.alarmClockPermissionCopy}>
            <Text style={styles.alarmClockStatusTitle}>{alarmClockEnabled ? 'Aktív ébresztés' : 'Rádiós ébresztőóra'}</Text>
            <Text style={styles.alarmClockDescription}>{alarmClockEnabled ? `${String(alarmClockHour).padStart(2, '0')}:${String(alarmClockMinute).padStart(2, '0')} · ${alarmClockDays.map((day) => dayChoices.find((item) => item.day === day)?.short).filter(Boolean).join(', ')} · ${alarmClockStation === 'remix' ? 'Remix' : 'Hits'}` : 'Nincs beállított ébresztés.'}</Text>
          </View>
          {alarmClockEnabled ? <Text style={styles.alarmClockEnabledBadge}>ON</Text> : null}
        </View>

        {!alarmClockExactPermission ? (
          <Pressable onPress={requestAlarmPermission} style={styles.alarmClockPermissionButton}>
            <Text style={styles.alarmClockPermissionButtonText}>Pontos ébresztési engedély megadása</Text>
          </Pressable>
        ) : null}
        {alarmClockMessage ? <Text style={styles.alarmClockMessage}>{alarmClockMessage}</Text> : null}
        <Pressable onPress={saveRadioAlarm} disabled={alarmClockBusy || alarmClockDays.length === 0} style={[styles.alarmClockSaveButton, (alarmClockBusy || alarmClockDays.length === 0) && styles.alarmClockSaveButtonDisabled]}>
          {alarmClockBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.alarmClockSaveButtonText}>Ébresztés beállítása</Text>}
        </Pressable>
        {alarmClockEnabled ? (
          <View style={styles.alarmClockSecondaryActions}>
            <Pressable onPress={cancelRadioAlarm} disabled={alarmClockBusy} style={styles.alarmClockCancelButton}><Text style={styles.alarmClockCancelText}>Ébresztés kikapcsolása</Text></Pressable>
            <Pressable onPress={stopRingingAlarm} style={styles.alarmClockStopButton}><Text style={styles.alarmClockStopText}>Leállítás</Text></Pressable>
          </View>
        ) : null}
        <Text style={styles.alarmClockFootnote}>Az Android pontos ébresztési engedélyét külön engedélyezni kell. Az ébresztés hetente ismétlődik a kiválasztott napokon. A készülék kikapcsolt állapotában a rádió nem tud elindulni.</Text>
      </>
    );
  };

  const showAppInfo = () => {
    Alert.alert(
      language === 'en' ? 'About the Rádió69 app' : 'A Rádió69 alkalmazásról',
      language === 'en'
        ? `Rádió69 — Music, stories and community in one place.\n\nVersion: ${APP_VERSION}\n\nThank you for being with us!`
        : `Rádió69 – Zene, történetek és közösség egy helyen.\n\nVerzió: ${APP_VERSION}\n\nKöszönjük, hogy velünk tartasz!`
    );
  };

  const renderMore = () => (
    <>
      <View style={styles.pageTopLine}>
        <WaveLogo />
        <Text style={styles.menuTopEyebrow}>RÁDIÓ69 · ZSIVÁNYOK</Text>
      </View>
      <Text style={styles.pageTitle}>Menü</Text>
      <Text style={styles.pageSubtitle}>Minden, ami a Rádió69-hez kapcsolódik.</Text>

      <View style={styles.languageCard}>
        <View style={styles.languageCardCopy}>
          <Text style={styles.languageCardTitle}>Alkalmazás nyelve</Text>
          <Text style={styles.languageCardSubtitle}>Válaszd ki a kívánt nyelvet.</Text>
        </View>
        <View style={styles.languageChoiceRow}>
          <Pressable
            onPress={() => setLanguage('hu')}
            style={[styles.languageChoice, language === 'hu' && styles.languageChoiceActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: language === 'hu' }}
          >
            <Text style={[styles.languageChoiceText, language === 'hu' && styles.languageChoiceTextActive]}>🇭🇺 Magyar</Text>
          </Pressable>
          <Pressable
            onPress={() => setLanguage('en')}
            style={[styles.languageChoice, language === 'en' && styles.languageChoiceActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: language === 'en' }}
          >
            <Text style={[styles.languageChoiceText, language === 'en' && styles.languageChoiceTextActive]}>🇬🇧 English</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.menuHeroCard}>
        <View style={styles.menuHeroGlow} />
        <View style={styles.menuHeroTop}>
          <View style={styles.menuHeroLogo}>
            <Image
              source={require('../../assets/images/icon.png')}
              style={styles.menuHeroLogoImage}
              resizeMode="contain"
              accessibilityLabel="Rádió69 hivatalos logó"
            />
          </View>
          <View style={styles.menuHeroBrandBlock}>
            <Text style={styles.menuHeroEyebrow}>RÁDIÓ69 × ZSIVÁNYOK PODCAST</Text>
            <Text style={styles.menuHeroBrand}>A múlt és a jelen.</Text>
            <Text style={styles.menuHeroBrandAccent}>Egy helyen.</Text>
          </View>
        </View>
        <Text style={styles.menuHeroDescription}>
          Zene, történetek, műsorok és közösség – fedezd fel a Rádió69 világát!
        </Text>
        <Pressable onPress={() => openExternalLink('https://radio69zsivanyok.hu/rolunk-kapcsolat.html#rolunk')} style={styles.menuHeroButton}>
          <Text style={styles.menuHeroButtonText}>Tudj meg többet</Text>
          <Text style={styles.menuHeroButtonArrow}>↗</Text>
        </Pressable>
      </View>

      <SectionHeading title="Rólunk és kapcsolat" />
      <View style={styles.menuGroup}>
        <Pressable onPress={() => openExternalLink('https://radio69zsivanyok.hu/rolunk-kapcsolat.html#rolunk')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>◎</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Rólunk</Text>
            <Text style={styles.moreDescription}>Ismerd meg a Rádió69 és a Zsiványok világát.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://radio69zsivanyok.hu/rolunk-kapcsolat.html#kapcsolat')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>✉</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Kapcsolat</Text>
            <Text style={styles.moreDescription}>Üzenj nekünk a hivatalos kapcsolati oldalon.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://radio69zsivanyok.hu/mediaajanlat.html')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>▣</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Médiaajánlat</Text>
            <Text style={styles.moreDescription}>Hirdetési lehetőségek és együttműködés.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://radio69zsivanyok.hu')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>↗</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Weboldal megnyitása</Text>
            <Text style={styles.moreDescription}>radio69zsivanyok.hu</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
      </View>

      <SectionHeading title="Kövess minket" />
      <Text style={styles.menuSectionCaption}>Találkozzunk a közösségi oldalakon is!</Text>
      <View style={styles.menuGroup}>
        <Pressable onPress={() => openExternalLink('https://www.facebook.com/profile.php?id=61572502091547')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>f</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Facebook</Text>
            <Text style={styles.moreDescription}>Hírek és bejegyzések</Text>
          </View>
          <Text style={styles.externalArrow}>↗</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://www.instagram.com/radio69.hu')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>◎</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Instagram</Text>
            <Text style={styles.moreDescription}>Képek és pillanatok</Text>
          </View>
          <Text style={styles.externalArrow}>↗</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://www.youtube.com/@radio69hu')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>▶</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>YouTube</Text>
            <Text style={styles.moreDescription}>Videók és rádiós tartalmak</Text>
          </View>
          <Text style={styles.externalArrow}>↗</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://www.tiktok.com/@radio9685')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>♪</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>TikTok</Text>
            <Text style={styles.moreDescription}>Rövid videók és kulisszatitkok</Text>
          </View>
          <Text style={styles.externalArrow}>↗</Text>
        </Pressable>
        <Pressable onPress={() => openExternalLink('https://x.com/_radio69')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>𝕏</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>X</Text>
            <Text style={styles.moreDescription}>A Rádió69 hivatalos profilja</Text>
          </View>
          <Text style={styles.externalArrow}>↗</Text>
        </Pressable>
      </View>

      <SectionHeading title="Alkalmazás" />
      <View style={styles.menuGroup}>
        <Pressable onPress={openRadioAlarm} style={styles.menuItemRow} accessibilityRole="button">
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>⏰</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Rádiós ébresztő</Text>
            <Text style={styles.moreDescription}>Ébredj a Rádió69 Remix vagy Hits adására.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={openDrivingMode} style={styles.menuItemRow} accessibilityRole="button">
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>🚗</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Autós mód</Text>
            <Text style={styles.moreDescription}>Nagy, könnyen kezelhető vezérlők vezetéshez.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => goToTab('history')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>♫</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Korábban játszott zenék</Text>
            <Text style={styles.moreDescription}>Az utolsó 20 szám külön a Remix és a Hits rádióból.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => goToTab('community')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>♥</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Hallgatói közösség</Text>
            <Text style={styles.moreDescription}>Dalkérés, üzenetküldés és közönségszavazás.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => goToTab('schedule')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>♫</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Műsorrend</Text>
            <Text style={styles.moreDescription}>Heti adások és műsoremlékeztetők.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => goToTab('articles')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>▤</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Hírek és cikkek</Text>
            <Text style={styles.moreDescription}>Olvasd el a legfrissebb tartalmakat.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => goToTab('notifications')} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>♧</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Értesítések</Text>
            <Text style={styles.moreDescription}>Állítsd be, milyen hírekről szeretnél értesítést kapni.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => Share.share({ message: language === 'en' ? 'Discover the Rádió69 app and the world of Rádió69! https://radio69zsivanyok.hu' : 'Nézd meg a Rádió69 alkalmazást és a Rádió69 világát! https://radio69zsivanyok.hu' }).catch(() => Alert.alert(language === 'en' ? 'Share' : 'Megosztás', language === 'en' ? 'Sharing is not available right now.' : 'A megosztás most nem érhető el.'))} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>↗</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Alkalmazás megosztása</Text>
            <Text style={styles.moreDescription}>Ajánld a Rádió69-et ismerőseidnek.</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
        <Pressable onPress={showAppInfo} style={styles.menuItemRow}>
          <View style={styles.moreIconWrap}><Text style={styles.moreIcon}>ⓘ</Text></View>
          <View style={styles.menuItemText}>
            <Text style={styles.moreTitle}>Alkalmazás adatai</Text>
            <Text style={styles.moreDescription}>Verzió és információk</Text>
          </View>
          <Text style={styles.showChevron}>›</Text>
        </Pressable>
      </View>

      <Text style={styles.versionText}>
        {language === 'en' ? `RÁDIÓ69 APP · ${APP_VERSION}` : `RÁDIÓ69 ALKALMAZÁS · ${APP_VERSION}`}
      </Text>
      <Text style={styles.menuFooterText}>Köszönjük, hogy velünk tartasz! 💜</Text>
    </>
  );

  const handleShareCurrentTrack = () => {
    const currentTrack = selectedRadioChannel === 'remix' ? remixTrack : hitsTrack;
    const currentArtworkUrl = selectedRadioChannel === 'remix' ? remixArtworkUrl : hitsArtworkUrl;
    const currentChannel = RADIO_CHANNELS[selectedRadioChannel];
    const stationUrl = 'https://radio69zsivanyok.hu';
    const trackName = currentTrack ? `${currentTrack.artist} – ${currentTrack.title}` : currentChannel.name;
    const coverLine = currentArtworkUrl
      ? `\n${language === 'en' ? 'Cover art' : 'Borítókép'}: ${currentArtworkUrl}`
      : '';
    const message = currentTrack
      ? language === 'en'
        ? `🎵 Now playing on ${currentChannel.name}\n${trackName}${coverLine}\n\nListen live on Rádió69: ${stationUrl}`
        : `🎵 Most szól a ${currentChannel.name} adásában\n${trackName}${coverLine}\n\nHallgasd élőben a Rádió69-et: ${stationUrl}`
      : language === 'en'
        ? `Listen to ${currentChannel.name} live on Rádió69: ${stationUrl}`
        : `Hallgasd élőben a ${currentChannel.name} adását a Rádió69-en: ${stationUrl}`;

    Share.share({
      title: currentTrack ? trackName : currentChannel.name,
      message,
    }).catch(() => {
      Alert.alert(
        language === 'en' ? 'Share' : 'Megosztás',
        language === 'en' ? 'Sharing is not available right now.' : 'A megosztás most nem érhető el.',
      );
    });
  };

  const renderPlayer = () => {
    const currentChannel = RADIO_CHANNELS[selectedRadioChannel];
    const liveStatus = isAutoReconnecting
      ? 'ÚJRACSATLAKOZÁS…'
      : radioStatus.error
        ? 'LEJÁTSZÁSI HIBA'
        : radioStatus.isBuffering
        ? 'KAPCSOLÓDÁS…'
        : radioStatus.playing
          ? 'ÉLŐ ADÁS · LEJÁTSZÁS'
          : hasRadioSource
            ? 'SZÜNETELTETVE'
            : 'VÁLASZD KI A CSATORNÁT';

    return (
      <>
        <View style={styles.playerTopBar}>
          <Pressable onPress={closePlayer} style={styles.playerBackButton} accessibilityRole="button" accessibilityLabel="Vissza">
            <Text style={styles.playerBackGlyph}>‹</Text>
          </Pressable>
          <View style={styles.playerTopCenter}>
            <Text style={styles.playerEyebrow}>ONLINE RÁDIÓ</Text>
            <Text style={styles.playerStation}>RÁDIÓ69</Text>
          </View>
          <Pressable onPress={openDrivingMode} style={styles.playerCarModeButton} accessibilityRole="button" accessibilityLabel={language === 'en' ? 'Open car mode' : 'Autós mód megnyitása'}>
            <Text style={styles.playerCarModeGlyph}>🚗</Text>
          </Pressable>
          <Pressable onPress={handleShareCurrentTrack} style={styles.playerShareButton} accessibilityRole="button" accessibilityLabel={language === 'en' ? 'Share current track' : 'Zeneszám megosztása'}>
            <Text style={styles.playerShareGlyph}>↗</Text>
          </Pressable>
        </View>
        <View style={styles.playerMain}>
          <View style={[styles.playerArtworkFrame, { borderColor: `${currentChannel.accent}75`, shadowColor: currentChannel.accent }]}>
            <View style={[styles.playerArtworkHalo, { backgroundColor: currentChannel.accent }]} />
            <View style={styles.playerArtworkTopRow}>
              <View style={[styles.playerArtworkBadge, { borderColor: `${currentChannel.accent}88` }]}>
                <View style={[styles.playerArtworkBadgeDot, { backgroundColor: radioStatus.playing ? '#2BE59A' : currentChannel.accent }]} />
                <Text style={styles.playerArtworkBadgeText}>RÁDIÓ69 OFFICIAL</Text>
              </View>
              <Text style={styles.playerArtworkCornerMark}>69</Text>
            </View>
            <Image
              source={selectedRadioChannel === 'remix' && remixArtworkUrl
                ? { uri: remixArtworkUrl }
                : selectedRadioChannel === 'hits' && hitsArtworkUrl
                  ? { uri: hitsArtworkUrl }
                  : require('../../assets/images/icon.png')}
              style={styles.playerArtworkImage}
              resizeMode={(selectedRadioChannel === 'remix' && remixArtworkUrl) || (selectedRadioChannel === 'hits' && hitsArtworkUrl) ? 'cover' : 'contain'}
              accessibilityLabel={(selectedRadioChannel === 'remix' && remixArtworkUrl) || (selectedRadioChannel === 'hits' && hitsArtworkUrl) ? 'A jelenlegi zeneszám borítóképe' : 'Rádió69 hivatalos logó'}
            />
            <View style={styles.playerArtworkBottomStrip}>
              <Text style={[styles.playerArtworkChannel, { color: currentChannel.accent }]}>{currentChannel.name.toUpperCase()}</Text>
              <Text style={styles.playerArtworkOnline}>DIGITAL RADIO · 24/7</Text>
            </View>
          </View>

          <View style={styles.playerTrackRow}>
            <View style={styles.playerTrackText}>
              <Text style={styles.playerTrackOverline}>MOST SZÓL</Text>
              <Text style={styles.playerTrackTitle} numberOfLines={2}>
                {selectedRadioChannel === 'remix' && remixTrack
                  ? remixTrack.title
                  : selectedRadioChannel === 'hits' && hitsTrack ? hitsTrack.title : currentChannel.name}
              </Text>
              <Text style={styles.playerTrackSubtitle} numberOfLines={2}>
                {selectedRadioChannel === 'remix' && remixTrack
                  ? remixTrack.artist
                  : selectedRadioChannel === 'hits' && hitsTrack ? hitsTrack.artist : currentChannel.subtitle}
              </Text>
            </View>
            <Pressable onPress={() => toggleSaved('live')} style={styles.playerHeartButton} accessibilityRole="button" accessibilityLabel={savedIds.includes('live') ? 'Eltávolítás a kedvencekből' : 'Hozzáadás a kedvencekhez'}>
              <Text style={[styles.playerHeartGlyph, savedIds.includes('live') && styles.playerHeartGlyphActive]}>{savedIds.includes('live') ? '♥' : '♡'}</Text>
            </Pressable>
          </View>

          <View style={styles.playerLiveStatus}>
            <View style={styles.playerLiveState}>
              <View style={[styles.playerLiveDot, radioStatus.playing && styles.playerLiveDotActive]} />
              <Text style={styles.playerLiveText}>{liveStatus}</Text>
            </View>
            <Text style={styles.playerLiveQuality}>24/7 · ONLINE</Text>
          </View>
          {renderListenerStats()}

          <View style={styles.playerControls}>
            <View
              style={[
                styles.playerMainControlHalo,
                { borderColor: `${currentChannel.accent}28`, shadowColor: currentChannel.accent },
              ]}
            >
              <View
                style={[
                  styles.playerMainControlRing,
                  {
                    borderColor: `${currentChannel.accent}88`,
                    backgroundColor: `${currentChannel.accent}12`,
                  },
                ]}
              >
                <Pressable
                  onPress={toggleRadioPlayback}
                  style={({ pressed }) => [
                    styles.playerMainControl,
                    { backgroundColor: currentChannel.accent, shadowColor: currentChannel.accent },
                    pressed && styles.playerMainControlPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={radioStatus.playing ? 'Rádió szüneteltetése' : 'Rádió indítása'}
                >
                  <View pointerEvents="none" style={styles.playerMainControlShine} />
                  <Text
                    style={[
                      styles.playerMainControlGlyph,
                      radioStatus.playing && styles.playerMainControlPauseGlyph,
                    ]}
                  >
                    {radioStatus.playing ? 'Ⅱ' : '▶'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
          <VolumeSlider
            value={channelVolumes[selectedRadioChannel] ?? 0.8}
            accent={currentChannel.accent}
            onValueChange={changeRadioVolume}
          />
          <View style={[styles.sleepTimerPanel, { borderColor: `${currentChannel.accent}35` }]}>
            <View style={styles.sleepTimerHeader}>
              <View style={styles.sleepTimerTitleGroup}>
                <Text style={[styles.sleepTimerIcon, { color: currentChannel.accent }]}>◷</Text>
                <View>
                  <Text style={styles.sleepTimerTitle}>ALVÁSIDŐZÍTŐ</Text>
                  <Text style={styles.sleepTimerSubtitle}>A rádió automatikusan leáll</Text>
                </View>
              </View>
              {sleepTimerRemainingSeconds !== null ? (
                <Text style={[styles.sleepTimerCountdown, { color: currentChannel.accent }]}>{formatCountdown(sleepTimerRemainingSeconds)}</Text>
              ) : null}
            </View>
            <View style={styles.sleepTimerOptions}>
              {[15, 30, 45, 60].map((minutes) => (
                <Pressable
                  key={minutes}
                  onPress={() => setSleepTimer(minutes)}
                  style={[
                    styles.sleepTimerChip,
                    sleepTimerMinutes === minutes && styles.sleepTimerChipActive,
                    sleepTimerMinutes === minutes && { borderColor: currentChannel.accent, backgroundColor: `${currentChannel.accent}18` },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Alvásidőzítő ${minutes} percre`}
                >
                  <Text style={[styles.sleepTimerChipText, sleepTimerMinutes === minutes && { color: currentChannel.accent }]}>{minutes} perc</Text>
                </Pressable>
              ))}
              {sleepTimerEndsAt !== null ? (
                <Pressable onPress={cancelSleepTimer} style={[styles.sleepTimerChip, styles.sleepTimerCancelChip]} accessibilityRole="button">
                  <Text style={styles.sleepTimerChipText}>Kikapcsolás</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.sleepTimerFadeRow}>
              <View style={styles.sleepTimerFadeTextWrap}>
                <Text style={styles.sleepTimerFadeTitle}>Fokozatos halkítás</Text>
                <Text style={styles.sleepTimerFadeDescription}>Az utolsó 30 másodpercben halkít, majd leállítja a rádiót.</Text>
              </View>
              <Switch
                value={sleepTimerFadeEnabled}
                onValueChange={setSleepTimerFadeEnabled}
                trackColor={{ false: '#39344B', true: 'rgba(181,138,255,0.78)' }}
                thumbColor={sleepTimerFadeEnabled ? '#F0E8FF' : '#B8B3C5'}
                ios_backgroundColor="#39343D"
                accessibilityLabel="Fokozatos halkítás"
              />
            </View>
            {isAutoReconnecting ? (
              <Text style={styles.sleepTimerHint}>A rádió megpróbál automatikusan újracsatlakozni.</Text>
            ) : null}
          </View>
          <View style={styles.playerMessagePanel}>
            <Text style={styles.playerFootnote}>{radioMessage}</Text>
            {selectedRadioChannel === 'remix' ? (
              <Text style={styles.playerTechnicalNote}>{remixMetadataStatus}</Text>
            ) : selectedRadioChannel === 'hits' ? (
              <Text style={styles.playerTechnicalNote}>{hitsMetadataStatus}</Text>
            ) : null}
            <Text style={styles.playerTechnicalNote}>Ha az adás nem indul el, ellenőrizd az internetkapcsolatot, majd indítsd újra ezt a csatornát.</Text>
          </View>
        </View>
      </>
    );
  };

  const renderDrivingMode = () => {
    const currentChannel = RADIO_CHANNELS[selectedRadioChannel];
    const currentTrack = selectedRadioChannel === 'remix' ? remixTrack : hitsTrack;
    const currentArtwork = selectedRadioChannel === 'remix' ? remixArtworkUrl : hitsArtworkUrl;
    const currentVolume = channelVolumes[selectedRadioChannel] ?? 0.8;
    const nextShow = getNextScheduledShow(weeklySchedule, new Date(drivingModeClock));
    const listenerTotal = listenerCounts.remix !== null || listenerCounts.hits !== null
      ? (listenerCounts.remix ?? 0) + (listenerCounts.hits ?? 0)
      : null;

    const adjustDrivingVolume = (delta: number) => {
      changeRadioVolume(Math.max(0, Math.min(1, currentVolume + delta)));
    };

    return (
      <View style={styles.drivingModeContent}>
        <View style={styles.drivingModeHeader}>
          <Pressable onPress={closeDrivingMode} style={styles.drivingModeExitButton} accessibilityRole="button" accessibilityLabel={language === 'en' ? 'Exit car mode' : 'Kilépés az autós módból'}>
            <Text style={styles.drivingModeExitGlyph}>‹</Text>
            <Text style={styles.drivingModeExitText}>Kilépés</Text>
          </Pressable>
          <View style={styles.drivingModeHeaderCenter}>
            <Text style={styles.drivingModeEyebrow}>RÁDIÓ69 · {language === 'en' ? 'DRIVING MODE' : 'VEZETÉSI MÓD'}</Text>
            <View style={styles.drivingModeLiveBadge}>
              <View style={[styles.drivingModeLiveDot, radioStatus.playing && styles.drivingModeLiveDotActive]} />
              <Text style={styles.drivingModeLiveText}>{radioStatus.playing ? (language === 'en' ? 'LIVE' : 'ÉLŐ ADÁS') : (language === 'en' ? 'PAUSED' : 'SZÜNETEL')}</Text>
            </View>
          </View>
          <View style={styles.drivingModeHeaderSpacer} />
        </View>

        <View style={[styles.drivingModeTrackCard, { borderColor: `${currentChannel.accent}75` }]}>
          <View style={styles.drivingModeArtworkWrap}>
            <Image
              source={currentArtwork ? { uri: currentArtwork } : require('../../assets/images/icon.png')}
              style={styles.drivingModeArtwork}
              resizeMode={currentArtwork ? 'cover' : 'contain'}
              accessibilityLabel={language === 'en' ? 'Current track artwork' : 'Aktuális zeneszám borítóképe'}
            />
          </View>
          <View style={styles.drivingModeTrackCopy}>
            <Text style={styles.drivingModeNowPlaying}>{language === 'en' ? 'NOW PLAYING' : 'MOST SZÓL'}</Text>
            <Text style={styles.drivingModeTrackTitle} numberOfLines={2}>
              {currentTrack?.title || currentChannel.name}
            </Text>
            <Text style={styles.drivingModeTrackArtist} numberOfLines={1}>
              {currentTrack?.artist || currentChannel.subtitle}
            </Text>
            <Text style={[styles.drivingModeChannelName, { color: currentChannel.accent }]}>{currentChannel.name.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.drivingModeChannelHeading}>
          <Text style={styles.drivingModeSectionLabel}>CSATORNAVÁLTÁS</Text>
          {listenerTotal !== null ? (
            <Text style={styles.drivingModeListenerCount}>{language === 'en' ? 'Listeners' : 'Hallgatók'}: {listenerTotal}</Text>
          ) : null}
        </View>
        <View style={styles.drivingModeChannelRow}>
          {(['remix', 'hits'] as RadioChannelId[]).map((channelId) => {
            const channel = RADIO_CHANNELS[channelId];
            const active = selectedRadioChannel === channelId;
            return (
              <Pressable
                key={channelId}
                onPress={() => { void startRadioChannel(channelId); }}
                style={({ pressed }) => [
                  styles.drivingModeChannelButton,
                  active && styles.drivingModeChannelButtonActive,
                  active && { borderColor: channel.accent, backgroundColor: `${channel.accent}20` },
                  pressed && styles.drivingModePressed,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${channel.name} ${language === 'en' ? 'station' : 'csatorna'}`}
              >
                <Text style={[styles.drivingModeChannelButtonTitle, active && { color: channel.accent }]}>{channel.name.replace('Rádió69 ', '')}</Text>
                <Text style={styles.drivingModeChannelButtonSub}>{active ? (language === 'en' ? 'SELECTED' : 'KIVÁLASZTVA') : (language === 'en' ? 'TAP TO PLAY' : 'INDÍTÁSHOZ KOPPINTS')}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.drivingModeControlsRow}>
          <Pressable
            onPress={() => adjustDrivingVolume(-0.1)}
            style={({ pressed }) => [styles.drivingModeVolumeButton, pressed && styles.drivingModePressed]}
            accessibilityRole="button"
            accessibilityLabel={language === 'en' ? 'Decrease volume' : 'Hangerő csökkentése'}
          >
            <Text style={styles.drivingModeVolumeGlyph}>−</Text>
          </Pressable>
          <Pressable
            onPress={toggleRadioPlayback}
            style={({ pressed }) => [styles.drivingModePlayButton, { backgroundColor: currentChannel.accent, shadowColor: currentChannel.accent }, pressed && styles.drivingModePressed]}
            accessibilityRole="button"
            accessibilityLabel={radioStatus.playing ? (language === 'en' ? 'Pause radio' : 'Rádió szüneteltetése') : (language === 'en' ? 'Start radio' : 'Rádió indítása')}
          >
            <Text style={styles.drivingModePlayGlyph}>{radioStatus.playing ? 'Ⅱ' : '▶'}</Text>
          </Pressable>
          <Pressable
            onPress={() => adjustDrivingVolume(0.1)}
            style={({ pressed }) => [styles.drivingModeVolumeButton, pressed && styles.drivingModePressed]}
            accessibilityRole="button"
            accessibilityLabel={language === 'en' ? 'Increase volume' : 'Hangerő növelése'}
          >
            <Text style={styles.drivingModeVolumeGlyph}>＋</Text>
          </Pressable>
        </View>
        <Text style={styles.drivingModeVolumeReadout}>{language === 'en' ? 'VOLUME' : 'HANGERŐ'} · {Math.round(currentVolume * 100)}%</Text>

        <View style={styles.drivingModeNextCard}>
          <View style={styles.drivingModeNextIcon}><Text style={styles.drivingModeNextGlyph}>♫</Text></View>
          <View style={styles.drivingModeNextCopy}>
            <Text style={styles.drivingModeNextLabel}>{language === 'en' ? 'NEXT SHOW' : 'KÖVETKEZŐ MŰSOR'}</Text>
            <Text style={styles.drivingModeNextTitle} numberOfLines={1}>{nextShow?.item.name || (language === 'en' ? 'No scheduled show' : 'Nincs meghirdetett műsor')}</Text>
            <Text style={styles.drivingModeNextTime} numberOfLines={1}>
              {nextShow ? `${translateUIString(nextShow.item.day, language)} · ${nextShow.item.time}` : (language === 'en' ? 'Check the weekly schedule for updates.' : 'A heti műsorrendben találsz további információt.')}
            </Text>
          </View>
        </View>
        <Text style={styles.drivingModeSafetyNote}>Állítsd be indulás előtt; vezetés közben ne kezeld a telefont.</Text>
      </View>
    );
  };

  const renderDetail = () => {
    if (!selectedShow) return null;
    return (
      <>
        <Pressable onPress={() => setSelectedShow(null)} style={styles.backButton}><Text style={styles.backButtonText}>‹  Vissza</Text></Pressable>
        <Artwork item={selectedShow} height={235} />
        <Text style={styles.detailStation}>RÁDIÓ69 · {selectedShow.category}</Text>
        <Text style={styles.detailTitle}>{selectedShow.name}</Text>
        <Text style={styles.detailDescription}>{selectedShow.description}</Text>
        <Text style={styles.detailSchedule}>{selectedShow.schedule}</Text>
        <View style={styles.detailActions}>
          <Pressable onPress={() => toggleSaved(selectedShow.id)} style={styles.detailActionButton}>
            <Text style={styles.detailActionIcon}>{savedIds.includes(selectedShow.id) ? '♥' : '♡'}</Text>
            <Text style={styles.detailActionText}>{savedIds.includes(selectedShow.id) ? 'Mentve' : 'Mentés'}</Text>
          </Pressable>
          <Pressable onPress={() => Share.share({ message: `${selectedShow.name} – Rádió69\nhttps://radio69zsivanyok.hu` }).catch(() => Alert.alert(language === 'en' ? 'Share' : 'Megosztás', language === 'en' ? 'Sharing is not available right now.' : 'A megosztás most nem érhető el.'))} style={styles.detailActionButton}>
            <Text style={styles.detailActionIcon}>↗</Text><Text style={styles.detailActionText}>Megosztás</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL('https://radio69zsivanyok.hu')} style={styles.detailActionButton}>
            <Text style={styles.detailActionIcon}>◎</Text><Text style={styles.detailActionText}>Weboldal</Text>
          </Pressable>
        </View>
        <View style={styles.trackListHeading}><Text style={styles.sectionTitle}>{selectedShow.id === 'zsivanyok' ? 'Podcast archívum' : 'A műsorról'}</Text></View>
        {selectedShow.id === 'zsivanyok' ? (
          <>
            <Text style={styles.aboutText}>
              A teljes adásokat és a legújabb videókat a Zsiványok Podcast hivatalos YouTube-csatornáján találod. A feltöltések automatikusan frissülnek.
            </Text>
            <View style={styles.podcastArchiveCard}>
              <View style={styles.podcastArchiveTopRow}>
                <View style={styles.podcastArchiveIcon}><Text style={styles.podcastArchiveIconText}>▶</Text></View>
                <View style={styles.podcastArchiveHeadingCopy}>
                  <Text style={styles.podcastArchiveKicker}>ZSIVÁNYOK PODCAST</Text>
                  <Text style={styles.podcastArchiveTitle}>Visszahallgatható adások</Text>
                </View>
              </View>
              <Text style={styles.podcastArchiveDescription}>
                A hivatalos csatorna videói és lejátszási listái. Az új epizódok a YouTube-ra feltöltés után itt is elérhetők.
              </Text>
              <Pressable
                onPress={() => { void Linking.openURL(ZSIVANYOK_PODCAST_VIDEOS_URL).catch(() => Alert.alert('YouTube', translateUIString('A YouTube most nem nyitható meg. Ellenőrizd az internetkapcsolatot, majd próbáld újra.', language))); }}
                style={styles.detailPlayButton}
                accessibilityRole="button"
                accessibilityLabel={language === 'en' ? 'Watch Zsiványok Podcast episodes on YouTube' : 'Zsiványok Podcast adások megnyitása YouTube-on'}
              >
                <Text style={styles.detailPlayGlyph}>▶</Text>
                <Text style={styles.detailPlayText}>Adások megnyitása YouTube-on</Text>
              </Pressable>
              <View style={styles.podcastArchiveSecondaryRow}>
                <Pressable
                  onPress={() => { void Linking.openURL(ZSIVANYOK_PODCAST_PLAYLISTS_URL).catch(() => Alert.alert('YouTube', translateUIString('A YouTube most nem nyitható meg. Ellenőrizd az internetkapcsolatot, majd próbáld újra.', language))); }}
                  style={styles.podcastArchiveSecondaryButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.podcastArchiveSecondaryText}>☷  Lejátszási listák</Text>
                </Pressable>
                <Pressable
                  onPress={() => { void Linking.openURL(ZSIVANYOK_PODCAST_CHANNEL_URL).catch(() => Alert.alert('YouTube', translateUIString('A YouTube most nem nyitható meg. Ellenőrizd az internetkapcsolatot, majd próbáld újra.', language))); }}
                  style={styles.podcastArchiveSecondaryButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.podcastArchiveSecondaryText}>◎  Csatorna</Text>
                </Pressable>
              </View>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.aboutText}>{selectedShow.description} A műsorhoz kapcsolódó friss hírek, adások és további tartalmak a Rádió69 alkalmazásban kapnak helyet.</Text>
            <Pressable onPress={() => openPlayer(selectedShow, true)} style={styles.detailPlayButton}>
              <Text style={styles.detailPlayGlyph}>▶</Text><Text style={styles.detailPlayText}>Rádió69 élő adás hallgatása</Text>
            </Pressable>
          </>
        )}
      </>
    );
  };

  const content = alarmClockOpen
    ? renderRadioAlarm()
    : selectedArticle
      ? renderArticleDetail()
    : selectedShow
      ? renderDetail()
      : tab === 'home'
        ? renderHome()
        : tab === 'waves'
          ? renderWaves()
          : tab === 'saved'
            ? renderSaved()
            : tab === 'articles'
              ? renderArticles()
              : tab === 'notifications'
                ? renderNotifications()
                : tab === 'schedule'
                  ? renderSchedule()
                  : tab === 'community'
                    ? renderCommunity()
                    : tab === 'history'
                      ? renderHistory()
                      : renderMore();

  return (
  <LanguageContext.Provider value={language}>
  <SafeAreaView style={styles.safeArea}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg} />
    <View style={styles.appOuter}>
      <View style={styles.appFrame}>
          <ScrollView
            key={alarmClockOpen ? 'radio-alarm-clock' : selectedArticle ? `article-${selectedArticle.id}` : selectedShow ? `detail-${selectedShow.id}` : tab}
            style={styles.mainScroll}
            contentContainerStyle={styles.mainContent}
            showsVerticalScrollIndicator={false}
          >
            {content}
          </ScrollView>
         <View style={styles.bottomArea}>
    <View style={styles.miniPlayer}>
      <Pressable onPress={() => openPlayer()} style={styles.miniPlayerMain}>
        <View style={styles.miniArtwork}>
          <Image
            source={selectedRadioChannel === 'remix' && remixArtworkUrl
              ? { uri: remixArtworkUrl }
              : selectedRadioChannel === 'hits' && hitsArtworkUrl
                ? { uri: hitsArtworkUrl }
                : require('../../assets/images/icon.png')}
            style={styles.miniArtworkImage}
            resizeMode={(selectedRadioChannel === 'remix' && remixArtworkUrl) || (selectedRadioChannel === 'hits' && hitsArtworkUrl) ? 'cover' : 'contain'}
            accessibilityLabel={(selectedRadioChannel === 'remix' && remixArtworkUrl) || (selectedRadioChannel === 'hits' && hitsArtworkUrl) ? 'A jelenlegi zeneszám borítóképe' : 'Rádió69'}
          />
        </View>
        <View style={styles.miniInfo}>
          <Text style={styles.miniTitle} numberOfLines={1}>
            {selectedRadioChannel === 'remix' && remixTrack
              ? remixTrack.title
              : selectedRadioChannel === 'hits' && hitsTrack ? hitsTrack.title : RADIO_CHANNELS[selectedRadioChannel].name}
          </Text>
          <Text style={styles.miniSubtitle} numberOfLines={1}>
            {selectedRadioChannel === 'remix' && remixTrack
              ? remixTrack.artist
              : selectedRadioChannel === 'hits' && hitsTrack
                ? hitsTrack.artist
                : radioStatus.playing ? 'ÉLŐ ADÁS · MOST SZÓL' : radioStatus.isBuffering ? 'KAPCSOLÓDÁS…' : hasRadioSource ? 'SZÜNETELTETVE' : 'Rádió69 élő adás'}
          </Text>
        </View>
      </Pressable>
      <Pressable onPress={toggleRadioPlayback} style={styles.transportButton} accessibilityRole="button" accessibilityLabel={radioStatus.playing ? 'Szüneteltetés' : 'Lejátszás'}>
        <Text style={styles.transportGlyph}>{radioStatus.playing ? 'Ⅱ' : '▶'}</Text>
      </Pressable>
      <Pressable onPress={() => openPlayer()} style={styles.transportButton} accessibilityRole="button" accessibilityLabel="Lejátszó megnyitása">
        <Text style={styles.transportGlyph}>⌃</Text>
      </Pressable>
    </View>

  <View style={styles.bottomTabs}>
    <BottomTab label="Kezdőlap" symbol="⌂" active={!selectedShow && !selectedArticle && tab === 'home'} onPress={() => goToTab('home')} />
    <BottomTab label="Műsorok" symbol="≋" active={!selectedShow && !selectedArticle && tab === 'waves'} onPress={() => goToTab('waves')} />
    <BottomTab label="Kedvencek" symbol="♡" active={!selectedShow && !selectedArticle && tab === 'saved'} onPress={() => goToTab('saved')} />
    <BottomTab label="Menü" symbol="☰" active={!selectedShow && !selectedArticle && (tab === 'more' || tab === 'articles' || tab === 'notifications' || tab === 'schedule' || tab === 'community' || tab === 'history')} onPress={() => goToTab('more')} />
  </View>
</View>
        {playerOpen ? (
          <Animated.View
            style={[styles.playerOverlay, { transform: [{ translateY: playerSlideAnim }] }]}
            accessibilityViewIsModal
          >
            <ScrollView
              style={styles.playerOverlayScroll}
              contentContainerStyle={styles.mainContent}
              showsVerticalScrollIndicator={false}
            >
              {renderPlayer()}
            </ScrollView>
          </Animated.View>
        ) : null}
        {drivingModeOpen ? (
          <Animated.View
            style={[styles.drivingModeOverlay, {
              opacity: drivingModeAnim,
              transform: [{ translateY: drivingModeAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
            }]}
            accessibilityViewIsModal
          >
            <SafeAreaView style={styles.drivingModeSafeArea}>
              <ScrollView contentContainerStyle={styles.drivingModeScrollContent} showsVerticalScrollIndicator={false}>
                {renderDrivingMode()}
              </ScrollView>
            </SafeAreaView>
          </Animated.View>
        ) : null}
        </View>
      </View>
    </SafeAreaView>
  </LanguageContext.Provider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  appOuter: { flex: 1, width: '100%', alignItems: 'center', backgroundColor: '#090912' },
  appFrame: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: C.bg, overflow: 'hidden', borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  mainScroll: { flex: 1 },
  mainContent: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24 },
  playerOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: C.bg, zIndex: 50, elevation: 50 },
  drivingModeOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 80, elevation: 80, backgroundColor: '#080811' },
  drivingModeSafeArea: { flex: 1, backgroundColor: '#080811' },
  drivingModeScrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 16 },
  drivingModeContent: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  drivingModeHeader: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  drivingModeExitButton: { minWidth: 76, minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: 14, backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  drivingModeExitGlyph: { color: '#F4EFFB', fontSize: 34, lineHeight: 38, marginRight: 3 },
  drivingModeExitText: { color: '#F4EFFB', fontSize: 12, fontWeight: '800' },
  drivingModeHeaderCenter: { flex: 1, alignItems: 'center' },
  drivingModeHeaderSpacer: { width: 76 },
  drivingModeEyebrow: { color: '#BFA8F2', fontSize: 10, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center' },
  drivingModeLiveBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, marginTop: 6, backgroundColor: 'rgba(255,255,255,0.06)' },
  drivingModeLiveDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6, backgroundColor: '#E2A45C' },
  drivingModeLiveDotActive: { backgroundColor: '#2BE59A' },
  drivingModeLiveText: { color: '#E9E4F2', fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
  drivingModeTrackCard: { flexDirection: 'row', alignItems: 'center', minHeight: 154, padding: 13, borderRadius: 20, borderWidth: 1, backgroundColor: '#141321', marginBottom: 16 },
  drivingModeArtworkWrap: { width: 124, height: 124, borderRadius: 15, overflow: 'hidden', backgroundColor: '#211737', alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  drivingModeArtwork: { width: '100%', height: '100%' },
  drivingModeTrackCopy: { flex: 1, minWidth: 0 },
  drivingModeNowPlaying: { color: '#9E91B7', fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginBottom: 8 },
  drivingModeTrackTitle: { color: '#F7F4FC', fontSize: 19, lineHeight: 24, fontWeight: '900' },
  drivingModeTrackArtist: { color: '#B6B1C6', fontSize: 13, fontWeight: '700', marginTop: 6 },
  drivingModeChannelName: { fontSize: 10, fontWeight: '900', letterSpacing: 1, marginTop: 9 },
  drivingModeChannelHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  drivingModeSectionLabel: { color: '#A39AB6', fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  drivingModeListenerCount: { color: '#8E89A2', fontSize: 10, fontWeight: '800' },
  drivingModeChannelRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  drivingModeChannelButton: { flex: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', backgroundColor: '#141321', paddingHorizontal: 8 },
  drivingModeChannelButtonActive: { borderWidth: 2 },
  drivingModeChannelButtonTitle: { color: '#F3EFF9', fontSize: 18, fontWeight: '900' },
  drivingModeChannelButtonSub: { color: '#88839A', fontSize: 8, fontWeight: '900', letterSpacing: 0.8, marginTop: 6, textAlign: 'center' },
  drivingModeControlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26, marginBottom: 8 },
  drivingModeVolumeButton: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1928', borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)' },
  drivingModeVolumeGlyph: { color: '#F4EFFB', fontSize: 32, lineHeight: 36, fontWeight: '700' },
  drivingModePlayButton: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.28, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 7 },
  drivingModePlayGlyph: { color: '#080811', fontSize: 42, lineHeight: 48, fontWeight: '900', marginLeft: 3 },
  drivingModePressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
  drivingModeVolumeReadout: { color: '#9E98B0', fontSize: 10, fontWeight: '900', letterSpacing: 1, textAlign: 'center', marginBottom: 16 },
  drivingModeNextCard: { flexDirection: 'row', alignItems: 'center', minHeight: 76, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 16, backgroundColor: '#141321', borderWidth: 1, borderColor: 'rgba(181,138,255,0.20)' },
  drivingModeNextIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(181,138,255,0.12)', marginRight: 11 },
  drivingModeNextGlyph: { color: '#C9ACFF', fontSize: 25, fontWeight: '900' },
  drivingModeNextCopy: { flex: 1, minWidth: 0 },
  drivingModeNextLabel: { color: '#A99ABB', fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  drivingModeNextTitle: { color: '#F4EFFB', fontSize: 13, fontWeight: '900', marginTop: 4 },
  drivingModeNextTime: { color: '#A6A0B5', fontSize: 10, fontWeight: '700', marginTop: 3 },
  drivingModeSafetyNote: { color: '#747084', fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 13 },
  playerCarModeButton: { width: 38, height: 42, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', backgroundColor: '#171526', alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  playerCarModeGlyph: { color: '#F4EFFB', fontSize: 18 },
  playerOverlayScroll: { flex: 1 },
  pageTopLine: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 },
  brandLockup: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  brandLogo: { width: 43, height: 43, borderRadius: 10 },
  brandDivider: { width: 1, height: 31, backgroundColor: 'rgba(255,255,255,0.12)', marginHorizontal: 9 },
  brandNameWrap: { justifyContent: 'center' },
  brandName: { color: '#F7F6FC', fontSize: 15, lineHeight: 17, fontWeight: '900', letterSpacing: -0.3 },
  brandNumber: { color: '#B58AFF' },
  brandSubtitle: { color: '#AAA6C0', fontSize: 6, lineHeight: 9, fontWeight: '800', letterSpacing: 1.7, marginTop: 3 },
  homeHero: { position: 'relative', overflow: 'hidden', padding: 18, marginBottom: 19, borderRadius: 22, backgroundColor: '#12121F', borderWidth: 1, borderColor: 'rgba(181,138,255,0.34)' },
  homeHeroGlowPurple: { position: 'absolute', width: 150, height: 150, borderRadius: 75, right: -65, top: -75, backgroundColor: '#8E36FF', opacity: 0.16 },
  homeHeroGlowCyan: { position: 'absolute', width: 105, height: 105, borderRadius: 53, left: -65, bottom: -70, backgroundColor: '#007EA6', opacity: 0.12 },
  homeHeroEyebrow: { flexDirection: 'row', alignItems: 'center', marginBottom: 13 },
  homeHeroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#62E9F1', marginRight: 8, shadowColor: '#62E9F1', shadowOpacity: 0.75, shadowRadius: 7, elevation: 2 },
  homeHeroEyebrowText: { color: '#C6C2D9', fontSize: 7, fontWeight: '900', letterSpacing: 1.15 },
  homeHeroTitle: { color: '#F7F6FC', fontSize: 28, lineHeight: 32, fontWeight: '900', letterSpacing: -0.9 },
  homeHeroAccentTitle: { color: '#C5A7FF', fontSize: 28, lineHeight: 32, fontWeight: '900', letterSpacing: -0.9 },
  homeHeroDescription: { color: '#A8A6BD', fontSize: 10, lineHeight: 16, marginTop: 11, maxWidth: 350 },
  homeHeroProof: { flexDirection: 'row', alignItems: 'center', marginTop: 15, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.09)' },
  homeHeroProofMark: { width: 25, height: 25, textAlign: 'center', textAlignVertical: 'center', color: '#B58AFF', fontSize: 14, borderRadius: 8, overflow: 'hidden', backgroundColor: 'rgba(181,138,255,0.10)', marginRight: 9 },
  homeHeroProofText: { color: '#F0EDFA', fontSize: 9, fontWeight: '800' },
  logoWrap: { width: 39, height: 36, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  logoGlyph: { color: C.purpleBright, fontSize: 31, fontWeight: '900', fontStyle: 'italic', lineHeight: 36, letterSpacing: -4, transform: [{ skewX: '-12deg' }] },
  logoDot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, right: 5, bottom: 5, backgroundColor: C.pink },
  headerIconButton: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headerSearchButton: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderRadius: 11, backgroundColor: 'rgba(181,138,255,0.13)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.42)' },
  headerSearchButtonActive: { backgroundColor: 'rgba(181,138,255,0.2)', borderColor: C.purpleBright },
  headerSearchButtonText: { color: '#F1ECFA', fontSize: 10, fontWeight: '800' },
  magnifierIcon: { width: 18, height: 18, position: 'relative', marginRight: 7 },
  magnifierIconSmall: { width: 17, height: 17, marginRight: 9 },
  magnifierLens: { position: 'absolute', width: 11, height: 11, left: 1, top: 1, borderRadius: 6, borderWidth: 2, borderColor: '#CDB7FF' },
  magnifierHandle: { position: 'absolute', width: 7, height: 2, left: 10, top: 12, borderRadius: 1, backgroundColor: '#CDB7FF', transform: [{ rotate: '45deg' }] },
  searchCloseGlyph: { color: '#F1ECFA', fontSize: 18, lineHeight: 19, marginRight: 6 },
  headerIcon: { color: C.text, fontSize: 20 },
  notificationDot: { position: 'absolute', width: 6, height: 6, borderRadius: 3, right: 5, top: 5, backgroundColor: C.purpleBright },
  pageTitle: { color: C.text, fontSize: 27, lineHeight: 33, fontWeight: '900', letterSpacing: -0.8, marginBottom: 18 },
  pageSubtitle: { color: C.muted, fontSize: 11, lineHeight: 17, marginTop: -10, marginBottom: 18 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5, marginBottom: 11 },
  sectionTitle: { color: C.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.35 },
  viewMoreButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#211D32' },
  viewMore: { color: '#F0EAF2', fontSize: 9, fontWeight: '700' },
  viewMoreArrow: { color: C.purpleBright, fontSize: 15, marginLeft: 5, lineHeight: 15 },
  horizontalCards: { paddingBottom: 2, paddingRight: 18 },
  radioHomeCards: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  radioHomeCard: { flex: 1, minWidth: 0, borderRadius: 17, backgroundColor: '#141321', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  radioHomeArtwork: { height: 118, alignItems: 'center', justifyContent: 'center', padding: 10, backgroundColor: '#0D0D19', position: 'relative' },
  radioHomeArtworkImage: { width: '100%', height: '100%' },
  radioHomeAccent: { position: 'absolute', height: 3, left: 12, right: 12, bottom: 0, borderRadius: 2 },
  radioHomeCardInfo: { paddingHorizontal: 10, paddingTop: 11, paddingBottom: 10 },
  radioHomeCardTitle: { color: C.text, fontSize: 10, fontWeight: '900' },
  radioHomeCardSubtitle: { color: C.muted, fontSize: 7, lineHeight: 11, minHeight: 22, marginTop: 4 },
  radioHomeCardAction: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  radioHomeCardPlay: { fontSize: 9, marginRight: 5 },
  radioHomeCardActionText: { color: '#C6C2D9', fontSize: 6, fontWeight: '900', letterSpacing: 0.7 },
  liveCard: { width: 245, marginRight: 12, borderRadius: 17, backgroundColor: '#141321', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  liveArtworkWrap: { position: 'relative' },
  liveRadioCardArtwork: { width: '100%', height: 160, alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: '#0D0D19' },
  liveRadioCardArtworkImage: { width: '100%', height: '100%' },
  artwork: { width: '100%', overflow: 'hidden', justifyContent: 'space-between', padding: 11 },
  artGlow: { position: 'absolute', width: 178, height: 178, borderRadius: 90, opacity: 0.66, right: -48, top: -58 },
  artRing: { position: 'absolute', width: 135, height: 135, borderRadius: 70, borderWidth: 2, opacity: 0.42, left: -51, bottom: -66 },
  artTopLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  artKicker: { color: 'rgba(255,255,255,0.82)', fontSize: 6, fontWeight: '900', letterSpacing: 1.25 },
  artBrand: { color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  artCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  artMark: { color: '#FFFFFF', textAlign: 'center', fontSize: 38, lineHeight: 42, fontWeight: '900', letterSpacing: -1.6, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 1, height: 3 }, textShadowRadius: 7 },
  artMarkCompact: { fontSize: 23, lineHeight: 26 },
  artMarkMusic: { fontSize: 33, lineHeight: 34, letterSpacing: -1.5 },
  artSubtitle: { fontSize: 7, fontWeight: '900', letterSpacing: 1.6, marginTop: 5 },
  artBottomLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  artBottomText: { color: 'rgba(255,255,255,0.7)', fontSize: 6, fontWeight: '800', letterSpacing: 1 },
  artAccent: { width: 22, height: 3, borderRadius: 2 },
  cardPlayButton: { position: 'absolute', right: 12, bottom: -16, width: 39, height: 39, borderRadius: 20, backgroundColor: '#090912', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  cardPlayGlyph: { color: C.text, fontSize: 12, marginLeft: 2 },
  liveCardInfo: { paddingHorizontal: 12, paddingTop: 13, paddingBottom: 11 },
  cardTitle: { color: C.text, fontSize: 12, fontWeight: '800', marginBottom: 4, paddingRight: 30 },
  cardDescription: { color: C.muted, fontSize: 8, lineHeight: 12, minHeight: 24 },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  cardMetaGlyph: { color: '#CFC4D2', fontSize: 8, marginRight: 5 },
  cardMetaText: { color: '#C6C2D9', fontSize: 6, fontWeight: '800', letterSpacing: 0.5 },
  popularList: { marginTop: 0, marginBottom: 4 },
  popularRow: { minHeight: 69, flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line },
  popularMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  popularCover: { width: 54, height: 54, borderRadius: 9, overflow: 'hidden', marginRight: 11 },
  popularInfo: { flex: 1, minWidth: 0 },
  popularTitle: { color: C.text, fontSize: 10, fontWeight: '800' },
  popularSubtitle: { color: C.muted, fontSize: 7, marginTop: 4 },
  heartButton: { width: 35, height: 38, alignItems: 'center', justifyContent: 'center' },
  heartGlyph: { color: '#9896AD', fontSize: 21 },
  heartGlyphActive: { color: C.purpleBright },
  articlesList: { marginTop: 1 },
  articleCard: { flexDirection: 'row', alignItems: 'center', padding: 9, marginBottom: 9, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  articleImage: { width: 75, height: 75, borderRadius: 8, backgroundColor: '#211737', marginRight: 10 },
  articleImageFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(181,138,255,0.25)' },
  articleFallbackText: { color: C.purpleBright, fontSize: 20, fontWeight: '900', letterSpacing: 1 },
  articleInfo: { flex: 1, minWidth: 0, paddingVertical: 2 },
  articleCategory: { color: C.purpleBright, fontSize: 6, fontWeight: '900', letterSpacing: 0.9 },
  articleTitle: { color: C.text, fontSize: 10, lineHeight: 14, fontWeight: '800', marginTop: 4 },
  articleExcerpt: { color: C.muted, fontSize: 7, lineHeight: 10, marginTop: 4 },
  articleArrow: { color: C.purpleBright, fontSize: 21, paddingHorizontal: 3 },
  articlesLoading: { flexDirection: 'row', alignItems: 'center', paddingVertical: 18, paddingHorizontal: 8 },
  articlesMessage: { paddingVertical: 16, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  articlesStatus: { color: C.muted, fontSize: 9, marginLeft: 8 },
  footer: { alignItems: 'center', paddingTop: 22, paddingBottom: 5 },
  footerBrand: { color: C.purpleBright, fontSize: 9, fontWeight: '900', letterSpacing: 3 },
  footerText: { color: C.dim, fontSize: 7, marginTop: 5 },
  categoryScroll: { flexGrow: 0, marginBottom: 13 },
  filterRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  searchBar: { flexDirection: 'row', alignItems: 'center', height: 45, borderRadius: 13, paddingHorizontal: 12, marginTop: -5, marginBottom: 13, backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(181,138,255,0.3)' },
  searchInput: { flex: 1, color: C.text, fontSize: 12, paddingVertical: 0 },
  searchClearButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#28233B' },
  searchClearText: { color: C.text, fontSize: 20, lineHeight: 22 },
  searchEmpty: { paddingVertical: 32, paddingHorizontal: 18, alignItems: 'center', borderRadius: 15, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line },
  searchEmptyTitle: { color: C.text, fontSize: 14, fontWeight: '800', marginBottom: 6 },
  searchEmptyText: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center' },
  filterChip: { borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.card, marginRight: 8 },
  filterChipActive: { borderColor: 'rgba(181,138,255,0.62)', backgroundColor: 'rgba(181,138,255,0.13)' },
  filterChipText: { color: C.muted, fontSize: 9, fontWeight: '700' },
  filterChipTextActive: { color: '#ECE6FF' },
  showListCard: { flexDirection: 'row', alignItems: 'center', padding: 10, marginBottom: 10, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, minHeight: 106 },
  showListArtwork: { width: 88, borderRadius: 9, overflow: 'hidden', marginRight: 12 },
  showListInfo: { flex: 1, minWidth: 0 },
  showCategory: { color: C.purpleBright, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  showListTitle: { color: C.text, fontSize: 13, fontWeight: '800', marginTop: 4 },
  showListDescription: { color: C.muted, fontSize: 10, lineHeight: 14, marginTop: 4 },
  showSchedule: { color: '#D8C0FF', fontSize: 9, fontWeight: '700', marginTop: 6 },
  showChevron: { color: C.purpleBright, fontSize: 22, paddingHorizontal: 4 },
  savedCount: { color: C.muted, fontSize: 8, fontWeight: '700' },
  emptyState: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 38, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginTop: 10 },
  emptyHeart: { color: C.purpleBright, fontSize: 40, marginBottom: 8 },
  emptyTitle: { color: C.text, fontSize: 13, fontWeight: '800' },
  emptyText: { color: C.muted, fontSize: 9, lineHeight: 15, textAlign: 'center', marginTop: 8 },
  primaryButton: { marginTop: 17, borderRadius: 22, backgroundColor: C.purple, paddingHorizontal: 17, paddingVertical: 10 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  profilePanel: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12, marginTop: 2, marginBottom: 17 },
  profileLogo: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#211737', borderWidth: 1, borderColor: 'rgba(181,138,255,0.3)', marginRight: 11 },
  profileLogoText: { color: C.purpleBright, fontSize: 16, fontWeight: '900' },
  profileName: { color: C.text, fontSize: 11, fontWeight: '800' },
  profileCaption: { color: C.muted, fontSize: 7, marginTop: 4 },
  profileChevron: { color: C.muted, fontSize: 20 },
  moreRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  moreIconWrap: { width: 37, height: 37, borderRadius: 11, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  moreIcon: { color: C.purpleBright, fontSize: 17 },
  moreTitle: { color: C.text, fontSize: 9, fontWeight: '800' },
  moreDescription: { color: C.muted, fontSize: 7, marginTop: 4 },
  versionText: { color: C.dim, textAlign: 'center', fontSize: 7, fontWeight: '800', letterSpacing: 1.5, marginTop: 27 },
  menuTopEyebrow: { color: C.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.4 },
  languageCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 13, marginBottom: 16, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: 'rgba(181,138,255,0.22)' },
  languageCardCopy: { flex: 1, minWidth: 0 },
  languageCardTitle: { color: C.text, fontSize: 12, fontWeight: '900' },
  languageCardSubtitle: { color: C.muted, fontSize: 10, marginTop: 4, lineHeight: 14 },
  languageChoiceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  languageChoice: { minHeight: 34, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  languageChoiceActive: { backgroundColor: 'rgba(181,138,255,0.18)', borderColor: C.purpleBright },
  languageChoiceText: { color: C.muted, fontSize: 10, fontWeight: '800' },
  languageChoiceTextActive: { color: '#F7F2FF' },
  menuHeroCard: { position: 'relative', overflow: 'hidden', borderRadius: 18, padding: 16, marginTop: 4, marginBottom: 23, backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(181,138,255,0.25)' },
  menuHeroGlow: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -75, top: -85, backgroundColor: 'rgba(181,138,255,0.12)' },
  menuHeroTop: { flexDirection: 'row', alignItems: 'center' },
  menuHeroLogo: { width: 58, height: 58, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#211737', borderWidth: 1, borderColor: 'rgba(181,138,255,0.42)', marginRight: 13, overflow: 'hidden' },
  menuHeroLogoImage: { width: '100%', height: '100%' },
  menuHeroBrandBlock: { flex: 1 },
  menuHeroEyebrow: { color: '#D79CE2', fontSize: 6, fontWeight: '900', letterSpacing: 1.2, marginBottom: 7 },
  menuHeroBrand: { color: C.text, fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },
  menuHeroBrandAccent: { color: C.purpleBright, fontSize: 16, fontWeight: '900', marginTop: 1 },
  menuHeroDescription: { color: '#C4C1D1', fontSize: 9, lineHeight: 15, marginTop: 15 },
  menuHeroButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: 'rgba(181,138,255,0.16)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.38)', paddingHorizontal: 13, paddingVertical: 8, marginTop: 14 },
  menuHeroButtonText: { color: '#F3DDF6', fontSize: 8, fontWeight: '900' },
  menuHeroButtonArrow: { color: C.purpleBright, fontSize: 12, fontWeight: '900', marginLeft: 9 },
  menuGroup: { backgroundColor: C.cardSoft, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, marginBottom: 22 },
  menuItemRow: { flexDirection: 'row', alignItems: 'center', minHeight: 59, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  menuItemText: { flex: 1, minWidth: 0 },
  menuSectionCaption: { color: C.muted, fontSize: 8, marginTop: -7, marginBottom: 11 },
  externalArrow: { color: C.purpleBright, fontSize: 15, paddingHorizontal: 3 },
  menuFooterText: { color: C.dim, fontSize: 8, textAlign: 'center', marginTop: 9, marginBottom: 8 },
  historyChannelRow: { flexDirection: 'row', gap: 9, marginTop: 2, marginBottom: 18 },
  historyChannelButton: { flex: 1, minHeight: 55, borderRadius: 13, borderWidth: 1, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  historyChannelButtonActive: { backgroundColor: 'rgba(181,138,255,0.12)' },
  historyChannelButtonText: { color: C.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  historyChannelButtonTextActive: { color: C.purpleBright },
  historyChannelCount: { color: C.dim, fontSize: 7, fontWeight: '700', marginTop: 4 },
  historyListHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  historyClearButton: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, backgroundColor: 'rgba(243,92,174,0.10)', borderWidth: 1, borderColor: 'rgba(243,92,174,0.24)' },
  historyClearButtonText: { color: '#F49AC8', fontSize: 7, fontWeight: '800' },
  historyDisabledText: { color: C.dim },
  historyTrackList: { borderRadius: 15, overflow: 'hidden', backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line, paddingHorizontal: 10 },
  historyTrackRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  historyTrackArtworkWrap: { width: 56, height: 56, borderRadius: 9, overflow: 'hidden', backgroundColor: '#0D0D19', marginRight: 11, alignItems: 'center', justifyContent: 'center' },
  historyTrackArtwork: { width: '100%', height: '100%' },
  historyTrackInfo: { flex: 1, minWidth: 0, paddingRight: 8 },
  historyTrackTitle: { color: C.text, fontSize: 10, fontWeight: '800', lineHeight: 14 },
  historyTrackArtist: { color: C.muted, fontSize: 8, marginTop: 4 },
  historyTrackDate: { color: C.dim, fontSize: 7, marginTop: 5 },
  historyTrackNumber: { color: C.purpleBright, fontSize: 10, fontWeight: '900', paddingHorizontal: 3 },
  historyEmptyState: { alignItems: 'center', paddingHorizontal: 23, paddingVertical: 31, borderRadius: 15, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  historyEmptyGlyph: { color: C.purpleBright, fontSize: 33, marginBottom: 8 },
  historyEmptyTitle: { color: C.text, fontSize: 12, fontWeight: '800' },
  historyEmptyText: { color: C.muted, fontSize: 9, lineHeight: 15, textAlign: 'center', marginTop: 7 },
  historyFootnote: { color: C.dim, fontSize: 7, lineHeight: 11, textAlign: 'center', marginTop: 13, marginBottom: 4 },
  communityTabRow: { flexDirection: 'row', gap: 6, padding: 5, borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginBottom: 14 },
  communityTab: { flex: 1, minHeight: 47, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 3, paddingVertical: 6 },
  communityTabActive: { backgroundColor: 'rgba(181,138,255,0.16)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.35)' },
  communityTabSymbol: { color: C.muted, fontSize: 14, marginBottom: 2 },
  communityTabText: { color: C.muted, fontSize: 7, fontWeight: '800' },
  communityTabTextActive: { color: '#E9D8FF' },
  communityCard: { backgroundColor: C.cardSoft, borderRadius: 15, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 13 },
  communityCardTitle: { color: C.text, fontSize: 14, fontWeight: '900', lineHeight: 19 },
  communityCardDescription: { color: C.muted, fontSize: 9, lineHeight: 15, marginTop: 6, marginBottom: 12 },
  communityFieldLabel: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 0.8, marginTop: 12, marginBottom: 6 },
  communityInput: { minHeight: 43, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', backgroundColor: '#10101B', color: C.text, fontSize: 10, paddingHorizontal: 11, paddingVertical: 9 },
  communityTextArea: { minHeight: 104, paddingTop: 11 },
  communityCharacterCount: { color: C.dim, fontSize: 7, textAlign: 'right', marginTop: 5 },
  communityPrivacyRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, marginTop: 14 },
  communityPrivacyTextWrap: { flex: 1, minWidth: 0, marginLeft: 7 },
  communityPrivacyText: { color: C.muted, fontSize: 8, lineHeight: 12 },
  communityPrivacyLink: { color: C.purpleBright, fontSize: 8, fontWeight: '800', marginTop: 4 },
  communitySubmitButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: C.purple, marginTop: 14, paddingHorizontal: 12 },
  communitySubmitButtonDisabled: { opacity: 0.55 },
  communitySubmitButtonText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  communityFeedback: { color: '#C9F6DF', backgroundColor: 'rgba(43,229,154,0.08)', borderWidth: 1, borderColor: 'rgba(43,229,154,0.25)', borderRadius: 11, padding: 10, marginBottom: 12, fontSize: 8, lineHeight: 13 },
  communityFeedbackError: { color: '#FFC7D2', backgroundColor: 'rgba(243,92,174,0.08)', borderColor: 'rgba(243,92,174,0.25)' },
  communityChoiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  communityChoiceChip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 17, paddingHorizontal: 10, paddingVertical: 8 },
  communityChoiceChipActive: { backgroundColor: 'rgba(181,138,255,0.16)', borderColor: 'rgba(181,138,255,0.55)' },
  communityChoiceText: { color: C.muted, fontSize: 7, fontWeight: '700' },
  communityChoiceTextActive: { color: '#E9D8FF' },
  communityPollList: { gap: 0 },
  communityPollEyebrow: { color: C.aqua, fontSize: 7, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  communityPollOptions: { gap: 8, marginTop: 8 },
  communityPollOption: { borderRadius: 11, borderWidth: 1, borderColor: C.line, backgroundColor: '#10101B', padding: 10 },
  communityPollOptionSelected: { borderColor: 'rgba(181,138,255,0.75)', backgroundColor: 'rgba(181,138,255,0.11)' },
  communityPollOptionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  communityPollOptionLabel: { color: C.text, fontSize: 9, fontWeight: '700', flex: 1 },
  communityPollOptionLabelActive: { color: '#E9D8FF' },
  communityPollRadio: { color: C.purpleBright, fontSize: 15 },
  communityPollPercent: { color: C.muted, fontSize: 7, fontWeight: '800' },
  communityPollBarTrack: { height: 6, borderRadius: 4, overflow: 'hidden', backgroundColor: '#2B2637', marginTop: 8 },
  communityPollBarFill: { height: '100%', borderRadius: 4, backgroundColor: C.purpleBright },
  communityPollYourVote: { color: C.aqua, fontSize: 7, fontWeight: '800', marginTop: 5 },
  communityPollFootnote: { color: C.muted, fontSize: 8, lineHeight: 13, marginTop: 11 },
  communityPollTotal: { color: C.dim, fontSize: 7, textAlign: 'right', marginTop: 9 },
  communityRefreshButton: { alignSelf: 'center', paddingHorizontal: 13, paddingVertical: 9, marginBottom: 12 },
  communityRefreshText: { color: C.purpleBright, fontSize: 8, fontWeight: '800' },
  communityNotice: { borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 14 },
  communityNoticeTitle: { color: C.purpleBright, fontSize: 8, fontWeight: '900', marginBottom: 6 },
  communityNoticeText: { color: C.muted, fontSize: 8, lineHeight: 14 },
  schedulePreviewGroup: { backgroundColor: C.cardSoft, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, marginBottom: 22 },
  schedulePreviewRow: { flexDirection: 'row', alignItems: 'center', minHeight: 59, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  schedulePreviewDay: { minWidth: 66, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 8, backgroundColor: 'rgba(181,138,255,0.13)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.25)', alignItems: 'center', marginRight: 10 },
  schedulePreviewDayText: { color: C.purpleBright, fontSize: 6, fontWeight: '900', letterSpacing: 0.6 },
  schedulePreviewInfo: { flex: 1, minWidth: 0 },
  schedulePreviewTitle: { color: C.text, fontSize: 9, fontWeight: '900' },
  schedulePreviewTime: { color: C.muted, fontSize: 7, marginTop: 4 },
  scheduleIntroCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 15, backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(181,138,255,0.22)', padding: 13, marginBottom: 22 },
  scheduleIntroIcon: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(181,138,255,0.16)', marginRight: 11 },
  scheduleIntroGlyph: { color: C.purpleBright, fontSize: 22 },
  scheduleIntroText: { flex: 1, minWidth: 0 },
  scheduleIntroTitle: { color: C.text, fontSize: 11, fontWeight: '900' },
  scheduleIntroDescription: { color: C.muted, fontSize: 8, lineHeight: 13, marginTop: 4 },
  scheduleSectionHeading: { marginBottom: 14 },
  scheduleSectionEyebrow: { color: C.aqua, fontSize: 7, fontWeight: '900', letterSpacing: 1.4, marginBottom: 6 },
  scheduleSectionTitle: { color: C.text, fontSize: 17, lineHeight: 22, fontWeight: '900', letterSpacing: -0.35 },
  scheduleSectionDescription: { color: C.muted, fontSize: 8, lineHeight: 13, marginTop: 6 },
  scheduleDaySection: { borderRadius: 15, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 11, marginBottom: 12 },
  scheduleDaySectionHeader: { flexDirection: 'row', alignItems: 'center', paddingBottom: 10, marginBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  scheduleDayHeaderMark: { width: 39, height: 39, borderRadius: 12, backgroundColor: 'rgba(181,138,255,0.15)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.3)', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  scheduleDayHeaderMarkText: { color: C.purpleBright, fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  scheduleDayHeaderTextWrap: { flex: 1, minWidth: 0 },
  scheduleDaySectionTitle: { color: C.text, fontSize: 12, fontWeight: '900' },
  scheduleDaySectionMeta: { color: C.muted, fontSize: 7, marginTop: 3 },
  scheduleDayCountPill: { minWidth: 27, height: 27, paddingHorizontal: 7, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(98,233,241,0.11)', borderWidth: 1, borderColor: 'rgba(98,233,241,0.25)' },
  scheduleDayCountPillText: { color: C.aqua, fontSize: 8, fontWeight: '900' },
  scheduleEmptyCompact: { borderRadius: 10, backgroundColor: '#10101B', padding: 11 },
  scheduleEmptyCompactText: { color: C.dim, fontSize: 8, lineHeight: 13 },
  scheduleTimeBadge: { alignSelf: 'flex-start', minWidth: 62, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(181,138,255,0.14)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.3)' },
  scheduleTimeBadgeText: { color: C.purpleBright, fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  scheduleTimeHint: { color: C.aqua, fontSize: 6, fontWeight: '900', letterSpacing: 0.5 },
  scheduleContinuousSection: { borderRadius: 16, backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(181,138,255,0.24)', padding: 13, marginTop: 5, marginBottom: 14 },
  scheduleContinuousCard: { flexDirection: 'row', alignItems: 'center', minHeight: 65, borderRadius: 12, backgroundColor: 'rgba(8,8,18,0.55)', borderWidth: 1, borderColor: C.line, paddingHorizontal: 10, paddingVertical: 9, marginTop: 9 },
  scheduleContinuousIcon: { width: 39, height: 39, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  scheduleContinuousIconText: { fontSize: 19, fontWeight: '900' },
  scheduleContinuousTextWrap: { flex: 1, minWidth: 0 },
  scheduleContinuousTitle: { color: C.text, fontSize: 10, fontWeight: '900' },
  scheduleContinuousDescription: { color: C.muted, fontSize: 7, lineHeight: 11, marginTop: 4 },
  scheduleContinuousPlay: { fontSize: 14, fontWeight: '900', paddingHorizontal: 5 },
  scheduleEmptyState: { borderRadius: 15, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line, alignItems: 'center', padding: 20, marginBottom: 14 },
  scheduleEmptyStateGlyph: { color: C.purpleBright, fontSize: 25, marginBottom: 8 },
  scheduleEmptyStateTitle: { color: C.text, fontSize: 9, fontWeight: '800', textAlign: 'center' },
  scheduleEmptyStateText: { color: C.muted, fontSize: 7, lineHeight: 12, textAlign: 'center', marginTop: 5 },
  scheduleList: { gap: 8, marginBottom: 0 },
  scheduleCard: { borderRadius: 12, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line, padding: 11 },
  scheduleCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9, minHeight: 27 },
  scheduleDayBadge: { alignSelf: 'flex-start', borderRadius: 8, backgroundColor: 'rgba(181,138,255,0.13)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.28)', paddingHorizontal: 9, paddingVertical: 6 },
  scheduleDayBadgeText: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 0.8 },
  scheduleCardTime: { color: '#D8C0FF', fontSize: 8, fontWeight: '900', textAlign: 'right', flexShrink: 1, marginLeft: 8 },
  scheduleCardTitle: { color: C.text, fontSize: 12, fontWeight: '900' },
  scheduleCardDescription: { color: C.muted, fontSize: 8, lineHeight: 13, marginTop: 5 },
  scheduleReminderRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 11, marginTop: 12 },
  scheduleReminderRowLast: { borderBottomWidth: 0 },
  scheduleReminderTextWrap: { flex: 1, minWidth: 0, paddingRight: 8 },
  scheduleReminderTitle: { color: '#EDE8FA', fontSize: 8, fontWeight: '900' },
  scheduleReminderDescription: { color: C.muted, fontSize: 7, lineHeight: 11, marginTop: 4 },
  scheduleMobileOnly: { color: C.purpleBright, fontSize: 7, fontWeight: '800', textAlign: 'right', maxWidth: 88 },
  scheduleReminderUnavailable: { borderTopWidth: 1, borderTopColor: C.line, marginTop: 12, paddingTop: 10 },
  scheduleReminderUnavailableText: { color: C.dim, fontSize: 7, lineHeight: 11 },
  scheduleReminderMessage: { color: '#E9D8F1', fontSize: 8, lineHeight: 13, textAlign: 'center', marginBottom: 12, paddingHorizontal: 8 },
  scheduleNotice: { borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 14 },
  scheduleNoticeTitle: { color: C.purpleBright, fontSize: 8, fontWeight: '900', marginBottom: 6 },
  scheduleNoticeText: { color: C.muted, fontSize: 8, lineHeight: 14 },
  notificationIntroCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 15, backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(181,138,255,0.22)', padding: 13, marginBottom: 22 },
  notificationIntroIcon: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(181,138,255,0.16)', marginRight: 11 },
  notificationIntroGlyph: { color: C.purpleBright, fontSize: 22 },
  notificationIntroTextWrap: { flex: 1, minWidth: 0 },
  notificationIntroTitle: { color: C.text, fontSize: 11, fontWeight: '900' },
  notificationIntroText: { color: C.muted, fontSize: 8, lineHeight: 13, marginTop: 4 },
  notificationSettingsGroup: { borderRadius: 15, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, marginBottom: 13 },
  notificationSettingRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.line },
  notificationSettingRowLast: { borderBottomWidth: 0 },
  notificationSettingIcon: { width: 35, height: 35, borderRadius: 10, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  notificationSettingGlyph: { color: C.purpleBright, fontSize: 16, fontWeight: '800' },
  notificationSettingTextWrap: { flex: 1, minWidth: 0, paddingRight: 7 },
  notificationSettingTitle: { color: C.text, fontSize: 9, fontWeight: '900' },
  notificationSettingDescription: { color: C.muted, fontSize: 7, lineHeight: 11, marginTop: 4 },
  notificationAllButton: { alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 12, backgroundColor: 'rgba(181,138,255,0.13)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.32)', marginTop: 2, marginBottom: 14, paddingHorizontal: 12 },
  notificationAllButtonText: { color: '#ECE6FF', fontSize: 8, fontWeight: '900' },
  notificationActivateButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: C.purple, paddingHorizontal: 14, marginBottom: 10, gap: 9 },
  notificationActivateButtonDisabled: { opacity: 0.65 },
  notificationActivateButtonGlyph: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  notificationActivateButtonText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  notificationRegistrationMessage: { color: '#E9D8F1', fontSize: 8, lineHeight: 13, textAlign: 'center', marginBottom: 12, paddingHorizontal: 8 },
  notificationNotice: { borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12 },
  notificationNoticeTitle: { color: C.purpleBright, fontSize: 8, fontWeight: '900', marginBottom: 6 },
  notificationNoticeText: { color: C.muted, fontSize: 8, lineHeight: 14 },
  notificationSavedHint: { color: C.dim, fontSize: 7, textAlign: 'center', marginTop: 11, marginBottom: 10 },

  backButton: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginBottom: 13 },
  backButtonText: { color: C.purpleBright, fontSize: 9, fontWeight: '800' },
  detailStation: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 1.2, marginTop: 17 },
  detailTitle: { color: C.text, fontSize: 24, lineHeight: 30, fontWeight: '900', marginTop: 6 },
  detailDescription: { color: '#C4C1D1', fontSize: 10, lineHeight: 17, marginTop: 9 },
  detailSchedule: { color: '#D8C0FF', fontSize: 8, fontWeight: '800', marginTop: 8 },
  detailActions: { flexDirection: 'row', marginTop: 18, marginBottom: 23, borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 16 },
  detailActionButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  detailActionIcon: { color: C.text, fontSize: 18 },
  detailActionText: { color: C.muted, fontSize: 7, fontWeight: '700', marginTop: 5 },
  detailPlayButton: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: C.purple, marginBottom: 14 },
  detailPlayGlyph: { color: '#FFFFFF', fontSize: 11, marginRight: 8 },
  detailPlayText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  trackListHeading: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16, marginBottom: 9 },
  aboutText: { color: C.muted, fontSize: 9, lineHeight: 16, marginBottom: 19 },
  podcastArchiveCard: { backgroundColor: C.card, borderWidth: 1, borderColor: 'rgba(192,43,157,0.38)', borderRadius: 18, padding: 14, marginBottom: 18 },
  podcastArchiveTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 11 },
  podcastArchiveIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(192,43,157,0.18)', borderWidth: 1, borderColor: 'rgba(244,139,215,0.35)', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  podcastArchiveIconText: { color: '#F48BD7', fontSize: 18, fontWeight: '900' },
  podcastArchiveHeadingCopy: { flex: 1 },
  podcastArchiveKicker: { color: '#F48BD7', fontSize: 7, fontWeight: '900', letterSpacing: 1.2 },
  podcastArchiveTitle: { color: C.text, fontSize: 15, fontWeight: '900', marginTop: 4 },
  podcastArchiveDescription: { color: C.muted, fontSize: 9, lineHeight: 15, marginBottom: 13 },
  podcastArchiveSecondaryRow: { flexDirection: 'row', gap: 10, marginTop: 1 },
  podcastArchiveSecondaryButton: { flex: 1, minHeight: 40, borderRadius: 11, borderWidth: 1, borderColor: C.line, backgroundColor: C.cardSoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  podcastArchiveSecondaryText: { color: C.text, fontSize: 8, fontWeight: '800' },
  playerTopBar: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 },
  playerBackButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)' },
  playerBackGlyph: { color: C.text, fontSize: 30, lineHeight: 31, marginTop: -3 },
  playerTopCenter: { flex: 1, alignItems: 'center' },
  playerEyebrow: { color: '#8F8BA4', fontSize: 7, fontWeight: '900', letterSpacing: 2.1 },
  playerStation: { color: C.text, fontSize: 11, fontWeight: '900', letterSpacing: 1.8, marginTop: 4 },
  playerShareButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', backgroundColor: '#171526', alignItems: 'center', justifyContent: 'center' },
  playerShareGlyph: { color: C.muted, fontSize: 19 },
  playerMain: { flex: 1, paddingTop: 8, paddingBottom: 12 },
  playerArtworkFrame: { width: '100%', height: 252, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#12121F', borderWidth: 1, borderColor: C.line, shadowColor: C.purple, shadowOpacity: 0.29, shadowRadius: 25, shadowOffset: { width: 0, height: 10 }, elevation: 9 },
  playerArtworkHalo: { position: 'absolute', width: 180, height: 180, borderRadius: 90, opacity: 0.12, top: 36, alignSelf: 'center' },
  playerArtworkTopRow: { position: 'absolute', zIndex: 2, top: 13, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  playerArtworkBadge: { minHeight: 25, paddingHorizontal: 9, borderRadius: 13, borderWidth: 1, backgroundColor: 'rgba(8,8,10,0.76)', flexDirection: 'row', alignItems: 'center' },
  playerArtworkBadgeDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  playerArtworkBadgeText: { color: '#F5EFF8', fontSize: 6, fontWeight: '900', letterSpacing: 1.05 },
  playerArtworkCornerMark: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  playerArtworkImage: { width: '100%', height: 222, backgroundColor: 'transparent', marginTop: 10 },
  playerArtworkBottomStrip: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 38, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(7,7,10,0.82)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  playerArtworkChannel: { fontSize: 7, fontWeight: '900', letterSpacing: 1.15 },
  playerArtworkOnline: { color: '#A39AA9', fontSize: 6, fontWeight: '800', letterSpacing: 0.8 },
  playerTrackRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  playerTrackText: { flex: 1, minWidth: 0 },
  playerTrackOverline: { color: '#8F8BA4', fontSize: 6, fontWeight: '900', letterSpacing: 1.5, marginBottom: 5 },
  playerTrackTitle: { color: C.text, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.5 },
  playerTrackSubtitle: { color: '#B6B2C6', fontSize: 9, marginTop: 5 },
  playerHeartButton: { width: 43, height: 43, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#171526', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  playerHeartGlyph: { color: '#BEB5C2', fontSize: 23 },
  playerHeartGlyphActive: { color: C.purpleBright },
  playerLiveStatus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 5, paddingHorizontal: 2 },
  playerLiveState: { flexDirection: 'row', alignItems: 'center' },
  playerLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.dim, marginRight: 8 },
  playerLiveDotActive: { backgroundColor: '#26D69B' },
  playerLiveText: { color: '#E7E2F2', fontSize: 7, fontWeight: '900', letterSpacing: 1.05 },
  playerLiveQuality: { color: '#8F8BA4', fontSize: 6, fontWeight: '900', letterSpacing: 1.05 },
  radioChannelSection: { marginTop: 17, marginBottom: 15 },
  radioChannelSectionTitle: { color: C.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.25, marginBottom: 9 },
  radioChannelRow: { flexDirection: 'row', gap: 9 },
  radioChannelOption: { flex: 1, minWidth: 0, minHeight: 99, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 13, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line },
  radioChannelOptionActive: { backgroundColor: 'rgba(181,138,255,0.12)', borderColor: 'rgba(181,138,255,0.68)' },
  radioChannelDot: { width: 7, height: 7, borderRadius: 4, marginBottom: 8, opacity: 0.65 },
  radioChannelDotSelected: { opacity: 1, shadowColor: C.purpleBright, shadowOpacity: 0.7, shadowRadius: 7, elevation: 3 },
  radioChannelName: { color: C.muted, fontSize: 9, fontWeight: '900' },
  radioChannelNameActive: { color: C.text },
  radioChannelDescription: { color: C.dim, fontSize: 7, lineHeight: 10, marginTop: 4, minHeight: 20 },
  radioChannelAction: { color: C.dim, fontSize: 6, fontWeight: '900', letterSpacing: 0.7, marginTop: 7 },
  radioChannelActionActive: { color: '#EBC5F1' },
  playerDivider: { height: 1, backgroundColor: C.line },
  playerControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 24, marginBottom: 18 },
  playerMainControlHalo: { width: 116, height: 116, borderRadius: 58, borderWidth: 1, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.22, shadowRadius: 23, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  playerMainControlRing: { width: 96, height: 96, borderRadius: 48, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  playerMainControl: { position: 'relative', overflow: 'hidden', width: 76, height: 76, borderRadius: 38, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.48, shadowRadius: 19, shadowOffset: { width: 0, height: 7 }, elevation: 10 },
  playerMainControlPressed: { transform: [{ scale: 0.93 }], opacity: 0.92 },
  playerMainControlShine: { position: 'absolute', top: 7, left: 13, right: 13, height: 22, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.19)' },
  playerMainControlGlyph: { color: '#FFFFFF', fontSize: 25, lineHeight: 30, marginLeft: 4, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.18)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  playerMainControlPauseGlyph: { marginLeft: 0, fontSize: 27 },
  sleepTimerPanel: { marginTop: 16, paddingHorizontal: 14, paddingVertical: 13, borderRadius: 16, borderWidth: 1, backgroundColor: 'rgba(20,19,33,0.96)' },
  sleepTimerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sleepTimerTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sleepTimerIcon: { width: 23, textAlign: 'center', fontSize: 21, fontWeight: '800' },
  sleepTimerTitle: { color: '#F2EFFA', fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
  sleepTimerSubtitle: { color: '#77758E', fontSize: 7, marginTop: 3 },
  sleepTimerCountdown: { fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  sleepTimerOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  sleepTimerChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.11)', backgroundColor: 'rgba(255,255,255,0.035)' },
  sleepTimerChipActive: { borderWidth: 1.2 },
  sleepTimerChipText: { color: '#BEB8CA', fontSize: 7, fontWeight: '900' },
  sleepTimerCancelChip: { borderColor: 'rgba(243,92,174,0.35)', backgroundColor: 'rgba(243,92,174,0.08)' },
  sleepTimerHint: { color: '#A8A6BD', fontSize: 7, lineHeight: 11, marginTop: 9 },
  sleepTimerFadeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 13, paddingTop: 11, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  sleepTimerFadeTextWrap: { flex: 1, minWidth: 0 },
  sleepTimerFadeTitle: { color: '#E7E2F3', fontSize: 8, fontWeight: '800' },
  sleepTimerFadeDescription: { color: '#8F8AA4', fontSize: 7, lineHeight: 11, marginTop: 4 },
  listenerStatsPanel: { backgroundColor: '#12121F', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(181,138,255,0.20)', padding: 13, marginTop: 12, marginBottom: 16 },
  listenerStatsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 11 },
  listenerStatsTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  listenerStatsLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2BE59A' },
  listenerStatsTitle: { color: '#DED5F4', fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  listenerStatsTotalWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  listenerStatsTotalLabel: { color: '#88839B', fontSize: 7, fontWeight: '700' },
  listenerStatsTotalValue: { color: '#F7F4FF', fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] },
  listenerStatsChannels: { flexDirection: 'row', gap: 9 },
  listenerStatsChannelCard: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 9, backgroundColor: 'rgba(255,255,255,0.025)' },
  listenerStatsChannelName: { fontSize: 7, fontWeight: '900', letterSpacing: 1.1 },
  listenerStatsChannelValue: { color: '#F7F4FF', fontSize: 19, fontWeight: '900', marginTop: 5, fontVariant: ['tabular-nums'] },
  listenerStatsFooter: { color: '#77738D', fontSize: 6, marginTop: 9, textAlign: 'right' },
  notificationHistorySection: { borderRadius: 16, padding: 13, backgroundColor: '#141321', borderWidth: 1, borderColor: 'rgba(181,138,255,0.19)', marginBottom: 17 },
  notificationHistoryHeadingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 },
  notificationHistoryHeadingText: { flex: 1, minWidth: 0 },
  notificationHistoryEyebrow: { color: '#DED5F4', fontSize: 8, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' },
  notificationHistoryCount: { color: '#9690A8', fontSize: 7, marginTop: 4 },
  notificationHistoryAction: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 9, backgroundColor: 'rgba(181,138,255,0.12)' },
  notificationHistoryActionText: { color: '#D7C0FF', fontSize: 6, fontWeight: '800' },
  notificationHistoryList: { gap: 7 },
  notificationHistoryItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 10, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.025)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.055)' },
  notificationHistoryItemUnread: { borderColor: 'rgba(181,138,255,0.32)', backgroundColor: 'rgba(181,138,255,0.055)' },
  notificationHistoryStatusDot: { width: 7, height: 7, borderRadius: 4, marginTop: 4, backgroundColor: '#555165' },
  notificationHistoryStatusDotUnread: { backgroundColor: '#B58AFF' },
  notificationHistoryItemText: { flex: 1, minWidth: 0 },
  notificationHistoryItemTitle: { color: '#F0ECF8', fontSize: 8, fontWeight: '800' },
  notificationHistoryItemBody: { color: '#B6B1C6', fontSize: 7, lineHeight: 12, marginTop: 4 },
  notificationHistoryItemDate: { color: '#77738D', fontSize: 6, marginTop: 6 },
  notificationHistoryEmpty: { color: '#9690A8', fontSize: 8, lineHeight: 13, paddingVertical: 8 },
  notificationHistoryLoading: { alignItems: 'center', padding: 13 },
  notificationHistoryFootnote: { color: '#77738D', fontSize: 6, lineHeight: 10, marginTop: 10 },
  notificationHistoryClearButton: { alignSelf: 'flex-end', marginTop: 9, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(243,92,174,0.22)' },
  notificationHistoryClearText: { color: '#DB90B6', fontSize: 6, fontWeight: '800' },
  volumePanel: { marginTop: 19, paddingHorizontal: 15, paddingVertical: 13, borderRadius: 17, borderWidth: 1, backgroundColor: 'rgba(20,19,33,0.96)', shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  volumeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  volumeHeadingGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  volumeHeadingIcon: { fontSize: 19, fontWeight: '900', width: 24, textAlign: 'center' },
  volumeTitle: { color: '#F2EFFA', fontSize: 8, fontWeight: '900', letterSpacing: 1.15 },
  volumeSubtitle: { color: '#77758E', fontSize: 6, fontWeight: '800', letterSpacing: 1.05, marginTop: 3 },
  volumePercentage: { minWidth: 43, textAlign: 'right', fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  volumeSliderRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 8 },
  volumeMinIcon: { color: '#BEB8CA', width: 17, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  volumeMutedIcon: { color: '#F35CAE' },
  volumeMaxIcon: { width: 31, textAlign: 'center', fontSize: 11, fontWeight: '900' },
  volumeSliderTouchArea: { flex: 1, minWidth: 0, height: 32, justifyContent: 'center' },
  volumeTrack: { position: 'relative', height: 6, width: '100%', borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.11)', justifyContent: 'center' },
  volumeFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 99, shadowOpacity: 0.55, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  volumeThumb: { position: 'absolute', top: -6, width: 18, height: 18, marginLeft: -9, borderRadius: 9, borderWidth: 2, backgroundColor: '#F8F6FF', shadowOpacity: 0.55, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  playerMessagePanel: { paddingHorizontal: 13, paddingVertical: 12, borderRadius: 16, backgroundColor: '#141321', borderWidth: 1, borderColor: 'rgba(181,138,255,0.18)', marginBottom: 12 },
  playerFootnote: { color: '#DED5F4', textAlign: 'center', fontSize: 8, lineHeight: 13, marginTop: 1, marginBottom: 5 },
  playerTechnicalNote: { color: '#89859F', textAlign: 'center', fontSize: 6, lineHeight: 10, marginHorizontal: 7, marginBottom: 1 },
  articleHeroImage: { width: '100%', height: 200, borderRadius: 14, backgroundColor: '#211737', marginBottom: 17 },
  articleHeroFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(181,138,255,0.25)' },
  articleDetailCategory: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 1.3, marginBottom: 7 },
  articleDetailTitle: { color: C.text, fontSize: 23, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 },
  articleDetailMeta: { color: C.dim, fontSize: 8, fontWeight: '700', marginTop: 10 },
  articleDetailExcerpt: { color: '#C6C2D9', fontSize: 12, lineHeight: 19, marginTop: 14, fontWeight: '600' },
  articleDetailIntro: { color: '#F0EAF2', fontSize: 12, lineHeight: 21, marginTop: 17, fontWeight: '600' },
  articleDetailDivider: { height: 1, backgroundColor: C.line, marginVertical: 17 },
  articleBodyText: { color: '#C4C1D1', fontSize: 11, lineHeight: 20, marginBottom: 14 },
  articleImageCaption: { color: C.dim, fontSize: 8, lineHeight: 13, marginTop: -4, marginBottom: 14 },
  articleSourcesPanel: { borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12, marginTop: 7, marginBottom: 18 },
  articleSourcesTitle: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 1, marginBottom: 7 },
  articleSourceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  articleSourceLabel: { color: '#DED5F4', fontSize: 9, fontWeight: '800' },
  articleSourceNote: { color: C.muted, fontSize: 7, lineHeight: 12, marginTop: 4 },
  articleSourceArrow: { color: C.purpleBright, fontSize: 15, marginLeft: 8 },
  articleBackBottom: { alignSelf: 'flex-start', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(181,138,255,0.3)', backgroundColor: 'rgba(181,138,255,0.09)', marginTop: 4, marginBottom: 10 },
  articleBackBottomText: { color: '#D8C0FF', fontSize: 8, fontWeight: '900' },
  bottomArea: { backgroundColor: '#10101C', borderTopWidth: 1, borderTopColor: C.line },
  miniPlayer: { minHeight: 57, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  miniPlayerMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  miniArtwork: { width: 37, height: 37, borderRadius: 7, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#211737', borderWidth: 1, borderColor: 'rgba(181,138,255,0.3)', marginRight: 9 },
  miniArtworkImage: { width: '100%', height: '100%' },
  miniArtworkText: { color: C.purpleBright, fontSize: 12, fontWeight: '900' },
  miniInfo: { flex: 1, minWidth: 0 },
  miniTitle: { color: C.text, fontSize: 8, fontWeight: '800' },
  miniSubtitle: { color: C.dim, fontSize: 7, marginTop: 4 },
  transportButton: { width: 28, height: 38, alignItems: 'center', justifyContent: 'center' },
  transportGlyph: { color: '#F8F6F9', fontSize: 12, fontWeight: '700' },
  bottomTabs: { flexDirection: 'row', minHeight: 55, alignItems: 'center', paddingHorizontal: 7, paddingTop: 3, paddingBottom: 4 },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  tabSymbol: { color: '#77717A', fontSize: 17, lineHeight: 20 },
  tabSymbolActive: { color: C.purpleBright },
  tabLabel: { color: '#77717A', fontSize: 7, fontWeight: '700', marginTop: 3 },
  tabLabelActive: { color: C.purpleBright },
  tabActiveMark: { width: 12, height: 2, borderRadius: 1, backgroundColor: C.purpleBright, marginTop: 4 },
  tabMarkHidden: { opacity: 0 },
  alarmClockCard: { padding: 15, marginBottom: 13, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  alarmClockSectionTitle: { color: C.text, fontSize: 12, fontWeight: '900', marginBottom: 13 },
  alarmClockTimeRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18, paddingVertical: 5 },
  alarmClockTimeColumn: { alignItems: 'center', minWidth: 82 },
  alarmClockTimeAdjust: { width: 56, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: 'rgba(181,138,255,0.12)', borderWidth: 1, borderColor: 'rgba(181,138,255,0.25)' },
  alarmClockTimeAdjustText: { color: C.purpleBright, fontSize: 21, fontWeight: '800', lineHeight: 25 },
  alarmClockTimeValue: { color: C.text, fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'], marginVertical: 5 },
  alarmClockTimeCaption: { color: C.dim, fontSize: 8, fontWeight: '900', letterSpacing: 1.2, marginTop: 7 },
  alarmClockTimeColon: { color: C.purpleBright, fontSize: 38, fontWeight: '900', marginTop: -14 },
  alarmClockDayRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 5 },
  alarmClockDayButton: { width: 38, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: C.line },
  alarmClockDayButtonActive: { backgroundColor: 'rgba(181,138,255,0.19)', borderColor: C.purpleBright },
  alarmClockDayText: { color: C.muted, fontSize: 9, fontWeight: '900' },
  alarmClockDayTextActive: { color: '#F7F2FF' },
  alarmClockQuickDays: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  alarmClockQuickButton: { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: C.line },
  alarmClockQuickText: { color: C.muted, fontSize: 8, fontWeight: '800' },
  alarmClockStationRow: { flexDirection: 'row', gap: 9 },
  alarmClockStationButton: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(255,255,255,0.035)' },
  alarmClockStationButtonRemix: { borderColor: C.purpleBright, backgroundColor: 'rgba(181,138,255,0.15)' },
  alarmClockStationButtonHits: { borderColor: '#62E9F1', backgroundColor: 'rgba(98,233,241,0.13)' },
  alarmClockStationText: { color: C.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
  alarmClockStationTextActive: { color: C.text },
  alarmClockFadeRow: { flexDirection: 'row', gap: 7 },
  alarmClockFadeButton: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(255,255,255,0.035)' },
  alarmClockFadeButtonActive: { borderColor: C.purpleBright, backgroundColor: 'rgba(181,138,255,0.16)' },
  alarmClockFadeText: { color: C.muted, fontSize: 8, fontWeight: '800' },
  alarmClockFadeTextActive: { color: '#F6F0FF' },
  alarmClockDescription: { color: C.muted, fontSize: 9, lineHeight: 14, marginTop: 11 },
  alarmClockPermissionCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, marginBottom: 13, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(98,233,180,0.24)', backgroundColor: 'rgba(98,233,180,0.06)' },
  alarmClockStatusDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#62E9B4' },
  alarmClockPermissionCopy: { flex: 1, minWidth: 0 },
  alarmClockStatusTitle: { color: C.text, fontSize: 10, fontWeight: '900' },
  alarmClockEnabledBadge: { color: '#62E9B4', fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  alarmClockPermissionButton: { minHeight: 43, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(255,209,139,0.45)', backgroundColor: 'rgba(255,209,139,0.08)', marginBottom: 10 },
  alarmClockPermissionButtonText: { color: '#FFD18B', fontSize: 9, fontWeight: '900' },
  alarmClockMessage: { color: C.purpleBright, fontSize: 10, lineHeight: 15, marginBottom: 11 },
  alarmClockSaveButton: { minHeight: 49, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: C.purple, marginBottom: 9 },
  alarmClockSaveButtonDisabled: { opacity: 0.45 },
  alarmClockSaveButtonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  alarmClockSecondaryActions: { flexDirection: 'row', gap: 8, marginBottom: 9 },
  alarmClockCancelButton: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: 'rgba(243,92,174,0.35)', backgroundColor: 'rgba(243,92,174,0.08)' },
  alarmClockCancelText: { color: '#F38FB9', fontSize: 8, fontWeight: '900' },
  alarmClockStopButton: { minWidth: 95, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface },
  alarmClockStopText: { color: C.text, fontSize: 8, fontWeight: '900' },
  alarmClockFootnote: { color: C.dim, fontSize: 8, lineHeight: 13, marginTop: 8, marginBottom: 22 },
});
