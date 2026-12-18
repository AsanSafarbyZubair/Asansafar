import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, getDoc, getDocs, query, where, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./config/firebase.js";
import { KPK_CITIES_SEED, DEFAULT_VEHICLE_TYPES } from "./data/kpk-cities.js";
import { t } from "./i18n/strings.js";
import { registerPassenger, registerDriver, loginUser, logoutUser } from "./services/auth-service.js";
import { publishSeatRide } from "./services/ride-service.js";
import { createSeatHold, confirmBookingFromHold, verifyBoardingQr } from "./services/booking-service.js";
import { canDriverPostOrTakeCash, submitCommissionPayment } from "./services/wallet-service.js";
import { renderSeatMap } from "./ui/seat-map.js";
import { renderBoardingPass } from "./ui/boarding-pass.js";
import { showToast } from "./ui/toast.js";

let lang = localStorage.getItem("as_lang") || "en";
let currentUser = null;
let currentProfile = null;
let activeRide = null;
let activeHoldId = null;
let selectedSeats = [];
let ridesCache = [];

const $ = (id) => document.getElementById(id);

window.addEventListener("load", () => {
  setTimeout(() => $("splash")?.classList.add("done"), 650);
  populateSelects();
  bindEvents();
});

function populateSelects() {
  const cityOptions = KPK_CITIES_SEED.map((c) => `<option value="${c.id}">${c.nameEn}</option>`).join("");
  document.querySelectorAll(".city-select").forEach((el) => (el.innerHTML = cityOptions));
  const vehOptions = DEFAULT_VEHICLE_TYPES.map((v) => `<option value="${v.id}">${v.labelEn}</option>`).join("");
  document.querySelectorAll(".vehicle-select").forEach((el) => (el.innerHTML = vehOptions));
}

function bindEvents() {
  $("btn-lang").addEventListener("click", () => {
    lang = lang === "en" ? "ur_latn" : "en";
    localStorage.setItem("as_lang", lang);
    $("btn-lang").textContent = t(lang, "langToggle");
  });

  $("btn-theme").addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    html.dataset.theme = next;
    $("btn-theme").textContent = next === "dark" ? "Light" : "Dark";
  });

  $("tab-login").addEventListener("click", () => switchAuthTab("login"));
  $("tab-reg-p").addEventListener("click", () => switchAuthTab("reg-p"));
  $("tab-reg-d").addEventListener("click", () => switchAuthTab("reg-d"));
  $("btn-logout").addEventListener("click", () => logoutUser());

  $("form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await loginUser(fd.get("phone"), fd.get("password"));
      showToast("Signed in", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  $("form-reg-p").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cityId = fd.get("cityId");
    const city = KPK_CITIES_SEED.find((c) => c.id === cityId);
    try {
      await registerPassenger({
        name: fd.get("name"),
        phone: fd.get("phone"),
        cityId,
        cityName: city?.nameEn || cityId,
        password: fd.get("password")
      });
      showToast("Passenger account created (pending approval)", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  $("form-reg-d").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cityId = fd.get("cityId");
    const city = KPK_CITIES_SEED.find((c) => c.id === cityId);
    try {
      await registerDriver({
        name: fd.get("name"),
        cnic: fd.get("cnic"),
        phone: fd.get("phone"),
        cityId,
        cityName: city?.nameEn || cityId,
        payoutAccount: fd.get("payoutAccount"),
        vehicleTypeId: fd.get("vehicleTypeId"),
        carName: fd.get("carName"),
        plateNumber: fd.get("plateNumber"),
        password: fd.get("password"),
        cnicFront: fd.get("cnicFront"),
        cnicBack: fd.get("cnicBack"),
        licFront: fd.get("licFront"),
        licBack: fd.get("licBack")
      });
      showToast("Driver KYC submitted (pending approval)", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.view;
      ["search", "bookings", "driver"].forEach((v) => $(`view-${v}`)?.classList.toggle("hidden", v !== target));
      if (target === "bookings") loadBookings();
    });
  });

  $("form-search").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await searchRides(fd.get("fromCityId"), fd.get("toCityId"));
  });

  $("btn-hold-seats").addEventListener("click", async () => {
    if (!activeRide || !selectedSeats.length || !currentUser) return showToast("Select seats first", "error");
    try {
      activeHoldId = await createSeatHold({ rideId: activeRide.id, seatCodes: selectedSeats, passengerUid: currentUser.uid });
      showToast(t(lang, "holdWarning"), "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  $("btn-confirm-booking").addEventListener("click", async () => {
    if (!activeRide || !activeHoldId || !selectedSeats.length) return showToast("Hold seats first", "error");
    const paymentMethod = $("pay-method").value;
    const refNo = $("pay-ref").value.trim();
    const proofFile = $("pay-proof").files[0] || null;
    const seatPrices = Object.fromEntries(selectedSeats.map((s) => [s, activeRide.farePerSeat]));
    try {
      const res = await confirmBookingFromHold({
        holdId: activeHoldId,
        ride: activeRide,
        passenger: { uid: currentUser.uid, name: currentProfile?.name || "Passenger" },
        seatCodes: selectedSeats,
        seatPrices,
        paymentMethod,
        refNo,
        proofFile
      });
      showToast(`Booked: ${res.bookingRef}`, "success");
      selectedSeats = [];
      activeHoldId = null;
      $("seat-picker-box").classList.add("hidden");
      await loadBookings();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  $("form-post-ride").addEventListener("submit", async (e) => {
    e.preventDefault();
    const check = canDriverPostOrTakeCash(currentProfile || {});
    if (!check.ok) return showToast(t(lang, "cashLimitBlocked"), "error");
    const fd = new FormData(e.target);
    const fromCity = KPK_CITIES_SEED.find((c) => c.id === fd.get("fromCityId"));
    const toCity = KPK_CITIES_SEED.find((c) => c.id === fd.get("toCityId"));
    try {
      await publishSeatRide(
        { uid: currentUser.uid, name: currentProfile?.name || "Driver" },
        {
          fromCityId: fd.get("fromCityId"),
          fromCityName: fromCity?.nameEn || fd.get("fromCityId"),
          toCityId: fd.get("toCityId"),
          toCityName: toCity?.nameEn || fd.get("toCityId"),
          pickupPoint: fd.get("pickupPoint"),
          departureAt: fd.get("departureAt"),
          availableSeats: fd.get("availableSeats"),
          farePerSeat: fd.get("farePerSeat")
        }
      );
      showToast("Ride published", "success");
      e.target.reset();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  $("form-commission").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await submitCommissionPayment({
        driverUid: currentUser.uid,
        amount: fd.get("amount"),
        refNo: fd.get("refNo"),
        proofFile: fd.get("proofFile")
      });
      showToast("Commission proof submitted", "success");
      e.target.reset();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  $("btn-verify-qr").addEventListener("click", async () => {
    const refCode = $("qr-ref-input").value.trim().toUpperCase();
    if (!refCode) return;
    const snap = await getDocs(query(collection(db, "bookings"), where("bookingRef", "==", refCode)));
    if (snap.empty) return showToast("Booking not found", "error");
    const docSnap = snap.docs[0];
    const res = await verifyBoardingQr({ booking: { id: docSnap.id, ...docSnap.data() }, driverUid: currentUser.uid, isManual: true });
    showToast(res.ok ? "Passenger boarded" : t(lang, res.reason), res.ok ? "success" : "error");
  });
}

function switchAuthTab(tab) {
  $("form-login").classList.toggle("hidden", tab !== "login");
  $("form-reg-p").classList.toggle("hidden", tab !== "reg-p");
  $("form-reg-d").classList.toggle("hidden", tab !== "reg-d");
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  $("btn-logout").classList.toggle("hidden", !user);
  if (!user) {
    currentProfile = null;
    $("auth-view").classList.remove("hidden");
    $("app-view").classList.add("hidden");
    $("status-banner").classList.add("hidden");
    return;
  }
  const snap = await getDoc(doc(db, "users", user.uid));
  currentProfile = snap.exists() ? snap.data() : { role: "passenger", status: "pending", name: user.email };

  $("auth-view").classList.add("hidden");
  if (currentProfile.status !== "approved") {
    $("app-view").classList.add("hidden");
    $("status-banner").classList.remove("hidden");
    $("status-banner").innerHTML = `<strong>${t(lang, currentProfile.status === "rejected" ? "accountRejected" : "pendingApproval")}</strong>`;
    return;
  }

  $("status-banner").classList.add("hidden");
  $("app-view").classList.remove("hidden");
  $("user-greeting").textContent = `${currentProfile.name} (${currentProfile.role})`;
  $("user-meta").textContent = `City: ${currentProfile.cityName || currentProfile.cityId || "-"}`;
  document.querySelectorAll(".driver-only").forEach((el) => el.classList.toggle("hidden", currentProfile.role !== "driver"));

  if (currentProfile.role === "driver") {
    $("driver-wallet-box").innerHTML = `Outstanding Commission: <strong>Rs. ${currentProfile.outstandingCommission || 0}</strong> · Cash Rides: <strong>${currentProfile.completedCashRides || 0}/${currentProfile.cashRideLimit || 5}</strong>`;
  }
  await searchRides("", "");
});

async function searchRides(fromCityId, toCityId) {
  const snap = await getDocs(query(collection(db, "rides"), where("status", "==", "active")));
  ridesCache = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => (!fromCityId || r.fromCityId === fromCityId) && (!toCityId || r.toCityId === toCityId));

  $("rides-list").innerHTML = ridesCache.length
    ? ridesCache
        .map(
          (r) => `
          <div class="card" style="box-shadow:none;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong>${r.fromCityName} → ${r.toCityName}</strong>
                <div style="font-size:0.8rem;color:var(--muted);">${r.driverName} · ${r.pickupPoint} · Rs. ${r.farePerSeat}/seat</div>
              </div>
              <button class="btn btn-primary btn-select-ride" data-id="${r.id}" type="button">Select Seats</button>
            </div>
          </div>`
        )
        .join("")
    : `<div style="color:var(--muted);font-size:0.88rem;">No active rides found.</div>`;

  document.querySelectorAll(".btn-select-ride").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeRide = ridesCache.find((r) => r.id === btn.dataset.id);
      selectedSeats = [];
      activeHoldId = null;
      $("seat-picker-box").classList.remove("hidden");
      const vType = DEFAULT_VEHICLE_TYPES.find((v) => v.id === "hiace");
      renderSeatMap({
        container: $("seat-map-container"),
        vehicleType: vType,
        seatsState: activeRide.seatsState || {},
        passengerUid: currentUser.uid,
        onToggle: (code) => {
          selectedSeats = selectedSeats.includes(code) ? selectedSeats.filter((s) => s !== code) : [...selectedSeats, code];
          renderSeatMap({
            container: $("seat-map-container"),
            vehicleType: vType,
            seatsState: activeRide.seatsState || {},
            selectedSeats,
            passengerUid: currentUser.uid,
            onToggle: arguments.callee
          });
        }
      });
    });
  });
}

async function loadBookings() {
  if (!currentUser) return;
  const snap = await getDocs(query(collection(db, "bookings"), where("passengerUid", "==", currentUser.uid), orderBy("createdAt", "desc")));
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  $("bookings-list").innerHTML = items.length ? items.map(renderBoardingPass).join("<br/>") : `<div style="color:var(--muted);">No bookings yet.</div>`;
}