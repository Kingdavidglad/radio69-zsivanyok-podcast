/**
 * Rádió69 – böngészős értesítési adapter.
 *
 * A mobilos push-token kezelés a notifications.ts fájlban marad.
 * A .web.ts kiterjesztés miatt Expo weben ezt a fájlt választja,
 * így a böngésző nem tölti be a natív expo-notifications modulokat.
 */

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

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  return null;
}

export async function registerAndSavePushNotificationsAsync(
  _preferences: MobilePushPreferences,
): Promise<MobilePushRegistrationResult> {
  return { status: 'web' };
}

export async function syncSavedPushTokenWithPreferences(
  _preferences: MobilePushPreferences,
): Promise<void> {
  // A böngészős előnézet nem regisztrál mobil push tokent.
}
