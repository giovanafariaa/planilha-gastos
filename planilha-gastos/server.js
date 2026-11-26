// Meus Gastos — servidor Node.js + MongoDB
// Serve o site (pasta public/) e a API de contas/sincronização.
//
// Variáveis de ambiente:
//   MONGODB_URI  -> string de conexão do MongoDB Atlas (obrigatória)
//   JWT_SECRET   -> uma senha longa e aleatória para assinar os logins (obrigatória em produção)
//   PORT         -> porta (o Render define sozinho)

require('dotenv').config({ quiet: true });
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { MongoClient, ObjectId } = require('mongodb');

const PORTA = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;
let JWT_SECRET = process.env.JWT_SECRET;

if (!MONGODB_URI) {
  console.error('❌ Defina a variável MONGODB_URI (veja o LEIA-ME.md).');
  process.exit(1);
}
if (!JWT_SECRET) {
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('⚠️  JWT_SECRET não definido: usando um temporário (todos serão deslogados ao reiniciar).');
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

let usuarios, dadosCol;

// ---------- utilidades ----------
const emailValido = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120;
const gerarToken = (u) => jwt.sign({ sub: String(u._id), email: u.email }, JWT_SECRET, { expiresIn: '180d' });

function autenticar(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ erro: 'Faça login novamente.' });
  try {
    req.usuario = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ erro: 'Sessão expirada. Faça login novamente.' });
  }
}

function dadosValidos(d) {
  return d && typeof d === 'object'
    && Array.isArray(d.lancamentos)
    && Array.isArray(d.categorias)
    && typeof (d.saldosIniciais || {}) === 'object'
    && d.lancamentos.every((l) => l && typeof l.id === 'string' && typeof l.valor === 'number'
      && (l.tipo === 'in' || l.tipo === 'out') && typeof l.dataHora === 'string');
}

// limita tentativas de login/cadastro (proteção contra força bruta)
const limiteAuth = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Tente de novo em alguns minutos.' } });

// ---------- rotas da API ----------
app.post('/api/cadastro', limiteAuth, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');
  if (!emailValido(email)) return res.status(400).json({ erro: 'E-mail inválido.' });
  if (senha.length < 6) return res.status(400).json({ erro: 'A senha precisa ter pelo menos 6 caracteres.' });
  try {
    const senhaHash = await bcrypt.hash(senha, 10);
    const r = await usuarios.insertOne({ email, senhaHash, criadoEm: new Date() });
    res.status(201).json({ token: gerarToken({ _id: r.insertedId, email }), email });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ erro: 'Já existe uma conta com esse e-mail. Use "Entrar".' });
    console.error(e);
    res.status(500).json({ erro: 'Erro no servidor.' });
  }
});

app.post('/api/login', limiteAuth, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');
  const u = await usuarios.findOne({ email });
  if (!u || !(await bcrypt.compare(senha, u.senhaHash))) {
    return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
  }
  res.json({ token: gerarToken(u), email: u.email });
});

app.get('/api/dados', autenticar, async (req, res) => {
  const doc = await dadosCol.findOne({ _id: new ObjectId(req.usuario.sub) });
  res.json(doc ? { dados: doc.dados, atualizadoEm: doc.atualizadoEm } : { dados: null, atualizadoEm: null });
});

app.put('/api/dados', autenticar, async (req, res) => {
  const { dados } = req.body || {};
  if (!dadosValidos(dados)) return res.status(400).json({ erro: 'Dados inválidos.' });
  const atualizadoEm = new Date();
  await dadosCol.updateOne(
    { _id: new ObjectId(req.usuario.sub) },
    { $set: { dados: { categorias: dados.categorias, saldosIniciais: dados.saldosIniciais || {}, lancamentos: dados.lancamentos }, atualizadoEm } },
    { upsert: true }
  );
  res.json({ ok: true, atualizadoEm });
});

app.post('/api/senha', autenticar, limiteAuth, async (req, res) => {
  const { atual, nova } = req.body || {};
  if (String(nova || '').length < 6) return res.status(400).json({ erro: 'A nova senha precisa ter pelo menos 6 caracteres.' });
  const u = await usuarios.findOne({ _id: new ObjectId(req.usuario.sub) });
  if (!u || !(await bcrypt.compare(String(atual || ''), u.senhaHash))) return res.status(401).json({ erro: 'Senha atual incorreta.' });
  await usuarios.updateOne({ _id: u._id }, { $set: { senhaHash: await bcrypt.hash(String(nova), 10) } });
  res.json({ ok: true });
});

app.get('/api/saude', (req, res) => res.json({ ok: true }));
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// ---------- site ----------
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// ---------- início ----------
async function iniciar(dbExterno) {
  let db = dbExterno;
  if (!db) {
    const cliente = new MongoClient(MONGODB_URI);
    await cliente.connect();
    db = cliente.db(process.env.MONGODB_DB || 'meus-gastos');
  }
  usuarios = db.collection('usuarios');
  dadosCol = db.collection('dados');
  await usuarios.createIndex({ email: 1 }, { unique: true });
  return app.listen(PORTA, () => console.log(`✅ Meus Gastos rodando em http://localhost:${PORTA}`));
}

if (require.main === module) {
  iniciar().catch((e) => { console.error('❌ Não foi possível conectar ao MongoDB:', e.message); process.exit(1); });
}
module.exports = { iniciar };
