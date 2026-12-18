export function showToast(message, type = "info") {
  let host = document.getElementById("as-toast-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "as-toast-host";
    host.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:500;display:flex;flex-direction:column;gap:8px;max-width:340px;";
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  const bg = type === "error" ? "#b91c1c" : type === "success" ? "#15803d" : "#122038";
  el.style.cssText = `background:${bg};color:#fff;padding:12px 14px;border-radius:10px;font-size:0.85rem;font-weight:700;box-shadow:0 8px 20px rgba(0,0,0,0.22);`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}