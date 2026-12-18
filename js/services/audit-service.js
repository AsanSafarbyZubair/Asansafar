import { collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../config/firebase.js";

export async function writeAuditLog({ actorUid, actorRole, action, targetCollection, targetId, before = null, after = null, reason = "" }) {
  return addDoc(collection(db, "auditLogs"), {
    actorUid,
    actorRole,
    action,
    targetCollection,
    targetId,
    before,
    after,
    reason,
    createdAt: serverTimestamp()
  });
}