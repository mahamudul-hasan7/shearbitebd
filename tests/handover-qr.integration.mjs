import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

function helpers(h) {
  const verify = (r, kind, qrPayload, cookie = r.volunteer, extra = {}) => h.request('/api/handovers', { cookie, method: 'POST', body: { action: 'verify', claimId: r.claim.id, kind, qrPayload, ...extra } });
  const issue = async (r, kind = 'PICKUP') => {
    const response = await h.request('/api/handovers', { cookie: kind === 'PICKUP' ? r.donor : r.ngo, method: 'POST', body: { action: 'issue', claimId: r.claim.id, kind } });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  };
  const row = r => h.prisma.handoverChallenge.findUniqueOrThrow({ where: { claimId_kind: { claimId: r.claim.id, kind: 'PICKUP' } } });
  return { ...h, verify, issue, row };
}
export async function qrAccessChecks(h) {
  const f = helpers(h), r = await f.assignedRescue(), proof = await f.issue(r);
  assert.match(proof.qrPayload, new RegExp(`^sharebite://handover/v1/${r.claim.id}/PICKUP/[A-Za-z0-9_-]{43}$`));
  const saved = await f.row(r), token = proof.qrPayload.split('/').at(-1);
  assert.match(saved.qrTokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(saved.qrTokenHash, token); assert.notEqual(saved.qrTokenHash, saved.codeHash);
  for (const cookie of [r.donor, r.ngo, r.volunteer, (await f.login('ADMIN')).cookie]) {
    const state = await (await f.request('/api/handovers?claimId=' + r.claim.id, { cookie })).text();
    for (const secret of [proof.qrPayload, token, saved.qrTokenHash, saved.codeHash]) assert.equal(state.includes(secret), false, 'General reads never disclose handover credentials');
  }
  assert.equal((await f.verify(r, 'PICKUP', proof.qrPayload)).status, 200);
  assert.equal((await f.row(r)).verifiedVia, 'QR');
  const other = await f.assignedRescue(), anotherProof = await f.issue(other);
  assert.equal((await f.request('/api/handovers', { method: 'POST', body: { action:'verify',claimId:other.claim.id,kind:'PICKUP',qrPayload:anotherProof.qrPayload } })).status, 401);
  assert.equal((await f.verify(other, 'PICKUP', anotherProof.qrPayload, other.ngo)).status, 403);
  assert.equal((await f.verify(other, 'PICKUP', anotherProof.qrPayload, await f.secondLogin('VOLUNTEER'))).status, 404);
  assert.equal((await f.verify(other, 'PICKUP', proof.qrPayload)).status, 409);
  assert.equal((await f.verify(other, 'DELIVERY', anotherProof.qrPayload)).status, 409);
  for (const invalid of ['123456', 'order-123456', `sharebite://handover/${other.claim.id}/PICKUP/123456`, anotherProof.qrPayload+'?x=1']) assert.equal((await f.verify(other,'PICKUP',invalid)).status,422);
  assert.equal((await f.verify(other,'PICKUP',anotherProof.qrPayload,other.volunteer,{code:anotherProof.code})).status,422);
  await f.prisma.volunteerProfile.update({where:{userId:other.volunteerUser.id},data:{verificationStatus:'PENDING'}});
  assert.equal((await f.verify(other,'PICKUP',anotherProof.qrPayload)).status,403);
  await f.prisma.volunteerProfile.update({where:{userId:other.volunteerUser.id},data:{verificationStatus:'VERIFIED'}});
  await f.prisma.user.update({where:{id:other.volunteerUser.id},data:{isActive:false}});
  assert.equal((await f.verify(other,'PICKUP',anotherProof.qrPayload)).status,401);
}
export async function qrLifecycleChecks(h) {
  const f=helpers(h), r=await f.assignedRescue(), old=await f.issue(r);
  await f.prisma.handoverChallenge.update({where:{id:(await f.row(r)).id},data:{issuedAt:new Date(Date.now()-61_000)}});
  const fresh=await f.issue(r);
  assert.notEqual(fresh.qrPayload,old.qrPayload);
  assert.equal((await f.verify(r,'PICKUP',old.qrPayload)).status,422);
  assert.equal((await f.verify(r,'PICKUP',fresh.qrPayload)).status,200);
  assert.equal((await f.row(r)).verifiedVia,'QR');
  assert.equal((await f.verify(r,'PICKUP',fresh.qrPayload)).status,409);
  assert.equal((await f.handover(r,r.volunteer,'verify','PICKUP',fresh.code)).status,409);
  assert.equal((await f.prisma.donation.findUniqueOrThrow({where:{id:r.donation.id}})).status,'PICKED_UP');
  const delivery=await f.issue(r,'DELIVERY');
  assert.equal((await f.verify(r,'DELIVERY',delivery.qrPayload)).status,200);
  assert.equal((await f.verify(r,'DELIVERY',delivery.qrPayload)).status,409);
  const state=await f.prisma.claim.findUniqueOrThrow({where:{id:r.claim.id},include:{volunteer:true}});
  assert.equal(state.status,'DELIVERED'); assert.equal(state.volunteer.completedRescues,1);
  await f.saveReceipt(r);
  assert.equal((await f.prisma.deliveryReceipt.findUniqueOrThrow({where:{claimId:r.claim.id}})).verificationMethod,'QR');
  const expired=await f.assignedRescue(), expiredProof=await f.issue(expired);
  await f.prisma.handoverChallenge.update({where:{id:(await f.row(expired)).id},data:{expiresAt:new Date(Date.now()-1000)}});
  assert.equal((await f.verify(expired,'PICKUP',expiredProof.qrPayload)).status,410);
  assert.equal((await f.prisma.claim.findUniqueOrThrow({where:{id:expired.claim.id}})).status,'ASSIGNED');
  const legacy=await f.assignedRescue(), legacyProof=await f.issue(legacy);
  await f.prisma.handoverChallenge.update({where:{id:(await f.row(legacy)).id},data:{qrTokenHash:null}});
  assert.equal((await f.verify(legacy,'PICKUP',legacyProof.qrPayload)).status,409);
  assert.equal((await f.handover(legacy,legacy.volunteer,'verify','PICKUP',legacyProof.code)).status,200);
  assert.equal((await f.row(legacy)).verifiedVia,'OTP');
}
export async function qrRaceChecks(h) {
  const f=helpers(h), r=await f.assignedRescue(), proof=await f.issue(r);
  const before=await f.prisma.notification.count({where:{title:'Pickup verified'}});
  const results=await Promise.all([f.verify(r,'PICKUP',proof.qrPayload),f.handover(r,r.volunteer,'verify','PICKUP',proof.code)]);
  assert.deepEqual(results.map(row=>row.status).sort(),[200,409]);
  assert.ok(['QR','OTP'].includes((await f.row(r)).verifiedVia));
  assert.equal(await f.prisma.notification.count({where:{title:'Pickup verified'}}),before+3);
  const locked=await f.assignedRescue(), issued=await f.issue(locked);
  const bad=issued.qrPayload.replace(/[^/]+$/,randomBytes(32).toString('base64url'));
  for(let i=1;i<=5;i++) assert.equal((await f.verify(locked,'PICKUP',bad)).status,i===5?429:422);
  assert.equal((await f.row(locked)).attempts,5);
  assert.equal((await f.handover(locked,locked.volunteer,'verify','PICKUP',issued.code)).status,429);
  assert.equal((await f.verify(locked,'PICKUP',issued.qrPayload)).status,429);
}
