import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { uiLabel } from "../tests/ui-labels.mjs";

const base=process.env.BASE_URL || "http://127.0.0.1:3000";
const artifacts=".local-postgres/hero-story";
const slides=JSON.parse(await readFile(new URL("../src/components/home/hero-photos.json",import.meta.url),"utf8"));
assert.equal(slides.length,5);
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,channel:process.env.PLAYWRIGHT_CHANNEL || (process.platform==="win32" ? "msedge" : undefined)});
const results=[];
const waitIndex=(page,selector,index)=>page.waitForFunction(({selector,index})=>document.querySelector(`${selector} [data-testid="hero-story-media"]`)?.dataset.slide===String(index),{selector,index},{timeout:12_000});
const loaded=(page,selector)=>page.waitForFunction(selector=>{const img=document.querySelector(`${selector} img[data-active="true"]`);return img?.complete && img.naturalWidth>0;},selector);
async function makeContext(viewport,language="en",extra={}) {
  const context=await browser.newContext({baseURL:base,viewport,hasTouch:viewport.width<1024,...extra});
  await context.addInitScript(lang=>localStorage.setItem("sharebite_preferred_lang",lang),language);
  return context;
}
try {
  for(const [width,height,language] of [[320,844,"bn"],[390,844,"en"],[768,1024,"bn"],[844,390,"en"],[1024,768,"bn"],[1440,900,"bn"],[1440,900,"en"],[1920,1080,"bn"],[2560,1080,"en"],[2560,1440,"bn"],[3840,2160,"bn"]]) {
    const context=await makeContext({width,height},language);
    const page=await context.newPage();const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto("/",{waitUntil:"networkidle"});
    const selector=width<1024 ? "#mobile-home" : "#hero";
    const hero=page.locator(selector), media=hero.getByTestId("hero-story-media"), slogan=hero.getByTestId("hero-slogan-line"),controls=hero.getByTestId("hero-story-controls");
    const dots=controls.locator('button[aria-busy]');
    const pause=()=>controls.getByRole("button",{name:uiLabel("Pause slideshow",language),exact:true});
    const play=()=>controls.getByRole("button",{name:uiLabel("Play slideshow",language),exact:true});
    await loaded(page,selector);
    assert.equal(await controls.getByRole("button").count(),8,"Five photo dots, previous, next and pause controls");
    assert.equal(await dots.count(),5);
    assert.equal(/[.।]\s*$/.test(await slogan.textContent()),false);
    await page.evaluate(()=>document.fonts.ready);
    await pause().click();
    await dots.nth(0).click();await waitIndex(page,selector,0);
    const headingBox=await hero.locator("h1").boundingBox(),action=hero.locator('a[href]').first(),actionBox=await action.boundingBox(),mediaBox=await media.boundingBox();
    // Every photograph must be selectable, correctly described, and layout-stable.
    for(let index=0;index<slides.length;index++) {
      await dots.nth(index).click();await waitIndex(page,selector,index);await loaded(page,selector);
      assert.equal(await dots.nth(index).getAttribute("aria-pressed"),"true");
      assert.equal(await media.getAttribute("aria-label"),uiLabel(slides[index].alt,language));
      assert.equal(await slogan.getAttribute("data-slide"),String(index));
      const nextHeading=await hero.locator("h1").boundingBox(),nextAction=await action.boundingBox(),nextMedia=await media.boundingBox();
      for(const key of ["x","y","width","height"]) {
        assert.ok(Math.abs(nextHeading[key]-headingBox[key])<=1,`Heading moved at ${width}: ${key}`);
        assert.ok(Math.abs(nextAction[key]-actionBox[key])<=1,`Actions moved at ${width}: ${key}`);
        assert.ok(Math.abs(nextMedia[key]-mediaBox[key])<=1,`Photo background moved at ${width}: ${key}`);
      }
    }
    await controls.getByRole("button",{name:uiLabel("Next photo",language),exact:true}).click();await waitIndex(page,selector,0);
    await controls.getByRole("button",{name:uiLabel("Previous photo",language),exact:true}).click();await waitIndex(page,selector,4);
    if(width===390 || (width===1440 && language==="bn")) {
      await dots.nth(0).click();await waitIndex(page,selector,0);
      await media.scrollIntoViewIfNeeded();
      const before=await page.evaluate(()=>performance.now());
      await play().click();await waitIndex(page,selector,1);
      const elapsed=await page.evaluate(()=>performance.now())-before;
      assert.ok(elapsed>=5500 && elapsed<8000,`Six-second slideshow: ${elapsed} ms`);
      await pause().click();
    }
    await dots.nth(0).click();await waitIndex(page,selector,0);
    await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Horizontal overflow at ${width}`);
    const boxes=await controls.getByRole("button").evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().toJSON()));
    assert.ok(boxes.every(box=>box.x>=0 && box.x+box.width<=width && box.height>=32));
    assert.equal(await hero.locator("figure").count(),0,"Keep the original background layout without a photo card");
    const heroBox=await hero.boundingBox();
    assert.ok(Math.abs(mediaBox.height-heroBox.height)<2,"Photo should fill the original hero background");
    assert.ok(Math.abs(mediaBox.y-heroBox.y)<2,"Background and hero should start together");
    if(width>=1024) {
      const backdrop=await hero.getByTestId("hero-backdrop").boundingBox(),dock=await hero.getByTestId("hero-workflow").boundingBox();
      assert.ok(backdrop.width<=1600,"Cap background width on ultrawide displays");
      assert.ok(Math.abs(backdrop.x-(width-backdrop.width)/2)<2,"Background remains centered");
      assert.ok(actionBox.y+actionBox.height<dock.y,"Workflow remains below the original copy and actions");
      assert.ok(heroBox.height<900,"Hero height must stay bounded on large displays");
      if(width>=1600) assert.ok(heroBox.height<=781,"Large monitors must not stretch the hero to viewport height");
    }
    const creditLink=hero.getByRole("link",{name:uiLabel("Photo credits",language),exact:true});
    assert.equal(await creditLink.isVisible(),true);
    assert.equal(await creditLink.getAttribute("href"),"/images/hero/CREDITS.md");
    assert.equal(await creditLink.getAttribute("target"),"_blank");
    await hero.screenshot({path:`${artifacts}/hero-${width}-${language}.png`});
    await page.clock.install();await page.clock.fastForward(12_100);
    assert.equal(await media.getAttribute("data-slide"),"0","Explicit pause stops the timer");
    await play().click();
    await page.evaluate(()=>scrollTo({top:document.body.scrollHeight,behavior:"instant"}));
    await page.waitForFunction(selector=>document.querySelector(`${selector} [data-testid="hero-slogan-line"]`)?.dataset.running==="false",selector);
    const hiddenIndex=await media.getAttribute("data-slide");
    await page.clock.fastForward(12_100);assert.equal(await media.getAttribute("data-slide"),hiddenIndex,"Offscreen hero stops the timer");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
    await dots.nth(0).click();await waitIndex(page,selector,0);await page.clock.fastForward(12_100);
    assert.equal(await media.getAttribute("data-slide"),"0");
    assert.equal(await slogan.evaluate(el=>el.getAnimations({subtree:true}).length),0);
    assert.equal(await media.locator('img[data-active="true"]').evaluate(el=>getComputedStyle(el).transitionDuration),"0s");
    assert.ok(await media.locator('img[data-active="false"]').evaluateAll(images=>images.every(img=>getComputedStyle(img).opacity==="0")),"Inactive backgrounds must stay hidden");
    assert.deepEqual(errors,[]);
    results.push({width,height,language,passed:true});await context.close();
    console.log(`Passed ${width} × ${height} ${language}`);
  }
  // Three consecutive failed images must be skipped, including automatic advancement.
  for(const failedIndexes of [[1,2,3],[0]]) {
    const context=await makeContext({width:390,height:844},"en");
    await context.route(url=>url.pathname==="/_next/image" && failedIndexes.some(index=>url.searchParams.get("url")===slides[index].src),route=>route.abort());
    const page=await context.newPage();await page.goto("/",{waitUntil:"networkidle"});
    const hero=page.locator("#mobile-home"),media=hero.getByTestId("hero-story-media"),dots=hero.locator('button[aria-busy]');
    await media.scrollIntoViewIfNeeded();await loaded(page,"#mobile-home");
    await page.waitForFunction(({indices})=>indices.every(index=>document.querySelectorAll('#mobile-home button[aria-busy]')[index]?.disabled),{indices:failedIndexes});
    if(failedIndexes.length===3) {
      await page.clock.install();await page.clock.fastForward(6100);await waitIndex(page,"#mobile-home",4);
      await hero.getByRole("button",{name:"Previous photo",exact:true}).click();await waitIndex(page,"#mobile-home",0);
    } else assert.notEqual(await media.getAttribute("data-slide"),"0","An initial failed photo must recover");
    assert.equal(await media.locator('img[data-active="true"]').evaluate(img=>img.complete&&img.naturalWidth>0),true);
    assert.equal(await dots.count(),5);await context.close();
  }
  const creditsResponse=await (await browser.newContext({baseURL:base})).request.get("/images/hero/CREDITS.md");
  assert.equal(creditsResponse.status(),200);
  const credits=await creditsResponse.text();
  for(const slide of slides) {
    assert.ok(credits.includes(slide.source) && credits.includes(slide.author) && credits.includes(slide.licenseUrl),`Missing attribution for ${slide.src}`);
  }
  const assetSizes=await Promise.all(slides.map(async slide=>({name:slide.src,bytes:(await stat(`public${slide.src}`)).size})));
  assert.ok(assetSizes.reduce((total,asset)=>total+asset.bytes,0)<1_500_000,"Five locally hosted photographs should stay below 1.5 MB combined");
  await writeFile(`${artifacts}/checks.json`,JSON.stringify({results,assetSizes},null,2));
  console.log(`Hero slideshow: ${results.length} responsive/language cases, five photos, wraparound, timing, layout, pause, reduced motion, attribution and image failures passed`);
} finally {await browser.close();}
