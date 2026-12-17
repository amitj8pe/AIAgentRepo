# ARENA — 1v1 FPS

Browser-based 3D first-person shooter. Fight one computer opponent in a closed arena. First to three kills wins.

## Play

Serve the folder over HTTP (ES modules need a local server):

```bash
npx --yes serve .
```

Then open the URL shown (usually `http://localhost:3000`).

## Controls

| Input | Action |
|-------|--------|
| W A S D | Move |
| Mouse | Look |
| Left click | Fire |
| R | Reload |
| Space | Jump |
| Shift | Sprint |
| Esc | Release mouse |

## Stack

- Three.js (WebGL)
- Vanilla HTML / CSS / JS (no build step)
