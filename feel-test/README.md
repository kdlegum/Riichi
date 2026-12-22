# Feel test (step 5)

A throwaway table to answer one question: does PixiJS feel smooth enough on a
phone, or should we switch to Godot? The whole folder gets deleted once we know.

```sh
cd feel-test
npm install
npm run dev      # play on this computer
npm run phone    # also reachable from a phone on the same Wi-Fi (open the "Network" address)
```

| File | What it's for |
| --- | --- |
| `src/animations.ts` | How tiles move. **This is the one to write.** |
| `src/main.ts` | Sets up Pixi, runs the round with the engine from step 4, listens for touches. |
| `src/tile-view.ts` | Draws the tiles. |
| `src/layout.ts` | Where each tile goes. |
