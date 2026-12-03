# Landing images

The landing page opens with a static AI illustration of volunteers handing over packed meals. Four companion illustrations in the rescue process section show prepared food, handover, bicycle transport and community distribution.

All five images are local WebP files. The hero preloads the lead image, and the four process photos load as the visitor scrolls. The desktop backdrop stays aligned to the same 1600px maximum width as the header, sections and footer. Mobile uses the same lead image with its own crop.

Runtime metadata lives in `src/components/home/hero-photos.json`. Both footers link to the [AI image credits](../public/images/hero/CREDITS.md), which identifies the generated scenes.

Against a running production server, run `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium node scripts/test-hero-browser.mjs` to verify the static hero, four process photographs and footer credits. Use `scripts/test-home-width-browser.mjs` for the full layout and resize checks.
