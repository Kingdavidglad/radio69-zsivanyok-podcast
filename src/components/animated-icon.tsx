import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import {
  Animated as NativeAnimated,
  Easing as NativeEasing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  Keyframe,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getNewYearSplashDay, isChristmasLogoPeriod } from '@/lib/seasonal-splash';

/** December 1–30: Christmas logo; New Year's Eve/Day: regular Radio69 logo. */
function getRadio69LogoSource(date: Date = new Date()) {
  return isChristmasLogoPeriod(date)
    ? require('@/assets/images/radio69-splash-logo-christmas.png')
    : require('@/assets/images/radio69-splash-logo.png');
}

const SPLASH_DURATION = 2300;
const NEW_YEAR_SPLASH_DURATION = 3600;

const EQUALIZER_BARS = [
  { height: 12, color: '#22D3EE' },
  { height: 20, color: '#22D3EE' },
  { height: 29, color: '#38BDF8' },
  { height: 17, color: '#A78BFA' },
  { height: 34, color: '#C084FC' },
  { height: 22, color: '#A78BFA' },
  { height: 30, color: '#38BDF8' },
  { height: 15, color: '#22D3EE' },
  { height: 25, color: '#22D3EE' },
];

const splashExitKeyframe = new Keyframe({
  0: { opacity: 1 },
  82: { opacity: 1 },
  100: {
    opacity: 0,
    easing: Easing.out(Easing.cubic),
  },
});

// Four lightweight, native-driver firework bursts. They use React Native's
// built-in Animated API, not extra Reanimated/worklet callbacks.
const FIREWORK_BURSTS = [
  { left: '1%', top: '12%', delay: 0, palette: ['#FDE68A', '#F472B6', '#67E8F9', '#C4B5FD'] },
  { left: '73%', top: '14%', delay: 220, palette: ['#67E8F9', '#FDE68A', '#A78BFA', '#FB7185'] },
  { left: '4%', top: '64%', delay: 420, palette: ['#F9A8D4', '#FDE68A', '#93C5FD', '#C4B5FD'] },
  { left: '74%', top: '63%', delay: 640, palette: ['#FDE68A', '#5EEAD4', '#F0ABFC', '#93C5FD'] },
] as const;

const FIREWORK_PARTICLES = Array.from({ length: 10 }, (_, index) => ({
  angle: (Math.PI * 2 * index) / 10,
  radius: index % 2 === 0 ? 31 : 25,
  size: index % 3 === 0 ? 6 : 4,
}));

function NewYearFireworkBurst({
  left,
  top,
  delay,
  palette,
}: {
  left: string;
  top: string;
  delay: number;
  palette: readonly string[];
}) {
  const progress = useRef(new NativeAnimated.Value(0)).current;

  useEffect(() => {
    const animation = NativeAnimated.loop(
      NativeAnimated.sequence([
        NativeAnimated.delay(delay),
        NativeAnimated.timing(progress, {
          toValue: 1,
          duration: 720,
          easing: NativeEasing.out(NativeEasing.cubic),
          useNativeDriver: true,
        }),
        NativeAnimated.timing(progress, {
          toValue: 0,
          duration: 620,
          easing: NativeEasing.in(NativeEasing.quad),
          useNativeDriver: true,
        }),
        NativeAnimated.delay(260),
      ]),
    );

    animation.start();
    return () => {
      animation.stop();
      progress.stopAnimation();
    };
  }, [delay, progress]);

  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 1.08],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.12, 0.78, 1],
    outputRange: [0, 1, 0.85, 0],
  });
  const center = 44;

  return (
    <NativeAnimated.View
      pointerEvents="none"
      style={[
        styles.fireworkBurst,
        { left, top, opacity, transform: [{ scale }] },
      ]}>
      {FIREWORK_PARTICLES.map((particle, index) => {
        const color = palette[index % palette.length];
        return (
          <View
            key={index}
            style={[
              styles.fireworkParticle,
              {
                width: particle.size,
                height: particle.size,
                left: center + Math.cos(particle.angle) * particle.radius - particle.size / 2,
                top: center + Math.sin(particle.angle) * particle.radius - particle.size / 2,
                backgroundColor: color,
                shadowColor: color,
              },
            ]}
          />
        );
      })}
      <View style={styles.fireworkCore} />
    </NativeAnimated.View>
  );
}

function NewYearFireworks() {
  return (
    <View pointerEvents="none" style={styles.fireworksLayer}>
      {FIREWORK_BURSTS.map((burst, index) => (
        <NewYearFireworkBurst
          key={index}
          left={burst.left}
          top={burst.top}
          delay={burst.delay}
          palette={burst.palette}
        />
      ))}
    </View>
  );
}

/** Rádió69 branded splash overlay shown after the native Expo splash. */
export function AnimatedSplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [pulseStarted, setPulseStarted] = useState(false);
  const didHideNativeSplash = useRef(false);
  const pulse = useSharedValue(0);
  const now = new Date();
  const newYearSplashDay = getNewYearSplashDay(now);
  const isNewYearSplash = newYearSplashDay !== null;
  const isNewYearsDay = newYearSplashDay === 'new-years-day';
  const splashDuration = isNewYearSplash ? NEW_YEAR_SPLASH_DURATION : SPLASH_DURATION;
  const logoSource = getRadio69LogoSource(now);

  useEffect(() => {
    if (!pulseStarted) return;

    pulse.value = withRepeat(
      withTiming(1, {
        duration: 850,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true,
    );

    return () => cancelAnimation(pulse);
  }, [pulseStarted, pulse]);

  const haloAnimatedStyle = useAnimatedStyle(() => ({
    opacity: 0.28 + pulse.value * 0.25,
    transform: [{ scale: 0.91 + pulse.value * 0.15 }],
  }));

  const ringAnimatedStyle = useAnimatedStyle(() => ({
    opacity: 0.42 + pulse.value * 0.28,
    transform: [{ scale: 0.96 + pulse.value * 0.07 }],
  }));

  if (!visible) return null;

  const handleFirstLayout = () => {
    if (didHideNativeSplash.current) return;
    didHideNativeSplash.current = true;

    SplashScreen.hideAsync()
      .catch(() => undefined)
      .finally(() => setPulseStarted(true));
  };

  return (
    <Animated.View
      entering={splashExitKeyframe.duration(splashDuration).withCallback((finished) => {
        'worklet';
        if (finished) scheduleOnRN(setVisible, false);
      })}
      pointerEvents="none"
      style={styles.overlay}>
      {isNewYearSplash ? <NewYearFireworks /> : null}
      <View onLayout={handleFirstLayout} style={styles.content}>
        <View style={styles.logoStage}>
          <Animated.View style={[styles.halo, haloAnimatedStyle]} />
          <Animated.View style={[styles.outerRing, ringAnimatedStyle]} />
          <View style={styles.innerRing} />

          <Animated.View entering={ZoomIn.duration(720).springify()} style={styles.logoWrap}>
            <Image
              source={logoSource}
              style={styles.logo}
              contentFit="contain"
              transition={0}
              accessibilityLabel="Rádió69 logó"
            />
          </Animated.View>
        </View>

        <Animated.Text entering={FadeInUp.delay(260).duration(560)} style={styles.brandName}>
          RÁDIÓ69
        </Animated.Text>
        {isNewYearsDay ? (
          <Animated.Text
            entering={FadeInUp.delay(430).duration(560)}
            style={styles.newYearGreeting}>
            BOLDOG ÚJ ÉVET!
          </Animated.Text>
        ) : null}
        <Animated.Text
          entering={FadeInUp.delay(isNewYearsDay ? 620 : 410).duration(520)}
          style={styles.tagline}>
          A HANGULAT ITT SZÓL
        </Animated.Text>

        <Animated.View
          entering={FadeInDown.delay(isNewYearsDay ? 820 : 620).duration(460)}
          style={styles.equalizer}>
          {EQUALIZER_BARS.map((bar, index) => (
            <Animated.View
              key={`${bar.color}-${index}`}
              entering={FadeInUp.delay(650 + index * 38).duration(380)}
              style={[
                styles.equalizerBar,
                { height: bar.height, backgroundColor: bar.color },
              ]}
            />
          ))}
        </Animated.View>

        <Animated.Text
          entering={FadeIn.delay(isNewYearsDay ? 1020 : 820).duration(450)}
          style={styles.loadingText}>
          DIGITÁLIS RÁDIÓ  •  24/7
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

/** Reusable small Radio69 logo. */
export function AnimatedIcon() {
  const logoSource = getRadio69LogoSource();

  return (
    <View style={styles.smallIconWrap}>
      <Image
        source={logoSource}
        style={styles.smallIcon}
        contentFit="contain"
        accessibilityLabel="Rádió69 logó"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: '#080811',
  },
  fireworksLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  fireworkBurst: {
    position: 'absolute',
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fireworkParticle: {
    position: 'absolute',
    borderRadius: 99,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 5,
    elevation: 3,
  },
  fireworkCore: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 7,
    elevation: 4,
  },
  content: {
    flex: 1,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 18,
  },
  logoStage: {
    width: 270,
    height: 205,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  halo: {
    position: 'absolute',
    width: 224,
    height: 170,
    borderRadius: 112,
    backgroundColor: 'rgba(34, 211, 238, 0.10)',
    shadowColor: '#22D3EE',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 34,
    elevation: 14,
  },
  outerRing: {
    position: 'absolute',
    width: 238,
    height: 176,
    borderRadius: 120,
    borderWidth: 1.4,
    borderColor: 'rgba(34, 211, 238, 0.72)',
  },
  innerRing: {
    position: 'absolute',
    width: 214,
    height: 158,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.42)',
  },
  logoWrap: {
    width: 226,
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 226,
    height: 160,
  },
  brandName: {
    marginTop: 4,
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: '900',
    letterSpacing: 5.5,
    textAlign: 'center',
    textShadowColor: 'rgba(34, 211, 238, 0.38)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 16,
  },
  newYearGreeting: {
    marginTop: 8,
    color: '#FDE68A',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 2.4,
    textAlign: 'center',
    textShadowColor: 'rgba(249, 168, 37, 0.65)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  tagline: {
    marginTop: 9,
    color: '#A5A3B8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 3.1,
    textAlign: 'center',
  },
  equalizer: {
    height: 48,
    marginTop: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  equalizerBar: {
    width: 4,
    borderRadius: 5,
    shadowColor: '#22D3EE',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
  },
  loadingText: {
    marginTop: 24,
    color: '#77758E',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 2.4,
  },
  smallIconWrap: {
    width: 118,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIcon: {
    width: 118,
    height: 88,
  },
});
