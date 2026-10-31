import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getPublishedArticles, type RadioArticle } from '../lib/articles';
import {
  registerAndSavePushNotificationsAsync,
  syncSavedPushTokenWithPreferences,
} from '../lib/notifications';

type TabKey = 'home' | 'waves' | 'saved' | 'more' | 'articles' | 'notifications';
type ShowVariant = 'live' | 'music' | 'top40' | 'podcast' | 'talk';
type ShowFilter = 'Mind' | 'Élő adás' | 'Zenei műsorok' | 'Slágerlista' | 'Rádióműsorok' | 'Podcastok';
type ShowItem = {
  id: string;
  name: string;
  category: string;
  description: string;
  schedule: string;
  mark: string;
  variant: ShowVariant;
};

type RadioChannelId = 'remix' | 'hits';
type RadioChannel = {
  id: RadioChannelId;
  name: string;
  streamUrl: string;
  subtitle: string;
  accent: string;
};

const RADIO_CHANNELS: Record<RadioChannelId, RadioChannel> = {
  remix: {
    id: 'remix',
    name: 'Rádió69 Remix',
    streamUrl: 'http://s03.diazol.hu:7160/stream',
    subtitle: 'Elektronikus és remix hangulat',
    accent: '#C42BD2',
  },
  hits: {
    id: 'hits',
    name: 'Rádió69 Hits',
    streamUrl: 'https://s03.diazol.hu:7162/teszt',
    subtitle: 'A legjobb slágerek',
    accent: '#20C6D7',
  },
};

type NotificationPreferenceKey = 'articles' | 'shows' | 'importantNews';
type NotificationPreferences = Record<NotificationPreferenceKey, boolean>;

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  articles: false,
  shows: false,
  importantNews: false,
};

const C = {
  bg: '#08080A',
  surface: '#111114',
  card: '#18171B',
  cardSoft: '#141317',
  line: 'rgba(255,255,255,0.075)',
  text: '#F7F4F8',
  muted: '#AAA3AD',
  dim: '#746E78',
  purple: '#A91BB8',
  purpleBright: '#C42BD2',
  pink: '#E03DCE',
  aqua: '#10B98E',
};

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
    id: 'daveshow',
    name: 'Dave Show',
    category: 'RÁDIÓMŰSOR',
    description: 'Zene, aktualitások és kötetlen rádiós hangulat.',
    schedule: 'Vasárnap · 19:00–21:00',
    mark: 'D',
    variant: 'talk',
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
    base: '#170A20', glow: '#C51BC7', accent: '#28C8D8', kicker: 'A TE HANGOD · A TE RÁDIÓD', title: 'RÁDIÓ69', subtitle: 'A TE RÁDIÓD',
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
  talk: {
    base: '#17102C', glow: '#7B35CB', accent: '#E76BC9', kicker: 'RÁDIÓMŰSOR', title: 'DAVE SHOW', subtitle: 'ZENE · HANGULAT',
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
    <View style={styles.logoWrap} accessibilityLabel="Rádió69">
      <Text style={styles.logoGlyph}>M</Text>
      <View style={styles.logoDot} />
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

export default function IndexScreen() {
  const radioPlayer = useAudioPlayer(null, {
    updateInterval: 1000,
    keepAudioSessionActive: true,
  });
  const radioStatus = useAudioPlayerStatus(radioPlayer);
  const [selectedRadioChannel, setSelectedRadioChannel] = useState<RadioChannelId>('remix');
  const [hasRadioSource, setHasRadioSource] = useState(false);
  const [radioMessage, setRadioMessage] = useState('Válassz csatornát, majd indítsd el az élő adást.');
  const [tab, setTab] = useState<TabKey>('home');
  const [selectedShow, setSelectedShow] = useState<ShowItem | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<RadioArticle | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [notificationPreferencesLoaded, setNotificationPreferencesLoaded] = useState(false);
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
  const [playerItem, setPlayerItem] = useState<ShowItem>(shows[0]);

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

  const savedShows = useMemo(() => shows.filter((show) => savedIds.includes(show.id)), [savedIds]);

  const goToTab = (next: TabKey) => {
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

  const startRadioChannel = async (channelId: RadioChannelId) => {
    const channel = RADIO_CHANNELS[channelId];
    setSelectedRadioChannel(channelId);
    setHasRadioSource(true);
    setRadioMessage(`${channel.name} betöltése…`);

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      });

      radioPlayer.replace(channel.streamUrl);

      if (Platform.OS !== 'web') {
        try {
          radioPlayer.setActiveForLockScreen(
            true,
            {
              title: channel.name,
              artist: 'Rádió69',
              albumTitle: 'Élő online rádió',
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
      Alert.alert('Nem indult el a rádió', message);
    }
  };

  const toggleRadioPlayback = () => {
    if (radioStatus.playing) {
      radioPlayer.pause();
      setRadioMessage('A lejátszás szünetel.');
      return;
    }

    if (hasRadioSource) {
      setRadioMessage('Kapcsolódás a Rádió69 adásához…');
      radioPlayer.play();
      return;
    }

    void startRadioChannel(selectedRadioChannel);
  };

  const openPlayer = (item: ShowItem = shows[0], autoStart = false) => {
    setPlayerItem(item);
    setPlayerOpen(true);
    if (autoStart) {
      void startRadioChannel(selectedRadioChannel);
    }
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
          {selectedArticle.published_at ? `${selectedArticle.published_at}  ·  ` : ''}{selectedArticle.read_time || '3 perc'} olvasás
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
                  if (source?.url) Linking.openURL(source.url).catch(() => Alert.alert('Nem sikerült megnyitni', 'A forrás hivatkozása most nem nyitható meg.'));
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
        <Artwork item={item} height={160} />
        <Pressable onPress={(event) => { event.stopPropagation(); openPlayer(item, true); }} style={styles.cardPlayButton} accessibilityRole="button" accessibilityLabel="Lejátszó megnyitása">
          <Text style={styles.cardPlayGlyph}>▶</Text>
        </Pressable>
      </View>
      <View style={styles.liveCardInfo}>
        <Text style={styles.cardTitle} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.cardDescription} numberOfLines={2}>{item.description}</Text>
        <View style={styles.cardMetaRow}>
          <Text style={styles.cardMetaGlyph}>◖))</Text>
          <Text style={styles.cardMetaText}>{item.id === 'live' ? 'HAMAROSAN ÉLŐ ADÁS' : item.schedule.toLocaleUpperCase('hu-HU')}</Text>
        </View>
      </View>
    </Pressable>
  );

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
      <Text style={styles.pageTitle}>Kezdőlap</Text>
      <SectionHeading title="Élő adás" actionLabel="Összes" onMore={() => goToTab('waves')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalCards}>
        {shows.slice(0, 3).map(renderLiveCard)}
      </ScrollView>
      <SectionHeading title="Népszerű műsorok" actionLabel="Összes" onMore={() => goToTab('waves')} />
      <View style={styles.popularList}>{[shows[1], shows[2], shows[3]].map(renderPopularRow)}</View>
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
    const filtered = shows.filter((item) => {
      const matchesCategory = showFilter === 'Mind'
        ? true
        : showFilter === 'Élő adás'
          ? item.variant === 'live'
          : showFilter === 'Zenei műsorok'
            ? item.variant === 'music'
            : showFilter === 'Slágerlista'
              ? item.variant === 'top40'
              : showFilter === 'Rádióműsorok'
                ? item.variant === 'talk'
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
          {(['Mind', 'Élő adás', 'Zenei műsorok', 'Slágerlista', 'Rádióműsorok', 'Podcastok'] as const).map((filter) => (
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
      Alert.alert('Nem sikerült megnyitni', 'Ellenőrizd az internetkapcsolatot, majd próbáld újra.');
    });
  };

  const updateNotificationPreference = (key: NotificationPreferenceKey, value: boolean) => {
    setNotificationPreferences((current) => ({ ...current, [key]: value }));
  };

  const setAllNotificationPreferences = (value: boolean) => {
    setNotificationPreferences({ articles: value, shows: value, importantNews: value });
  };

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
                trackColor={{ false: '#39343D', true: 'rgba(196,43,210,0.72)' }}
                thumbColor={notificationPreferences[option.key] ? '#F7D8FA' : '#B8AFBD'}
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

  const showAppInfo = () => {
    Alert.alert(
      'A Rádió69 alkalmazásról',
      'Rádió69 – Zene, történetek és közösség egy helyen.\n\nVerzió: 1.0.0\n\nKöszönjük, hogy velünk tartasz!'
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

      <View style={styles.menuHeroCard}>
        <View style={styles.menuHeroGlow} />
        <View style={styles.menuHeroTop}>
          <View style={styles.menuHeroLogo}><Text style={styles.menuHeroLogoText}>69</Text></View>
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
        <Pressable onPress={() => Share.share({ message: 'Nézd meg a Rádió69 alkalmazást és a Rádió69 világát! https://radio69zsivanyok.hu' }).catch(() => Alert.alert('Megosztás', 'A megosztás most nem érhető el.'))} style={styles.menuItemRow}>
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

      <Text style={styles.versionText}>RÁDIÓ69 ALKALMAZÁS  ·  1.0.0</Text>
      <Text style={styles.menuFooterText}>Köszönjük, hogy velünk tartasz! 💜</Text>
    </>
  );

  const renderPlayer = () => {
    const currentChannel = RADIO_CHANNELS[selectedRadioChannel];
    const liveStatus = radioStatus.error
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
          <Pressable onPress={() => setPlayerOpen(false)} style={styles.playerBackButton}>
            <Text style={styles.playerBackGlyph}>‹</Text>
          </Pressable>
          <View style={styles.playerTopCenter}>
            <Text style={styles.playerEyebrow}>ÉLŐ RÁDIÓ</Text>
            <Text style={styles.playerStation}>RÁDIÓ69</Text>
          </View>
          <Pressable onPress={() => Share.share({ message: `${currentChannel.name} – Rádió69\nhttps://radio69zsivanyok.hu` }).catch(() => Alert.alert('Megosztás', 'A megosztás most nem érhető el.'))} style={styles.playerShareButton}>
            <Text style={styles.playerShareGlyph}>↗</Text>
          </Pressable>
        </View>
        <View style={styles.playerMain}>
          <View style={styles.playerArtworkFrame}>
            <Artwork item={shows[0]} height={230} />
          </View>
          <View style={styles.playerTrackRow}>
            <View style={styles.playerTrackText}>
              <Text style={styles.playerTrackTitle} numberOfLines={2}>{currentChannel.name}</Text>
              <Text style={styles.playerTrackSubtitle}>{currentChannel.subtitle}</Text>
            </View>
            <Pressable onPress={() => toggleSaved('live')} style={styles.playerHeartButton}>
              <Text style={[styles.playerHeartGlyph, savedIds.includes('live') && styles.playerHeartGlyphActive]}>{savedIds.includes('live') ? '♥' : '♡'}</Text>
            </Pressable>
          </View>

          <View style={styles.playerLiveStatus}>
            <View style={[styles.playerLiveDot, radioStatus.playing && styles.playerLiveDotActive]} />
            <Text style={styles.playerLiveText}>{liveStatus}</Text>
          </View>

          <View style={styles.radioChannelSection}>
            <Text style={styles.radioChannelSectionTitle}>VÁLASSZ ÉLŐ CSATORNÁT</Text>
            <View style={styles.radioChannelRow}>
              {(Object.keys(RADIO_CHANNELS) as RadioChannelId[]).map((channelId) => {
                const channel = RADIO_CHANNELS[channelId];
                const active = selectedRadioChannel === channelId;
                return (
                  <Pressable
                    key={channel.id}
                    onPress={() => { void startRadioChannel(channel.id); }}
                    style={[styles.radioChannelOption, active && styles.radioChannelOptionActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={[styles.radioChannelDot, { backgroundColor: channel.accent }, active && styles.radioChannelDotSelected]} />
                    <Text style={[styles.radioChannelName, active && styles.radioChannelNameActive]}>{channel.name}</Text>
                    <Text style={styles.radioChannelDescription}>{channel.subtitle}</Text>
                    <Text style={[styles.radioChannelAction, active && styles.radioChannelActionActive]}>{active ? 'KIVÁLASZTVA' : 'LEJÁTSZÁS'}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.playerDivider} />
          <View style={styles.playerControls}>
            <View style={styles.playerSideControl}>
              <Text style={styles.playerSideControlGlyph}>69</Text>
            </View>
            <Pressable
              onPress={toggleRadioPlayback}
              style={styles.playerMainControl}
              accessibilityRole="button"
              accessibilityLabel={radioStatus.playing ? 'Rádió szüneteltetése' : 'Rádió indítása'}
            >
              <Text style={styles.playerMainControlGlyph}>{radioStatus.playing ? 'Ⅱ' : '▶'}</Text>
            </Pressable>
            <Pressable onPress={() => void startRadioChannel(selectedRadioChannel === 'remix' ? 'hits' : 'remix')} style={styles.playerSideControl} accessibilityRole="button" accessibilityLabel="Váltás a másik rádiócsatornára">
              <Text style={styles.playerSideControlGlyph}>⇄</Text>
            </Pressable>
          </View>
          <Text style={styles.playerFootnote}>{radioMessage}</Text>
          <Text style={styles.playerTechnicalNote}>Ha az adás nem indul el, ellenőrizd az internetkapcsolatot, vagy próbáld meg a másik csatornát.</Text>
        </View>
      </>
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
          <Pressable onPress={() => Share.share({ message: `${selectedShow.name} – Rádió69\nhttps://radio69zsivanyok.hu` }).catch(() => Alert.alert('Megosztás', 'A megosztás most nem érhető el.'))} style={styles.detailActionButton}>
            <Text style={styles.detailActionIcon}>↗</Text><Text style={styles.detailActionText}>Megosztás</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL('https://radio69zsivanyok.hu')} style={styles.detailActionButton}>
            <Text style={styles.detailActionIcon}>◎</Text><Text style={styles.detailActionText}>Weboldal</Text>
          </Pressable>
        </View>
        <View style={styles.trackListHeading}><Text style={styles.sectionTitle}>A műsorról</Text></View>
        <Text style={styles.aboutText}>{selectedShow.description} A műsorhoz kapcsolódó friss hírek, adások és további tartalmak a Rádió69 alkalmazásban kapnak helyet.</Text>
        <Pressable onPress={() => openPlayer(selectedShow, true)} style={styles.detailPlayButton}>
          <Text style={styles.detailPlayGlyph}>▶</Text><Text style={styles.detailPlayText}>Rádió69 élő adás hallgatása</Text>
        </Pressable>
      </>
    );
  };

  const content = playerOpen
    ? renderPlayer()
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
                  : renderMore();

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <View style={styles.appOuter}>
        <View style={styles.appFrame}>
          <ScrollView
            key={playerOpen ? 'player-screen' : selectedArticle ? `article-${selectedArticle.id}` : selectedShow ? `detail-${selectedShow.id}` : tab}
            style={styles.mainScroll}
            contentContainerStyle={styles.mainContent}
            showsVerticalScrollIndicator={false}
          >
            {content}
          </ScrollView>
          {!playerOpen ? <View style={styles.bottomArea}>
            <View style={styles.miniPlayer}>
              <Pressable onPress={() => openPlayer()} style={styles.miniPlayerMain}>
                <View style={styles.miniArtwork}><Text style={styles.miniArtworkText}>69</Text></View>
                <View style={styles.miniInfo}>
                  <Text style={styles.miniTitle} numberOfLines={1}>{RADIO_CHANNELS[selectedRadioChannel].name}</Text>
                  <Text style={styles.miniSubtitle} numberOfLines={1}>{radioStatus.playing ? 'ÉLŐ ADÁS · MOST SZÓL' : radioStatus.isBuffering ? 'KAPCSOLÓDÁS…' : hasRadioSource ? 'SZÜNETELTETVE' : 'Rádió69 élő adás'}</Text>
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
              <BottomTab label="Menü" symbol="☰" active={!selectedShow && !selectedArticle && (tab === 'more' || tab === 'articles' || tab === 'notifications')} onPress={() => goToTab('more')} />
            </View>
          </View> : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  appOuter: { flex: 1, width: '100%', alignItems: 'center', backgroundColor: '#050506' },
  appFrame: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: C.bg, overflow: 'hidden', borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.035)' },
  mainScroll: { flex: 1 },
  mainContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 22 },
  pageTopLine: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  logoWrap: { width: 39, height: 36, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  logoGlyph: { color: C.purpleBright, fontSize: 31, fontWeight: '900', fontStyle: 'italic', lineHeight: 36, letterSpacing: -4, transform: [{ skewX: '-12deg' }] },
  logoDot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, right: 5, bottom: 5, backgroundColor: C.pink },
  headerIconButton: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headerSearchButton: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderRadius: 11, backgroundColor: 'rgba(169,27,184,0.18)', borderWidth: 1, borderColor: 'rgba(196,43,210,0.48)' },
  headerSearchButtonActive: { backgroundColor: 'rgba(169,27,184,0.28)', borderColor: C.purpleBright },
  headerSearchButtonText: { color: '#F5E5F7', fontSize: 10, fontWeight: '800' },
  magnifierIcon: { width: 18, height: 18, position: 'relative', marginRight: 7 },
  magnifierIconSmall: { width: 17, height: 17, marginRight: 9 },
  magnifierLens: { position: 'absolute', width: 11, height: 11, left: 1, top: 1, borderRadius: 6, borderWidth: 2, borderColor: '#E9B8F0' },
  magnifierHandle: { position: 'absolute', width: 7, height: 2, left: 10, top: 12, borderRadius: 1, backgroundColor: '#E9B8F0', transform: [{ rotate: '45deg' }] },
  searchCloseGlyph: { color: '#F5E5F7', fontSize: 18, lineHeight: 19, marginRight: 6 },
  headerIcon: { color: C.text, fontSize: 20 },
  notificationDot: { position: 'absolute', width: 6, height: 6, borderRadius: 3, right: 5, top: 5, backgroundColor: C.purpleBright },
  pageTitle: { color: C.text, fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6, marginBottom: 18 },
  pageSubtitle: { color: C.muted, fontSize: 11, lineHeight: 17, marginTop: -10, marginBottom: 18 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5, marginBottom: 11 },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  viewMoreButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#242127' },
  viewMore: { color: '#F0EAF2', fontSize: 9, fontWeight: '700' },
  viewMoreArrow: { color: C.purpleBright, fontSize: 15, marginLeft: 5, lineHeight: 15 },
  horizontalCards: { paddingBottom: 2, paddingRight: 18 },
  liveCard: { width: 245, marginRight: 12, borderRadius: 17, backgroundColor: '#1A191D', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  liveArtworkWrap: { position: 'relative' },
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
  cardPlayButton: { position: 'absolute', right: 12, bottom: -16, width: 39, height: 39, borderRadius: 20, backgroundColor: '#08080A', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  cardPlayGlyph: { color: C.text, fontSize: 12, marginLeft: 2 },
  liveCardInfo: { paddingHorizontal: 12, paddingTop: 13, paddingBottom: 11 },
  cardTitle: { color: C.text, fontSize: 12, fontWeight: '800', marginBottom: 4, paddingRight: 30 },
  cardDescription: { color: C.muted, fontSize: 8, lineHeight: 12, minHeight: 24 },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  cardMetaGlyph: { color: '#CFC4D2', fontSize: 8, marginRight: 5 },
  cardMetaText: { color: '#D5C9D9', fontSize: 6, fontWeight: '800', letterSpacing: 0.5 },
  popularList: { marginTop: 0, marginBottom: 4 },
  popularRow: { minHeight: 69, flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line },
  popularMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  popularCover: { width: 54, height: 54, borderRadius: 9, overflow: 'hidden', marginRight: 11 },
  popularInfo: { flex: 1, minWidth: 0 },
  popularTitle: { color: C.text, fontSize: 10, fontWeight: '800' },
  popularSubtitle: { color: C.muted, fontSize: 7, marginTop: 4 },
  heartButton: { width: 35, height: 38, alignItems: 'center', justifyContent: 'center' },
  heartGlyph: { color: '#A39BA7', fontSize: 21 },
  heartGlyphActive: { color: C.purpleBright },
  articlesList: { marginTop: 1 },
  articleCard: { flexDirection: 'row', alignItems: 'center', padding: 8, marginBottom: 8, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  articleImage: { width: 75, height: 75, borderRadius: 8, backgroundColor: '#24102E', marginRight: 10 },
  articleImageFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(196,43,210,0.3)' },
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
  searchBar: { flexDirection: 'row', alignItems: 'center', height: 45, borderRadius: 13, paddingHorizontal: 12, marginTop: -5, marginBottom: 13, backgroundColor: '#17151B', borderWidth: 1, borderColor: 'rgba(196,43,210,0.34)' },
  searchInput: { flex: 1, color: C.text, fontSize: 12, paddingVertical: 0 },
  searchClearButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#29232D' },
  searchClearText: { color: C.text, fontSize: 20, lineHeight: 22 },
  searchEmpty: { paddingVertical: 32, paddingHorizontal: 18, alignItems: 'center', borderRadius: 15, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line },
  searchEmptyTitle: { color: C.text, fontSize: 14, fontWeight: '800', marginBottom: 6 },
  searchEmptyText: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center' },
  filterChip: { borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.card, marginRight: 8 },
  filterChipActive: { borderColor: 'rgba(196,43,210,0.65)', backgroundColor: 'rgba(169,27,184,0.18)' },
  filterChipText: { color: C.muted, fontSize: 9, fontWeight: '700' },
  filterChipTextActive: { color: '#F0C5F2' },
  showListCard: { flexDirection: 'row', alignItems: 'center', padding: 10, marginBottom: 10, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, minHeight: 106 },
  showListArtwork: { width: 88, borderRadius: 9, overflow: 'hidden', marginRight: 12 },
  showListInfo: { flex: 1, minWidth: 0 },
  showCategory: { color: C.purpleBright, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  showListTitle: { color: C.text, fontSize: 13, fontWeight: '800', marginTop: 4 },
  showListDescription: { color: C.muted, fontSize: 10, lineHeight: 14, marginTop: 4 },
  showSchedule: { color: '#D4A6DE', fontSize: 9, fontWeight: '700', marginTop: 6 },
  showChevron: { color: C.purpleBright, fontSize: 22, paddingHorizontal: 4 },
  savedCount: { color: C.muted, fontSize: 8, fontWeight: '700' },
  emptyState: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 38, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginTop: 10 },
  emptyHeart: { color: C.purpleBright, fontSize: 40, marginBottom: 8 },
  emptyTitle: { color: C.text, fontSize: 13, fontWeight: '800' },
  emptyText: { color: C.muted, fontSize: 9, lineHeight: 15, textAlign: 'center', marginTop: 8 },
  primaryButton: { marginTop: 17, borderRadius: 22, backgroundColor: C.purple, paddingHorizontal: 17, paddingVertical: 10 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  profilePanel: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12, marginTop: 2, marginBottom: 17 },
  profileLogo: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#32143B', borderWidth: 1, borderColor: 'rgba(196,43,210,0.35)', marginRight: 11 },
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
  menuHeroCard: { position: 'relative', overflow: 'hidden', borderRadius: 18, padding: 16, marginTop: 4, marginBottom: 23, backgroundColor: '#17101B', borderWidth: 1, borderColor: 'rgba(196,43,210,0.28)' },
  menuHeroGlow: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -75, top: -85, backgroundColor: 'rgba(169,27,184,0.17)' },
  menuHeroTop: { flexDirection: 'row', alignItems: 'center' },
  menuHeroLogo: { width: 58, height: 58, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#32143B', borderWidth: 1, borderColor: 'rgba(196,43,210,0.46)', marginRight: 13 },
  menuHeroLogoText: { color: C.purpleBright, fontSize: 23, fontWeight: '900', letterSpacing: -1 },
  menuHeroBrandBlock: { flex: 1 },
  menuHeroEyebrow: { color: '#D79CE2', fontSize: 6, fontWeight: '900', letterSpacing: 1.2, marginBottom: 7 },
  menuHeroBrand: { color: C.text, fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },
  menuHeroBrandAccent: { color: C.purpleBright, fontSize: 16, fontWeight: '900', marginTop: 1 },
  menuHeroDescription: { color: '#C9BECE', fontSize: 9, lineHeight: 15, marginTop: 15 },
  menuHeroButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: 'rgba(169,27,184,0.22)', borderWidth: 1, borderColor: 'rgba(196,43,210,0.43)', paddingHorizontal: 13, paddingVertical: 8, marginTop: 14 },
  menuHeroButtonText: { color: '#F3DDF6', fontSize: 8, fontWeight: '900' },
  menuHeroButtonArrow: { color: C.purpleBright, fontSize: 12, fontWeight: '900', marginLeft: 9 },
  menuGroup: { backgroundColor: C.cardSoft, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, marginBottom: 22 },
  menuItemRow: { flexDirection: 'row', alignItems: 'center', minHeight: 59, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  menuItemText: { flex: 1, minWidth: 0 },
  menuSectionCaption: { color: C.muted, fontSize: 8, marginTop: -7, marginBottom: 11 },
  externalArrow: { color: C.purpleBright, fontSize: 15, paddingHorizontal: 3 },
  menuFooterText: { color: C.dim, fontSize: 8, textAlign: 'center', marginTop: 9, marginBottom: 8 },
  notificationIntroCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 15, backgroundColor: '#17101B', borderWidth: 1, borderColor: 'rgba(196,43,210,0.25)', padding: 13, marginBottom: 22 },
  notificationIntroIcon: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(169,27,184,0.22)', marginRight: 11 },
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
  notificationAllButton: { alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 12, backgroundColor: 'rgba(169,27,184,0.18)', borderWidth: 1, borderColor: 'rgba(196,43,210,0.36)', marginTop: 2, marginBottom: 14, paddingHorizontal: 12 },
  notificationAllButtonText: { color: '#F0C5F2', fontSize: 8, fontWeight: '900' },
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
  detailDescription: { color: '#C9C0CD', fontSize: 10, lineHeight: 17, marginTop: 9 },
  detailSchedule: { color: '#DCA5E4', fontSize: 8, fontWeight: '800', marginTop: 8 },
  detailActions: { flexDirection: 'row', marginTop: 18, marginBottom: 23, borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 16 },
  detailActionButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  detailActionIcon: { color: C.text, fontSize: 18 },
  detailActionText: { color: C.muted, fontSize: 7, fontWeight: '700', marginTop: 5 },
  detailPlayButton: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: C.purple, marginBottom: 14 },
  detailPlayGlyph: { color: '#FFFFFF', fontSize: 11, marginRight: 8 },
  detailPlayText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  trackListHeading: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16, marginBottom: 9 },
  aboutText: { color: C.muted, fontSize: 9, lineHeight: 16, marginBottom: 19 },
  playerTopBar: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  playerBackButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  playerBackGlyph: { color: C.text, fontSize: 30, lineHeight: 31, marginTop: -3 },
  playerTopCenter: { flex: 1, alignItems: 'center' },
  playerEyebrow: { color: C.dim, fontSize: 7, fontWeight: '800', letterSpacing: 1.7 },
  playerStation: { color: C.text, fontSize: 10, fontWeight: '900', letterSpacing: 1.3, marginTop: 4 },
  playerShareButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  playerShareGlyph: { color: C.muted, fontSize: 19 },
  playerMain: { flex: 1, paddingTop: 15 },
  playerArtworkFrame: { width: '100%', borderRadius: 18, overflow: 'hidden', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, shadowColor: C.purple, shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  playerTrackRow: { flexDirection: 'row', alignItems: 'center', marginTop: 24 },
  playerTrackText: { flex: 1, minWidth: 0 },
  playerTrackTitle: { color: C.text, fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.4 },
  playerTrackSubtitle: { color: C.muted, fontSize: 9, marginTop: 6 },
  playerHeartButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  playerHeartGlyph: { color: '#BEB5C2', fontSize: 25 },
  playerHeartGlyphActive: { color: C.purpleBright },
  playerLiveStatus: { flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 13 },
  playerLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.dim, marginRight: 7 },
  playerLiveDotActive: { backgroundColor: '#26D69B' },
  playerLiveText: { color: '#DCC4E6', fontSize: 7, fontWeight: '900', letterSpacing: 1.1 },
  radioChannelSection: { marginTop: 17, marginBottom: 15 },
  radioChannelSectionTitle: { color: C.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.25, marginBottom: 9 },
  radioChannelRow: { flexDirection: 'row', gap: 9 },
  radioChannelOption: { flex: 1, minWidth: 0, minHeight: 99, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 13, backgroundColor: C.cardSoft, borderWidth: 1, borderColor: C.line },
  radioChannelOptionActive: { backgroundColor: 'rgba(169,27,184,0.17)', borderColor: 'rgba(196,43,210,0.7)' },
  radioChannelDot: { width: 7, height: 7, borderRadius: 4, marginBottom: 8, opacity: 0.65 },
  radioChannelDotSelected: { opacity: 1, shadowColor: C.purpleBright, shadowOpacity: 0.7, shadowRadius: 7, elevation: 3 },
  radioChannelName: { color: C.muted, fontSize: 9, fontWeight: '900' },
  radioChannelNameActive: { color: C.text },
  radioChannelDescription: { color: C.dim, fontSize: 7, lineHeight: 10, marginTop: 4, minHeight: 20 },
  radioChannelAction: { color: C.dim, fontSize: 6, fontWeight: '900', letterSpacing: 0.7, marginTop: 7 },
  radioChannelActionActive: { color: '#EBC5F1' },
  playerDivider: { height: 1, backgroundColor: C.line },
  playerControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 27, marginBottom: 19 },
  playerSideControl: { width: 58, height: 54, alignItems: 'center', justifyContent: 'center' },
  playerSideControlGlyph: { color: '#EAE5ED', fontSize: 23, fontWeight: '600' },
  playerMainControl: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center', marginHorizontal: 21, shadowColor: C.purpleBright, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 5 }, elevation: 7 },
  playerMainControlGlyph: { color: '#FFFFFF', fontSize: 23, marginLeft: 4 },
  playerFootnote: { color: '#DCC4E6', textAlign: 'center', fontSize: 8, lineHeight: 13, marginTop: 2, marginBottom: 6 },
  playerTechnicalNote: { color: C.dim, textAlign: 'center', fontSize: 7, lineHeight: 11, marginHorizontal: 15, marginBottom: 17 },
  articleHeroImage: { width: '100%', height: 200, borderRadius: 14, backgroundColor: '#24102E', marginBottom: 17 },
  articleHeroFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(196,43,210,0.3)' },
  articleDetailCategory: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 1.3, marginBottom: 7 },
  articleDetailTitle: { color: C.text, fontSize: 23, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 },
  articleDetailMeta: { color: C.dim, fontSize: 8, fontWeight: '700', marginTop: 10 },
  articleDetailExcerpt: { color: '#D5C9D9', fontSize: 12, lineHeight: 19, marginTop: 14, fontWeight: '600' },
  articleDetailIntro: { color: '#F0EAF2', fontSize: 12, lineHeight: 21, marginTop: 17, fontWeight: '600' },
  articleDetailDivider: { height: 1, backgroundColor: C.line, marginVertical: 17 },
  articleBodyText: { color: '#C7C0CB', fontSize: 11, lineHeight: 20, marginBottom: 14 },
  articleImageCaption: { color: C.dim, fontSize: 8, lineHeight: 13, marginTop: -4, marginBottom: 14 },
  articleSourcesPanel: { borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 12, marginTop: 7, marginBottom: 18 },
  articleSourcesTitle: { color: C.purpleBright, fontSize: 7, fontWeight: '900', letterSpacing: 1, marginBottom: 7 },
  articleSourceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  articleSourceLabel: { color: '#DCC4E6', fontSize: 9, fontWeight: '800' },
  articleSourceNote: { color: C.muted, fontSize: 7, lineHeight: 12, marginTop: 4 },
  articleSourceArrow: { color: C.purpleBright, fontSize: 15, marginLeft: 8 },
  articleBackBottom: { alignSelf: 'flex-start', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(196,43,210,0.35)', backgroundColor: 'rgba(169,27,184,0.12)', marginTop: 4, marginBottom: 10 },
  articleBackBottomText: { color: '#E7B7F0', fontSize: 8, fontWeight: '900' },
  bottomArea: { backgroundColor: '#0D0C0F', borderTopWidth: 1, borderTopColor: C.line },
  miniPlayer: { minHeight: 57, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  miniPlayerMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  miniArtwork: { width: 37, height: 37, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#35143D', borderWidth: 1, borderColor: 'rgba(196,43,210,0.35)', marginRight: 9 },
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
});
