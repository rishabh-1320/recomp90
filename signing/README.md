`recomp90.keystore` signs every APK so updates install over the old app without losing data.
It is the standard React Native debug keystore (public, password `android`), pinned here so the
signature never changes between builds. Fine for a personal sideloaded app. Before any Play Store
release, switch to a private key.
