import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export type MobilePushPreferences = {
  articles: boolean;
  shows: boolean;
  importantNews: boolean;
};

export type MobilePushRegistrationResult =
  | { status: 'registered' }
  | { status: 'web' }
  | { status: 'simulator' }
  | { status: 'denied' };

const PUSH_TOKEN_STORAGE_KEY = 'radio69_mobile_push_token_v1';

/**
 * Rádió69 mobilos push-token regisztráció.
 * Böngészőben és szimulátoron nem kér natív push tokent.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('radio69-frissitesek', {
      name: 'Rádió69 értesítések',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#A855F7',
    });
  }

  const permissionResult = await Notifications.getPermissionsAsync();
  let permissionStatus = permissionResult.status;

  if (permissionStatus !== 'granted') {
    const requestedPermission = await Notifications.requestPermissionsAsync();
    permissionStatus = requestedPermission.status;
  }

  if (permissionStatus !== 'granted') {
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

  if (!projectId) {
    throw new Error(
      'Hiányzik az Expo projektazonosító. Ellenőrizd az app.json extra.eas.projectId értékét.'
    );
  }

  const pushToken = await Notifications.getExpoPushTokenAsync({ projectId });
  return pushToken.data;
}

async function savePushTokenToSupabase(
  expoPushToken: string,
  preferences: MobilePushPreferences,
): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    throw new Error('A mobilos értesítések csak Androidon és iPhone-on regisztrálhatók.');
  }

  const platform = Platform.OS as 'ios' | 'android';
  const deviceName = Device.deviceName || Device.modelName || 'Rádió69 készülék';
  const { data, error } = await supabase.functions.invoke<{
    success?: boolean;
    error?: string;
    message?: string;
  }>('register-mobile-push', {
    body: {
      expoPushToken,
      platform,
      deviceName,
      preferences,
    },
  });

  if (error) {
    throw new Error(error.message || 'A Supabase értesítési regisztráció nem érhető el.');
  }

  if (!data?.success) {
    throw new Error(data?.error || 'A készülék regisztrációjának mentése nem sikerült.');
  }

  await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, expoPushToken);
}

/** Engedélyt kér, Expo push tokent szerez, majd elmenti a Supabase Edge Functionnel. */
export async function registerAndSavePushNotificationsAsync(
  preferences: MobilePushPreferences,
): Promise<MobilePushRegistrationResult> {
  if (Platform.OS === 'web') {
    return { status: 'web' };
  }

  if (!Device.isDevice) {
    return { status: 'simulator' };
  }

  const expoPushToken = await registerForPushNotificationsAsync();
  if (!expoPushToken) {
    return { status: 'denied' };
  }

  await savePushTokenToSupabase(expoPushToken, preferences);
  return { status: 'registered' };
}

/** A már regisztrált telefon értesítési témáit szinkronizálja a kapcsolók változásakor. */
export async function syncSavedPushTokenWithPreferences(
  preferences: MobilePushPreferences,
): Promise<void> {
  if (Platform.OS === 'web') return;

  const savedToken = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
  if (!savedToken) return;

  await savePushTokenToSupabase(savedToken, preferences);
}
