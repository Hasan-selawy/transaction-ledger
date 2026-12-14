#!/bin/sh
set -eu

if [ -z "${LEDGER_JWT_SECRET:-}" ]; then
    if [ "${LEDGER_DEMO_DATA:-}" != ",classpath:db/demo" ] || [ "${LEDGER_COOKIE_SECURE:-true}" != "false" ]; then
        echo "Set LEDGER_JWT_SECRET for non-demo deployments." >&2
        exit 1
    fi

    umask 077
    key=/var/lib/ledger/demo.key
    if [ ! -f "$key" ]; then
        # Publish a complete key once, even when two containers start together.
        tmp=$(mktemp "$key.XXXXXX")
        head -c 48 /dev/urandom | base64 > "$tmp"
        ln "$tmp" "$key" 2>/dev/null || test -f "$key"
        rm -f "$tmp"
    fi
    LEDGER_JWT_SECRET=$(cat "$key")
    export LEDGER_JWT_SECRET
fi

exec java -XX:MaxRAMPercentage=75 -jar app.jar
