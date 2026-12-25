# Public sign-in page only. A location with its own headers drops the inherited ones, so repeat them all.
add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options DENY always;
add_header Permissions-Policy "camera=(), geolocation=(), microphone=(), display-capture=()" always;
add_header Cache-Control "no-cache" always;
# Google checks the page origin before it shows the button.
add_header Referrer-Policy strict-origin-when-cross-origin always;
add_header Content-Security-Policy "default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; font-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; connect-src 'self' blob: https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client" always;
