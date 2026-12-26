FROM node:22.21.1-bookworm-slim@sha256:25b3eb23a00590b7499f2a2ce939322727fcce1b15fdd69754fcd09536a3ae2c AS deps
WORKDIR /app/frontend
RUN npm install -g pnpm@10.28.0
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
FROM deps AS test
COPY frontend/ ./
FROM test AS build
ARG BUILD_OFFICE_3D=false
COPY assets/three /app/assets/three
ARG PRODUCT=console
ARG VITE_ATOMS_PRIVATE=false
ARG VITE_ATOMS_UPGRADE=false
ARG VITE_ATOMS_RECORDER=false
ARG VITE_ATOMS_STUDIO_HOST=studio.example.invalid
ARG VITE_ATOMS_ALT_HOST=alternate.example.invalid
ARG VITE_ATOMS_SHEET_HOST=sheets.example.invalid
# Keep Mirror's connectable origins as narrow as the two deployed Studio hosts.
RUN if [ "$VITE_ATOMS_RECORDER" = public ]; then \
    sed -i "s/studio[.]example[.]invalid/$VITE_ATOMS_STUDIO_HOST/g;s/alternate[.]example[.]invalid/$VITE_ATOMS_ALT_HOST/g" mirror/chrome/manifest.json; fi
RUN if [ "$PRODUCT" = atomix ]; then pnpm build --mode atomix; else pnpm build; fi
FROM nginxinc/nginx-unprivileged:1.30.6-alpine-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6
USER 0
RUN apk --no-cache add --upgrade nginx=1.30.9-r0 libssl3=3.5.10-r0 libcrypto3=3.5.10-r0 \
    musl=1.2.6-r3 musl-utils=1.2.6-r3 busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 \
    ssl_client=1.37.0-r32 zlib=1.4-r0
ARG PRODUCT=console
COPY infra/nginx/ /tmp/sites/
RUN if [ "$PRODUCT" = atomix ]; then cp /tmp/sites/atomix.site /etc/nginx/conf.d/default.conf; else cp /tmp/sites/default.conf /etc/nginx/conf.d/default.conf; fi
COPY --from=build /app/frontend/dist /usr/share/nginx/html
ARG VITE_ATOMS_PRIVATE=false
LABEL io.atoms.private=$VITE_ATOMS_PRIVATE
ARG VITE_ATOMS_RECORDER=false
ARG VITE_ATOMS_STUDIO_HOST=studio.example.invalid
ARG VITE_ATOMS_ALT_HOST=alternate.example.invalid
RUN if [ "$VITE_ATOMS_RECORDER" = public ]; then \
    sed -i "s/studio[.]example[.]invalid/$VITE_ATOMS_STUDIO_HOST/g;s/alternate[.]example[.]invalid/$VITE_ATOMS_ALT_HOST/g" /tmp/sites/recorder.public; fi
RUN if [ "$VITE_ATOMS_RECORDER" = true ] || [ "$VITE_ATOMS_RECORDER" = public ]; then \
    test "$PRODUCT" = atomix && test "$VITE_ATOMS_PRIVATE" = false && \
    mode=local && if [ "$VITE_ATOMS_RECORDER" = public ]; then mode=public; fi && \
    cp /tmp/sites/recorder.$mode /etc/nginx/conf.d/00-recorder.conf && chmod 644 /etc/nginx/conf.d/00-recorder.conf && \
    cp /tmp/sites/recorder.inc /etc/nginx/recorder.inc && chmod 644 /etc/nginx/recorder.inc && \
    sed -i '/^    listen 8080;/a\    add_header Permissions-Policy "camera=(), geolocation=(), microphone=(self), display-capture=(self)" always;' /etc/nginx/conf.d/default.conf && \
    sed -i '/^    location \/api\/ {/i\    include /etc/nginx/recorder.inc;' /etc/nginx/conf.d/default.conf && \
    sed -i "s/default-src 'self';/default-src 'self'; media-src 'self' blob:;/" /etc/nginx/conf.d/default.conf; fi
RUN if [ "$VITE_ATOMS_RECORDER" = public ]; then install -m 644 /tmp/sites/google-login.inc /etc/nginx/google-login.inc; fi
RUN if [ "$VITE_ATOMS_PRIVATE" = true ]; then sed -i 's|listen 8080;|listen 127.0.0.1:8080;\n    listen unix:/run/atoms/web.sock;\n    add_header Permissions-Policy "microphone=(), camera=(), geolocation=()" always;|' /etc/nginx/conf.d/default.conf; fi
USER 101
ENTRYPOINT ["nginx","-g","daemon off;"]
