# leipziggiesst-expo
leipziggiesst mobile apps with [Expo](https://expo.dev)

## How to Run
1. download Expo Go App for [Android](https://play.google.com/store/apps/details?id=host.exp.exponent&referrer=www) or [iOS](https://itunes.apple.com/app/apple-store/id982107779)
2. clone repository
3. install dependencies `npm install`
4. start the bundler with `npm run start` and scan the QR-Code with your phone to open the app in Expo Go

## Update general to latest
`sudo npm install -g npm-check-updates`
`ncu -u`
`npm install`

## Install
`npx expo install`

## Update
`sudo npm install -g eas-cli`
`npx expo install expo-updates`
`npx eas update:configure`

## Update EAS
`sudo npm install -g eas-cli`
`npx expo install expo-updates`
`npx eas update:configure`
When initial run:
`npx eas build:configure`

## Optimize 
* `npm install -g sharp-cli`
* `npx expo-optimize`

## Pre-check
`npx expo-doctor`

## Build
* `npx eas build --platform android`
* `npx eas build --platform ios`
 
## Submit
* `npx eas submit --platform android --profile internal`
* `npx eas submit --platform ios --profile internal`

## Run/Debug
* install [Android Studio](https://developer.android.com/studio)
  * start and install SDKs
* install Java
  * [SDKman](https://sdkman.io/install/)
  * `sdk install java 23-tem` 
* Connect Android device [with USB debugging](https://developer.android.com/studio/run/device#developer-device-options)
* run
  * `export ANDROID_HOME=~/Android/Sdk`
  * `npx expo run:android`