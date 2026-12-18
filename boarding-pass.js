export function renderBoardingPass(booking) {
  const qrPayload = JSON.stringify({
    ref: booking.bookingRef,
    rideId: booking.rideId,
    driverUid: booking.driverUid,
    seats: booking.seats
  });
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrPayload)}`;
  const contactText = booking.contactRevealed ? booking.driverPhone || "Revealed" : "Hidden until confirmed/approved";

  return `
    <div class="boarding-ticket">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:0.72rem;font-weight:800;color:var(--primary);letter-spacing:0.06em;">ASANSFAR · BOARDING PASS</div>
          <div style="font-size:1.25rem;font-weight:800;margin-top:2px;">${booking.fromCityName} → ${booking.toCityName}</div>
          <div style="font-size:0.84rem;color:var(--muted);margin-top:2px;">Ref: <strong>${booking.bookingRef}</strong> · Seats: <strong>${(booking.seats || []).join(", ")}</strong></div>
          <div style="font-size:0.82rem;color:var(--muted);margin-top:4px;">Driver: ${booking.driverName} · Contact: ${contactText}</div>
          <div style="font-size:0.82rem;margin-top:4px;">Payment: ${booking.paymentMethod} (${booking.paymentStatus}) · Boarding: <strong>${booking.boardingStatus}</strong></div>
        </div>
        <img src="${qrUrl}" alt="Boarding QR" width="128" height="128" style="border-radius:8px;border:1px solid var(--border);background:#fff;padding:4px;" />
      </div>
    </div>
  `;
}