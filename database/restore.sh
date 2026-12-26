#!/usr/bin/env bash
# Restore every collection into a local MongoDB.  Usage: ./restore.sh [mongo-uri] [db-name]
URI=${1:-mongodb://localhost:27017}; DB=${2:-app}  # matches DB_NAME in backend/.env
cd "$(dirname "$0")"
for f in *.json; do mongoimport --uri "$URI" --db "$DB" --collection "${f%.json}" --jsonArray --drop --file "$f"; done
