const form = document.getElementById("auth-form");
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");
const nameField = document.getElementById("name-field");
const nameInput = document.getElementById("name");
const title = document.getElementById("form-title");
const subtitle = document.getElementById("form-subtitle");
const submit = document.getElementById("submit-button");
const message = document.getElementById("message");
let mode = location.pathname === "/register" ? "register" : "login";

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === "register";
  loginTab.classList.toggle("active", !registering);
  registerTab.classList.toggle("active", registering);
  nameField.hidden = !registering;
  nameInput.required = registering;
  document.getElementById("password").autocomplete = registering ? "new-password" : "current-password";
  title.textContent = registering ? "Crie sua conta" : "Entre na sua conta";
  subtitle.textContent = registering ? "Cadastre-se para começar a montar sua loja." : "Acesse seu espaço para gerenciar sua loja.";
  submit.textContent = registering ? "Criar minha conta →" : "Entrar na BIT STORE →";
  message.textContent = "";
  message.className = "auth-message";
}
loginTab.addEventListener("click", () => setMode("login"));
registerTab.addEventListener("click", () => setMode("register"));
form.addEventListener("submit", async event => {
  event.preventDefault();
  submit.disabled = true;
  submit.textContent = "Aguarde...";
  message.textContent = "";
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    const response = await fetch(mode === "register" ? "/api/register" : "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Ocorreu um erro.");
    message.textContent = "Tudo certo! Abrindo seu painel...";
    message.className = "auth-message ok";
    location.href = "/dashboard";
  } catch (error) {
    message.textContent = error.message;
    message.className = "auth-message";
  } finally {
    submit.disabled = false;
    submit.textContent = mode === "register" ? "Criar minha conta →" : "Entrar na BIT STORE →";
  }
});
setMode(mode);
