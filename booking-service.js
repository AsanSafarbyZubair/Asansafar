import { collection, doc, runTransaction, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../config/firebase.js";
import { uploadMedia } from "./storage-service.js";

export const makeBookingRef = () => `RQ-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

export async function createSeatHold({ rideId, seatCodes, passengerUid, holdMs = 300000 }) {
  const holdRef = doc(collection(db, "seatHolds"));
  const rideRef = doc(db, "rides", rideId);

  await runTransaction(db, async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists()) throw new Error("Ride not found");
    const r = rideSnap.data();
    const state = { ...(r.seatsState || {}) };
    const now = Date.now();

    seatCodes.forEach((code) => {
      const cur = state[code];
      if (cur?.status === "booked") throw new Error(`Seat ${code} already booked`);
      if (cur?.status === "held" && cur.holdExpiresAt > now && cur.heldBy !== passengerUid) {
        throw new Error(`Seat ${code} temporarily held by another passenger`);
      }
      state[code] = {
        status: "held",
        heldBy: passengerUid,
        holdExpiresAt: now + holdMs,
        holdId: holdRef.id
      };
    });

    tx.update(rideRef, { seatsState: state });
    tx.set(holdRef, {
      rideId,
      seatCodes,
      passengerUid,
      expiresAt: now + holdMs,
      status: "active",
      createdAt: serverTimestamp()
    });
  });

  return holdRef.id;
}

export async function confirmBookingFromHold({ holdId, ride, passenger, seatCodes, seatPrices, paymentMethod, refNo = "", proofFile = null }) {
  const bookingRefDoc = doc(collection(db, "bookings"));
  const rideRef = doc(db, "rides", ride.id);
  const holdRef = doc(db, "seatHolds", holdId);
  const proofRef = paymentMethod === "BANK_TRANSFER" ? await uploadMedia(`payments/${bookingRefDoc.id}`, proofFile) : null;
  const total = seatCodes.reduce((s, c) => s + Number(seatPrices[c] ?? ride.farePerSeat ?? 0), 0);
  const code = makeBookingRef();

  await runTransaction(db, async (tx) => {
    const holdSnap = await tx.get(holdRef);
    if (!holdSnap.exists() || holdSnap.data().status !== "active" || holdSnap.data().expiresAt < Date.now()) {
      throw new Error("Seat hold expired");
    }
    const rideSnap = await tx.get(rideRef);
    const state = { ...(rideSnap.data().seatsState || {}) };

    seatCodes.forEach((c) => {
      state[c] = { status: "booked", bookedBy: passenger.uid, bookingRef: code };
    });

    tx.update(rideRef, { seatsState: state });
    tx.update(holdRef, { status: "converted" });
    tx.set(bookingRefDoc, {
      bookingRef: code,
      rideId: ride.id,
      passengerUid: passenger.uid,
      passengerName: passenger.name,
      driverUid: ride.driverUid,
      driverName: ride.driverName,
      fromCityName: ride.fromCityName,
      toCityName: ride.toCityName,
      departureAt: ride.departureAt,
      seats: seatCodes,
      fareTotal: total,
      paymentMethod,
      refNo,
      paymentProofRef: proofRef,
      bookingStatus: paymentMethod === "CASH" ? "CONFIRMED" : "PENDING_PAYMENT",
      paymentStatus: paymentMethod === "CASH" ? "CASH_PENDING" : "PENDING_VERIFICATION",
      boardingStatus: "NOT_BOARDED",
      contactRevealed: paymentMethod === "CASH",
      createdAt: serverTimestamp()
    });
  });

  return { id: bookingRefDoc.id, bookingRef: code };
}

export async function verifyBoardingQr({ booking, driverUid, isManual = false }) {
  if (booking.driverUid !== driverUid) return { ok: false, reason: "qrInvalidOwner" };
  if (booking.boardingStatus === "BOARDED") return { ok: false, reason: "qrAlreadyBoarded" };
  if (booking.paymentMethod === "BANK_TRANSFER" && booking.paymentStatus !== "APPROVED") {
    return { ok: false, reason: "paymentNotApproved" };
  }

  await updateDoc(doc(db, "bookings", booking.id), {
    boardingStatus: "BOARDED",
    boardingVerifiedBy: driverUid,
    boardingMethod: isManual ? "MANUAL_REF" : "QR",
    boardingVerifiedAt: serverTimestamp()
  });

  return { ok: true };
}