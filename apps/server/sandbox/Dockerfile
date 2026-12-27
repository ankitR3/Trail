# The box "Fix with AI" works in. Trail builds this image itself the first time it's needed.
FROM node:24-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g bun@1.3.14 pnpm@10

RUN mkdir /workspace && chown node:node /workspace

# Never root inside the box
USER node
WORKDIR /workspace
