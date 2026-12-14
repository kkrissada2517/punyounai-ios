#!/bin/bash
set -e
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then echo 'macOS and Xcode required'; exit 1; fi
npm install
npm run ios:setup
npm run ios:open
