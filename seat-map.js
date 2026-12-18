export function renderSeatMap({ container, vehicleType, seatsState = {}, femaleSeats = [], selectedSeats = [], passengerUid, onToggle }) {
  const rows = Number(vehicleType?.rows || 3);
  const cols = Number(vehicleType?.cols || 3);
  const pathway = Boolean(vehicleType?.pathway);
  const now = Date.now();

  const cabin = document.createElement("div");
  cabin.className = "seat-cabin";

  const header = document.createElement("div");
  header.style.cssText = "text-align:center;font-size:0.75rem;font-weight:800;color:var(--muted);margin-bottom:10px;letter-spacing:0.06em;";
  header.textContent = `FRONT CABIN · ${vehicleType?.labelEn || "VEHICLE"}`;
  cabin.appendChild(header);

  let seatNum = 1;
  for (let r = 0; r < rows; r++) {
    const rowEl = document.createElement("div");
    rowEl.className = "seat-row";
    rowEl.style.gridTemplateColumns = pathway ? `repeat(${cols}, 1fr)` : `repeat(${cols}, 1fr)`;

    for (let c = 0; c < cols; c++) {
      const code = `S${seatNum++}`;
      const info = seatsState[code] || {};
      const isBooked = info.status === "booked";
      const isHeldOther = info.status === "held" && info.holdExpiresAt > now && info.heldBy !== passengerUid;
      const isFemale = femaleSeats.includes(code);
      const isSelected = selectedSeats.includes(code);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seat";
      if (isFemale) btn.classList.add("female");
      if (isHeldOther) btn.classList.add("held");
      if (isBooked) btn.classList.add("booked");
      if (isSelected) btn.classList.add("selected");

      btn.disabled = isBooked || isHeldOther;
      btn.textContent = isBooked ? `${code} · BK` : isHeldOther ? `${code} · HLD` : isFemale ? `${code} · F` : code;
      btn.addEventListener("click", () => onToggle?.(code, { isFemale, info }));
      rowEl.appendChild(btn);
    }
    cabin.appendChild(rowEl);
  }

  container.innerHTML = "";
  container.appendChild(cabin);
}