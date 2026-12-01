#!/usr/bin/env bash
# Installs the packed tarball in an empty project and uses it from Node and Bun.
set -euo pipefail

tarball=$(echo "$PWD"/dist/slack-toolkit-sdk-*.tgz)
if grep -nE '\bnode:|\bBuffer\b|\bprocess\.|\brequire\(|^import' dist/sdk/dist/index.js; then
  echo "The compiled package must not import anything or use Node globals." >&2
  exit 1
fi

project=$(mktemp -d)
trap 'rm -rf "$project"' EXIT
cp examples/worker/src/index.ts "$project/worker.ts"
cd "$project"
echo '{ "type": "module" }' > package.json
bun add "$tarball" typescript@7.0.2 @cloudflare/workers-types

cat > smoke.js <<'JS'
import { signSlackRequest, verifySlackSignature } from "@slack-toolkit/sdk";
const headers = await signSlackRequest("secret", "body");
const isValid = await verifySlackSignature({
  signingSecret: "secret",
  timestamp: headers["x-slack-request-timestamp"],
  signature: headers["x-slack-signature"],
  body: "body",
});
if (!isValid) throw new Error("The packed SDK could not verify its own signature");
JS
node smoke.js
bun smoke.js
# Stricter settings than this repo uses, without skipLibCheck.
bunx tsc --noEmit --strict --target es2023 --lib es2023 --module esnext --moduleResolution bundler \
  --types @cloudflare/workers-types --noUncheckedIndexedAccess --exactOptionalPropertyTypes \
  --noPropertyAccessFromIndexSignature worker.ts
