# Callnote Local 0.3.0 · Chrome Web Store

## Draft and distribution

1. Open the [developer dashboard](https://chrome.google.com/webstore/devconsole) with the publisher account. Confirm publisher identity, contact email, two-step verification and trader status as applicable. Check existing items for Callnote before creating one. Do not overwrite any newer version.
2. Run `python3 store/package.py`. Use the resulting draft ZIP with **New item** to get the store ID. Keep the item in draft. The local manifest key is omitted. See [Chrome's public key workflow](https://developer.chrome.com/docs/extensions/reference/manifest/key).
3. Compare the item ID with the unpacked ID `aljbagolkafmfgipjdidlpmmmadggmla`. If different, create a Chrome Extension Google OAuth client for the store ID and add the two redirect URIs below to the existing Dropbox and Microsoft app registrations, keeping development redirects. Select SPA for Microsoft.

   - `https://ITEM_ID.chromiumapp.org/dropbox`
   - `https://ITEM_ID.chromiumapp.org/onedrive`

4. Build with `python3 store/package.py --item-id ITEM_ID --google-client PUBLIC_CLIENT_ID`. Test a separate unpacked copy with the store public key and compare its ID. Run the synthetic checks with authorized testers. Confirm local capture, pause, consent and folder export. Check the actual provider files. Keep private test details out of Git. Upload the final store ZIP to the same draft.
5. Choose **Unlisted** under Distribution. Anyone with the link may install it. Do not select Public. Use the [distribution guide](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution). Review the privacy fields below and submit for review. Confirm the listing URL and install in a clean Chrome profile after approval.

## Listing

Name — Callnote Local. Suggested category — Productivity / Tools. Price — Free. Default language — English. Localized descriptions are below. Use the manifest summaries, `extension/icons/128.png`, both 1280 × 800 screenshots and the 440 × 280 promo tile in [images](images). Regenerate screenshots with `node store/artwork.cjs` using the smoke test environment.

- Homepage [github.com/asdat/callnote-local](https://github.com/asdat/callnote-local)
- Support [GitHub issues](https://github.com/asdat/callnote-local/issues)
- [Privacy policy](https://github.com/asdat/callnote-local/blob/develop/PRIVACY.md)

### English

Record a call in the Chrome tab you choose. Save audio only or record video with sound at 720p or 1080p. Add your microphone if you want your voice included.

Start with a countdown, pause and resume, or set a stop time. Preview your tab, save a PNG frame and use push to talk. Play your WebM files in Chrome or automatically save to one or two folders.

Local recording needs no account. Uploads are manual by default. Optional Google Drive and Dropbox uploads can start during a call. Personal OneDrive waits for recording to finish. Cloud integrations are experimental and may require tester access. Synced folders follow their own sync settings.

Ask everyone for permission before recording. Callnote captures what is shown and heard in the selected tab. The recorder microphone is independent of the call’s mute button.

### Русский

Записывайте звонки в выбранной вкладке Chrome. Сохраняйте только звук или видео со звуком в 720p или 1080p. Включите микрофон, если хотите записать свой голос.

Настройте обратный отсчёт и автостоп, ставьте запись на паузу, просматривайте вкладку и сохраняйте кадры PNG. Можно говорить, удерживая кнопку. Воспроизводите WebM в Chrome или сохраняйте файлы в одну или две папки.

Для локальной записи не нужен аккаунт. По умолчанию отправка в облако запускается вручную. Google Диск и Dropbox поддерживают передачу во время звонка. Личный OneDrive ждёт окончания записи. Облачные функции экспериментальные, может потребоваться доступ тестировщика. Синхронизация папок работает отдельно.

Получите согласие всех участников. В запись попадают изображение и звук вкладки. Микрофон рекордера работает независимо от кнопки в звонке.

### Українська

Записуйте дзвінки у вибраній вкладці Chrome. Зберігайте лише звук або відео зі звуком у 720p чи 1080p. Увімкніть мікрофон для запису свого голосу.

Налаштуйте відлік і автоматичну зупинку, призупиняйте запис, переглядайте вкладку й зберігайте кадри PNG. Щоб говорити, можна утримувати кнопку. Відтворюйте WebM у Chrome або зберігайте файли в одну чи дві папки.

Для локального запису акаунт не потрібен. Типово передача запускається вручну. Google Диск і Dropbox підтримують передачу під час дзвінка, особистий OneDrive чекає завершення запису. Хмарні функції експериментальні, може знадобитися доступ тестувальника. Синхронізація папок працює окремо.

Отримайте згоду всіх учасників. Запис охоплює зображення та звук вкладки. Мікрофон рекордера працює незалежно від кнопки у дзвінку.

### Polski

Nagrywaj rozmowy w wybranej karcie Chrome. Zapisuj sam dźwięk lub obraz z dźwiękiem w 720p albo 1080p. Włącz mikrofon, aby nagrać swój głos.

Ustaw odliczanie i automatyczne zatrzymanie, wstrzymuj nagrywanie, korzystaj z podglądu i zapisuj klatki PNG. Możesz mówić, przytrzymując przycisk. Odtwarzaj WebM w Chrome lub zapisuj pliki w jednym albo dwóch folderach.

Nagrania lokalne nie wymagają konta. Domyślnie przesyłanie uruchamiasz ręcznie. Dysk Google i Dropbox mogą odbierać dane podczas rozmowy. Osobisty OneDrive czeka na zakończenie nagrania. Funkcje chmurowe są eksperymentalne i mogą wymagać dostępu testera. Synchronizacja folderów działa osobno.

Uzyskaj zgodę wszystkich uczestników. Nagranie obejmuje obraz i dźwięk karty. Mikrofon rejestratora działa niezależnie od wyciszenia w rozmowie.

## Privacy and reviewer notes

**Single purpose** — Record a user-selected Chrome tab with optional microphone audio and save the result to destinations chosen by the user.

| Permission | Reason |
| --- | --- |
| activeTab | Identify the selected host after the user invokes the toolbar action and validate the source. |
| tabCapture | Obtain the selected tab audio and optional video for recording, monitoring, preview and snapshots. |
| identity | Request optional Google Drive authorization and launch provider sign-in with PKCE. |
| www.googleapis.com | Upload user-selected recordings to Google Drive via resumable sessions with drive.file. |
| login.microsoftonline.com, graph.microsoft.com | Exchange the Microsoft authorization code and create a personal OneDrive app-folder upload session. |
| *.1drv.com, *.onedrive.com, my.microsoftpersonalcontent.com | Send file chunks to the HTTPS upload URL returned by Microsoft Graph. |
| api.dropboxapi.com, content.dropboxapi.com | Exchange the Dropbox code and send upload session chunks to the application folder. |

All executable code ships in the extension. No remote code, analytics or developer backend. Review the [privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) against the current form. Disclose website content and personal communications in recordings, authentication information for optional cloud access, and any identifying information included in uploaded content. The active host is displayed locally. No browsing history is compiled. The publisher must verify the declarations before certification.

**Reviewer test** — No sign-in is needed for the primary function. Open an HTTPS tab with non-sensitive test audio. Click the extension, leave microphone off, choose 720p, start, pause, resume, stop and play the Chrome copy. Download and remove the test copy. For optional provider testing open extension options and check one provider at a time. This uploads synthetic data and leaves a file in that account. Google and Dropbox development access may be restricted. Supply authorized test access privately if required. Never share personal login credentials in the listing.
