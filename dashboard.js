async function loadAccount() {
  try {
    const response = await fetch("/api/me");
    if (!response.ok) { location.href = "/login"; return; }
    const data = await response.json();
    document.getElementById("user-name").textContent = data.user.name;
  } catch { location.href = "/login"; }
}
document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/";
});
loadAccount();
