<p align="center"><img src="assets/icon.png" width="128" alt="LvlUp logo: a pixel-art hunter portrait"></p>

<h1 align="center">LvlUp</h1>

Your life as a game. Habits are quests, quests pay XP, XP raises your level and rank. Miss a day and you lose a privilege, such as Instagram, until you clear a full day again.

A native iPhone app built with Expo and React Native. Everything stays on the phone: no account, no server, no tracking.

<p>
  <img src="docs/screenshots/lock.jpg" width="200" alt="Lock screen: Instagram is locked and the attempt cost 10 XP">
  <img src="docs/screenshots/today.jpg" width="200" alt="Today: level 18, 11 of 18 quests cleared">
  <img src="docs/screenshots/tasks.jpg" width="200" alt="Ticking tasks pays XP">
  <img src="docs/screenshots/status.jpg" width="200" alt="Status: rank D, level 18, insights">
</p>
<p>
  <img src="docs/screenshots/food.jpg" width="200" alt="Food: calories and protein against daily targets">
  <img src="docs/screenshots/tavern.jpg" width="200" alt="The Tavern: drinks and their calories">
  <img src="docs/screenshots/money.jpg" width="200" alt="Money: safe to spend today">
  <img src="docs/screenshots/system.jpg" width="200" alt="The System: change the rules in plain words">
</p>

Screenshots show demo data in the web preview.

## What it does

| Tab | What you get |
| --- | --- |
| **Today** | The day's quests for meals, water, training, sleep, tasks and money. Each one pays XP. A streak multiplies it. |
| **Food** | Type what you ate, or photograph the plate, and Claude estimates calories and macros. The Tavern does the same for drinks. A meal planner writes a grocery list. |
| **Money** | A monthly budget turned into "safe to spend today". Photograph a bill and Claude reads the total for you to check and log. |
| **Status** | Level, rank (E to S), streaks, milestones, and insights such as your pace and how many days until the next rank. |
| **Quests** | Edit quests, privileges and punishments by hand, or tell the System what you want in plain words and approve its changes. |

### Punishments

- A day is kept when 80% of its required quests are done, so one slip costs nothing. Doing all of them pays a bonus.
- Miss a day and the first privilege on your list is locked for the next day.
- Counted quests such as push-ups grow with you: three hits raise the target a step, two misses in a row lower it.
- **Phone lock**: a Shortcuts automation sends you back to LvlUp when you open a locked app. Each attempt costs 10 XP. Setup steps are inside the app, on the Quests tab under "Lock apps on this phone".

## How it is built

- Expo SDK 58, React Native, TypeScript.
- All game rules live in one pure module, [src/game.ts](src/game.ts), covered by [src/game.test.ts](src/game.test.ts).
- State is saved on the device with AsyncStorage.
- AI features call the Claude API directly from the phone with your own key. WHOOP sleep sync is optional.
- Keys are stored in the iOS Keychain. They are never in this repository.

## Run it

```bash
npm install
npx expo start        # dev server
npm test              # game rules
npx tsc --noEmit      # typecheck
```

## Install on an iPhone without a Mac

1. Push to `main`. The [Build iPhone app](.github/workflows/ios.yml) workflow builds an unsigned `.ipa` on a cloud Mac.
2. Download the `LevelUp-ipa` artifact from the workflow run.
3. Sign and install it with [Sideloadly](https://sideloadly.io) and a free Apple ID. A free signature lasts 7 days, then you install again. Your data stays.
4. Open the app, go to Quests > Connections, and paste your Claude API key.
