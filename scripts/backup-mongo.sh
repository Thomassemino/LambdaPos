#!/bin/sh
set -eu

: "${MONGODB_URI:=mongodb://mongo:27017/lambdapos?replicaSet=rs0}"
: "${BACKUP_DIR:=/backups}"
: "${BACKUP_INTERVAL_SECONDS:=0}"
: "${BACKUP_RETENTION_DAYS:=14}"

run_backup() {
  timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$BACKUP_DIR"
  target="$BACKUP_DIR/lambdapos-$timestamp.archive.gz"
  echo "Creating MongoDB backup: $target"
  mongodump --uri="$MONGODB_URI" --archive="$target" --gzip
  find "$BACKUP_DIR" -type f -name "lambdapos-*.archive.gz" -mtime +"$BACKUP_RETENTION_DAYS" -delete
}

if [ "$BACKUP_INTERVAL_SECONDS" -gt 0 ]; then
  while true; do
    run_backup
    sleep "$BACKUP_INTERVAL_SECONDS"
  done
fi

run_backup
