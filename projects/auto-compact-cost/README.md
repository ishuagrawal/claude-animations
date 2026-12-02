![The Sweet Spot: where to compact, by kind of request](preview.png)

# The Sweet Spot

One graph, ridden by Clawd: why every request costs more as the context grows, what each auto-compact costs, why total cost
forms a U across compaction settings, and how the bottom of that U moves with the kinds of requests you make.

## Model

- **Model:** Claude Opus 5.5 (`claude-opus-5-5`) in Claude Code. The cost model in `src/model.js` uses Opus 5.5 cache pricing
  and request sizes, compaction sizes and request types measured from the author's own Claude Code session history.
- **Equivalent API cost:** about $31 (session token usage × Opus 5.5 API pricing).

## Generate the video

Prerequisites: Node ≥ 22, `ffmpeg`, Playwright's `chrome-headless-shell` (or Google Chrome). Text uses the system UI font
(SF Pro) and SF Mono.

```bash
cd projects/auto-compact-cost
node render/render.mjs
```

This writes `out/auto-compact-cost.mp4` (1920×1080, 60 fps, with sound synthesized in the page). Other commands:
`node render/render.mjs --stills 12,40,70 --sheet check` makes a contact sheet; `node render/render.mjs --from 20 --to 30`
renders part of the film to `out/preview.mp4`. Preview with a player: `npx serve -l 4111 ../..` and open
http://localhost:4111/projects/auto-compact-cost/.
