#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tools=${BUILD_TOOLS:-${ANDROID_HOME:?Set Android SDK}/build-tools/35.0.0}
platform=${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/res/drawable" "$tmp/classes" "$tmp/assets"
cp src-tauri/icons/icon.png "$tmp/res/drawable/icon.png"
cp AttendForge.html "$tmp/assets/index.html"
"$tools/aapt2" compile --dir "$tmp/res" -o "$tmp/res.zip"
cp android/AndroidManifest.xml "$tmp/AndroidManifest.xml"
if [ "${1:-}" = --preview ]; then
 sed -i 's/package="org.attendforge.offline"/package="org.attendforge.offline.preview201"/;s/android:name=".MainActivity"/android:name="org.attendforge.offline.MainActivity"/;s/android:label="AttendForge"/android:label="AttendForge 2.0.1 Preview"/' "$tmp/AndroidManifest.xml"
fi
"$tools/aapt2" link -I "$platform" --manifest "$tmp/AndroidManifest.xml" -A "$tmp/assets" -o "$tmp/base.apk" "$tmp/res.zip"
javac -source 8 -target 8 -bootclasspath "$tools/core-lambda-stubs.jar:$platform" -d "$tmp/classes" android/MainActivity.java
"$tools/d8" --min-api 26 --lib "$platform" --output "$tmp" "$tmp"/classes/org/attendforge/offline/*.class
(cd "$tmp"; zip -q base.apk classes.dex)
"$tools/zipalign" -f -p 4 "$tmp/base.apk" "$tmp/aligned.apk"
out=AttendForge-2.0.1.apk
if [ "${1:-}" = --preview ]; then
  out=AttendForge-2.0.1-Preview.apk
  export AF_KEYSTORE="$tmp/preview.p12" AF_KEY_ALIAS=attendforge AF_PASSWORD=$(openssl rand -hex 24)
  keytool -genkeypair -keystore "$AF_KEYSTORE" -alias "$AF_KEY_ALIAS" -keyalg RSA -keysize 3072 -dname "CN=AttendForge Temporary Preview" -validity 3650 -storepass:env AF_PASSWORD >/dev/null
fi
"$tools/apksigner" sign --ks "${AF_KEYSTORE:?Set signing keystore}" --ks-key-alias "${AF_KEY_ALIAS:?Set key alias}" --ks-pass env:AF_PASSWORD --out "$out" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$out"
"$tools/aapt" dump permissions "$out"
unzip -p "$out" assets/index.html | cmp - AttendForge.html
sha256sum "$out"

