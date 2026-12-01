import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { uiLabel } from './ui-labels.mjs';

export async function runHandoverQrBrowserChecks(h) {
  const { base, prisma, request, assignedRescue }=h;
  const out='.local-postgres/qr-browser'; await mkdir(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || (process.platform==='linux'?'/usr/bin/chromium':undefined),channel:process.env.PLAYWRIGHT_CHANNEL || (process.platform==='win32'?'msedge':undefined),args:process.env.RUN_LAN_BROWSER==='1'?['--proxy-server=direct://','--proxy-bypass-list=*']:[]});
  const errors=[];
  async function decode(bytes) {
    const {data,info}=await sharp(bytes).resize(900,900,{fit:'contain',background:'#fff'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const found=jsQR(new Uint8ClampedArray(data),info.width,info.height);
    if(!found) await writeFile(out+'/decode-failure.png',bytes);
    assert.ok(found,'The displayed/saved QR must be independently decodable'); return found.data;
  }
  async function shownQr(locator) {
    await locator.waitFor();
    await locator.evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}));
    return decode(await locator.screenshot());
  }
  async function contextFor(cookie,width,language) {
    const context=await browser.newContext({baseURL:base,viewport:{width,height:width===320?568:900},reducedMotion:'reduce'});
    await context.addInitScript(lang=>localStorage.setItem('sharebite_preferred_lang',lang),language);
    const [name,value]=cookie.split('=');await context.addCookies([{name,value,url:base,httpOnly:true,sameSite:'Lax'}]);
    return context;
  }
  try {
    for(const [width,language] of [[320,'bn'],[390,'en'],[1440,'en']]) {
      const t=source=>uiLabel(source,language), r=await assignedRescue();
      const ownerContext=await contextFor(r.donor,width,language), donor=await ownerContext.newPage();
      donor.on('pageerror',e=>errors.push(e.message));
      await donor.goto(`/donor/donations/${r.donation.id}/tracking`,{waitUntil:'networkidle'});
      const owner=donor.getByTestId('handover-owner');
      await owner.getByRole('button',{name:t('Generate six-digit code'),exact:true}).click();
      const matrix=owner.getByRole('img',{name:t('Handover QR code'),exact:true});await matrix.waitFor();
      const displayedPayload=await shownQr(matrix);
      const pickupCode=await owner.getByLabel(t('Six digit handover code'),{exact:true}).textContent();
      const download=donor.waitForEvent('download');
      await owner.getByRole('button',{name:t('Save QR image'),exact:true}).click();
      const file=`${out}/pickup-${width}.png`;await (await download).saveAs(file);
      const pickupPng=await readFile(file);assert.equal(await decode(pickupPng),displayedPayload);
      assert.equal(await donor.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      const riderContext=await contextFor(r.volunteer,width,language);
      await riderContext.addInitScript(()=>{
        window.__qrFrame='';window.__qrStopped=0;
        if(!window.isSecureContext || !navigator.mediaDevices) return;
        Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
          const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;
          const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,640,640);
          if(window.__qrFrame) {const image=new Image();image.src=window.__qrFrame;await image.decode();ctx.drawImage(image,0,0,640,640);}
          const stream=canvas.captureStream(10);for(const track of stream.getTracks()){const stop=track.stop.bind(track);track.stop=()=>{window.__qrStopped++;stop();};}return stream;
        }});
      });
      for(const stage of ['en_route_pickup','at_pickup']) assert.equal((await request('/api/missions',{cookie:r.volunteer,method:'PATCH',body:{claimId:r.claim.id,stage}})).status,200);
      const rider=await riderContext.newPage();rider.on('pageerror',e=>errors.push(e.message));
      await rider.goto(`/volunteer/missions/mission-${r.claim.id}`,{waitUntil:'networkidle'});
      const scan=()=>rider.getByRole('button',{name:t('Scan handover QR'),exact:true});
      const dialog=()=>rider.getByRole('dialog',{name:t('Scan handover QR code'),exact:true});
      await scan().click();await dialog().waitFor();
      const secure=await rider.evaluate(()=>window.isSecureContext);
      if(secure) await dialog().getByText(t('Point the camera at the donor or NGO handover QR.'),{exact:true}).waitFor();
      else await dialog().getByText(t('Camera needs HTTPS or localhost. Upload a QR image or use the six-digit code.'),{exact:true}).waitFor();
      await rider.keyboard.press('Escape');await dialog().waitFor({state:'hidden'});
      if(secure) assert.ok(await rider.evaluate(()=>window.__qrStopped>0),'Closing scanner stops camera tracks');
      assert.notEqual(await rider.evaluate(()=>document.body.style.overflow),'hidden');
      await scan().click();
      const imageInput=dialog().getByLabel(t('Choose QR image'),{exact:true});
      const foreign=displayedPayload.replace(`/v1/${r.claim.id}/`,'/v1/foreign-mission/');
      await imageInput.setInputFiles({name:'other-qr.png',mimeType:'image/png',buffer:await QRCode.toBuffer(foreign)});
      await dialog().getByRole('alert').filter({hasText:t('This QR belongs to another mission or handover stage.')}).waitFor();
      await imageInput.setInputFiles({name:'text-qr.png',mimeType:'image/png',buffer:await QRCode.toBuffer('order 123456')});
      await dialog().getByRole('alert').filter({hasText:t('Use a valid ShareBite handover QR.')}).waitFor();
      await imageInput.setInputFiles({name:'pickup.png',mimeType:'image/png',buffer:pickupPng});
      await rider.getByTestId('scanned-handover-qr').waitFor();
      assert.equal((await prisma.claim.findUniqueOrThrow({where:{id:r.claim.id}})).status,'ASSIGNED','Scan must never auto-confirm');
      const confirmBox=await rider.getByRole('button',{name:t('Confirm pickup'),exact:true}).boundingBox();
      assert.ok(confirmBox.y>=0 && confirmBox.y+confirmBox.height<=rider.viewportSize().height,'QR confirmation stays in the phone viewport');
      if(width===320) {
        await rider.getByRole('button',{name:t('Use six-digit code instead'),exact:true}).click();
        await rider.getByLabel(t('Six-digit handover code'),{exact:true}).fill(pickupCode.trim());
      }
      await rider.getByRole('button',{name:t('Confirm pickup'),exact:true}).click();
      await rider.getByRole('button',{name:t('Start delivery trip'),exact:true}).waitFor();
      const pickup=await prisma.handoverChallenge.findUniqueOrThrow({where:{claimId_kind:{claimId:r.claim.id,kind:'PICKUP'}}});
      assert.equal(pickup.verifiedVia,width===320?'OTP':'QR');
      await rider.getByRole('button',{name:t('Start delivery trip'),exact:true}).click();
      const ngoContext=await contextFor(r.ngo,width,language), ngo=await ngoContext.newPage();ngo.on('pageerror',e=>errors.push(e.message));
      await ngo.goto(`/ngo/claims/${r.claim.id}`,{waitUntil:'networkidle'});
      const receiver=ngo.getByTestId('handover-owner');
      await receiver.getByRole('button',{name:t('Generate six-digit code'),exact:true}).click();
      const deliveryPayload=await shownQr(receiver.getByRole('img',{name:t('Handover QR code'),exact:true}));
      const deliveryPng=await QRCode.toBuffer(deliveryPayload,{width:480,margin:4});
      await rider.evaluate(image=>{window.__qrFrame=image;},'data:image/png;base64,'+deliveryPng.toString('base64'));
      await rider.bringToFront();await scan().click();
      if(secure) await rider.getByTestId('scanned-handover-qr').waitFor({timeout:15_000});
      else await dialog().getByLabel(t('Choose QR image'),{exact:true}).setInputFiles({name:'delivery.png',mimeType:'image/png',buffer:deliveryPng});
      await rider.getByTestId('scanned-handover-qr').waitFor();
      assert.equal((await prisma.claim.findUniqueOrThrow({where:{id:r.claim.id}})).status,'PICKED_UP');
      await rider.getByRole('button',{name:t('Confirm delivery'),exact:true}).click();
      await rider.locator('[data-testid="rescue-progress"][data-phase="completed"]').waitFor();
      assert.equal((await prisma.handoverChallenge.findUniqueOrThrow({where:{claimId_kind:{claimId:r.claim.id,kind:'DELIVERY'}}})).verifiedVia,'QR');
      assert.equal(await rider.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await rider.screenshot({path:`${out}/completed-${width}-${language}.png`});
      await ownerContext.close();await ngoContext.close();await riderContext.close();
      console.log(`QR handover passed: ${width}px ${language}; SVG/PNG decoding, wrong-QR rejection, explicit confirmation, ${secure?'camera frames':'LAN image fallback'}, OTP fallback and camera cleanup.`);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
