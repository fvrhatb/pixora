FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
  && rm -rf /var/lib/apt/lists/* \
  && install -d -o node -g node -m 0700 /data \
  && install -o node -g node -m 0600 /dev/null /data/.pixora-volume

WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node server.js arena.js auth.js opening.js world.js world-data.js timelapse.js render-worker.js ./
COPY --chown=node:node public/ ./public/

ENV NODE_ENV=production HOST=0.0.0.0 PORT=3317 DB_PATH=/data/park.db FFMPEG_PATH=/usr/bin/ffmpeg
EXPOSE 3317
VOLUME ["/data"]

USER node
CMD ["node", "server.js"]
