#!/bin/sh
# One encrypted database backup a day, kept for 14 days. It runs at BACKUP_HOUR,
# or as soon after as the computer is on. "backup.sh now" takes one at once.
set -eu
set -o pipefail

DIR=/backups
KEEP_DAYS=14
HOUR=${BACKUP_HOUR:-2}

backup() {
  file="$DIR/vaxtrack-$(date +%Y%m%d-%H%M%S).dump.enc"
  # Piped, so an unencrypted copy is never written to disk.
  if pg_dump -Fc |
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$file.part"; then
    mv "$file.part" "$file"
    echo "Backup written: $file"
    # Old ones go only after a new one is safely written.
    find "$DIR" -name 'vaxtrack-*.dump.enc' -mtime +$((KEEP_DAYS - 1)) -delete
  else
    rm -f "$file.part"
    echo "BACKUP FAILED at $(date)" >&2
    return 1
  fi
}

if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "NO BACKUPS ARE BEING MADE: set BACKUP_PASSPHRASE in .env, then run docker compose up -d" >&2
  [ "${1:-}" = now ] && exit 1
  while true; do sleep 86400; done
fi

if [ "${1:-}" = now ]; then
  backup
  exit
fi

while true; do
  today="$DIR/vaxtrack-$(date +%Y%m%d)-"
  # Today's is missing and it is time, or there is no backup at all.
  if ! ls "$DIR"/vaxtrack-*.dump.enc >/dev/null 2>&1; then
    backup || true
  elif ! ls "$today"*.dump.enc >/dev/null 2>&1 && [ "$(date +%-H)" -ge "$HOUR" ]; then
    backup || true
  fi
  sleep 900
done
