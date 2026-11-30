#!/usr/bin/env bash
# Exercise the distributed Apache rule through a real internal SPA rewrite.
set -euo pipefail
if [[ $EUID != 0 ]]; then echo 'Run as root (sudo) to start the isolated Apache fixture.' >&2; exit 1; fi
source_dir="$(cd "${1:-build}" && pwd)"
test -s "$source_dir/index.html"
test -f "$source_dir/.htaccess"
tmp="$(mktemp -d)"
cleanup() {
  if [[ -f "$tmp/httpd.pid" ]]; then apache2 -f "$tmp/httpd.conf" -k stop || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
chmod 755 "$tmp"
mkdir "$tmp/www"
cp "$source_dir/index.html" "$source_dir/.htaccess" "$tmp/www/"
port=41819
cat > "$tmp/httpd.conf" <<EOF
ServerRoot "$tmp"
ServerName localhost
Listen 127.0.0.1:$port
PidFile "$tmp/httpd.pid"
ErrorLog "$tmp/error.log"
LoadModule mpm_event_module /usr/lib/apache2/modules/mod_mpm_event.so
LoadModule authz_core_module /usr/lib/apache2/modules/mod_authz_core.so
LoadModule headers_module /usr/lib/apache2/modules/mod_headers.so
LoadModule rewrite_module /usr/lib/apache2/modules/mod_rewrite.so
User www-data
Group www-data
DocumentRoot "$tmp/www"
<Directory "$tmp/www">
  AllowOverride All
  Require all granted
</Directory>
EOF
apache2 -f "$tmp/httpd.conf" -t
apache2 -f "$tmp/httpd.conf" -k start
for ((i=0;i<50;i++)); do
  if curl -fsS "http://127.0.0.1:$port/login" >/dev/null 2>&1; then break; fi
  sleep 0.1
done
check() {
  local path="$1" expected="$2"
  curl -fsS --max-time 5 -D "$tmp/headers" -o "$tmp/body" "http://127.0.0.1:$port$path"
  cmp "$tmp/www/index.html" "$tmp/body"
  if [[ "$expected" == yes ]]; then
    grep -Eiq '^Referrer-Policy: no-referrer[[:space:]]*$' "$tmp/headers"
    test "$(grep -Eic '^Referrer-Policy:' "$tmp/headers")" -eq 1
  else
    if grep -Eiq '^Referrer-Policy:' "$tmp/headers"; then echo "Unexpected policy: $path" >&2; exit 1; fi
  fi
}
check '/google-login/callback?code=fixture&state=fixture' yes
check '/google-login/callback' yes
check '/google-login/callback/' yes
check '/google-login/%63allback?code=fixture' yes
check '/facebook-login/callback?code=fixture&state=fixture' yes
check '/facebook-login/callback' yes
check '/facebook-login/callback/' yes
check '/facebook-login/%63allback?code=fixture' yes
check '/login' no
check '/google-login/callback-other' no
check '/facebook-login/callback-other' no
check '/facebook-login/callback/other' no
check '/facebook-login/private' no
check '/other/callback' no
echo 'OAuth callback Referrer-Policy: OK'
