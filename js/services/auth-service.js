import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, setDoc, addDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../config/firebase.js";
import { uploadMedia } from "./storage-service.js";

export const phoneToAuthEmail = (phoneOrEmail) => {
  const v = phoneOrEmail.trim();
  return v.includes("@") ? v : `${v.replace(/\D/g, "")}@asansafar.local`;
};

export async function registerPassenger(payload) {
  const cred = await createUserWithEmailAndPassword(auth, phoneToAuthEmail(payload.phone), payload.password);
  await setDoc(doc(db, "users", cred.user.uid), {
    role: "passenger",
    status: "pending",
    name: payload.name,
    phone: payload.phone,
    cityId: payload.cityId,
    cityName: payload.cityName,
    referralId: payload.referralId || "",
    referralCoins: 0,
    privacyHideContact: true,
    ratingAvg: 5,
    ratingCount: 0,
    createdAt: serverTimestamp()
  });
  return cred.user;
}

export async function registerDriver(payload) {
  const cred = await createUserWithEmailAndPassword(auth, phoneToAuthEmail(payload.phone), payload.password);
  const [cnicFront, cnicBack, licFront, licBack] = await Promise.all([
    uploadMedia(`kyc/${cred.user.uid}`, payload.cnicFront),
    uploadMedia(`kyc/${cred.user.uid}`, payload.cnicBack),
    uploadMedia(`kyc/${cred.user.uid}`, payload.licFront),
    uploadMedia(`kyc/${cred.user.uid}`, payload.licBack)
  ]);
  await setDoc(doc(db, "users", cred.user.uid), {
    role: "driver",
    status: "pending",
    name: payload.name,
    cnic: payload.cnic,
    phone: payload.phone,
    cityId: payload.cityId,
    cityName: payload.cityName,
    payoutAccount: payload.payoutAccount,
    vehicleTypeId: payload.vehicleTypeId,
    carName: payload.carName || "",
    plateNumber: payload.plateNumber.toUpperCase(),
    docs: { cnicFront, cnicBack, licFront, licBack },
    commissionRateOverride: null,
    cashRideLimit: 5,
    completedCashRides: 0,
    outstandingCommission: 0,
    accountRestricted: false,
    ratingAvg: 5,
    ratingCount: 0,
    createdAt: serverTimestamp()
  });
  return cred.user;
}

export const loginUser = (phoneOrEmail, password) =>
  signInWithEmailAndPassword(auth, phoneToAuthEmail(phoneOrEmail), password);

export const logoutUser = () => signOut(auth);

export const requestPasswordRenewal = (phone, userUid = "") =>
  addDoc(collection(db, "passwordResetRequests"), {
    phone,
    userUid,
    status: "pending",
    createdAt: serverTimestamp()
  });