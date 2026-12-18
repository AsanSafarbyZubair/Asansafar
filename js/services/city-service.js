import { collection, doc, setDoc, updateDoc, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../config/firebase.js";
import { KPK_CITIES_SEED } from "../data/kpk-cities.js";
import { writeAuditLog } from "./audit-service.js";

export async function seedKpkCitiesIfEmpty(actor) {
  const snap = await getDocs(collection(db, "cities"));
  if (!snap.empty) return;
  await Promise.all(
    KPK_CITIES_SEED.map((c) => setDoc(doc(db, "cities", c.id), { ...c, createdAt: serverTimestamp() }, { merge: true }))
  );
  if (actor) {
    await writeAuditLog({ ...actor, action: "SEED_KPK_CITIES", targetCollection: "cities", targetId: "seed" });
  }
}

export async function upsertCity(city, actor) {
  const id = city.id || city.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await setDoc(doc(db, "cities", id), { ...city, id, updatedAt: serverTimestamp() }, { merge: true });
  await writeAuditLog({ ...actor, action: "UPSERT_CITY", targetCollection: "cities", targetId: id, after: city });
}

export async function setCityActive(cityId, isActive, replacedByCityId = "", actor = {}) {
  await updateDoc(doc(db, "cities", cityId), {
    isActive,
    archivedAt: isActive ? null : serverTimestamp(),
    replacedByCityId: isActive ? "" : replacedByCityId
  });
  await writeAuditLog({
    ...actor,
    action: isActive ? "ACTIVATE_CITY" : "DEACTIVATE_CITY",
    targetCollection: "cities",
    targetId: cityId,
    after: { isActive, replacedByCityId }
  });
}