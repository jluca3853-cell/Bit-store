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
const STORES_FILE = path.join(DATA_DIR, "stores.json");
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) throw new Error("Configure SESSION_SECRET nas variáveis de ambiente.");
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]");
if (!fs.existsSync(STORES_FILE)) fs.writeFileSync(STORES_FILE, "[]");

app.set("trust proxy", 1);
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  store: new FileStore({ path: path.join(DATA_DIR, "sessions"), retries: 1, logFn: () => {} }),
  secret: process.env.SESSION_SECRET || "bit-store-chave-local-apenas-desenvolvimento",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return []; } }
function writeJson(file, data) { fs.writeFileSync(file, JSON.stringify(data, null, 2)); }
function isAdmin(user) { return !!ADMIN_EMAIL && user.email.toLowerCase() === ADMIN_EMAIL; }
function safeUser(user) { return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt, role: isAdmin(user) ? "admin" : "customer" }; }
function currentUser(req) { return readJson(USERS_FILE).find(u => u.id === req.session.userId); }
function requireAuth(req, res, next) { if (!req.session.userId || !currentUser(req)) return res.status(401).json({ error: "Faça login para continuar." }); next(); }
function requireAdmin(req, res, next) { const user = currentUser(req); if (!user || !isAdmin(user)) return res.status(403).json({ error: "Acesso exclusivo ao administrador." }); next(); }

app.post("/api/register", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim(), email = String(req.body.email || "").trim().toLowerCase(), password = String(req.body.password || "");
    if (name.length < 2) return res.status(400).json({ error: "Informe seu nome (mínimo 2 caracteres)." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
    if (password.length < 8) return res.status(400).json({ error: "A senha precisa ter pelo menos 8 caracteres." });
    const users = readJson(USERS_FILE);
    if (users.some(u => u.email === email)) return res.status(409).json({ error: "Este e-mail já possui cadastro. Entre na sua conta." });
    const user = { id: crypto.randomUUID(), name, email, passwordHash: await bcrypt.hash(password, 12), createdAt: new Date().toISOString() };
    users.push(user); writeJson(USERS_FILE, users); req.session.userId = user.id;
    req.session.save(err => { if (err) return res.status(500).json({ error: "Conta criada, mas não foi possível iniciar a sessão." }); res.status(201).json({ message: "Conta criada com sucesso!", user: safeUser(user) }); });
  } catch (e) { console.error(e); res.status(500).json({ error: "Não foi possível criar sua conta agora." }); }
});

app.post("/api/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase(), password = String(req.body.password || "");
    const user = readJson(USERS_FILE).find(u => u.email === email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: "E-mail ou senha incorretos." });
    req.session.regenerate(err => {
      if (err) return res.status(500).json({ error: "Não foi possível iniciar sua sessão." });
      req.session.userId = user.id;
      req.session.save(saveErr => { if (saveErr) return res.status(500).json({ error: "Erro ao salvar sua sessão." }); res.json({ message: "Login realizado!", user: safeUser(user) }); });
    });
  } catch (e) { console.error(e); res.status(500).json({ error: "Não foi possível entrar agora." }); }
});

app.get("/api/me", requireAuth, (req, res) => res.json({ user: safeUser(currentUser(req)) }));
app.post("/api/logout", (req, res) => req.session.destroy(() => { res.clearCookie("connect.sid"); res.json({ message: "Você saiu da sua conta." }); }));

app.get("/api/stores", requireAuth, (req, res) => {
  const user = currentUser(req), stores = readJson(STORES_FILE);
  res.json({ stores: stores.filter(s => s.ownerId === user.id).map(({id,name,slug,status,createdAt}) => ({id,name,slug,status,createdAt})) });
});
app.post("/api/stores", requireAuth, (req, res) => {
  const name = String(req.body.name || "").trim();
  const slug = String(req.body.slug || "").trim().toLowerCase();
  if (name.length < 2 || name.length > 40) return res.status(400).json({error:"O nome deve ter entre 2 e 40 caracteres."});
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$/.test(slug)) return res.status(400).json({error:"Use de 3 a 30 caracteres: letras minúsculas, números e hífen."});
  const stores = readJson(STORES_FILE);
  if (stores.some(s => s.slug === slug)) return res.status(409).json({error:"Esse endereço já está sendo utilizado."});
  const store = {id:crypto.randomUUID(),ownerId:currentUser(req).id,name,slug,status:"draft",createdAt:new Date().toISOString()};
  stores.push(store); writeJson(STORES_FILE,stores);
  res.status(201).json({message:"Loja criada! O endereço público e o domínio personalizado ainda precisam ser configurados.",store});
});

app.get("/api/admin/overview", requireAuth, requireAdmin, (req,res) => {
  const users=readJson(USERS_FILE), stores=readJson(STORES_FILE);
  res.json({users:users.length,stores:stores.length,admins:users.filter(isAdmin).length,accounts:users.map(u=>safeUser(u)),storeList:stores});
});
app.post("/api/admin/stores/:id/status", requireAuth, requireAdmin, (req,res) => {
  const status=String(req.body.status || "");
  if (!["draft","active","suspended"].includes(status)) return res.status(400).json({error:"Status inválido."});
  const stores=readJson(STORES_FILE), store=stores.find(s=>s.id===req.params.id);
  if (!store) return res.status(404).json({error:"Loja não encontrada."});
  store.status=status; writeJson(STORES_FILE,stores); res.json({message:"Status atualizado."});
});

app.get("/dashboard", requireAuth, (req,res) => res.sendFile(path.join(__dirname,"dashboard.html")));
app.get("/dashboard.html", requireAuth, (req,res) => res.sendFile(path.join(__dirname,"dashboard.html")));
app.get("/admin", requireAuth, requireAdmin, (req,res) => res.sendFile(path.join(__dirname,"admin.html")));
app.get("/admin.html", requireAuth, requireAdmin, (req,res) => res.sendFile(path.join(__dirname,"admin.html")));
app.get("/login", (req,res) => res.sendFile(path.join(__dirname,"auth.html")));
app.get("/register", (req,res) => res.sendFile(path.join(__dirname,"auth.html")));

app.use((req,res,next) => { if (["/index.js","/package.json"].includes(req.path) || req.path.startsWith("/data/")) return res.sendStatus(404); next(); });
app.use(express.static(__dirname,{index:false}));
app.get("/", (req,res) => res.sendFile(path.join(__dirname,"index.html")));
const PORT=process.env.PORT || 3000;
app.listen(PORT,"0.0.0.0",()=>console.log(`BIT STORE online na porta ${PORT}`));
