# Rumo

A to-do app with a built-in calendar, for the Mac and the iPhone. Your lists and tasks sync between devices in real time and keep working offline.

- **Lists:** Inbox, Today, Upcoming, Anytime, Someday, Logbook and Trash
- **Areas and projects:** group tasks into projects (with headings) and projects into areas, each with its own colour or emoji
- **Calendar:** month and week views of everything that has a date
- **Tasks:** notes, checklists, deadlines, repeating tasks and natural-language dates ("tomorrow", "next fri")

## Structure

This is an npm workspaces monorepo:

| Path | What it is |
| --- | --- |
| `apps/desktop` | macOS app: Electron + React + Vite |
| `apps/mobile` | iPhone app: Expo / React Native (Expo Router) |
| `packages/core` | Shared logic: data model, dates, lists, repeats and Firestore access |
| `firestore.rules` | Security rules: each user can only read and write their own data |

Data lives in [Firebase](https://firebase.google.com/) (Authentication + Cloud Firestore).

## Getting started

Requirements: Node.js 20+ and npm. For the iPhone app, Xcode or the Expo Go app.

```bash
npm install
```

### Option A: local emulators (no Firebase account needed)

```bash
npm run emulators
```

Then, in another terminal, start the desktop app pointing at the emulators:

```bash
VITE_FIREBASE_EMULATORS=true VITE_FIREBASE_PROJECT_ID=demo-rumo npm run dev
```

### Option B: your own Firebase project

1. Create a Firebase project, enable **Email/Password** sign-in and **Cloud Firestore**, and add a Web app.
2. Copy the env templates and fill in the Web app's config:
   ```bash
   cp apps/desktop/.env.example apps/desktop/.env.local
   cp apps/mobile/.env.example apps/mobile/.env.local
   ```
3. Point the Firebase CLI at your project and deploy the security rules:
   ```bash
   npx firebase use --add
   npm run deploy:rules
   ```

### Running

| Command | What it does |
| --- | --- |
| `npm run dev` | Desktop app in development (Vite + Electron) |
| `npm run mobile` | Expo dev server for the iPhone app |
| `npm run build` | Production build of the desktop app |
| `npm run package` | Packages the desktop app as a `.dmg` / `.zip` in `apps/desktop/release` |

The packaged macOS app is not signed or notarized, so on first launch right-click it and choose **Open**.

## License

[MIT](LICENSE) © 2026 Luís Martins

Rumo's design is inspired by [Things](https://culturedcode.com/things/). Rumo is an independent project, not affiliated with or endorsed by Cultured Code. Things is a trademark of Cultured Code GmbH & Co. KG.
