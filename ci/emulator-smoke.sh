#!/usr/bin/env bash
# Cold-start release APKs on an emulator and capture logcat + screenshots.
set -x
mkdir -p out
PKG=com.rishabh.recomp90
dl() { if [ "$1" = latest ]; then u="https://github.com/rishabh-1320/recomp90/releases/latest/download/recomp90.apk"; else u="https://github.com/rishabh-1320/recomp90/releases/download/$1/recomp90.apk"; fi; curl -sSL -o "$1.apk" "$u"; ls -l "$1.apk"; }
launch() {
  adb logcat -c
  adb shell am start -W -n $PKG/.MainActivity
  sleep 30
  adb exec-out screencap -p > "out/$1.png"
  adb shell pidof $PKG > "out/$1-pid.txt" || echo "NOT RUNNING" > "out/$1-pid.txt"
  adb logcat -d > "out/$1-logcat-full.txt"
  grep -E "AndroidRuntime|ReactNativeJS|FATAL|Exception|Error|expo|recomp90" "out/$1-logcat-full.txt" | head -400 > "out/$1-logcat.txt"
}
for t in $(cat ci/emulator-tags.txt); do dl $t; done
# 1: fresh install of each build
for t in $(cat ci/emulator-tags.txt); do
  adb uninstall $PKG || true
  adb install "$t.apk" > "out/fresh-$t-install.txt" 2>&1
  launch "fresh-$t"
done
# 2: upgrade: first tag, open, then last tag over it
first=$(head -1 ci/emulator-tags.txt); last=$(tail -1 ci/emulator-tags.txt)
adb uninstall $PKG || true
adb install "$first.apk"; launch "upgrade-before"
adb install -r "$last.apk" > out/upgrade-install.txt 2>&1
launch "upgrade-after"
exit 0
