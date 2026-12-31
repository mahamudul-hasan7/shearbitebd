import assert from "node:assert/strict";
import test from "node:test";
import { deliveryTask } from "../src/features/claims/types";

test("NGO tasks follow verified handover, receipt and distribution safety", () => {
  assert.equal(deliveryTask("PICKED_UP", {receiptRecorded:false}), undefined);
  assert.equal(deliveryTask("DELIVERED", {}), undefined);
  assert.equal(deliveryTask("DELIVERED", {receiptRecorded:false}), "RECEIPT");
  assert.equal(deliveryTask("DELIVERED", {receiptRecorded:true}), "DISTRIBUTION");
  assert.equal(deliveryTask("DELIVERED", {receiptRecorded:true, distributionBlocked:true}), undefined);
  assert.equal(deliveryTask("DELIVERED", {receiptRecorded:true, distributionRecorded:true}), undefined);
  assert.equal(deliveryTask("DISPUTED", {receiptRecorded:true}), undefined);
});
