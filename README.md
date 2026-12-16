# Duel

A one-yard duel in the browser. You build a figure, then settle it in pistols, swords, or fists. Best of three, against a stranger or a second pair of hands on the same keyboard.

The look is cel-shaded: flat color in two or three bands, and a dark outline on every form. Figures are built from modular parts (head, hair, clothes, hat) in one fixed palette. Nothing here is a copied character.

## Play it locally

The site is static. From this folder:

```bash
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`. Modules will not load from a `file://` URL.

## GitHub Pages

Pages is not turned on. To publish this repo:

1. Push the branch you want to serve (the site lives at the repository root, including `index.html`).
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose that branch and the folder **`/ (root)`**. Save.

A `.nojekyll` file is included so Pages serves the `vendor/` and `fonts/` paths as they are. No build step is required.

## Controls

**The board**

- Call the yard, then pick The Mark, The Edge, or The Pit.
- A stranger is the yard's own AI. Second chair is local hotseat.
- Esc pauses a match. M toggles sound.
- Figures are saved in this browser only (`localStorage`).

**The Mark (pistols)**

Wait for the word **Draw**. Fire before it and you foul the round.

| | Draw |
| --- | --- |
| First chair | Space |
| Second chair | Enter |

The quicker clean shot takes the round. A gap under 0.03s is a split and the mark is run again. First to two.

**The Edge (swords)**

Cuts spend wind. With no wind the swing does not leave your hand, and a parry held until the wind is gone will break. Tap parry as the blade arrives to turn it aside. A held parry only shortens the cut.

| | Cut | Hew | Parry (hold) | Slip |
| --- | --- | --- | --- | --- |
| First chair | J | K | L | Space |
| Second chair | F | G | H | R |

First to two rounds. A round also ends when the clock runs out, and whoever has more left takes it.

**The Pit (fists)**

Same keys. Jabs are quick, kicks are heavier, and a held guard soaks jabs but suffers kicks. Empty the guard and the next clean hit breaks it. A weave has a short beat where you cannot be touched.

| | Jab | Kick | Guard (hold) | Weave |
| --- | --- | --- | --- | --- |
| First chair | J | K | L | Space |
| Second chair | F | G | H | R |

## The figure

Shape your figure before the first duel: build, skin, hair, face, clothes, hat, and one extra. Drag the portrait to turn it. The second chair can keep a figure of their own. A stranger is rolled from the same parts, in sets that belong together (a wide hat with a coat, wraps with a sash, and so on).

## Credits

- [three.js](https://github.com/mrdoob/three.js) r170, MIT. See `vendor/three/LICENSE`.
- [Rowdies](https://fonts.google.com/specimen/Rowdies) by Jaikishan Patel, SIL Open Font License. See `fonts/LICENSE-rowdies.txt`.
- [Literata](https://fonts.google.com/specimen/Literata) by the Literata Project Authors, SIL Open Font License. See `fonts/LICENSE-literata.txt`.

Both fonts are bundled as woff2. The palette, names, and yard are original to this game.
