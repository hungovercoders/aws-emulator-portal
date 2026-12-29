#!/usr/bin/env bash
# Linux: download the pinned package, check AWS's signature, unpack into .tools/ (no sudo).
# Elsewhere, or with EMULATOR_DOCKER=1: build a Docker image of the same version.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${EMULATOR_VERSION:?run this through task install}"

if [ "${EMULATOR_DOCKER:-}" = 1 ] || [ "$(uname -s)" != Linux ]; then
  case "$(uname -m)" in arm64 | aarch64) arch=aarch64 ;; *) arch=x86_64 ;; esac
  exec docker build -t "aws-emulator:$EMULATOR_VERSION" \
    --build-arg "PACKAGE=aws-emulator-$EMULATOR_VERSION-1-$arch.rpm" - < scripts/emulator.Dockerfile
fi

bin=.tools/aws-emulator/opt/aws-emulator/bin/aws-emulator
if "$bin" -v 2>/dev/null | grep -qx "Version: $EMULATOR_VERSION"; then exit 0; fi

base=https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS
fingerprint=98BCF336A3BE53B734E967C52E5BF49BD940F624 # from the AWS Emulator user guide
package="aws-emulator_$EMULATOR_VERSION-1_$(dpkg --print-architecture).deb"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSLo "$tmp/emulator.deb" "$base/$package"
curl -fsSLo "$tmp/emulator.deb.sig" "$base/$package.sig"
curl -fsSL https://downloads.aws.com/keys/gpg/current.asc | gpg --dearmor > "$tmp/key.gpg"
gpgv --status-fd 1 --keyring "$tmp/key.gpg" "$tmp/emulator.deb.sig" "$tmp/emulator.deb" > "$tmp/status"
grep -aEq "^\[GNUPG:\] VALIDSIG .*$fingerprint" "$tmp/status" || { echo "not signed by AWS's publishing key" >&2; exit 1; }
rm -rf .tools/aws-emulator
mkdir -p .tools/aws-emulator
dpkg-deb -x "$tmp/emulator.deb" .tools/aws-emulator
"$bin" -v
