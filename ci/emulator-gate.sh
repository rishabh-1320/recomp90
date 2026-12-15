#!/usr/bin/env bash
# Install the freshly built APK on the emulator, open it, and fail if it is not running after 30 s.
set -x
PKG=com.rishabh.recomp90
mkdir -p out
adb install recomp90.apk || exit 1
adb logcat -c
adb shell am start -W -n $PKG/.MainActivity
sleep 30
adb exec-out screencap -p > out/start.png
adb logcat -d > out/logcat.txt
if grep -q "FATAL EXCEPTION" out/logcat.txt || ! adb shell pidof $PKG; then
  # Surface the crash as annotations (readable through the API without downloading artifacts).
  grep -A40 "FATAL EXCEPTION" out/logcat.txt | sed 's/^.*AndroidRuntime: //' | grep -E "Exception|Caused by|Error|^\s+at (expo|com\.facebook|androidx|com\.rishabh)" | head -8 | while IFS= read -r l; do echo "::error::$l"; done
  grep -E " E ReactNativeJS| E ReactNative|unknown:React" out/logcat.txt | head -1 | while IFS= read -r l; do echo "::error::$l"; done
  echo "::error::App crashed or closed on start"
  exit 1
fi
echo "App is running after 30 s"
