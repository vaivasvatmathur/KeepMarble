# Runs inside the rust container: cross-compiles the trial for Windows.
set -e
apt-get update -qq && apt-get install -y -qq mingw-w64 >/dev/null
rustup target add x86_64-pc-windows-gnu
cd /work/src-tauri
CARGO_TARGET_DIR=/target cargo build --release --target x86_64-pc-windows-gnu --features tauri/custom-protocol
mkdir -p /work/dist
cp /target/x86_64-pc-windows-gnu/release/widget-trial.exe /work/dist/
find /target -path '*x64/WebView2Loader.dll' -exec cp {} /work/dist/ \; -quit
ls -la /work/dist
