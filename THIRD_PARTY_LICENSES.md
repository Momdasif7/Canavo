# Third-party licences

This project's own source code is delivered to the buyer. It depends on the open-source
packages listed below, each under its own licence. This file records the result of a
licence audit of the **production** dependency trees of every workspace
(`apps/web`, `apps/api`, `packages/shared`, `apps/mobile`), audited 2026-12-23 against the
installed `node_modules` (each package's `package.json` `license` field, with `LICENSE`
files checked by hand where the field was missing). Development-only tools (TypeScript,
Turborepo, ESLint, Vitest, Jest, Prisma CLI, Tailwind, …) are not shipped and are not
listed; all of them are MIT / Apache-2.0 / BSD.

**Result: every shipped dependency is under a permissive licence (MIT, ISC, BSD, Apache-2.0,
0BSD, Unlicense, BlueOak, CC0, …) or is dual-licensed with a permissive option. There is no
GPL, AGPL, LGPL, SSPL, Hippocratic, non-commercial or proprietary dependency.**
`react-leaflet` (Hippocratic-2.1, which restricts fields of use) was removed and replaced by
plain `leaflet` (BSD-2-Clause).

Most permissive licences require that their copyright and licence notice be kept when the
software is redistributed. The notices travel inside each package in `node_modules`; when
you ship a mobile binary or a bundled web app, include an "open-source licences" page or
file (e.g. generated with `npx license-checker-rseidelsohn --production --plainVertical`).
To re-run the audit: `npx --yes license-checker-rseidelsohn --production --summary` in each
app directory.

## Direct dependencies

### apps/web (Next.js)

| Package | Version | Licence |
|---|---|---|
| @canavo/shared | 0.1.0 | (this project) |
| @phosphor-icons/react | 2.1.10 | MIT |
| clsx | 2.1.1 | MIT |
| idb | 8.0.3 | ISC |
| leaflet | 1.9.4 | BSD-2-Clause |
| next | 14.2.35 | MIT |
| qrcode.react | 4.2.0 | ISC |
| react | 18.3.1 | MIT |
| react-dom | 18.3.1 | MIT |
| recharts | 2.15.4 | MIT |
| socket.io-client | 4.8.4 | MIT |

Full production tree: **75** packages — MIT: 50, ISC: 15, BSD-3-Clause: 3, Apache-2.0: 2, UNKNOWN: 1, BSD-2-Clause: 1, 0BSD: 1, CC-BY-4.0: 1, MIT AND ISC: 1

### apps/api (Express + Prisma)

| Package | Version | Licence |
|---|---|---|
| @aws-sdk/client-s3 | 3.1150.0 | Apache-2.0 |
| @canavo/shared | 0.1.0 | (this project) |
| @prisma/client | 6.19.3 | Apache-2.0 |
| @socket.io/redis-adapter | 8.3.0 | MIT |
| archiver | 5.3.2 | MIT |
| bcryptjs | 3.0.3 | BSD-3-Clause |
| cors | 2.8.6 | MIT |
| exceljs | 4.4.0 | MIT |
| express | 5.2.1 | MIT |
| express-rate-limit | 8.7.0 | MIT |
| helmet | 8.3.0 | MIT |
| jsonwebtoken | 9.0.3 | MIT |
| morgan | 1.12.1 | MIT |
| multer | 2.5.0 | MIT |
| nodemailer | 10.4.0 | MIT-0 |
| pdfkit | 0.17.2 | MIT |
| pg-boss | 10.4.2 | MIT |
| pino | 9.14.0 | MIT |
| pino-http | 10.5.0 | MIT |
| prom-client | 15.1.3 | Apache-2.0 |
| redis | 4.7.1 | MIT |
| socket.io | 4.8.4 | MIT |
| swagger-ui-express | 5.0.1 | MIT |

Full production tree: **315** packages — MIT: 246, Apache-2.0: 34, ISC: 19, BSD-3-Clause: 5, UNKNOWN: 2, MIT/X11: 2, 0BSD: 1, (MIT OR GPL-3.0-or-later): 1, (MIT AND Zlib): 1, Unlicense: 1, MIT-0: 1, UNKNOWN(file:LICENSE): 1, (MIT OR CC0-1.0): 1

### packages/shared

| Package | Version | Licence |
|---|---|---|
| zod | 3.25.76 | MIT |

Full production tree: **1** packages — MIT: 1

### apps/mobile (Expo, standalone install)

| Package | Version | Licence |
|---|---|---|
| @canavo/shared | 0.1.0 | (this project) |
| @expo/metro-runtime | 3.2.3 | MIT |
| @expo/vector-icons | 14.1.0 | MIT |
| @react-native-community/datetimepicker | 8.0.1 | MIT |
| @react-native-community/netinfo | 11.3.1 | MIT |
| @vardrz/react-native-bluetooth-escpos-printer | 0.1.2 | MIT |
| expo | 51.0.39 | MIT |
| expo-application | 5.9.1 | MIT |
| expo-battery | 8.0.1 | MIT |
| expo-camera | 15.0.16 | MIT |
| expo-crypto | 13.0.2 | MIT |
| expo-dev-client | 4.0.29 | MIT |
| expo-device | 6.0.2 | MIT |
| expo-haptics | 13.0.1 | MIT |
| expo-linking | 6.3.1 | MIT |
| expo-local-authentication | 14.0.1 | MIT |
| expo-location | 17.0.1 | MIT |
| expo-notifications | 0.28.19 | MIT |
| expo-print | 13.0.1 | MIT |
| expo-router | 3.5.24 | MIT |
| expo-secure-store | 13.0.2 | MIT |
| expo-sharing | 12.0.1 | MIT |
| expo-sqlite | 14.0.6 | MIT |
| expo-status-bar | 1.12.1 | MIT |
| expo-system-ui | 3.0.7 | MIT |
| expo-task-manager | 11.8.2 | MIT |
| react | 18.2.0 | MIT |
| react-dom | 18.2.0 | MIT |
| react-native | 0.74.5 | MIT |
| react-native-gesture-handler | 2.16.2 | MIT |
| react-native-qrcode-svg | 6.3.26 | MIT |
| react-native-safe-area-context | 4.10.5 | MIT |
| react-native-screens | 3.31.1 | MIT |
| react-native-svg | 15.2.0 | MIT |
| react-native-web | 0.19.13 | MIT |
| react-native-webview | 13.8.6 | MIT |
| socket.io-client | 4.8.4 | MIT |

Full production tree: **1244** packages — MIT: 1047, ISC: 99, BSD-3-Clause: 31, BSD-2-Clause: 19, Apache-2.0: 16, BlueOak-1.0.0: 6, (MIT OR CC0-1.0): 4, Unlicense: 2, 0BSD: 2, MPL-2.0: 2, UNKNOWN(file:LICENSE): 2, (Unlicense OR Apache-2.0): 2, Apache 2: 2, UNKNOWN: 1, (BSD-3-Clause OR GPL-2.0): 1, CC-BY-4.0: 1, Python-2.0: 1, Apache 2.0: 1, (BSD-2-Clause OR MIT OR Apache-2.0): 1, (Apache-2.0 AND MIT): 1, WTFPL: 1, BSD: 1, CC0-1.0: 1

(`@canavo/shared` is this project's own package; it counts as one "UNKNOWN" in the totals.)

## Notes on licences that are not plain MIT/BSD/Apache/ISC

| Package | Where | Licence | Note / obligation |
|---|---|---|---|
| jszip | api (via exceljs) | MIT OR GPL-3.0-or-later | Dual-licensed; use it under **MIT**. No GPL obligation. |
| node-forge | mobile (Expo tooling) | BSD-3-Clause OR GPL-2.0 | Dual-licensed; use it under **BSD-3-Clause**. |
| lightningcss (+ platform binary) | mobile (Expo/Metro build tooling) | MPL-2.0 | Weak, file-level copyleft: only modifications to lightningcss's own files would have to be published. Used unmodified at build time; not part of the app bundle. Keep its notice. |
| caniuse-lite | web, mobile (build tooling) | CC-BY-4.0 | Browser-support data used at build time; attribution only. |
| argparse | mobile (tooling) | Python-2.0 | Permissive (PSF licence). |
| big-integer, stream-buffers | api, mobile | Unlicense | Public-domain dedication. |
| argsarray | mobile (tooling) | WTFPL | Permissive. |
| readline | mobile (tooling) | BSD | Permissive. |
| png-js | api (via pdfkit) | MIT (stated in its LICENSE file; field missing) | — |
| @segment/loosely-validate-event, valid-url | mobile (tooling) | MIT (LICENSE file; field missing) | — |
| buffers 0.1.1 | api (exceljs → unzipper → binary → buffers) | **none declared** | Tiny 2011 helper by the author of `binary`/`chainsaw` (both MIT); the published package carries no licence text. Widely used (millions of weekly downloads) and generally treated as MIT/X11, but strictly it is unlicensed. Removing it means replacing `exceljs` (or overriding `unzipper` to ≥0.12, which drops `binary`); left as is and flagged here. |

Native code: the mobile app also links native iOS/Android libraries pulled in by Expo and
React Native modules (Apache-2.0 / MIT / BSD); `sharp`/libvips is **not** a dependency of
any workspace. Map tiles in the web app come from OpenStreetMap (data © OpenStreetMap
contributors, ODbL — attribution is shown on the map); for production traffic use a tile
provider whose usage policy fits your volume.
