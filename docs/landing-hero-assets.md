# Landing photographs

The landing page opens with a static photograph of meals laid out for a community iftar in Sylhet. Four photographs in the rescue process section illustrate food that can be shared, a handover, bicycle transport and community distribution.

All five photographs are local WebP files. The hero preloads the lead image, and the four process photos load as the visitor scrolls. The desktop backdrop stays aligned to the same 1600px maximum width as the header, sections and footer. Mobile uses the same lead image with its own crop.

Runtime metadata lives in `src/components/home/hero-photos.json`. The **Photo credits** link in both footers opens [the attribution document](../public/images/hero/CREDITS.md), which lists original sources, authors, licenses and modifications.

Against a running production server, run `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium node scripts/test-hero-browser.mjs` to verify the static hero, four process photographs and footer credits. Use `scripts/test-home-width-browser.mjs` for the full layout and resize checks.
