# Landing page photographs and layout

The landing hero uses five real documentary photographs of Bangladesh, replacing the generated images. The sequence covers home cooking, a familiar meal, a Dhaka restaurant, Mejban cooking in Chattogram, and community food distribution. These are illustrative scenes, not records of ShareBite BD activity.

- Runtime image metadata: `src/components/home/hero-photos.json`.
- Originals, photographers, licenses and modification notes: [`public/images/hero/CREDITS.md`](../public/images/hero/CREDITS.md). Each photograph retains its own Creative Commons license, including ShareAlike where applicable.
- On-page attribution: the small **Photo credits** link beside the slideshow controls opens the complete attribution document, including all original file pages, photographers and licenses.
- All five optimized WebP files are served locally; there is no third-party image request at runtime. The first image has priority; remaining photographs are requested after it loads.
- Both responsive views retain the original background photograph layout and use one shared slideshow state. Cycling runs every six seconds while visible, supports manual navigation and pause, respects reduced motion, and skips failed images.
- Desktop: the original blended background, typography, actions, highlights and workflow dock are restored. Header, hero, content sections and footer share a responsive 1600px outer container with the same 24–48px side gutters, keeping their edges aligned on wide displays. The background uses that same width cap; the minimum hero height stays capped at 780px. FAQ and closing copy retain their centred reading width inside the shared grid. An edge blend above 1600px keeps the background continuous. Headlines may wrap instead of overflowing at narrower desktop widths.
- Mobile: the original full background, bottom gradient, copy placement and top-right slideshow controls are restored. There is no separate photo card. Individual photograph opacity remains controlled by slideshow state.

Validate with `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium node scripts/test-hero-browser.mjs` against a running production server. The script covers 320px through 3840px, Bangla/English, all five selections, next/previous wraparound, stable layout, timing, reduced motion, offscreen pause and multiple failed images.

Full-page width checks: run `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium node scripts/test-home-width-browser.mjs`. These cover 320px–3840px, both desktop languages, matching section/header/workflow edges, readable text blocks, FAQ expansion and live window resizing.
