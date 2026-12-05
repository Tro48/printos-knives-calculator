#!/usr/bin/env bash
# Обновление распакованного расширения PrintOS Помощник без прав администратора.
# Скачивает plugin-dist.zip из последнего GitHub Release, распаковывает во
# временную папку, проверяет manifest.json и только затем заменяет целевую папку.
set -euo pipefail

usage() {
  cat <<'EOF'
Использование: update-unpacked.sh [--repo OWNER/REPO] [--target PATH]

Переменные окружения:
  PRINTOS_GITHUB_REPO     репозиторий GitHub в формате owner/repo
  PRINTOS_EXTENSION_DIR   папка распакованного расширения (manifest.json)
EOF
}

if [ "$(uname -s)" = "Darwin" ]; then
  default_target="$HOME/Library/Application Support/PrintOSHelper/extension"
else
  default_target="$HOME/.local/share/PrintOSHelper/extension"
fi

REPO="${PRINTOS_GITHUB_REPO:-Tro48/printos-knives-calculator}"
TARGET="${PRINTOS_EXTENSION_DIR:-$default_target}"
ASSET_NAME="plugin-dist.zip"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo)
      if [ "${2-}" = "" ]; then
        echo "Аргумент --repo требует значение owner/repo." >&2
        exit 2
      fi
      REPO="$2"
      shift 2
      ;;
    --target)
      if [ "${2-}" = "" ]; then
        echo "Аргумент --target требует путь." >&2
        exit 2
      fi
      TARGET="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Неизвестный аргумент: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

for tool in curl unzip; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Для обновления требуется '$tool'." >&2
    exit 1
  fi
done

if ! [[ "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  echo "Укажите репозиторий в формате owner/repo (--repo или PRINTOS_GITHUB_REPO)." >&2
  exit 1
fi

tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/printos-update.XXXXXX")"
trap 'rm -rf "$tmp_dir"' EXIT

url="https://github.com/$REPO/releases/latest/download/$ASSET_NAME"
zip_path="$tmp_dir/$ASSET_NAME"
extract_dir="$tmp_dir/extract"
backup_dir="$tmp_dir/previous"

echo "Скачивание: $url"
http_code="$(curl --location --silent --show-error --output "$zip_path" \
  --write-out '%{http_code}' "$url")" || {
  echo "Ошибка сети при скачивании $ASSET_NAME." >&2
  exit 1
}
if [ "$http_code" != "200" ]; then
  echo "Не удалось скачать ${ASSET_NAME}: HTTP $http_code." >&2
  exit 1
fi

mkdir -p "$extract_dir"
if ! unzip -q "$zip_path" -d "$extract_dir"; then
  echo "Не удалось распаковать ${ASSET_NAME}." >&2
  exit 1
fi

source_dir=""
if [ -f "$extract_dir/manifest.json" ]; then
  source_dir="$extract_dir"
else
  for candidate in "$extract_dir"/*/manifest.json "$extract_dir"/*/*/manifest.json; do
    if [ -f "$candidate" ]; then
      source_dir="$(dirname "$candidate")"
      break
    fi
  done
fi
if [ -z "$source_dir" ]; then
  echo "В скачанном архиве не найден manifest.json." >&2
  exit 1
fi

mkdir -p "$(dirname "$TARGET")"
if [ -e "$TARGET" ]; then
  mv "$TARGET" "$backup_dir"
fi

if ! mkdir -p "$TARGET" || ! cp -R "$source_dir"/. "$TARGET"/; then
  rm -rf "$TARGET"
  if [ -e "$backup_dir" ]; then
    mv "$backup_dir" "$TARGET"
  fi
  echo "Не удалось заменить папку расширения. Прежняя версия восстановлена." >&2
  exit 1
fi

echo "Расширение обновлено: $TARGET"
