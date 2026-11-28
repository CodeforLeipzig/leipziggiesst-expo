import * as BackgroundFetch from "expo-background-fetch";
import * as TaskManager from "expo-task-manager";
import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";

/**
 * Supabase-basierter Benachrichtigungs-Sync (ohne Firebase/FCM):
 *
 * Die Webseite im WebView meldet nach dem Login ihre Supabase-Session an die
 * native App (postMessage-Event "supabaseSession", siehe WebViewScreen.tsx);
 * diese liegt hier in SecureStore. Ein Background-Fetch-Task pollt dann
 * regelmäßig public.notifications (REST, RLS: nur eigene/einsehbare Zeilen)
 * und löst für neue Einträge eine LOKALE Benachrichtigung aus
 * (expo-notifications, dafür ist kein FCM nötig).
 *
 * In der App selbst (WebView offen) ist das nicht nötig – dort liefert
 * Supabase Realtime die Benachrichtigungen sofort (Badge + Seite).
 */

export const BACKGROUND_SYNC_TASK = "supabase-notifications-sync";
const SESSION_KEY = "supabaseSession";
const LAST_SEEN_KEY = "notifications_last_seen";

interface NativeSession {
  url: string;
  anonKey: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
  userId: string;
}

/** Session aus dem WebView in SecureStore ablegen (Event "supabaseSession"). */
export const storeSupabaseSession = async (data: unknown): Promise<void> => {
  const s = data as Partial<NativeSession> | null;
  if (!s?.url || !s?.anonKey || !s?.accessToken || !s?.userId) {
    return;
  }
  const session: NativeSession = {
    url: String(s.url),
    anonKey: String(s.anonKey),
    accessToken: String(s.accessToken),
    refreshToken: String(s.refreshToken ?? ""),
    expiresAt: typeof s.expiresAt === "number" ? s.expiresAt : null,
    userId: String(s.userId),
  };
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
  // Beim Login-Zeitstempel zurücksetzen, damit nichts doppelt gemeldet wird
  await SecureStore.setItemAsync(LAST_SEEN_KEY, new Date().toISOString());
};

/** Access-Token erneuern, falls abgelaufen (Refresh-Token-Flow). */
const ensureFreshToken = async (session: NativeSession): Promise<string | null> => {
  const expiresAt = session.expiresAt ?? 0;
  if (expiresAt * 1000 > Date.now() + 60_000 || !session.refreshToken) {
    return session.accessToken;
  }
  try {
    const res = await fetch(`${session.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: session.anonKey,
      },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
    if (!res.ok) return null;
    const body = await res.json();
    const updated: NativeSession = {
      ...session,
      accessToken: String(body.access_token),
      refreshToken: String(body.refresh_token ?? session.refreshToken),
      expiresAt: typeof body.expires_at === "number" ? body.expires_at : null,
    };
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(updated));
    return updated.accessToken;
  } catch {
    return null;
  }
};

/** Neue Broadcasts (public.notifications) seit lastSeen pollen und lokal melden. */
const syncNotifications = async (): Promise<BackgroundFetch.BackgroundFetchResult> => {
  const sessionJson = await SecureStore.getItemAsync(SESSION_KEY);
  if (!sessionJson) return BackgroundFetch.BackgroundFetchResult.NoData;
  const session = JSON.parse(sessionJson) as NativeSession;
  const token = await ensureFreshToken(session);
  if (!token) return BackgroundFetch.BackgroundFetchResult.Failed;

  const lastSeen =
    (await SecureStore.getItemAsync(LAST_SEEN_KEY)) ?? new Date(0).toISOString();
  const res = await fetch(
    `${session.url}/rest/v1/notifications?select=id,title,message,created_at&created_at=gt.${encodeURIComponent(lastSeen)}&order=created_at.desc`,
    {
      headers: {
        apikey: session.anonKey,
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    },
  );
  if (!res.ok) return BackgroundFetch.BackgroundFetchResult.Failed;
  const rows = (await res.json()) as {
    id: string;
    title: string;
    message: string;
    created_at: string;
  }[];
  if (!rows || rows.length === 0) {
    return BackgroundFetch.BackgroundFetchResult.NoData;
  }
  for (const row of rows.reverse()) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: row.title,
        body: row.message,
        data: { notificationId: row.id },
        sound: "default",
      },
      // trigger: null -> sofortige lokale Notification
      trigger: null,
    });
  }
  await SecureStore.setItemAsync(LAST_SEEN_KEY, String(rows[0].created_at));
  return BackgroundFetch.BackgroundFetchResult.NewData;
};

/** Task definieren + registrieren (mindestens alle 15 Minuten, auch nach Neustart). */
export const registerBackgroundSync = async (): Promise<void> => {
  if (!TaskManager.isTaskDefined(BACKGROUND_SYNC_TASK)) {
    TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
      try {
        return await syncNotifications();
      } catch (error) {
        console.warn("background notifications sync failed:", error);
        return BackgroundFetch.BackgroundFetchResult.Failed;
      }
    });
  }
  const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
  if (!alreadyRegistered) {
    await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK, {
      minimumInterval: 15 * 60,
      stopOnTerminate: false,
      startOnBoot: true,
    });
  }
};
