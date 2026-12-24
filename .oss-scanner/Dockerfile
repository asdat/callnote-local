# Test environment for Callnote Local that works without network access.
#
#   docker build -f .oss-scanner/Dockerfile -t oss-callnote-local .
#   docker run --rm --network none oss-callnote-local
#
# The extension has no build step and no runtime dependencies. The smoke test (smoke.cjs)
# drives the unpacked extension in Playwright's Chromium with a fake microphone and an
# intercepted test page, and checks the files with ffmpeg and ffprobe. The image carries
# Node, Chromium, Playwright and ffmpeg, so the test needs no network.
FROM mcr.microsoft.com/playwright:v1.66.1-noble

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Playwright goes outside the source tree; NODE_PATH lets smoke.cjs require it.
RUN mkdir -p /opt/deps \
    && cd /opt/deps \
    && npm init -y >/dev/null \
    && npm install --no-audit --no-fund --save-exact playwright@1.66.1
ENV NODE_PATH=/opt/deps/node_modules

WORKDIR /src
COPY . .

# Syntax check of every script, so a broken file fails the build early.
RUN for f in extension/*.js smoke.cjs; do node --check "$f" || exit 1; done

# Video encoding in a container can take longer than the 6 s default wait.
ENV SMOKE_TIMEOUT_MS=20000
CMD ["node", "smoke.cjs"]
