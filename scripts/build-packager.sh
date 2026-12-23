#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
app="马赫冲驰调试器.app"
mkdir -p "$app/Contents/MacOS"
/usr/bin/swiftc -parse-as-library -target "$(uname -m)-apple-macosx13.0" scripts/Debugger.swift scripts/ToyClient.swift scripts/ToyPublishView.swift -o "$app/Contents/MacOS/Debugger"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.mahechongchi.debugger</string>
<key>CFBundleName</key><string>马赫冲驰调试器</string>
<key>CFBundleExecutable</key><string>Debugger</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
/usr/bin/codesign --force --sign - "$app"
/usr/bin/codesign --verify --strict "$app"

# Existing shortcuts should lead to the same release/debug switch.
legacy="马赫冲驰打包.app"
/usr/bin/osacompile -o "$legacy" scripts/package-toy.applescript
/usr/bin/plutil -replace CFBundleName -string "${legacy%.app}" "$legacy/Contents/Info.plist"
/usr/bin/plutil -replace CFBundleIdentifier -string local.mahechongchi.toypackager "$legacy/Contents/Info.plist"
/usr/bin/codesign --force --sign - "$legacy"
/usr/bin/codesign --verify --strict "$legacy"
