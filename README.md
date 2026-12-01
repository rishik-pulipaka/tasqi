# Tasqi

A gamified to-do app. You create tasks, and finishing them keeps your digital pet healthy and earns you points. Miss tasks, and your pet loses health. Tasqi adds accounts, friends, and a leaderboard so staying productive is a little competitive.

Built with Expo (React Native) and Supabase. Runs in Expo Go, no dev build needed.

## Features

- Tasks with dates, times, types, and optional locations
- A pet whose health drops when tasks are missed (-15 per missed task) and a daily streak system
- Points: 10 per finished task, 5 per streak day
- Real user accounts (sign up / sign in) powered by Supabase Auth
- Per-account data: your tasks, pet, and stats are yours, stored locally on the device and synced to Supabase
- Friends: add people with a personal friend code, send and accept requests
- Leaderboard ranking you and your friends by points
- Joint tasks: a shared task two friends each mark done, with a bonus when both finish
- Calendar: add a task to Google Calendar (pre-filled event link) or to the device calendar
- Shop: buy accessories for your pet with coins and equip them (in progress)
- Location-based tasks and check-ins (planned, currently a stub)

## Tech stack

- Expo SDK 58, React Native, TypeScript
- Expo Router for navigation
- Supabase (Postgres + Auth) with row level security on every table
- AsyncStorage for on-device persistence
- Jest for unit tests

## Run it

You need Node.js and the Expo Go app on your phone.

```bash
git clone https://github.com/rishik-pulipaka/tasqi.git
cd tasqi
npm install
npx expo start
```

Scan the QR code with Expo Go. Create an account on the sign-up screen and you are in.

## Run the tests

```bash
npx jest
npx tsc --noEmit
```

The model layer (tasks, pet, social, shop logic) is unit tested with Jest. The backend security rules were verified against the live database with two real accounts.

## Project layout

- `src/app/` — screens (Expo Router). Tabs: Home, Tasks, Shop, Social, Settings
- `src/models/` — the pure domain logic: Task, User, Pet, Social, Shop, and the bridges to the UI
- `src/services/` — outside-world code: the Supabase client, the backend API, Google Calendar
- `src/context/` — AppContext, the app-wide state: accounts, tasks, pet, social, sync
- `src/components/` — shared UI pieces, including the pet and its accessories
- `__tests__/` — Jest tests for the models and services

## Team

Team T.D.G, CS 180, UC Riverside.

- Rishik Pulipaka: accounts and backend (Supabase), social system, persistence, calendar integration
- Asir Mazhar: frontend, notifications, shop
- Vinay Sriramineni: location features
- Christian Luna Saucedo: task logic, pet animations and accessories

## Known limitations

- Google Calendar uses a pre-filled event link (tap save once). Full automatic sync needs OAuth and a custom dev build, which Expo Go cannot run
- Social updates appear when the Social tab is opened (no realtime push yet)
- Location search is a placeholder while the location feature is being built
