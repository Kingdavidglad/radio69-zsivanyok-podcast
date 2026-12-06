import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Updates from 'expo-updates';

type UpdateStatus = 'downloading' | 'ready' | null;

/**
 * Rádió69 OTA-frissítés kezelő.
 * - Indulás után ellenőrzi az EAS Update szervert.
 * - Újraellenőrzi, amikor az alkalmazás visszatér az előtérbe.
 * - Letölti a frissítést, de soha nem indít automatikus újraindítást.
 */
export default function UpdateManager() {
  const { isUpdatePending } = Updates.useUpdates();
  const [status, setStatus] = useState<UpdateStatus>(null);
  const [dismissed, setDismissed] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const checkInProgress = useRef(false);
  const lastCheckAt = useRef(0);

  const checkForUpdates = useCallback(async (force = false) => {
    if (__DEV__ || !Updates.isEnabled) return;
    if (checkInProgress.current) return;

    const now = Date.now();
    // Előtére kerüléskor legfeljebb 45 másodpercenként kérdezünk rá újra.
    if (!force && now - lastCheckAt.current < 45_000) return;

    checkInProgress.current = true;
    lastCheckAt.current = now;

    try {
      const checkResult = await Updates.checkForUpdateAsync();

      if (checkResult.isAvailable || checkResult.isRollBackToEmbedded) {
        setStatus('downloading');
        setDismissed(false);

        const fetchResult = await Updates.fetchUpdateAsync();
        if (fetchResult.isNew || fetchResult.isRollBackToEmbedded) {
          setStatus('ready');
          setDismissed(false);
        } else {
          setStatus(null);
        }
      }
    } catch (error) {
      // Hálózati hiba esetén a rádió és az alkalmazás működését nem állítjuk meg.
      setStatus((current) => (current === 'ready' ? current : null));
      console.warn('[Rádió69 frissítés] Ellenőrzési/letöltési hiba:', error);
    } finally {
      checkInProgress.current = false;
    }
  }, []);

  // Az Expo automatikus induláskori letöltését is figyeljük.
  useEffect(() => {
    if (isUpdatePending) {
      setStatus('ready');
      setDismissed(false);
    }
  }, [isUpdatePending]);

  // Első ellenőrzés az alkalmazás indulása után, majd újraellenőrzés előtérbe lépéskor.
  useEffect(() => {
    const startupTimer = setTimeout(() => {
      void checkForUpdates(true);
    }, 2500);

    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextState) => {
      const returnedToForeground = previousState !== 'active' && nextState === 'active';
      previousState = nextState;

      if (returnedToForeground) {
        if (isUpdatePending) {
          setStatus('ready');
          setDismissed(false);
        }
        void checkForUpdates(false);
      }
    });

    return () => {
      clearTimeout(startupTimer);
      subscription.remove();
    };
  }, [checkForUpdates, isUpdatePending]);

  const requestRestart = useCallback(() => {
    Alert.alert(
      'Frissítés telepítése',
      'Az alkalmazás újraindul, hogy betöltse az új verziót. Ha most rádiót hallgatsz, a lejátszás megszakadhat. Most telepíted?',
      [
        { text: 'Később', style: 'cancel' },
        {
          text: 'Újraindítás',
          onPress: async () => {
            try {
              setRestarting(true);
              await Updates.reloadAsync();
            } catch (error) {
              setRestarting(false);
              Alert.alert(
                'A frissítés most nem indítható el',
                'A frissítés letöltve maradt. Zárd be teljesen, majd indítsd újra az alkalmazást.',
              );
              console.warn('[Rádió69 frissítés] Újraindítási hiba:', error);
            }
          },
        },
      ],
    );
  }, []);

  if (!status || dismissed) return null;

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <View style={styles.card}>
        <View style={styles.messageArea}>
          {status === 'downloading' ? (
            <ActivityIndicator color="#67E8F9" size="small" />
          ) : (
            <Text style={styles.readyIcon}>✓</Text>
          )}
          <View style={styles.copy}>
            <Text style={styles.title}>
              {status === 'downloading' ? 'Új verzió letöltése' : 'Új frissítés érhető el'}
            </Text>
            <Text style={styles.subtitle}>
              {status === 'downloading'
                ? 'A letöltés a háttérben történik.'
                : 'A telepítéshez újra kell indítani az alkalmazást.'}
            </Text>
          </View>
        </View>

        {status === 'ready' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Frissítés telepítése"
            disabled={restarting}
            onPress={requestRestart}
            style={({ pressed }) => [styles.installButton, pressed && styles.pressed]}>
            <Text style={styles.installText}>Telepítés</Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Frissítési értesítés bezárása"
          onPress={() => setDismissed(true)}
          hitSlop={10}
          style={styles.closeButton}>
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 58 : 38,
    left: 12,
    right: 12,
    zIndex: 10000,
    elevation: 10000,
  },
  card: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingLeft: 13,
    paddingRight: 38,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.75)',
    backgroundColor: 'rgba(13, 12, 28, 0.97)',
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
  },
  messageArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  readyIcon: {
    width: 23,
    height: 23,
    borderRadius: 12,
    overflow: 'hidden',
    textAlign: 'center',
    textAlignVertical: 'center',
    color: '#07131A',
    backgroundColor: '#67E8F9',
    fontSize: 15,
    fontWeight: '900',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  subtitle: {
    color: '#C7C3D8',
    fontSize: 11,
    lineHeight: 15,
  },
  installButton: {
    marginLeft: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
    backgroundColor: '#7C3AED',
  },
  pressed: {
    opacity: 0.78,
  },
  installText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  closeButton: {
    position: 'absolute',
    top: 5,
    right: 8,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#AAA5BD',
    fontSize: 21,
    lineHeight: 23,
  },
});
