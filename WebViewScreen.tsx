import { Platform, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from "react-native-webview";
import React, { useRef } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { storeSupabaseSession } from './backgroundSync';


const whiteList = [
  "https://giessdeinviertel.codeforleipzig.de",
  "https://leipziggiesst-login.codeforleipzig.de",
  "https://www.giessdenkiez.de",
];

export const getGeoLocationJS = () => {
  const geoLocCode = require('./assets/GeoLocation.js')
  return `
    (function() {
      ${geoLocCode}
    })();
  `;
};

const WebViewScreen = () => {
  const webViewRef = useRef<WebView>(null);
  const locationSubscriptions = new Map<number, Location.LocationSubscription>();
  let nextWatchId = 1;
  const insets = useSafeAreaInsets();

  // Nachricht an die Webseite im WebView senden
  const postMessage = (msg: object) => {
    webViewRef.current?.postMessage(JSON.stringify(msg));
  };

  const handleMessage = async (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);

      switch (data.event) {
        case 'getCurrentPosition': {
          try {
            const location = await Location.getCurrentPositionAsync({});

            postMessage({
              event: 'currentPosition',
              data: location,
            });
          } catch (error) {
            postMessage({
              event: 'currentPositionError',
              data: error,
            });
          }
          break;
        }
        case 'watchPosition': {
          const watchId = nextWatchId++;
          try {
            const subscription = await Location.watchPositionAsync(
              {},
              location => {
                postMessage({
                  event: 'watchPosition',
                  watchId,
                  data: location,
                });
              },
              error => {
                postMessage({
                  event: 'watchPositionError',
                  watchId,
                  data: error,
                });
              }
            );
            locationSubscriptions.set(watchId, subscription);
            postMessage({
              event: 'watchPositionStarted',
              watchId,
            });
          } catch (error) {
            postMessage({
              event: 'watchPositionError',
              watchId,
              data: error,
            });
          }
          break;
        }
        case 'clearWatch': {
          const subscription = locationSubscriptions.get(data.watchId);
          if (subscription) {
            subscription.remove();
            locationSubscriptions.delete(data.watchId);
          }
          break;
        }
        case 'getExpoPushToken': {
          // Expo-Push-Token für Broadcast-Benachrichtigungen (Admin -> alle
          // Nutzer) an die Webseite liefern; die Seite speichert ihn über
          // Supabase in public.push_tokens
          try {
            const projectId = Constants.expoConfig?.extra?.eas?.projectId;
            const token = await Notifications.getExpoPushTokenAsync(
              projectId ? { projectId } : undefined,
            );
            postMessage({
              event: 'expoPushToken',
              data: { token: token.data ?? null },
            });
          } catch (error) {
            postMessage({
              event: 'expoPushTokenError',
              data: String(error),
            });
          }
          break;
        }
        case 'removeExpoPushToken': {
          try {
            await Notifications.unregisterForNotificationsAsync();
            postMessage({
              event: 'expoPushTokenRemoved',
            });
          } catch (error) {
            postMessage({
              event: 'expoPushTokenError',
              data: String(error),
            });
          }
          break;
        }
        case 'supabaseSession': {
          // Supabase-Session der Webseite für den Hintergrund-Sync
          // (public.notifications pollen -> lokale Benachrichtigung,
          // siehe backgroundSync.ts) in SecureStore ablegen
          try {
            await storeSupabaseSession(data.data);
          } catch (error) {
            console.warn('storeSupabaseSession failed:', error);
          }
          break;
        }
      }
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <WebView
        ref={webViewRef}
        geolocationEnabled={ true }
        injectedJavaScript={ getGeoLocationJS() }
        javaScriptEnabled={ true }
        onMessage={handleMessage}
        startInLoadingState={ true } 
        style={[styles.webView, { marginTop: insets.top }]}
        source={{ uri: "https://giessdeinviertel.codeforleipzig.de" }}
        originWhitelist={whiteList}
        allowsBackForwardNavigationGestures
        sharedCookiesEnabled
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  webView: {
    flex: 1,
  },
});

export default WebViewScreen;
