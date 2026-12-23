# Included by the isolated recorder build only.
location ~ "^/practice-video/(?<sample_id>one|two|three)\.webm$" {
    if ($host !~ ^(localhost|127\.0\.0\.1)$) { return 403; }
    alias /run/pa-examples/$sample_id.webm;
    default_type video/webm;
    disable_symlinks on;
}
location ^~ /api/pa/ {
    if ($host !~ ^(localhost|127\.0\.0\.1)$) { return 403; }
    if ($http_sec_fetch_site != "same-origin") { return 403; }
    if ($http_x_recorder_session = "") { return 403; }
    client_max_body_size 6m;
    client_body_buffer_size 6m;
    limit_req zone=office burst=6 nodelay;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_set_header Connection "";
    proxy_pass http://recorder:8000;
    proxy_read_timeout 110s;
}
