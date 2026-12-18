---
title: Saving and loading
topic: time
order: 4
keywords: save, saving, load, loading, quick save, autosave, continue, delete, version, build, file, folder
---

A save holds the whole game as it stands, so a long campaign can stop and carry on another day. Loading it
plays on exactly as if it had never stopped, even an event still waiting for your answer.

## Three kinds of save

- **Named saves:** open the game menu with {key:menu.escape} and pick **Save**. The name box starts with your
  country and the date; change it as you like (up to 60 characters). Saving under a name you have used
  before asks first, then saves over it. Names that differ only in capitals are different saves.
- **The quick save:** {key:game.quickSave} saves at once into one slot, with no questions, and says "Game
  saved". The next quick save replaces it.
- **Autosaves:** on 1 January of each year the game saves by itself, though not on the day a game started or
  was loaded. It keeps the last three, saving over the oldest. [Settings](wiki:settings) can turn it off.

## Load and Continue

**Load** is on the title screen and in the game menu. It lists every save, newest first, with its name, its
country, its in-game date and when it was saved; the quick save and autosaves are marked as such. Loading
from the game menu asks first, since anything since your last save is lost, as **Exit to title** does. Any
save can be deleted from the list, after a question.

**Continue** on the title screen loads the newest save, whatever its kind.

## Saves that can't load

A save remembers the version of the game, the version of the base pack and the build that made it. A save from
another version or another build is shown greyed with the reason, such as "Made with version 0.1.0; this is
0.2.0" or "Made with another build of the game", and can't be loaded: the game is still changing too fast
for an old save to play on safely. A file that can't be read says "This file is damaged". Either kind can
still be deleted.

## Where the files are

Saves are files in the **saves** folder of the game's own data folder: on Linux,
**~/.config/Crowns and Oaths/saves**, and on Windows, **%APPDATA%\Crowns and Oaths\saves**.

See also [The end of a campaign](wiki:end-of-campaign) and [Panels and the game menu](wiki:panels-and-menu).
