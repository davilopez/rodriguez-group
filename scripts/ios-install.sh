#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
API_BASE_URL="${VITE_API_BASE_URL:-https://rodriguez-group.nodemio.com/api}"
DEVICE_ID="${IOS_DEVICE_ID:-00008140-001A093826D8801C}"
BUNDLE_ID="de.dlopez.rodriguezgroup"
DERIVED_DATA="/tmp/rodriguez-group-ios-deriveddata"

echo "==> Building web bundle (API: $API_BASE_URL)"
(cd "$ROOT_DIR/web" && VITE_API_BASE_URL="$API_BASE_URL" npm run build)
rm -rf "$ROOT_DIR/ios/Resources/web"
cp -R "$ROOT_DIR/web/dist" "$ROOT_DIR/ios/Resources/web"
xattr -cr "$ROOT_DIR/ios/Resources"

echo "==> Generating Xcode project"
(cd "$ROOT_DIR/ios" && xcodegen generate)

echo "==> Building & signing iOS app for device $DEVICE_ID"
xcodebuild \
  -project "$ROOT_DIR/ios/RodriguezGroup.xcodeproj" \
  -scheme RodriguezGroup \
  -configuration Debug \
  -destination "id=$DEVICE_ID" \
  -derivedDataPath "$DERIVED_DATA" \
  -allowProvisioningUpdates \
  build

APP_PATH="$DERIVED_DATA/Build/Products/Debug-iphoneos/RodriguezGroup.app"

echo "==> Installing $APP_PATH onto iPhone ($DEVICE_ID)"
xcrun devicectl device install app --device "$DEVICE_ID" "$APP_PATH"

echo "==> Launching $BUNDLE_ID"
xcrun devicectl device process launch --device "$DEVICE_ID" "$BUNDLE_ID" || true
echo "==> Done!"
