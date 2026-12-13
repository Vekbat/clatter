# Clatter

Build a catapult, send a steel ball through a tower or set off a line of dominoes. Clatter is a browser physics toy with **20 seconds of rewind**. Catch the moment before impact and try a different throw.

**[Play Clatter](https://clatter-app.vercel.app)** · [Pick a board](#pick-a-board) · [Run locally](#run-locally)

[![Wood, rubber, steel and ice balls falling through Peg rain, with the parts tray on the left and the rewind tape below](docs/screenshots/peg-rain.png)](https://clatter-app.vercel.app)

## Pick a board

Open the board menu and try one of these experiments.

| Board | First move |
| --- | --- |
| **Catapult** | Drop the steel ball on the left end of the lever. Rewind and change the drop height. |
| **Tower & wrecking ball** | Pull the ball up to the left. Release it and see which block gives way first. |
| **Peg rain** | Drop balls made of different materials between the same two pegs. |
| **Cradle** | Release one end ball, then try two together. |
| **Domino line** | Pause and scrub back to the instant the first domino tips. |

For a clean slate, choose **Blank board**. To hear how material and size change the sound, try **Sound check**.

## Build and replay

- **Place a piece.** Choose wood, rubber, steel or ice. Drag a shape from the tray. On a phone, tap the shape and then tap the board. Switch to **Hand** to grab and throw.
- **Join pieces.** Pin a plank to a hole to make a hinge. To add a rope or spring, tap its two endpoints or drag between them.
- **Rewind a throw.** Pull the tape back during play. Releasing it replaces everything after that moment. Pause first to scrub in both directions before you commit.
- **Repeat a setup.** Arrange the pieces while paused, then press **Play** or **Step**. **Reset** returns to that arrangement. **Undo** reverses a build edit.

Clatter saves the board in this browser. To move it to another device, open **Files**, export a `.clatter.json` file and import it there.

## Run locally

With Node.js 24 and npm 11, run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the address Vite prints. To preview the production build, run `npm run build` followed by `npm run preview`. The static files go in `dist/`.

<details>
<summary><strong>Run the physics, browser and touch checks</strong></summary>

```sh
npm run typecheck
npm test
npm run test:stress
npm run build
npx playwright install chromium webkit
npm run test:browser -- --preview
npm run test:files
ENGINE=webkit npm run test:browser -- --preview
ENGINE=webkit npm run test:files
npm run test:phone
ENGINE=chromium npm run test:first
ENGINE=chromium npm run test:sound
```

The [browser checks](.github/workflows/simulation.yml) exercise play and file transfers. The phone tests simulate touch in portrait and landscape. Set `CLATTER_URL` to point the browser tests at a running site.

For local timing measurements with Google Chrome, run `npm run test:time` and `npm run test:performance`. Use `npm run capture` to save screenshots in the ignored `reviews/` directory.

</details>

## Credits and licence

Clatter uses [Rapier](public/Rapier-LICENSE.txt) for physics and [Nunito](public/Nunito-OFL.txt) for type. The browser generates the sounds.

Released under the [MIT licence](LICENSE). Rapier and Nunito retain their own licences.
