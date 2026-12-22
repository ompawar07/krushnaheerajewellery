# KrushnaHeera Jewellery — Android Build & Distribution Guide

This native Android application (`/android-app`) uses **Kotlin, Jetpack Compose, and Material 3**, connected directly to the **same Firebase project and Cloud Firestore database** as the website:

- Firebase Project ID: `celtic-link-7n96h`
- Firestore Database ID: `ai-studio-krushnaheerajewe-ccc2cfa8-70ce-458f-a938-899ab7360ff7`
- Package Name: `com.krushnaheera.jewellery`

## 1. Connect Firebase (`google-services.json`)
1. Open the [Firebase Console](https://console.firebase.google.com/) and select project `celtic-link-7n96h`.
2. Add an **Android App** with package name `com.krushnaheera.jewellery`.
3. Download `google-services.json` and place it at:
   `android-app/app/google-services.json`
4. Sync Gradle in Android Studio.

## 2. Generate a Signed APK (Direct Installation — ₹0 Free)
1. In Android Studio: **Build → Generate Signed App Bundle / APK → APK**.
2. Click **Create new...** to create a release keystore (`krushnaheera-release.jks`).
3. **CRITICAL BACKUP**: Store the `.jks` keystore file, keystore password, key alias, and key password safely in at least two offline/private backup locations. Never commit the keystore to GitHub.
4. Select **release**, click **Finish**, and share the signed APK directly with customers or devices.

## 3. Generate an App Bundle (AAB) for Future Google Play Store Publishing
1. In Android Studio: **Build → Generate Signed App Bundle / APK → Android App Bundle (AAB)**.
2. Sign using the **exact same** release keystore.
3. Note on budget: Creating a Google Play Developer account requires a **one-time $25 USD registration fee** paid directly to Google. Direct APK distribution does not require this fee.
