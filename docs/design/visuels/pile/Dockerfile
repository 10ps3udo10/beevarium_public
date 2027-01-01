# API locale avec horloge simulee (captures uniquement).
FROM beevarium-api:latest
USER root
RUN apt-get update && apt-get install -y --no-install-recommends faketime && rm -rf /var/lib/apt/lists/* \
    && ln -s "$(find /usr/lib -name libfaketime.so.1 | head -1)" /usr/lib/libfaketime.so
USER api-user
ENV LD_PRELOAD=/usr/lib/libfaketime.so FAKETIME_DONT_FAKE_MONOTONIC=1
