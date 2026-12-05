# Техническая спецификация и архитектурный проект плагина (v1.0)

**Статус**: Утверждено  
**Целевые браузеры**: Google Chrome, Яндекс.Браузер (Manifest V3)  
**Язык интерфейса**: Русский (`ru`)  
**Исходные материалы**: [info.md](../info.md), [Раскладка кодов по ножу для менеджеров.xlsx](../артефакты/Раскладка%20кодов%20по%20ножу%20для%20менеджеров.xlsx), [job.txt](../артефакты/job.txt), [step and ottisk.txt](../артефакты/step%20and%20ottisk.txt), [cuts.txt](../артефакты/cuts.txt)

---

## 1. Назначение и ключевые принципы

Расширение предназначено для операторов печати и менеджеров и объединяет два полностью независимых инструмента:
1. **«Информация о ноже»** — быстрый справочник высечных ножей с поиском по цифрам номера, историей последних 5 запросов, редактированием базы и импортом/экспортом CSV.
2. **«Умный калькулятор»** — расчёт итогового количества копий на печать для веб-интерфейса **HP PrintOS Production Pro** с учётом точной длины оттиска, количества рядов, надбавок по метражу и выбранных видов отделки, с подстановкой результата в задание.

### Архитектурные инварианты
- **Безопасность хост-страницы**: любые операции Content Script изолированы в `Shadow DOM`, обёрнуты в `ErrorBoundary` и `try/catch`. Сбой или изменение вёрстки PrintOS никогда не блокирует работу сайта.
- **Строгая изоляция режимов**: справочник ножей и калькулятор не имеют общих зависимостей по бизнес-логике и не влияют на состояние друг друга.
- **Поддерживаемость и размер модулей**: жёсткий лимит **до 300 строк кода на файл** (проверяется ESLint `max-lines`), максимальное переиспользование общих UI-компонентов и утилит хранилища.
- **Адаптивная тема**: светлая и тёмная цветовые схемы переключаются автоматически в зависимости от темы браузера (`prefers-color-scheme: light | dark`).

---

## 2. Общая архитектура и точки монтирования (Manifest V3)

```mermaid
flowchart LR
    subgraph GitHub["Публичный репозиторий GitHub Releases"]
        Rel["plugin.crx + updates.xml + plugin-dist.zip"]
    end

    subgraph Browser["Браузер (Chrome / Яндекс)"]
        Popup["Popup (клик по иконке в панели)"]
        Options["Страница настроек (Options)"]
        BG["Background Service Worker (проверка релизов)"]
        Storage[("chrome.storage.local")]
    end

    subgraph HostPage["Страница HP PrintOS Production Pro"]
        Guard["Проверка домена/IP и #job_properties_view"]
        Shadow["Плавающий виджет на странице (Shadow DOM)"]
        Adapter["PrintOS DOM Adapter (чтение / запись YUI)"]
        FutureCut["FinishTabAdapter (задел под вкладку Отделка)"]
    end

    SharedUI["Общее ядро UI (Ножи | Калькулятор + Баннер обновлений)"]

    Rel <--> BG
    Popup --> SharedUI
    Shadow --> SharedUI
    BG <--> Storage
    SharedUI <--> Storage
    Options <--> Storage
    Guard --> Shadow
    Shadow <--> Adapter
    Adapter -.-> FutureCut
```

1. **Плавающий виджет прямо на странице PrintOS (приоритетный режим работы)**:
   - Content Script проверяет текущий `location.hostname` / `location.host` по списку разрешённых доменов и IP из настроек. На неразрешённых сайтах скрипт завершается мгновенно без создания DOM-узлов.
   - На разрешённом домене `MutationObserver` следит за элементом `#job_properties_view`. Когда у контейнера активно свойство `display: block`, монтируется компактный плавающий блок в `Shadow DOM` (с возможностью свернуть в мини-плашку и перетащить за заголовок, не перекрывая кнопки PrintOS).
2. **Popup (при клике на иконку плагина в браузере)**:
   - Монтирует тот же компонент `<AppPanel />`, обеспечивая доступ к справочнику ножей на любых вкладках браузера и переход в настройки.
3. **Страница настроек (`options.html`)**:
   - Включение/отключение отображения режимов чекбоксами (оба или любой один), выбор режима по умолчанию при открытии.
   - Редактирование списка разрешённых доменов и IP-адресов PrintOS.
   - Управление таблицей ножей (CRUD + загрузка/выгрузка CSV).
   - Блок информации о текущей версии плагина и принудительной проверки обновлений на GitHub.
4. **Background Service Worker**:
   - Фоновая проверка новых релизов на GitHub по таймеру `chrome.alarms`, выставление бейджа на иконке расширения при выходе обновления.

### Технологический стек
- **TypeScript 5 + Preact** — компактный реактивный UI (~3 КБ) с едиными компонентами для Shadow DOM, Popup и Options.
- **CSS Custom Properties (`prefers-color-scheme`)** — темизация без внешних CSS-фреймворков.
- **Vite + ESLint** — сборка всех точек входа MV3 и статический контроль лимита `max-lines <= 300`.
- **Vitest + Testing Library + `jsdom`** — модульные и интеграционные DOM-тесты по реальным слепкам из папки `артефакты/`.

---

## 3. Контракты данных и хранилище (`chrome.storage.local`)

```typescript
export type PluginMode = 'knives' | 'calculator';

export interface PluginSettings {
  enabledModes: {
    knives: boolean;
    calculator: boolean;
  };
  defaultMode: PluginMode;
  allowedHosts: string[]; // Например: ["192.168.1.50", "192.168.1.50:8080", "printos.local"]
  githubRepo: string;     // Публичный репозиторий вида "owner/repo"
}

export interface KnifeRecord {
  id: string;
  name: string;               // "HP-0055(2215)", "1282(комплект)"
  streams: string;            // "15", "6+6", "3+3"
  shape?: string;             // "квадрат", "круг"
  size?: string;              // "15х15", "19,5х19,5"
  codesPerSheet?: string;     // "810"
  codes500mDia280?: string;   // "394875"
  codes1StreamDia280?: string;// "26325"
  codes1kmDia380?: string;    // "789750"
  codes1StreamDia380?: string;// "52650"
}

export interface PrintOsJobSnapshot {
  jobName: string | null;          // "87853_BL2.pdf"
  currentCopies: number | null;    // 25
  currentMeters: number | null;    // 25
  rowsPerCopy: number | null;      // 10 (из "1 x 10")
  repeatLengthMm: number | null;   // 963.08 (из "(↔) 304.4 x (↕) 963.08 мм")
  impositionLoaded: boolean;       // Отрисована ли вкладка "Шаг и оттиск"
}

export interface UpdateState {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  releaseUrl: string | null;
  zipAssetUrl: string | null;
  checkedAt: number | null;
}
```

---

## 4. Спецификация функциональных режимов

### 4.1. Режим 1: «Информация о ноже»

1. **Строка поиска**:
   - При вводе нечисловые символы автоматически отбрасываются (`input.replace(/\D+/g, '')`).
   - Из поля `name` каждого ножа извлекаются все группы цифр `\d+` (например, `"HP 116(108)-14 DM"` $\rightarrow$ сырые токены `["116", "108", "14"]` и токены без ведущих нулей; `"HP-0055(2215)"` $\rightarrow$ `["0055", "55", "2215"]`).
   - Ранжирование результатов:
     1. Точное совпадение числового токена (включая вариант без ведущих нулей: запрос `55` и `0055` дают точное совпадение с `HP-0055(2215)`).
     2. Совпадение по префиксу числового токена.
     3. Подстрочное вхождение цифр.
   - При единственном точном совпадении сразу отображается карточка ножа и запись добавляется в историю. При нескольких совпадениях (например, `1282` и `1282(комплект)`) отображается компактный список выбора; клик по элементу открывает карточку и фиксирует нож в истории.
2. **Последние найденные ножи**:
   - Под строкой поиска отображается до **5 последних просмотренных ножей** (`recentKnifeIds`).
   - Очередь работает по принципу MRU (Most Recently Used): повторный просмотр ножа переносит его на 1-е место без дублирования, 6-й элемент вытесняется. Удалённые из базы ножи автоматически исключаются из списка.
3. **Импорт и экспорт CSV**:
   - Заголовки колонок CSV соответствуют эталонной таблице:
     `НОЖ;Количество ручьев;Форма стикера;Размер для стикеров;Количество кодов на листе;Количество кодов в 500 м диаметр ролика 280 мм;Количество кодов в 1 ручье при диаметре 280;Количество кодов в километре диаметр 380 мм;Количество кодов в 1 ручье при диаметре 380`
   - **Экспорт**: кодировка UTF-8 с маркером BOM (`\uFEFF`), разделитель `;`, экранирование полей с `;`, `"` или переносами строк в двойные кавычки (для корректного открытия в русскоязычном Microsoft Excel).
   - **Импорт**: автоопределение разделителя (`;` или `,`), поддержка UTF-8 и Windows-1251, пропуск пустых строк и строк с пустым полем `НОЖ` (отсекает посторонние черновые расчёты вне основной таблицы).

---

### 4.2. Режим 2: «Умный калькулятор»

#### Математическая модель расчёта

Входные параметры:
- Из задания PrintOS:
  - $R$ — количество рядов в одной копии (`rowsPerCopy`, целое $> 0$).
  - $L_{\text{copy}} = \dfrac{\text{repeatLengthMm}}{1000}$ — точная длина одной копии (оттиска) в метрах ($> 0$).
- Ввод оператора:
  - $S$ — количество ручьев (`streams`, целое $\ge 1$).
  - $E_{\text{row}}$ — количество этикеток в одном ряду (`labelsPerRow`, целое $\ge 1$).
  - $Q_{\text{order}}$ — общий тираж по заявке в **штуках** (`orderQuantity`, целое $\ge 1$).
  - Флаги отделки (возможна любая комбинация):
    - `isMatteLam` — матовая ламинация
    - `is3D` — 3D отделка
    - `isSCO` — СЦО
  - $M_{\text{extra}}$ — дополнительная надбавка в метрах (`extraMeters`, число $\ge 0$, по умолчанию $0$).

Формулы пересчёта (выполняются реактивно при каждом изменении любого поля):

1. **Количество этикеток в одной копии (шт.)**:
   $$N_{\text{copy}} = S \times E_{\text{row}} \times R$$

2. **Чистый метраж стартового тиража (м)**:
   $$M_{\text{base}} = \frac{Q_{\text{order}}}{N_{\text{copy}}} \times L_{\text{copy}}$$

3. **Стандартная надбавка на приладку по метражу (м)**:
   $$M_{\text{pct}} = \begin{cases} 0.05 \times M_{\text{base}}, & \text{если } M_{\text{base}} > 500 \\ \max(10,\; 0.10 \times M_{\text{base}}), & \text{если } M_{\text{base}} \le 500 \end{cases}$$

4. **Учёт матовой ламинации, специальных отделок и ручной надбавки (м)**:
   $$M_{\text{lam}} = \begin{cases} \max(30,\; M_{\text{pct}}), & \text{если } \text{isMatteLam} = \text{true} \\ M_{\text{pct}}, & \text{иначе} \end{cases}$$
   $$M_{\text{total}} = M_{\text{base}} + M_{\text{lam}} + M_{\text{3D}} + M_{\text{SCO}} + M_{\text{extra}}$$
   где $M_{\text{3D}} = 70$ (если `is3D`), $M_{\text{SCO}} = 100$ (если `isSCO`), а $M_{\text{extra}}$ прибавляется поверх остальных надбавок.

5. **Итоговое количество копий на печать (округление вверх)**:
   $$\text{Copies}_{\text{result}} = \left\lceil \frac{M_{\text{total}}}{L_{\text{copy}}} \right\rceil$$

#### Контрольный пример расчёта (для верификации тестов)
При $R = 10$, $L_{\text{copy}} = 0.96308\text{ м}$ (`963.08 мм`), $S = 15$, $E_{\text{row}} = 5$, $Q_{\text{order}} = 30\,000\text{ шт.}$, включённых `Матовая ламинация` + `3D отделка` и $M_{\text{extra}} = 15\text{ м}$:
- $N_{\text{copy}} = 15 \times 5 \times 10 = 750\text{ шт.}$
- $M_{\text{base}} = (30\,000 / 750) \times 0.96308 = 38.5232\text{ м}$
- $M_{\text{pct}} = \max(10,\; 3.85232) = 10\text{ м}$
- $M_{\text{lam}} = \max(30,\; 10) = 30\text{ м}$
- $M_{\text{total}} = 38.5232 + 30 + 70 + 0 + 15 = 153.5232\text{ м}$
- $\text{Copies}_{\text{result}} = \lceil 153.5232 / 0.96308 \rceil = \lceil 159.40856 \rceil = 160\text{ копий}$.

---

## 5. Спецификация взаимодействия с DOM HP PrintOS Production Pro

### 5.1. Карта селекторов и парсинг значений

| Вкладка PrintOS | Назначение | DOM ID / селектор | Пример в артефактах | Правило извлечения |
| :--- | :--- | :--- | :--- | :--- |
| Общий контейнер | Признак открытого задания | `#job_properties_view` | `style="display: block;"` | `getComputedStyle(el).display === 'block'` |
| Шапка задания | Имя текущего задания | `#job_prob_title`, `#Job.Name_value_cp` | `"87853_BL2.pdf"` | `textContent.trim()` |
| «Задание» (`#General_acc`) | Строка количества | `#LnP_Job.IsPrintByLength_row_cp` | Свёрнутый блок YUI | Клик для раскрытия `<input>` копий |
| «Задание» (`#General_acc`) | Текущие копии | `#Job.DefaultCopies_stringValue` | `"Копии: 25"` | Первое число `(\d+)` $\rightarrow 25$ |
| «Задание» (`#General_acc`) | Текущая длина | `#LnP_Job.TotalLength_stringValue` | `"Длина: 25 m"` | Число `(\d+(?:[.,]\d+)?)` $\rightarrow 25$ |
| «Шаг и оттиск» (`#Imposition_acc`) | Столбцы и ряды | `#LnP_Step.Columns_value_cp` | `"1 x 10"` | Второе число `\d+\s*[xх×]\s*(\d+)` $\rightarrow 10$ |
| «Шаг и оттиск» (`#Imposition_acc`) | Точная длина оттиска | `#LnP_Preview.ActualRepeatArea.Width_value` | `"(↔) 304.4 x (↕) 963.08 мм"` | Второе число после `x` / `(↕)` $\rightarrow 963.08$ |
| «Отделка» (`#Finish_acc`) *(задел)* | Вводимые / выводимые листы и краски высечки | `#Finishing.LeadInSheets_row_cp`, `#Finishing.LeadOutSheets_row_cp`, `#Finishing.PrintingSequenceImage_row_cp`, `#Finishing.DieCutInputInks_row_cp`, `#Finishing.DieCutOutputInks_row_cp` | `4`, `15`, `CUT`, `Black` | Зарезервировано в `finishTabAdapter.ts` для будущих версий |

### 5.2. Протокол чтения и записи (без вмешательства в действия оператора)

1. **Пассивное чтение при открытии задания**:
   - Сразу считываются доступные в DOM поля вкладки «Задание» (`Копии`, `Длина`, `Имя задания`).
   - Если оператор сам переходит на вкладку «Шаг и оттиск» (`#Imposition_acc_container`), `MutationObserver` автоматически подхватывает `rowsPerCopy` и `repeatLengthMm`.
   - При смене имени/ID открытого задания введённые ранее параметры прошлой заявки очищаются/сбрасываются, а показатели задания перечитываются заново.
2. **Явное считывание по кнопке «Считать из задания»**:
   - Плагин **не кликает** вкладки сам в момент открытия карточки.
   - Если данные «Шаг и оттиск» ещё не загружены, оператор нажимает в виджете кнопку **«Считать из задания»**: адаптер запоминает текущую активную вкладку, кликает `#Imposition_acc`, ожидает появления `#LnP_Step.Columns_value_cp` и `#LnP_Preview.ActualRepeatArea.Width_value` (таймаут до 2500 мс) и возвращает пользователя на исходную вкладку (`#General_acc`).
3. **Запись итогового количества копий (по кнопке «Применить тираж»)**:
   - Если вкладка `#General_acc` не активна — выполняется переход на `#General_acc`.
   - Если активный `<input>` внутри `#QuantityBlock_body` ещё не открыт — отправляется последовательность событий клика (`mousedown`, `mouseup`, `click`) по `#Job.DefaultCopies_stringValue` / `#LnP_Job.IsPrintByLength_value_cp` / `#LnP_Job.IsPrintByLength_row_cp`.
   - Ожидается появление доступного для редактирования `<input:not([disabled])>` в `#QuantityBlock_body` (с fallback-поиском по `[id*="DefaultCopies"]`).
   - Новое целое число копий устанавливается через нативный setter `HTMLInputElement.prototype.value`, затем диспатчатся события `input`, `change`, `keydown` (`Enter`) и `blur` для фиксации значения в модели YUI.
   - Финальное сохранение карточки задания (`#JobProperties.Save`) остаётся под контролем оператора. При невозможности найти `<input>` выводится неблокирующее сообщение и кнопка копирования результата в буфер обмена.

---

## 6. Автообновление через публичный GitHub Releases

Репозиторий релизов является **публичным**, прямые ссылки на артефакты релизов доступны по HTTPS без токенов авторизации. В проекте реализуются **оба режима обновления одновременно**:

### 6.1. CI/CD пайплайн релиза (`.github/workflows/release.yml`)
При пуше в ветку `main` (разработка ведётся в `dev`, перед релизом обновляется `version` в `package.json` и изменения вливаются в `main`):
1. Запускаются `eslint` и `vitest run`.
2. Выполняется сборка `vite build` с синхронизацией версии в `manifest.json`.
3. В **GitHub Releases** публикуются 3 файла:
   - `plugin.crx` — подписанный постоянным ключом `CRX_PRIVATE_KEY` из GitHub Secrets (гарантирует неизменный `Extension ID`).
   - `updates.xml` — манифест Google Omaha, ссылающийся на `https://github.com/<owner>/<repo>/releases/latest/download/plugin.crx`.
   - `plugin-dist.zip` — архив собранной папки `dist/` для распакованного режима.

### 6.2. Два поддерживаемых контура обновления на клиентских ПК

1. **Контур А — Нативное тихое автообновление `.crx` (через политику браузера)**:
   - В `manifest.json` задаются публичный `key` и `"update_url": "https://github.com/<owner>/<repo>/releases/latest/download/updates.xml"`.
   - В папке `scripts/` поставляются готовые файлы политик (`windows-enable-policy.reg` для Chrome и Яндекс.Браузера на Windows, `macos-enable-policy.mobileconfig` для macOS), разрешающие установку и автообновление данного `Extension ID` с `github.com`.
   - После однократного применения политики браузер обновляет плагин **полностью автоматически в фоне без участия оператора** (также доступна кнопка «Проверить обновления» через `chrome.runtime.requestUpdateCheck()`).
2. **Контур Б — Обновление распакованной папки без прав администратора («Режим разработчика»)**:
   - Background Service Worker раз в 4 часа (`chrome.alarms`) и по кнопке в настройках запрашивает `https://api.github.com/repos/<owner>/<repo>/releases/latest`.
   - Если `semver` тега выше `chrome.runtime.getManifest().version`, на иконке плагина включается индикатор `NEW`, а внутри панели появляется компактный баннер «Доступно обновление vX.Y.Z» со ссылкой на скачивание и кнопкой «Перезагрузить плагин» (`chrome.runtime.reload()`).
   - В комплект входят скрипты `scripts/update-unpacked.ps1` (`.bat`) и `scripts/update-unpacked.sh`, которые скачивают и распаковывают свежий `plugin-dist.zip` поверх локальной папки плагина (пригодны для запуска в 1 клик или через пользовательский Планировщик заданий без прав администратора), после чего нажатие «Перезагрузить плагин» мгновенно активирует новую версию.

---

## 7. Файловая структура проекта (лимит $\le 300$ строк на файл)

```text
browser-plugin/
├── .github/
│   └── workflows/
│       └── release.yml               # Тесты, сборка dist.zip, подпись .crx и updates.xml
├── docs/
│   └── design.md                     # Настоящая техническая спецификация
├── scripts/
│   ├── build-crx-manifest.mjs        # Генерация updates.xml для GitHub Releases
│   ├── windows-enable-policy.reg     # Политика Chrome + Яндекс для тихого обновления .crx
│   ├── macos-enable-policy.mobileconfig
│   ├── update-unpacked.ps1           # Обновление распакованной папки с GitHub (Windows)
│   └── update-unpacked.sh            # Обновление распакованной папки с GitHub (macOS)
├── manifest.json                     # Manifest V3 (Chrome + Яндекс + update_url)
├── package.json
├── tsconfig.json
├── vite.config.ts                    # Сборка popup, options, content, background
├── eslint.config.js                  # Правило max-lines <= 300 и строгий TS-линтинг
├── src/
│   ├── shared/
│   │   ├── types/
│   │   │   ├── knife.ts
│   │   │   ├── calculator.ts
│   │   │   ├── settings.ts
│   │   │   └── updater.ts
│   │   ├── storage/
│   │   │   ├── storageClient.ts      # Безопасная обёртка над chrome.storage.local
│   │   │   └── useSyncedStorage.ts   # Реактивная синхронизация состояния между окнами
│   │   ├── styles/
│   │   │   └── theme.css             # CSS-переменные светлой и тёмной темы
│   │   └── ui/
│   │       ├── Button.tsx
│   │       ├── NumberField.tsx
│   │       ├── Checkbox.tsx
│   │       ├── ModeTabs.tsx
│   │       └── ErrorBoundary.tsx
│   ├── features/
│   │   ├── knives/
│   │   │   ├── searchKnives.ts       # Индексация и поиск ножей по цифрам
│   │   │   ├── recentKnives.ts       # MRU-история до 5 последних ножей
│   │   │   ├── csvCodec.ts           # Парсинг и сериализация CSV (UTF-8 BOM, ; / ,)
│   │   │   ├── defaultKnives.json    # Предзагруженный справочник из эталонного .xlsx
│   │   │   ├── KnifeSearchView.tsx
│   │   │   └── KnifeDetailsCard.tsx
│   │   ├── calculator/
│   │   │   ├── calculateCopies.ts    # Чистая математика расчёта тиража и отделок
│   │   │   ├── CalculatorView.tsx
│   │   │   └── JobSummaryBar.tsx     # Сводка задания + кнопка "Считать из задания"
│   │   ├── updater/
│   │   │   ├── semverCompare.ts
│   │   │   ├── githubReleaseApi.ts
│   │   │   └── UpdateBanner.tsx
│   │   └── settings/
│   │       ├── GeneralSettings.tsx
│   │       ├── KnivesTableEditor.tsx
│   │       └── KnifeFormModal.tsx
│   ├── printos/
│   │   ├── domainGuard.ts            # Проверка разрешённых доменов и IP
│   │   ├── selectors.ts              # Все селекторы PrintOS в одном месте
│   │   ├── parsers.ts                # Парсеры копий, метров, рядов и длины оттиска
│   │   ├── generalTabAdapter.ts      # Чтение и запись копий на вкладке "Задание"
│   │   ├── impositionTabAdapter.ts   # Чтение вкладки "Шаг и оттиск"
│   │   ├── finishTabAdapter.ts       # Задел под вкладку "Отделка" (cuts.txt)
│   │   └── jobObserver.ts            # Наблюдение за #job_properties_view
│   └── entries/
│       ├── AppPanel.tsx              # Единая панель для Shadow DOM и Popup
│       ├── background/
│       │   └── main.ts               # Таймер проверки обновлений на GitHub
│       ├── content/
│       │   ├── main.tsx              # Инициализация Shadow DOM на странице PrintOS
│       │   └── FloatingWidget.tsx    # Сворачивание и перетаскивание блока на странице
│       ├── popup/
│       │   ├── index.html
│       │   └── main.tsx
│       └── options/
│           ├── index.html
│           └── main.tsx
└── tests/
    ├── calculateCopies.test.ts
    ├── searchKnives.test.ts
    ├── csvCodec.test.ts
    ├── domainGuard.test.ts
    ├── updater.test.ts
    └── printosAdapters.test.ts
```

---

## 8. Дорожная карта реализации (этапы разработки)

1. **Этап 1 — Инфраструктура и каркас проекта**:
   - Инициализация `package.json`, TypeScript, Vite (сборка MV3), ESLint (`max-lines <= 300`), Vitest + `jsdom`, конвертация стартовых данных из `.xlsx` в `defaultKnives.json`, базовые типы и обёртка `chrome.storage.local`.
2. **Этап 2 — Доменное ядро и юнит-тесты бизнес-логики**:
   - Реализация и 100% покрытие тестами `calculateCopies.ts`, `searchKnives.ts`, `recentKnives.ts`, `csvCodec.ts`, `domainGuard.ts`, `semverCompare.ts`.
3. **Этап 3 — Слой интеграции с HP PrintOS (`src/printos/`)**:
   - Реализация `selectors.ts`, `parsers.ts`, `generalTabAdapter.ts`, `impositionTabAdapter.ts`, `finishTabAdapter.ts` (каркас), `jobObserver.ts` и интеграционные тесты по реальным файлам `артефакты/job.txt`, `step and ottisk.txt`, `cuts.txt`.
4. **Этап 4 — Общие UI-компоненты, Popup и плавающий Shadow DOM виджет**:
   - Темизация (`light` / `dark`), `ErrorBoundary`, `KnifeSearchView`, `CalculatorView`, `AppPanel`, монтирование в Popup и плавающий виджет `FloatingWidget` на странице PrintOS.
5. **Этап 5 — Страница настроек (`Options`)**:
   - Настройки режимов и доменов/IP, табличный редактор ножей (добавление/изменение/удаление), загрузка и выгрузка CSV, блок статуса обновлений.
6. **Этап 6 — Автообновление и релизный контур GitHub**:
   - Background Service Worker (`githubReleaseApi.ts` + `chrome.alarms`), `UpdateBanner.tsx`, скрипты генерации `updates.xml`, политики `.reg`/`.mobileconfig`, скрипты обновления распакованной папки и workflow `.github/workflows/release.yml`.
