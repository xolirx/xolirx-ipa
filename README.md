<p align="center">
  <img src="assets/icon.png" width="104" alt="XOLIRX IPA">
</p>

<h1 align="center">XOLIRX IPA</h1>

<p align="center">
  Каталог App Store, загрузка IPA и установка приложений на iPhone — в одном минималистичном Windows-приложении.
</p>

<p align="center">
  <a href="https://github.com/xolirx/xolirx-ipa/releases/latest"><img src="https://img.shields.io/github/v/release/xolirx/xolirx-ipa?style=flat-square&label=release&color=25dbf4&v=2" alt="Release"></a>
  <a href="https://github.com/xolirx/xolirx-ipa/releases"><img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D4?style=flat-square&logo=windows&logoColor=white&v=2" alt="Windows 10/11 x64"></a>
  <img src="https://img.shields.io/badge/Electron-33-47848F?style=flat-square&logo=electron&logoColor=white&v=2" alt="Electron 33">
  <img src="https://img.shields.io/badge/%D1%8F%D0%B7%D1%8B%D0%BA-RU%20%2F%20EN-25dbf4?style=flat-square&v=2" alt="RU / EN">
  <a href="https://github.com/xolirx/xolirx-ipa/releases"><img src="https://img.shields.io/github/downloads/xolirx/xolirx-ipa/total?style=flat-square&label=downloads&color=25dbf4&v=2" alt="Downloads"></a>
</p>

---

## Скачать

**[Скачать последнюю версию для Windows →](https://github.com/xolirx/xolirx-ipa/releases/latest)**

Текущий установщик: [`XOLIRX-IPA-Setup-2.0.1-x64.exe`](https://github.com/xolirx/xolirx-ipa/releases/latest/download/XOLIRX-IPA-Setup-2.0.1-x64.exe) (~101 МБ).

Установщик не подписан цифровым сертификатом, поэтому Windows SmartScreen может показать предупреждение — нажмите **«Подробнее» → «Выполнить в любом случае»**. Скачивайте файл только со страницы [Releases](https://github.com/xolirx/xolirx-ipa/releases) этого репозитория.

## Скриншоты

![Каталог приложений XOLIRX IPA](docs/screenshots/catalog-ru.png)

| Каталог (English) | Мастер подбора |
| --- | --- |
| ![Catalog](docs/screenshots/catalog-en.png) | ![Мастер подбора](docs/screenshots/masked-ru.png) |

Интерфейс выполнен в тёмном минимализме (`#121212`, `#ebebeb`, `#25dbf4`), шрифты — Onest и JetBrains Mono. Русский язык по умолчанию, переключатель на English — в правом верхнем углу; масштаб интерфейса 80 / 90 / 100%.

## Возможности

- **Apple ID**: вход через `ipatool` с поддержкой двухфакторной аутентификации (2FA), проверка активной сессии и выход. Пароль не сохраняется приложением.
- **Каталог App Store**: живые данные из `AppsList.txt` и `AppsListCustom.txt` репозитория [kda2495/IPA_Downloader](https://github.com/kda2495/IPA_Downloader), поиск, жанры, сортировка, пагинация и фоновое автообновление раз в 6 часов.
- **Мастер подбора**: поиск приложений по привычному бренду, маске, Bundle ID или ID и восстановление из истории покупок Apple ID — включая оригиналы, удалённые из App Store. У банковских брендов (Т-Банк, СберБанк, Альфа, ВТБ) вместо буквенных заглушек показываются фирменные иконки.
- **Покупки**: история покупок, скрытые и удалённые из App Store приложения, фильтры и поиск.
- **Загрузка IPA**: выбор версии приложения, отображение прогресса, отмена загрузки и автопокупка бесплатных приложений перед скачиванием.
- **Библиотека IPA**: список файлов, размер, версия, копирование пути и открытие папки загрузок.
- **Установка на iPhone**: подключение по USB, сведения о модели, iOS и свободном месте, установка IPA через `ideviceinstaller`.
- **Честный статус установки**: приложение показывает «Устанавливается…», пока идёт передача и установка, и отмечает «Установлено» только после фактического завершения операции на устройстве (`ideviceinstaller --notify-wait`).
- **Автообновление ядра**: фоновая проверка релизов `kda2495/IPA_Downloader` на GitHub, скачивание и распаковка нового ядра без блокировки интерфейса; обновление применяется после перезапуска приложения.
- **Настройки**: папка для IPA, аккаунт, язык, масштаб, автообновление каталога, автоустановка на iPhone, автопокупка, автообновление ядра и ручная проверка каталога.

## Установка

1. Скачайте `XOLIRX-IPA-Setup-2.0.1-x64.exe` со страницы [Releases](https://github.com/xolirx/xolirx-ipa/releases/latest).
2. Запустите установщик и выберите папку установки (по умолчанию — `C:\Program Files\XOLIRX IPA`).
3. При необходимости отключите ярлыки на рабочем столе или в меню «Пуск» и нажмите **«Установить»**.
4. После завершения можно сразу запустить XOLIRX IPA.

Тихая установка без мастера:

```powershell
.\XOLIRX-IPA-Setup-2.0.1-x64.exe /S
```

Удалить приложение можно через **Параметры → Приложения → XOLIRX IPA** или файлом `Uninstall XOLIRX IPA.exe` в папке установки. Настройки и скачанные IPA при удалении не затрагиваются.

## Требования

- Windows 10/11 x64.
- [Node.js](https://nodejs.org/) 18+ и npm — для запуска из исходников и сборки.
- Для установки на iPhone: USB-кабель и доверие устройству («Доверять этому компьютеру»). Драйверы Apple Mobile Device (iTunes / Apple Devices) должны быть установлены в системе.
- Доступ в интернет для GitHub, App Store и входа в Apple ID.

## Первый запуск

1. Войдите в Apple ID на вкладке «Настройки» или по кнопке аккаунта. Если включена двухфакторная аутентификация, введите код из доверенного устройства.
2. Выберите приложение в каталоге, версию для загрузки и нажмите «Скачать IPA».
3. Подключите iPhone по USB, подтвердите доверие компьютеру и установите IPA из раздела «IPA-файлы».

## Запуск из исходников

```powershell
npm install
npm start
```

Или двойной клик по `start-xolirx.cmd` — файл сам установит зависимости, если `node_modules` ещё нет.

## Сборка установщика

```powershell
npm run dist
```

Готовый NSIS-установщик появится в `dist\XOLIRX-IPA-Setup-2.0.1-x64.exe` (x64, установка для всех пользователей, выбор папки, ярлыки на рабочем столе и в меню «Пуск»).

## Автообновление ядра IPA_Downloader

Ядро — исполняемые файлы `ipatool`, `idevice_id`, `ideviceinfo`, `ideviceinstaller` и их DLL. Базовая версия `ipatool-cpp 1.3.7` лежит в `bin/win` и попадает в установщик как `resources/bin/win`.

Порядок работы:

1. При старте (через несколько секунд) и далее раз в 6 часов приложение запрашивает последний релиз `kda2495/IPA_Downloader` через GitHub API.
2. Если версия новее текущей, в фоне скачивается архив `IPA_Downloader_<версия>.zip` с прогрессом. Интерфейс и остальные функции при этом продолжают работать.
3. Архив распаковывается системным `tar.exe` в `%APPDATA%\xolirx-ipa\core\versions\<версия>`, метаданные сохраняются в `pending.json`.
4. В «Настройках» показывается статус, прогресс, кнопка ручной проверки и кнопка «Перезапустить», когда обновление готово.
5. При следующем запуске приложение активирует скачанное ядро (`active.json`) и использует его вместо встроенного `bin/win`. Если обновлённое ядро недоступно или повреждено, происходит откат к встроенным файлам.

Автообновление можно отключить переключателем «Автообновление ядра». Ручная проверка при этом остаётся доступной.

## Установка на iPhone

- Устройство определяется через `idevice_id` и `ideviceinfo`.
- Установка выполняется командой `ideviceinstaller --notify-wait install <файл.ipa>`.
- Флаг `--notify-wait` заставляет `ideviceinstaller` дождаться уведомления о завершении установки на устройстве, поэтому статус «Установлено» появляется только после реального окончания установки.
- При ошибке статус не меняется на «Установлено», показывается сообщение с причиной, а файл остаётся доступным для повторной установки.

## Где хранятся данные

- Настройки: `%APPDATA%\xolirx-ipa\settings.json`
- Журнал: `%APPDATA%\xolirx-ipa\logs\app.log`
- Обновления ядра: `%APPDATA%\xolirx-ipa\core\`
- IPA по умолчанию: `Документы\XOLIRX IPA` (папку можно изменить в настройках)
- Сессия Apple ID: хранилище `ipatool` в профиле пользователя

Пароль Apple ID не сохраняется приложением: он передаётся только процессу `ipatool` при входе.

## Структура проекта

```
main.js              главный процесс Electron, IPC, запуск автообновления ядра
preload.js           безопасный мост contextBridge → window.xolirx
index.html           интерфейс приложения
style.css            стили интерфейса
app.js               логика интерфейса и взаимодействие с Electron API
data.js              снимок каталога приложений для предпросмотра
restore-data.js      снимок каталога брендов и масок
i18n.js              строки интерфейса RU/EN
backend/
  core-update.js     проверка, загрузка, распаковка и активация ядра
  ipatool.js         вход, покупки, версии, скачивание IPA
  device.js          определение iPhone и установка IPA
  paths.js           выбор активного ядра и исполняемых файлов
  settings.js        сохранение настроек
  library.js         список файлов IPA
  appstore.js        метаданные iTunes Search API
  proc.js            запуск дочерних процессов
  logger.js          журнал приложения
bin/win/             встроенное ядро: ipatool и libimobiledevice
assets/              иконки, шрифты, изображения
docs/screenshots/    скриншоты для README
start-xolirx.cmd     запуск в один клик
```

## Технологии

- Electron 33.4.11
- electron-builder 25 (NSIS x64)
- `ipatool-cpp` и `libimobiledevice` / `ideviceinstaller` для Windows
- GitHub API и `net.fetch` Electron для загрузки обновлений

## Частые вопросы

**Windows пишет, что установщик может быть опасен.** Установщик не подписан сертификатом. Нажмите «Подробнее» → «Выполнить в любом случае» и убедитесь, что файл скачан со страницы Releases этого репозитория.

**iPhone не определяется.** Проверьте USB-кабель (лучше оригинальный или качественный data-кабель), установите драйверы Apple Mobile Device (iTunes или Apple Devices из Microsoft Store) и подтвердите доверие компьютеру на экране iPhone. Затем нажмите кнопку обновления в карточке устройства.

**Не получается войти в Apple ID.** Проверьте логин и пароль, доступ в интернет и код двухфакторной аутентификации. Пароль вводится только для `ipatool` и приложением не сохраняется.

**Где найти скачанные IPA?** По умолчанию в `Документы\XOLIRX IPA`. Текущий путь показан в разделе «IPA-файлы», его можно изменить в настройках.

**Приложение предлагает перезапуск после обновления ядра.** Это штатное поведение: новое ядро `IPA_Downloader` скачано в фоне и применится при следующем запуске. Закройте и снова откройте XOLIRX IPA.

## Благодарности и лицензии

- [kda2495/IPA_Downloader](https://github.com/kda2495/IPA_Downloader) — идея, каталог приложений, релизы и ядро для Windows.
- [libimobiledevice](https://libimobiledevice.org/) — `idevice_id`, `ideviceinfo`, `ideviceinstaller`.
- [ipatool](https://github.com/majd/ipatool) и `ipatool-cpp` — работа с Apple ID и App Store.
- [Electron](https://www.electronjs.org/) — платформа приложения.
- Шрифты Onest и JetBrains Mono распространяются по лицензии SIL Open Font License.

XOLIRX IPA не связан с Apple Inc. Apple, App Store и Apple ID — товарные знаки Apple Inc. Приложение работает только с вашей учётной записью и вашими покупками; используйте его в соответствии с законами вашей страны и условиями Apple.

Код приложения XOLIRX IPA написан xolirx. Сторонние исполняемые файлы и шрифты распространяются на условиях их собственных лицензий.
