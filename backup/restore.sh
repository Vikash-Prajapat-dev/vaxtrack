#!/bin/sh
# Restores a backup into a NEW database; it never overwrites one.
#   restore.sh /backups/vaxtrack-YYYYMMDD-HHMMSS.dump.enc vaxtrack_restored
set -eu
set -o pipefail

if [ $# -ne 2 ] || [ ! -f "$1" ]; then
  echo "Usage: restore.sh /backups/<file>.dump.enc <new database name>" >&2
  exit 2
fi

# Fails if the database already exists.
createdb "$2"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$1" |
  pg_restore --exit-on-error --no-owner -d "$2"
echo "Restored into database $2"
