import { Router } from 'express';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';

const scryptAsync = promisify(scrypt);
const DIAS_SESSAO = 30;
const JANELA_LOGIN = 15 * 60 * 1000;
const MAX_FALHAS = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function hashSenha(senha) {
  const sal = randomBytes(16);
  const h = await scryptAsync(senha, sal, 64);
  return `scrypt$${sal.toString('hex')}$${h.toString('hex')}`;
}

async function confereSenha(senha, guardado) {
  const [, salHex, hHex] = guardado.split('$');
  const esperado = Buffer.from(hHex, 'hex');
  const h = await scryptAsync(senha, Buffer.from(salHex, 'hex'), esperado.length);
  return timingSafeEqual(h, esperado);
}

// Run scrypt even when the email doesn't exist, so timing doesn't reveal registered emails.
const HASH_FALSO = await hashSenha('senha-inexistente');

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

function lerCookie(req, nome) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nome) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return null;
}

function criarSessao(req, res, userId) {
  const token = randomBytes(32).toString('base64url');
  const maxAge = DIAS_SESSAO * 86400 * 1000;
  db.prepare('INSERT INTO sessoes (token_hash, user_id, expira_em) VALUES (?, ?, ?)').run(sha256(token), userId, Date.now() + maxAge);
  res.cookie('sid_gestao', token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge, secure: req.secure });
}

function usuarioDaSessao(req) {
  const token = lerCookie(req, 'sid_gestao');
  if (!token) return null;
  return db.prepare(`SELECT u.id, u.nome, u.email FROM sessoes s JOIN usuarios u ON u.id = s.user_id
                     WHERE s.token_hash = ? AND s.expira_em > ?`).get(sha256(token), Date.now()) || null;
}

export function requireUser(req, res, next) {
  const u = usuarioDaSessao(req);
  if (!u) return res.status(401).json({ erro: 'nao_autenticado', mensagem: 'Entre na sua conta para continuar.' });
  req.user = { id: u.id, nome: u.nome, email: u.email };
  next();
}

const texto = (v) => (typeof v === 'string' ? v : '');

export const authRouter = Router();

authRouter.post('/auth/cadastro', async (req, res) => {
  const nome = texto(req.body?.nome).trim().slice(0, 100);
  const email = texto(req.body?.email).trim().toLowerCase();
  const senha = texto(req.body?.senha);
  if (!nome) return res.status(400).json({ erro: 'nome_obrigatorio', mensagem: 'Informe seu nome.' });
  if (!EMAIL_RE.test(email) || email.length > 200) return res.status(400).json({ erro: 'email_invalido', mensagem: 'E-mail inválido.' });
  if (senha.length < 8 || senha.length > 200) return res.status(400).json({ erro: 'senha_curta', mensagem: 'A senha precisa ter pelo menos 8 caracteres.' });
  if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email)) {
    return res.status(409).json({ erro: 'email_em_uso', mensagem: 'Já existe uma conta com esse e-mail.' });
  }
  const hash = await hashSenha(senha);
  let id;
  try {
    id = Number(db.prepare('INSERT INTO usuarios (nome, email, senha_hash) VALUES (?, ?, ?)').run(nome, email, hash).lastInsertRowid);
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ erro: 'email_em_uso', mensagem: 'Já existe uma conta com esse e-mail.' });
    throw e;
  }
  criarSessao(req, res, id);
  res.status(201).json({ usuario: { id, nome, email } });
});

authRouter.post('/auth/entrar', async (req, res) => {
  const email = texto(req.body?.email).trim().toLowerCase().slice(0, 200);
  const senha = texto(req.body?.senha).slice(0, 200);
  const chave = `${email}|${req.ip}`;
  const agora = Date.now();
  db.prepare('DELETE FROM tentativas_login WHERE em < ?').run(agora - JANELA_LOGIN);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM tentativas_login WHERE chave = ?').get(chave);
  if (n >= MAX_FALHAS) return res.status(429).json({ erro: 'muitas_tentativas', mensagem: 'Muitas tentativas. Tente de novo em 15 minutos.' });

  const u = db.prepare('SELECT id, nome, email, senha_hash FROM usuarios WHERE email = ?').get(email);
  const ok = await confereSenha(senha, u ? u.senha_hash : HASH_FALSO);
  if (!u || !ok) {
    db.prepare('INSERT INTO tentativas_login (chave, em) VALUES (?, ?)').run(chave, agora);
    return res.status(401).json({ erro: 'credenciais_invalidas', mensagem: 'E-mail ou senha incorretos.' });
  }
  db.prepare('DELETE FROM tentativas_login WHERE chave = ?').run(chave);
  db.prepare('DELETE FROM sessoes WHERE expira_em < ?').run(agora);
  criarSessao(req, res, u.id);
  res.json({ usuario: { id: u.id, nome: u.nome, email: u.email } });
});

authRouter.post('/auth/sair', (req, res) => {
  const token = lerCookie(req, 'sid_gestao');
  if (token) db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(sha256(token));
  res.clearCookie('sid_gestao', { httpOnly: true, sameSite: 'lax', path: '/' });
  res.status(204).end();
});

authRouter.get('/eu', requireUser, (req, res) => res.json({ usuario: req.user }));
