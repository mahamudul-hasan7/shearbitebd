import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { uiLabel } from './ui-labels.mjs';

export async function runDonorFirstUseChecks({base,prisma,request,newDonation,fixturePassword}) {
  const out='.local-postgres/donor-first-use';await mkdir(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,channel:process.env.PLAYWRIGHT_CHANNEL || (process.platform==='win32'?'msedge':undefined)});
  const errors=[];
  try {
    const email=`first-donor-${randomUUID()}@example.test`;
    const phone='019'+String(Math.floor(Math.random()*100_000_000)).padStart(8,'0');
    const registered=await request('/api/auth/register',{method:'POST',body:{email,password:fixturePassword,fullName:'New Food Donor',phone,role:'DONOR',termsAccepted:true,details:{address:'Campus gate, Badda, Dhaka',donorType:'individual',coordinates:{latitude:23.7806,longitude:90.4074}}}});
    assert.equal(registered.status,201,await registered.clone().text());
    const cookie=registered.headers.get('set-cookie').split(';')[0];
    const user=await prisma.user.findUniqueOrThrow({where:{email},include:{donorProfile:true}});
    assert.equal(user.donorProfile.verificationStatus,'PENDING');
    const before=await prisma.donation.count({where:{donorProfileId:user.donorProfile.id}});
    for(const [width,height,language] of [[320,568,'bn'],[390,844,'en'],[768,1024,'bn'],[1440,900,'en'],[1920,1080,'bn']]) {
      const context=await browser.newContext({baseURL:base,viewport:{width,height},reducedMotion:'reduce'});
      await context.addInitScript(lang=>localStorage.setItem('sharebite_preferred_lang',lang),language);
      const [name,value]=cookie.split('=');await context.addCookies([{name,value,url:base,httpOnly:true,sameSite:'Lax'}]);
      const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
      const t=source=>uiLabel(source,language);
      await page.goto('/donor/dashboard',{waitUntil:'networkidle'});
      await page.getByTestId('donor-first-use').waitFor();
      assert.equal(await page.getByTestId('donor-setup-contact').getAttribute('data-complete'),'true');
      assert.equal(await page.getByTestId('donor-setup-address').getAttribute('data-complete'),'true');
      assert.equal(await page.getByTestId('donor-setup-verification').getAttribute('data-complete'),'false');
      await page.getByText(t('You can prepare a draft. Publishing requires administrator verification.'),{exact:true}).waitFor();
      assert.equal(await page.getByTestId('donor-contribution').count(),0,'No fabricated impact/zero-counter cards');
      assert.equal(await page.locator('[data-demo="true"]').count(),0,'A regular new donor is not a demo account');
      const primary=page.getByTestId('donor-first-post-action');
      assert.equal(await primary.getAttribute('href'),'/donor/donations/new');
      const box=await primary.boundingBox();
      assert.ok(box.height>=44&&box.y>=0&&box.y+box.height<=height,`Primary action fits ${width}x${height}: ${JSON.stringify(box)}`);
      assert.equal(await primary.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'Primary action is not covered by the mobile navigation or demo controls');
      await page.getByTestId('donor-setup-contact').getByText(t('Contact details'),{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.screenshot({path:`${out}/new-${width}-${language}.png`,fullPage:true});
      for(const [id,href] of [['contact','/donor/profile/edit'],['address','/donor/addresses'],['verification','/donor/profile']]) assert.equal(await page.getByTestId('donor-setup-'+id).getByRole('link').getAttribute('href'),href);
      if(width===390) {
        await primary.click();await page.waitForURL('**/donor/donations/new');await page.locator('input[name="title"]').waitFor();
        const published=await newDonation(cookie);
        assert.equal(published.response.status,403,'Dashboard guidance must not bypass administrator verification');
      }
      await context.close();
    }
    assert.equal(await prisma.donation.count({where:{donorProfileId:user.donorProfile.id}}),before);
    // Missing details point at the next actual setup task, then refresh from saved data.
    await prisma.user.update({where:{id:user.id},data:{phone:null}});
    await prisma.address.deleteMany({where:{ownerId:user.id}});
    const context=await browser.newContext({baseURL:base,viewport:{width:390,height:844},reducedMotion:'reduce'});
    await context.addInitScript(()=>localStorage.setItem('sharebite_preferred_lang','en'));
    const [name,value]=cookie.split('=');await context.addCookies([{name,value,url:base,httpOnly:true,sameSite:'Lax'}]);
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto('/donor/dashboard',{waitUntil:'networkidle'});
    const first=page.getByTestId('donor-first-post-action');await first.waitFor();
    assert.equal(await first.getAttribute('href'),'/donor/profile/edit');
    await prisma.user.update({where:{id:user.id},data:{phone}});
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await first.getAttribute('href'),'/donor/addresses');
    await first.click();await page.waitForURL('**/donor/addresses');
    await prisma.address.create({data:{ownerId:user.id,label:'Saved pickup',addressLine:'Campus gate, Badda',area:'Badda',isPrimary:true}});
    await prisma.donorProfile.update({where:{id:user.donorProfile.id},data:{verificationStatus:'REJECTED'}});
    await page.goto('/donor/dashboard',{waitUntil:'networkidle'});
    await page.getByText('Read the admin feedback and update your document.',{exact:true}).waitFor();
    await prisma.donorProfile.update({where:{id:user.donorProfile.id},data:{verificationStatus:'VERIFIED'}});
    await page.getByTestId('donor-setup-verification').locator('[data-done="true"]').waitFor({timeout:12_000});
    await page.getByText('You are verified. Add food details to begin your first donation.',{exact:true}).waitFor();
    assert.equal(await first.getAttribute('href'),'/donor/donations/new');
    const post=await newDonation(cookie,{title:'Real first donor post'});assert.equal(post.response.status,201);
    await page.reload({waitUntil:'networkidle'});await page.getByTestId('donor-contribution').waitFor();
    assert.equal(await page.getByTestId('donor-first-use').count(),0,'The first post transitions to the existing operational dashboard');
    await page.getByText('Real first donor post',{exact:true}).first().waitFor();
    assert.equal((await prisma.user.findUniqueOrThrow({where:{id:user.id},include:{donorProfile:true}})).donorProfile.verificationStatus,'VERIFIED');
    await context.close();
    assert.deepEqual(errors,[]);
    console.log('First donor dashboard passed: real registration, 5 bilingual viewport cases, actual setup states, verification guard, saved-data refresh and transition after first post.');
  } finally {await browser.close();}
}
