import { collection, doc, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../config/firebase.js";
import { uploadMedia } from "./storage-service.js";

export function canDriverPostOrTakeCash(driver, globalCommissionThreshold = 700) {
  const threshold = Number(driver.commissionThresholdOverride ?? globalCommissionThreshold ?? 700);
  const cashLimit = Number(driver.cashRideLimit ?? 5);
  const completedCash = Number(driver.completedCashRides ?? 0);
  const debt = Number(driver.outstandingCommission ?? 0);
  if (driver.accountRestricted) return { ok: false, reason: "ACCOUNT_RESTRICTED" };
  if (completedCash >= cashLimit && debt >= threshold) return { ok: false, reason: "CASH_LIMIT_REACHED" };
  return { ok: true };
}

export async function recordCompletedCashRide({ driverUid, rideOrDealId, fareAmount, commissionRate, cashRideLimit = 5 }) {
  const commissionDue = Math.round(Number(fareAmount) * (Number(commissionRate) / 100));
  const driverRef = doc(db, "users", driverUid);
  const ledgerRef = doc(collection(db, "ledgerEntries"));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(driverRef);
    const d = snap.data() || {};
    const nextCash = Number(d.completedCashRides ?? 0) + 1;
    const nextDebt = Number(d.outstandingCommission ?? 0) + commissionDue;
    const limit = Number(d.cashRideLimit ?? cashRideLimit);

    tx.update(driverRef, {
      completedCashRides: nextCash,
      outstandingCommission: nextDebt,
      accountRestricted: nextCash >= limit && nextDebt >= 700
    });

    tx.set(ledgerRef, {
      driverUid,
      sourceType: "CASH_RIDE",
      sourceId: rideOrDealId,
      grossAmount: Number(fareAmount),
      commissionRate: Number(commissionRate),
      commissionDelta: commissionDue,
      balanceAfter: nextDebt,
      status: "POSTED",
      createdAt: serverTimestamp()
    });
  });
}

export async function submitCommissionPayment({ driverUid, amount, refNo, proofFile }) {
  const paymentRef = doc(collection(db, "commissionPayments"));
  const proof = await uploadMedia(`commissions/${driverUid}`, proofFile);
  await runTransaction(db, async (tx) => {
    tx.set(paymentRef, {
      driverUid,
      amount: Number(amount),
      refNo,
      proofRef: proof,
      status: "pending",
      createdAt: serverTimestamp()
    });
  });
  return paymentRef.id;
}

export async function approveCommissionPayment({ paymentId, adminUid, adminRole }) {
  const payRef = doc(db, "commissionPayments", paymentId);
  const ledgerRef = doc(collection(db, "ledgerEntries"));

  await runTransaction(db, async (tx) => {
    const paySnap = await tx.get(payRef);
    if (!paySnap.exists()) throw new Error("Payment not found");
    const pay = paySnap.data();
    const driverRef = doc(db, "users", pay.driverUid);
    const driverSnap = await tx.get(driverRef);
    const d = driverSnap.data() || {};

    const nextDebt = Math.max(0, Number(d.outstandingCommission ?? 0) - Number(pay.amount));
    const settledFull = nextDebt === 0;

    tx.update(payRef, {
      status: "approved",
      verifiedBy: adminUid,
      verifiedAt: serverTimestamp()
    });

    tx.update(driverRef, {
      outstandingCommission: nextDebt,
      completedCashRides: settledFull ? 0 : Number(d.completedCashRides ?? 0),
      accountRestricted: nextDebt >= 700
    });

    tx.set(ledgerRef, {
      driverUid: pay.driverUid,
      sourceType: "COMMISSION_SETTLEMENT",
      sourceId: paymentId,
      grossAmount: Number(pay.amount),
      commissionDelta: -Number(pay.amount),
      balanceAfter: nextDebt,
      verifiedBy: adminUid,
      actorRole: adminRole,
      status: "APPROVED",
      createdAt: serverTimestamp()
    });
  });
}