# PrintOS Помощник: Ножи и Калькулятор

Браузерное расширение (Manifest V3) для **Google Chrome** и **Яндекс.Браузера**, объединяющее справочник высечных ножей и умный калькулятор тиража для веб-интерфейса **HP PrintOS Production Pro**.

- **Репозиторий и релизы**: https://github.com/Tro48/printos-knives-calculator
- **ID расширения (для `.crx` и политик)**: `dpkbjcpkckgjlkgpannfbnnekfgfhjhk`
- **Техническая спецификация**: [docs/design.md](docs/design.md)

---

## Описание возможностей

Расширение работает в двух независимых режимах (оба или любой один можно включить в настройках) и автоматически подстраивается под светлую и тёмную тему браузера (`prefers-color-scheme`).

### 1. «Информация о ноже»
- **Быстрый цифровой поиск**: при вводе отбрасываются буквы и знаки препинания; поиск ведётся по числовым токенам названия ножа с приоритетом: точное совпадение (с учётом ведущих нулей, например `55` ↔ `0055`) → префикс → подстрока.
- **Последние 5 ножей**: MRU-список быстрого доступа под строкой поиска.
- **Справочник и CSV**: заполняется пользователем вручную (или импортом из CSV/JSON), добавление/редактирование/удаление в настройках, экспорт в CSV (`UTF-8 BOM`, разделитель `;` для Excel) и импорт CSV (`UTF-8` и `Windows-1251`, разделители `;` или `,`).

### 2. «Умный калькулятор» (HP PrintOS Production Pro)
- **Плавающий виджет на странице задания (`Shadow DOM`)**: на неразрешённых сайтах не создаёт ни одного DOM-узла. На разрешённом домене/IP отслеживает `#job_properties_view` (`display: block`) и открывается поверх карточки задания (сворачивается в компактную плашку и перетаскивается за заголовок).
- **Авточтение и чтение по кнопке**: считывает имя задания, текущие копии/метры, количество рядов и точную длину оттиска в мм (при необходимости переключается на вкладку «Шаг и оттиск» и возвращает пользователя обратно).
- **Расчёт тиража с надбавками**:
  - базовая приладка: `+5%` (если чистый метраж > 500 м) или `+10%`, но не менее `10 м` (если <= 500 м);
  - **Пользовательские отделки** (задаются вручную в настройках): правило минимальной приладки (`мин. N м`) или дополнительная надбавка (`+N м`);
  - **Доп. надбавка**: произвольное число метров;
  - округление результата копий вверх (`Math.ceil`) и подстановка в поле количества копий PrintOS по кнопке «Применить тираж» (сохранение карточки остаётся под контролем оператора).

### 3. Страница настроек (`Options`) и автообновление
- Включение/отключение режимов и выбор режима по умолчанию.
- Список разрешённых доменов и IP-адресов PrintOS (поддерживаются порты и маски вида `*.domain:port`).
- Табличный редактор ножей с поиском и CSV-обменом.
- Проверка обновлений в фоне каждые 4 часа через GitHub Releases (`NEW`-бейдж на иконке, баннер с кнопкой перезагрузки плагина).

---

## Установка для пользователей

### Вариант А — Распакованная версия (без прав администратора)

1. Скачайте архив `plugin-dist.zip` из последнего релиза:  
   https://github.com/Tro48/printos-knives-calculator/releases/latest
2. Распакуйте архив в постоянную папку пользователя:
   - **Windows**: `%LOCALAPPDATA%\PrintOSHelper\extension`
   - **macOS**: `~/Library/Application Support/PrintOSHelper/extension`
3. Откройте страницу расширений браузера:
   - **Chrome**: `chrome://extensions`
   - **Яндекс.Браузер**: `browser://extensions`
4. Включите **«Режим разработчика»**, нажмите **«Загрузить распакованное расширение»** и выберите папку с файлом `manifest.json`.
5. Откройте **Настройки** расширения и добавьте адрес(а) вашего сервера HP PrintOS (например, `192.168.1.50` или `192.168.1.50:8080`).

**Как сделать почти тихое обновление без прав администратора:**
- **Вручную в 1 клик**: запустите [scripts/update-unpacked.bat](scripts/update-unpacked.bat) (Windows) или `./scripts/update-unpacked.sh` (macOS / Linux) — скрипт сам скачает свежий `plugin-dist.zip`, проверит `manifest.json` и заменит файлы в папке.
- **Автоматически по расписанию**: добавьте запуск этого скрипта от имени текущего пользователя в **Планировщик заданий Windows** (*Task Scheduler*) или `launchd` (`~/Library/LaunchAgents`) раз в 2–4 часа.
- После обновления папки новая версия применится при следующем перезапуске браузера либо мгновенно по кнопке **«Перезагрузить плагин»** в баннере (когда в фоне сработает проверка и на иконке появится бейдж `NEW`).

### Вариант Б — `.crx` с нативным тихим автообновлением через политику браузера

В релизном `manifest.json` (собирается в CI) уже прописаны `key` и `update_url` (`https://github.com/Tro48/printos-knives-calculator/releases/latest/download/updates.xml`), а `plugin.crx` подписывается постоянным ключом под ID `dpkbjcpkckgjlkgpannfbnnekfgfhjhk`. Чтобы Chrome и Яндекс.Браузер разрешили `.crx` не из Chrome Web Store и сами обновляли его в фоне, примените политику:

#### На Windows (с правами администратора)
1. Закройте все окна Google Chrome и Яндекс.Браузера.
2. Запустите [scripts/windows-enable-policy.reg](scripts/windows-enable-policy.reg) двойным кликом и подтвердите импорт в реестр (`HKLM\Software\Policies\Google\Chrome` и `HKLM\Software\Policies\Yandex\YandexBrowser`).
3. Запустите браузер, откройте `chrome://policy` (или `browser://policy`), нажмите **«Обновить правила»** (*Reload Policies*) и убедитесь, что видны `ExtensionInstallSources` и `ExtensionInstallAllowlist`.

#### На macOS (Sequoia / Tahoe и новее)
> В современных версиях macOS (15+) вкладка называется **«Управление устройством»** (в разделе «Основные»), и она **скрыта, пока вы не откроете ни одного `.mobileconfig` файла**.

1. **Сначала откройте сам файл** [scripts/macos-enable-policy.mobileconfig](scripts/macos-enable-policy.mobileconfig) двойным кликом в Finder (или командой `open scripts/macos-enable-policy.mobileconfig`) — macOS покажет уведомление о загруженном профиле.
2. Откройте **Системные настройки → Основные → Управление устройством** (*System Settings → General → Device Management*, прокрутите вниз).
3. Дважды нажмите на профиль **«PrintOS Помощник: политика обновления расширения»**, выберите **«Установить…»** и подтвердите паролем администратора Mac.
4. Перезапустите Chrome / Яндекс.Браузер и проверьте `chrome://policy` (или `browser://policy`).

> На macOS команда `defaults write` не заменяет `.mobileconfig` для `.crx` вне Chrome Web Store (такие ключи помечаются как *Recommended*, а для офстор-расширений нужна обязательная *Mandatory*-политика из профиля).

#### Первичная установка `.crx` и проверка обновлений
1. Скачайте `plugin.crx` из последнего релиза (клик по ссылке на GitHub или по скачанному `.crx` в загрузках лишь сохраняет файл, но не устанавливает его).
2. Откройте `chrome://extensions` (в Яндекс.Браузере — `browser://extensions`, **не** `browser://tune` и не обычную вкладку), включите **«Режим разработчика»** и перетащите сохранённый `plugin.crx` из Проводника/Finder **внутрь открытой страницы расширений**.
   - **Если Яндекс.Браузер при перетаскивании `.crx` всё равно скачивает файл заново** (ограничение новых версий Яндекс.Браузера на установку локальных `.crx` вне магазина), используйте **Вариант А** через `plugin-dist.zip` и кнопку **«Загрузить распакованное расширение»** (или корпоративную политику `ExtensionInstallForcelist` ниже).
3. Проверьте, что у установленного расширения отображается ID `dpkbjcpkckgjlkgpannfbnnekfgfhjhk`, и задайте разрешённые домены/IP PrintOS в его настройках.
4. Дальше браузер будет сам скачивать и устанавливать новые версии с GitHub при каждом повышении `version` в `package.json` и релизе в `main`. Ускорить проверку вручную можно кнопкой **«Обновить»** на `chrome://extensions` / `browser://extensions` (при включённом «Режиме разработчика») или кнопкой **«Проверить обновления»** в настройках плагина.

**Важные нюансы корпоративных политик:**
- GitHub Releases отдаёт `plugin.crx` через редирект на `https://release-assets.githubusercontent.com/...`. Если браузер блокирует скачивание после редиректа, добавьте `https://release-assets.githubusercontent.com/*` и `https://objects.githubusercontent.com/*` в `ExtensionInstallSources`.
- В доменных сетях (Windows AD / macOS MDM) для автоматической установки без перетаскивания `.crx` можно добавить политику `ExtensionInstallForcelist` со значением `dpkbjcpkckgjlkgpannfbnnekfgfhjhk;https://github.com/Tro48/printos-knives-calculator/releases/latest/download/updates.xml`.
- На домашних/недоменных ПК Windows актуальный Chrome может игнорировать часть политик `ExtensionInstallForcelist` — в этом случае используйте **Вариант А**.

---

## Разработка

### Требования и стек
- **Node.js** `22+` и **npm**
- **TypeScript 5** (`strict: true`, без `any`) + **Preact**
- **Vite** (два шага сборки в `scripts/build-extension.mjs`: ESM для `popup` / `options` / `background` и единый IIFE-бандл `dist/content.js` для `Shadow DOM`)
- **ESLint** (жёсткий лимит `max-lines <= 300` на каждый файл исходников и тестов)
- **Vitest** + `@testing-library/preact` + `jsdom`

### Быстрый старт и команды

```bash
git clone https://github.com/Tro48/printos-knives-calculator.git
cd printos-knives-calculator
npm ci
npm run check
```

Доступные npm-скрипты:

| Команда | Назначение |
| :--- | :--- |
| `npm run check` | Полная проверка: `typecheck` + `lint` + `test` + `build` |
| `npm run typecheck` | Проверка типов TypeScript (`tsc --noEmit`) |
| `npm run lint` | Проверка ESLint (включая `max-lines <= 300` и запрет `any`) |
| `npm test` | Однократный прогон тестов (`vitest run`) |
| `npm run test:watch` | Тесты в watch-режиме |
| `npm run build` | Production-сборка расширения в папку `dist/` |

Для локальной отладки в браузере выполните `npm run build` и загрузите папку `dist/` как распакованное расширение.

### Структура проекта

```text
├── .github/workflows/
│   ├── ci.yml                  # Проверки на push в dev и PR в main/dev
│   └── release.yml             # Сборка, подпись .crx, updates.xml и релиз при пуше в main
├── docs/design.md              # Архитектура, формулы расчёта и карта селекторов PrintOS
├── public/icons/               # Иконки расширения 16 / 48 / 128 px
├── scripts/
│   ├── build-extension.mjs     # Сборка MV3 в dist/
│   ├── build-crx-manifest.mjs  # Генерация Omaha updates.xml
│   ├── windows-enable-policy.reg
│   ├── macos-enable-policy.mobileconfig
│   └── update-unpacked.{ps1,bat,sh}
├── src/
│   ├── entries/                # Точки входа: AppPanel, popup, options, content, background
│   ├── features/
│   │   ├── calculator/         # Математика расчёта и UI калькулятора
│   │   ├── knives/             # Поиск, MRU-история, CSV-кодек, UI
│   │   ├── settings/           # Компоненты страницы настроек
│   │   └── updater/            # Проверка GitHub Releases, semver, баннер обновлений
│   ├── printos/                # Безопасные DOM-адаптеры HP PrintOS и domainGuard
│   └── shared/                 # Типы, chrome.storage обёртка, тема, базовые UI-компоненты
└── tests/                      # Модульные и DOM-интеграционные тесты
```

> **Примечание для локальной разработки**: если в корне лежат приватные файлы `info.md` или папка `артефакты/` со слепками PrintOS, они игнорируются через `.gitignore` и никогда не попадают в репозиторий. Интеграционные тесты `real HP PrintOS snapshots` в `tests/printosAdapters.test.ts` запускаются при их наличии и автоматически пропускаются в CI (где все адаптеры покрываются синтетическими DOM-фикстурами).

### Ветвление и выпуск релизов

- Вся разработка ведётся в ветке **`dev`** (ветка по умолчанию). Каждый push в `dev` и PR проверяется workflow [`ci.yml`](.github/workflows/ci.yml).
- **Выпуск релиза** происходит автоматически при push / merge в ветку **`main`** через [`release.yml`](.github/workflows/release.yml):
  1. На ветке `dev` обновите версию в `package.json` (например, `npm version patch --no-git-tag-version`).
  2. Закоммитьте изменения и влейте `dev` → `main` (через Pull Request или `git merge`).
  3. GitHub Actions прогонит `typecheck`, `lint`, `test`, соберёт `plugin-dist.zip`, подпишет `plugin.crx` ключом из секрета `CRX_PRIVATE_KEY`, сформирует `updates.xml` и опубликует релиз `v<version>`.
