[![make.fun](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261202-0800.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800) [![rank](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261202-0800/Urdemonlord/postx-game-2dec/rank.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800) [![reward](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261202-0800/Urdemonlord/postx-game-2dec/reward.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800)

# STACK! — a tower-stacking game built from one prompt

A tiny browser game and the video for the make.fun bounty [The agent builds a game from one prompt](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261202-0800).

The prompt: "make me a tiny game: stack the tower, drop the blocks"

The game is STACK! Open `game/index.html` in a browser to play it: tap, click, Space or ArrowDown drops the sliding block onto the tower. The overhang is cut off and tumbles away. A near-perfect drop snaps into place, grows the combo, and flashes PERFECT! Miss the tower and the run ends.

The video (`postx-game-2dec-final.mp4`, 1080x1920, 13.8 s) shows the prompt being typed, the agent building the game, then the finished game running with an autoplay bot, and ends with make.fun's referral end card carrying referral code `xq7dtvgn`.

`main.ts` copies `POST.json` from this repository to `/output/POST.json`, which is all the program has to do. The entry is the video itself.

## Run it locally

    mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
