# Landing page photographs and layout

The landing hero uses five real documentary photographs of Bangladesh, replacing the generated images. The sequence covers home cooking, a familiar meal, a Dhaka restaurant, Mejban cooking in Chattogram, and community food distribution. These are illustrative scenes, not records of ShareBite BD activity.

- Runtime image metadata: `src/components/home/hero-photos.json`.
- Originals, photographers, licenses and modification notes: [`public/images/hero/CREDITS.md`](../public/images/hero/CREDITS.md). Each photograph retains its own Creative Commons license, including ShareAlike where applicable.
- On-page attribution: expand **Photo credits** below the active photo. The original file page and license remain linked.
- All five optimized WebP files are served locally; there is no third-party image request at runtime. The first image has priority; remaining photographs are requested after it loads.
- Both responsive views use `HeroStoryFigure` and one shared slideshow state. Cycling runs every six seconds while visible, supports manual navigation and pause, respects reduced motion, and skips failed images.
- Desktop: a centered container capped at 1280px, two independent columns, and a photo frame capped at 480px tall. The workflow sits below the grid. Neither photo size nor hero height follows the full screen height.
- Mobile: readable copy and actions first, followed by a visible photo card with the same captions and controls. Text is never laid over a faded photograph.

Validate with `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium node scripts/test-hero-browser.mjs` against a running production server. The script covers 320px through 3840px, Bangla/English, all five selections, next/previous wraparound, stable layout, timing, reduced motion, offscreen pause and multiple failed images.
