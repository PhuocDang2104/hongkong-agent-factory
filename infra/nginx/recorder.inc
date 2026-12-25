# Included by the recorder-enabled builds only.
location = /supplier-status-test {
    if ($pa_origin = "") { return 403; }
    try_files /index.html =404;
}
location = /supplier-status-test.json {
    if ($pa_origin = "") { return 403; }
    alias /run/pa-examples/supplier.json;
}
location = /downloads/atoms-recorder.zip {
    if ($pa_origin = "") { return 403; }
    limit_req zone=office burst=4 nodelay;
    proxy_set_header Host $http_host;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_pass http://recorder:8000/extension.zip;
}
location ~ "^/practice-video/(?<sample_id>one|two|three)\.webm$" {
    if ($pa_origin = "") { return 403; }
    alias /run/pa-examples/$sample_id.webm;
    default_type video/webm;
    disable_symlinks on;
}
location = /api/pa/learn/realtime {
    if ($pa_origin = "") { return 403; }
    if ($http_origin != $pa_origin) { return 403; }
    if ($http_upgrade !~* ^websocket$) { return 403; }
    if ($args != "") { return 403; }
    limit_req zone=office burst=6 nodelay;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_buffering off;
    proxy_read_timeout 140s;
    proxy_pass http://recorder:8000;
}
location ^~ /api/pa/ {
    if ($pa_origin = "") { return 403; }
    if ($http_sec_fetch_site != "same-origin") { return 403; }
    if ($http_x_recorder_session !~* "^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$") { return 403; }
    if ($request_method !~ ^(GET|POST)$) { return 405; }
    set $write_origin $pa_origin;
    if ($request_method = POST) { set $write_origin $http_origin; }
    if ($write_origin != $pa_origin) { return 403; }
    client_max_body_size 6m;
    client_body_buffer_size 6m;
    limit_req zone=office burst=6 nodelay;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_set_header Connection "";
    proxy_pass http://recorder:8000;
    # The PA may perform multiple serial tool calls before the final reply.
    proxy_read_timeout 320s;
}
