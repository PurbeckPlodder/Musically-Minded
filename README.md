# Chart Rewind

A Next.js quiz using every unique song that reached the UK Official Singles Chart weekly Top 10 in each year from 1980 to 2026. Pick a year or decade to get 20 questions drawn at random without repeats. Each round plays an Apple Music/iTunes preview; choose a 5–30 second round length, use song-title suggestions while guessing, or skip to reveal the answer and its best Top 10 position immediately.

## Run locally

1. Install Node.js 22 or later and restart the terminal so `node` and `npm` are available on `PATH`.
2. From this folder, run `npm install`.
3. Run `npm run dev`, then open `http://localhost:3000`.

For production, run `npm run build`. The static site is written to `out/`. Pushes to `main` are deployed to GitHub Pages by [the Pages workflow](./.github/workflows/deploy.yml). In repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## Data and rights

- [data/charts.json](./data/charts.json) contains one pool per year. Each song appears once per year, with its best weekly chart position and a chart-week date linking to the [Official Charts Company UK Singles Chart](https://www.officialcharts.com/charts/singles-chart/). The 2026 pool is current through the chart week dated 27 November 2026.
- Weekly positions 2–10 from 1980–2023 are aggregated from the [UkTop100Scrape weekly workbook](https://github.com/JackDanHollister/UkTop100Scrape), licensed under Apache-2.0. Its weekly No. 1 rows are supplemented through 2023 using the Wikipedia-derived [UK Singles Chart Number 1s dataset](https://github.com/Robson/UK-Singles-Chart-Number-1s), licensed under GPL-3.0. All Top 10 positions from 2024 onward were read from the Official Charts Company weekly charts. The source's “New” movement marker is removed from song titles, and incomplete artist metadata is checked against Official Charts entries.
- The aggregated chart data was modified on 2 December 2026 and is provided under GPL-3.0; see [data/LICENSE-GPL-3.0.txt](./data/LICENSE-GPL-3.0.txt). This data notice does not change the licensing of the application code.
- Preview URLs are looked up in the browser through Apple's public [iTunes Search API](https://performance-partners.apple.com/search-api). This works with static hosting and requires no API key. Preview availability varies by track and region.
- The quiz does not fetch or reproduce lyrics. Lyrics are copyrighted; a future lyric-based version needs permission or a suitable licence from rights holders and its data provider.
- No API keys are required for the current experience.

