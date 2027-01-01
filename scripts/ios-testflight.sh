#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
API_BASE_URL="${VITE_API_BASE_URL:-https://rodriguez-group.nodemio.com/api}"
ARCHIVE_PATH="/tmp/rodriguez-group-ios/RodriguezGroup.xcarchive"
EXPORT_PATH="/tmp/rodriguez-group-ios/export"
DERIVED_DATA="/tmp/rodriguez-group-ios-archive-dd"

echo "==> 1. Building web bundle (API: $API_BASE_URL)"
(cd "$ROOT_DIR/web" && VITE_API_BASE_URL="$API_BASE_URL" npm run build)
rm -rf "$ROOT_DIR/ios/Resources/web"
cp -R "$ROOT_DIR/web/dist" "$ROOT_DIR/ios/Resources/web"
xattr -cr "$ROOT_DIR/ios/Resources"

echo "==> 2. Generating Xcode project"
(cd "$ROOT_DIR/ios" && xcodegen generate)

echo "==> 3. Archiving Release build for generic/platform=iOS"
rm -rf "$ARCHIVE_PATH" "$EXPORT_PATH"
mkdir -p "$(dirname "$ARCHIVE_PATH")" "$EXPORT_PATH"
xcodebuild \
  -project "$ROOT_DIR/ios/RodriguezGroup.xcodeproj" \
  -scheme RodriguezGroup \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath "$ARCHIVE_PATH" \
  -derivedDataPath "$DERIVED_DATA" \
  -allowProvisioningUpdates \
  archive

echo "==> 4. Exporting & uploading to App Store Connect (TestFlight)"
xcodebuild \
  -exportArchive \
  -archivePath "$ARCHIVE_PATH" \
  -exportPath "$EXPORT_PATH" \
  -exportOptionsPlist "$ROOT_DIR/ios/ExportOptions.plist" \
  -allowProvisioningUpdates

echo "==> Done! Build uploaded to App Store Connect / TestFlight."
