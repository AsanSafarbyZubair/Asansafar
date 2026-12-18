import { collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../config/firebase.js";

export function publishNotification({ title, body, targetRole = "all", cityId = "", createdBy }) {
  return addDoc(collection(db, "notifications"), {
    title,
    body,
    targetRole,
    cityId,
    createdBy,
    createdAt: serverTimestamp()
  });
}