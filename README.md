# Duel

A browser duel. Make a character, then play pistols, swords, or fists. Best of 3 against the CPU, Player 2 on the same keyboard, or a friend online.

## Play locally

From this folder:

```bash
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`. Do not open `index.html` as a file.

## GitHub Pages

Pages is not enabled. To publish later:

1. Push the branch you want to serve. The site is the repository root (`index.html`).
2. On GitHub, open Settings, then Pages.
3. Set Source to Deploy from a branch.
4. Choose that branch and the folder `/ (root)`.

`.nojekyll` is included so `vendor/` and `fonts/` are served as-is. There is no build step.

## Controls

**Menu**

- Play, Character, Settings.
- Opponent is CPU, Player 2, or Online.
- Online: Create Room, share the room code, or Join Room. The host picks pistols, swords, or fists. Two players. Each person uses the Player 1 keys (Space for pistols; J, K, L, and Space for swords and fists). Menu leaves an online match.
- Esc pauses a local match. M toggles sound.
- Characters are saved in this browser (`localStorage`).

**Pistols**

Wait for Draw. Firing before that loses the round.

- Player 1: Space
- Player 2: Enter

First to 2 rounds. A gap under 0.03s is a tie and the round is played again.

**Swords**

Attacks use stamina. Blocking with no stamina fails. Block just as a hit lands to parry.

- Player 1: J attack, K heavy, L block, Space dodge
- Player 2: F attack, G heavy, H block, R dodge

First to 2 rounds. If time runs out, the higher health wins the round.

**Fists**

Same keys. Blocking fills a guard bar. An empty guard breaks. Dodging has a short window with no hit.

## Character

Body, skin, hair, face, clothes, and hat. Drag to turn. Player 2 can have a separate character. The CPU uses a random character from the same parts.

## Credits

- three.js r170, MIT. See `vendor/three/LICENSE`.
- @supabase/supabase-js 2.119.2, MIT. See `vendor/supabase.LICENSE`. Used for online rooms only. The browser uses the publishable key. Rooms are Supabase Realtime channels named `duel:` plus the room code. No game tables.
- Rowdies by Jaikishan Patel, SIL Open Font License. See `fonts/LICENSE-rowdies.txt`.
- Literata by the Literata Project Authors, SIL Open Font License. See `fonts/LICENSE-literata.txt`.
