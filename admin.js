import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, getDoc, getDocs, updateDoc, orderBy, query } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./config/firebase.js";
import { loginUser } from "./services/auth-service.js";
import { approveCommissionPayment } from "./services/wallet-service.js";
import { seedKpkCitiesIfEmpty, setCityActive } from "./services/city-service.js";
import { writeAuditLog } from "./services/audit-service.js";
import { showToast } from "./ui/toast.js";

let adminProfile = null;

document.getElementById("form-admin-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await loginUser(fd.get("email"), fd.get("password"));
  } catch (err) {
    showToast(err.message, "error");
  }
});

document.querySelectorAll(".admin-nav[data-sec]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".admin-nav[data-sec]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    ["users", "commissions", "cities", "audits"].forEach((s) => {
      document.getElementById(`sec-${s}`).classList.toggle("hidden", s !== btn.dataset.sec);
    });
  });
});

document.getElementById("btn-seed-cities").addEventListener("click", async () => {
  await seedKpkCitiesIfEmpty({ actorUid: auth.currentUser.uid, actorRole: adminProfile.role });
  showToast("Cities seeded", "success");
  loadCities();
});

onAuthStateChanged(auth, async (user) => {
  if (!user) return;
  const snap = await getDoc(doc(db, "users", user.uid));
  adminProfile = snap.data();
  if (!["super_admin", "admin", "staff"].includes(adminProfile?.role)) {
    showToast("Access denied", "error");
    return;
  }
  document.getElementById("admin-login").classList.add("hidden");
  document.getElementById("admin-shell").classList.remove("hidden");
  loadUsers();
  loadCommissions();
  loadCities();
  loadAudits();
});

async function loadUsers() {
  const snap = await getDocs(collection(db, "users"));
  const tbody = document.getElementById("tbl-users");
  tbody.innerHTML = snap.docs
    .map((d) => {
      const u = d.data();
      return `<tr><td>${u.name || "-"}</td><td>${u.role}</td><td>${u.phone || "-"}</td><td>${u.status}</td><td>
        <button class="btn btn-primary" data-uid="${d.id}" data-st="approved">Approve</button>
        <button class="btn" data-uid="${d.id}" data-st="rejected">Reject</button>
      </td></tr>`;
    })
    .join("");
  tbody.querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", async () => {
      await updateDoc(doc(db, "users", b.dataset.uid), { status: b.dataset.st });
      await writeAuditLog({ actorUid: auth.currentUser.uid, actorRole: adminProfile.role, action: "USER_STATUS", targetCollection: "users", targetId: b.dataset.uid, after: { status: b.dataset.st } });
      showToast("Updated", "success");
      loadUsers();
    });
  });
}

async function loadCommissions() {
  const snap = await getDocs(query(collection(db, "commissionPayments"), orderBy("createdAt", "desc")));
  const tbody = document.getElementById("tbl-comm");
  tbody.innerHTML = snap.docs
    .map((d) => {
      const p = d.data();
      return `<tr><td>${p.driverUid}</td><td>Rs. ${p.amount}</td><td>${p.refNo}</td><td>${p.status}</td><td>${
        p.status === "pending" ? `<button class="btn btn-primary" data-id="${d.id}">Approve</button>` : "-"
      }</td></tr>`;
    })
    .join("");
  tbody.querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", async () => {
      await approveCommissionPayment({ paymentId: b.dataset.id, adminUid: auth.currentUser.uid, adminRole: adminProfile.role });
      showToast("Commission approved", "success");
      loadCommissions();
      loadUsers();
    });
  });
}

async function loadCities() {
  const snap = await getDocs(collection(db, "cities"));
  const tbody = document.getElementById("tbl-cities");
  tbody.innerHTML = snap.docs
    .map((d) => {
      const c = d.data();
      return `<tr><td>${c.nameEn}</td><td>${c.district}</td><td>${c.isActive ? "Yes" : "No"}</td><td>
        <button class="btn" data-id="${d.id}" data-act="${!c.isActive}">${c.isActive ? "Disable" : "Enable"}</button>
      </td></tr>`;
    })
    .join("");
  tbody.querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", async () => {
      await setCityActive(b.dataset.id, b.dataset.act === "true", "", { actorUid: auth.currentUser.uid, actorRole: adminProfile.role });
      loadCities();
    });
  });
}

async function loadAudits() {
  const snap = await getDocs(query(collection(db, "auditLogs"), orderBy("createdAt", "desc")));
  document.getElementById("tbl-audits").innerHTML = snap.docs
    .slice(0, 50)
    .map((d) => {
      const a = d.data();
      return `<tr><td>${a.action}</td><td>${a.actorUid}</td><td>${a.targetCollection}/${a.targetId}</td></tr>`;
    })
    .join("");
}