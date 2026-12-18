import { collection, addDoc, updateDoc, doc, arrayUnion, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../config/firebase.js";

export function publishSeatRide(driver, data) {
  return addDoc(collection(db, "rides"), {
    serviceType: "SEAT",
    type: "SEATS",
    kind: "SEATS",
    driverUid: driver.uid,
    driverName: driver.name,
    fromCityId: data.fromCityId,
    fromCityName: data.fromCityName,
    toCityId: data.toCityId,
    toCityName: data.toCityName,
    pickupPoint: data.pickupPoint,
    departureAt: data.departureAt,
    availableSeats: Number(data.availableSeats),
    farePerSeat: Number(data.farePerSeat),
    seatsState: data.seatsState || {},
    status: "active",
    createdAt: serverTimestamp()
  });
}

export function createTaxiDeal(passenger, data) {
  return addDoc(collection(db, "deals"), {
    passengerUid: passenger.uid,
    passengerName: passenger.name,
    driverUid: data.driverUid || "",
    fromCityId: data.fromCityId,
    fromCityName: data.fromCityName,
    toCityId: data.toCityId,
    toCityName: data.toCityName,
    travelDate: data.travelDate,
    pickupPoint: data.pickupPoint,
    destPoint: data.destPoint,
    paymentMethod: data.paymentMethod,
    currentAmount: Number(data.amount),
    status: "pending_driver",
    expiresAt: Date.now() + 15 * 60 * 1000,
    offerHistory: [
      {
        by: "passenger",
        amount: Number(data.amount),
        action: "offer",
        at: Date.now()
      }
    ],
    createdAt: serverTimestamp()
  });
}

export function respondTaxiDeal(dealId, actorRole, action, counterAmount = null) {
  const statusMap = {
    accept: "accepted",
    reject: "rejected",
    counter: "countered"
  };

  return updateDoc(doc(db, "deals", dealId), {
    status: statusMap[action],
    ...(counterAmount ? { currentAmount: Number(counterAmount), expiresAt: Date.now() + 15 * 60 * 1000 } : {}),
    offerHistory: arrayUnion({
      by: actorRole,
      amount: counterAmount,
      action,
      at: Date.now()
    })
  });
}