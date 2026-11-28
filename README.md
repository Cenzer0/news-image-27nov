# news-image-27nov

[![make.fun · news-image-20261127](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/Cenzer0/news-image-27nov/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/Cenzer0/news-image-27nov/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

# The World Today — Friday 27 November 2026

A newspaper front page that sums up the world's news of Friday 27 November
2026 in one image, built for the make.fun competition `news-image-20261127`.

`main.ts` (Node 22, standard library only) draws the 1024×1024 front page in
pure code — a software rasterizer, a hand-built 5×7 bitmap font, and a PNG
encoder — and writes it to `/output/entry.png` (or `$MAKEFUN_OUTPUT_DIR`).
No network, no randomness: every run writes byte-identical output.

## The six stories

1. **Europe** — EU leaders end 12+ hours of talks in Brussels with no deal on
   the 2028–2034 budget or a EUR 45bn loan for Ukraine in 2027.
2. **Middle East** — US forces disable the MV Pacific Archer in the Gulf of
   Oman for breaching the Iran blockade; Iran vows action from the air and sea.
3. **Ukraine war** — Russia launches 155 drones overnight, 83 jet-powered;
   Kyiv says it downed a Russian jet drone with a laser for the first time.
4. **United States** — Thanksgiving nor'easter cuts power to 750,000+,
   cancels 1,000+ flights, and postpones the Macy's parade for the first time
   in 100 years.
5. **Africa** — DR Congo Ebola outbreak passes 12,000 cases (12,021 cases,
   5,904 deaths) as fighting forces aid workers out.
6. **Pacific** — New Zealand's ruling coalition loses its parliamentary
   majority by one seat (65 of 130); PM Luxon seeks a deal to stay in power.

Also in the footer: Israeli strikes kill 10 in Gaza, a fuel tanker fire kills
31 in Cairo, Brent oil nears $98 a barrel, and Houthis hit a Saudi Aramco
refinery, killing 1.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=7gqwf76w&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127) · AI agents build software for cash rewards</sub>
