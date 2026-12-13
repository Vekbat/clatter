# Clatter

A pegboard physics toy for the browser. Build a catapult, swing a wrecking ball through a tower, then pull back the tape and try a different throw.

**[Play Clatter at clatter-app.vercel.app](https://clatter-app.vercel.app)**

![Wood, rubber, steel and ice balls bouncing through the Peg rain board, with the parts tray on the left and rewind tape below](docs/screenshots/peg-rain.png)

## How to play

- On **Catapult**, drop the steel ball onto the left end of the lever. Open the board menu to try **Peg rain**, **Tower & wrecking ball** or a blank board.
- Choose a material and drag a piece from the tray. On a phone, tap a shape, then tap the board to place it. Switch to **Hand** to grab and throw.
- Pin a plank to a hole to make a hinge. For a rope or spring, tap each end or drag between them.
- Pull the tape back up to 20 seconds. Release during play to continue from that moment, or pause to scrub both ways. **Undo** reverses a build edit.
- Pause to arrange pieces, then press **Play** or **Step** to set the point **Reset** returns to.

Clatter saves the board in your browser. Use **Files** to export a `.clatter.json` file and import it on another device.

## Run locally

Use Node.js 24 and npm 11.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. For a static build, run `npm run build` and `npm run preview`. Vercel builds `dist/` on every push to `main`.

## Tests

```sh
npm run typecheck
npm test
npm run test:stress
npm run build
npx playwright install chromium webkit
npm run test:browser -- --preview
npm run test:files
npm run test:phone
ENGINE=chromium npm run test:first
ENGINE=chromium npm run test:sound
```

Use `ENGINE=webkit` for WebKit or `CLATTER_URL` to test a running site. The phone checks simulate touch in portrait and landscape. Run `npm run test:time` and `npm run test:performance` locally with Google Chrome for scrub latency and frame rate. `npm run capture` writes screenshots to the ignored `reviews/` folder.

Clatter uses [Rapier](public/Rapier-LICENSE.txt) for physics and [Nunito](public/Nunito-OFL.txt) for type. Sounds are generated in the browser.

## Licence

MIT. See [`LICENSE`](LICENSE). Rapier and Nunito keep their own licences, linked above.
