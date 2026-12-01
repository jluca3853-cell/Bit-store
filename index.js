const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const FileStore = require("session-file-store")(session);

const app = express();
const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  throw new Error("Configure SESSION_SECRET nas variáveis de ambiente.");
}
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]");

app.set("trust proxy", 1);
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  store: new FileStore({ path: path.join(DATA_DIR, "sessions"), retries: 1, logFn: () => {} }),
  secret: process.env.SESSION_SECRET || "bit-store-chave-local-apenas-desenvolvimento",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

function readUsers() {
  try { return JSON.parse(fs.readFileSync(USERS_FILE, "utf8")); }
  catch { return []; }
}
function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}
function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
}
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Faça login para continuar." });
  next();
}

app.post("/api/register", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (name.length < 2) return res.status(400).json({ error: "Informe seu nome (mínimo 2 caracteres)." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
    if (password.length < 8) return res.status(400).json({ error: "A senha precisa ter pelo menos 8 caracteres." });
    const users = readUsers();
    if (users.some(user => user.email === email)) return res.status(409).json({ error: "Este e-mail já possui cadastro. Entre na sua conta." });
    const user = { id: crypto.randomUUID(), name, email, passwordHash: await bcrypt.hash(password, 12), createdAt: new Date().toISOString() };
    users.push(user);
    writeUsers(users);
    req.session.userId = user.id;
    req.session.save(err => {
      if (err) return res.status(500).json({ error: "Conta criada, mas não foi possível iniciar a sessão. Faça login." });
      res.status(201).json({ message: "Conta criada com sucesso!", user: safeUser(user) });
    });
  } catch (error) {
    console.error("Erro no cadastro:", error);
    res.status(500).json({ error: "Não foi possível criar sua conta agora." });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = readUsers().find(item => item.email === email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: "E-mail ou senha incorretos." });
    req.session.regenerate(err => {
      if (err) return res.status(500).json({ error: "Não foi possível iniciar sua sessão." });
      req.session.userId = user.id;
      req.session.save(saveErr => {
        if (saveErr) return res.status(500).json({ error: "Erro ao salvar sua sessão." });
        res.json({ message: "Login realizado!", user: safeUser(user) });
      });
    });
  } catch (error) {
    console.error("Erro no login:", error);
    res.status(500).json({ error: "Não foi possível entrar agora." });
  }
});

app.get("/api/me", requireAuth, (req, res) => {
  const user = readUsers().find(item => item.id === req.session.userId);
  if (!user) return req.session.destroy(() => res.status(401).json({ error: "Sessão inválida." }));
  res.json({ user: safeUser(user) });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ message: "Você saiu da sua conta." });
  });
});

app.get("/dashboard", requireAuth, (req, res) => res.sendFile(path.join(__dirname, "dashboard.html")));
app.get("/dashboard.html", requireAuth, (req, res) => res.sendFile(path.join(__dirname, "dashboard.html")));
app.get("/login", (req, res) => res.sendFile(path.join(__dirname, "auth.html")));
app.get("/register", (req, res) => res.sendFile(path.join(__dirname, "auth.html")));

// Não disponibiliza arquivos internos, dados de usuários ou sessões pela pasta pública.
app.use((req, res, next) => {
  if (req.path === "/index.js" || req.path === "/package.json" || req.path.startsWith("/data/")) return res.sendStatus(404);
  next();
});
app.use(express.static(__dirname, { index: false }));
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`BIT STORE online na porta ${PORT}`));
