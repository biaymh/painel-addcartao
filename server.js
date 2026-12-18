const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_IDS = (process.env.ADMIN_CHAT_IDS || '').split(',').filter(Boolean);
const PAINEL_SENHA = process.env.PAINEL_SENHA || 'felipealm157';
const SESSION_SECRET = process.env.SESSION_SECRET || 'segredo-super-forte';

const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;

function gerarTokenSessao() {
  return crypto.createHmac('sha256', SESSION_SECRET).update(PAINEL_SENHA).digest('hex');
}
const TOKEN_SESSAO = gerarTokenSessao();

function autenticado(req) {
  return req.cookies && req.cookies.sessao === TOKEN_SESSAO;
}

async function enviarComando(texto) {
  for (const chatId of ADMIN_CHAT_IDS) {
    const resp = await fetch(TELEGRAM_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: texto })
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(`Erro ao enviar para ${chatId}: ${data.description || 'Erro'}`);
    }
  }
}

app.get('/login', (req, res) => {
  res.send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Login</title>
  <style>body{font-family:Arial;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
  .box{background:#1c1c1c;padding:30px;border-radius:10px;width:300px}
  input,button{width:100%;padding:10px;margin:8px 0;box-sizing:border-box}
  button{background:#28a745;color:#fff;border:none;cursor:pointer;font-weight:bold}</style></head>
  <body><div class="box"><h2>🔒 Acesso Restrito</h2>
  <form method="POST" action="/login"><input type="password" name="senha" placeholder="Digite a senha" required>
  <button type="submit">Entrar</button></form></div></body></html>`);
});

app.post('/login', (req, res) => {
  if (req.body.senha !== PAINEL_SENHA) {
    return res.status(401).send('Senha incorreta. <a href="/login">Voltar</a>');
  }
  res.cookie('sessao', TOKEN_SESSAO, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 7
  });
  res.redirect('/');
});

app.get('/logout', (req, res) => {
  res.clearCookie('sessao');
  res.redirect('/login');
});

app.use((req, res, next) => {
  if (req.path === '/login') return next();
  if (!autenticado(req)) return res.redirect('/login');
  next();
});

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Painel Add Cartão</title>
  <style>body{font-family:Arial;background:#111;color:#fff;padding:20px}
  input,button{padding:8px;margin:4px 0;width:100%;box-sizing:border-box}
  label{display:block;margin-top:10px}
  .container{max-width:600px;margin:0 auto;background:#1c1c1c;padding:20px;border-radius:10px}
  button{background:#28a745;color:#fff;border:none;cursor:pointer;font-weight:bold}
  #msg{margin-top:15px;font-weight:bold}.logout{float:right;color:#f44336;text-decoration:none;font-size:14px}</style></head>
  <body><div class="container"><a class="logout" href="/logout">Sair</a>
  <h2>💳 Adicionar Cartão ao Estoque</h2>
  <form id="form">
  <label>Número (16 dígitos)</label><input name="numero" required>
  <label>Validade (MM/AA)</label><input name="validade" required>
  <label>CVV</label><input name="cvv" required>
  <label>Bandeira (ex: VISA)</label><input name="bandeira" required>
  <label>Nível (ex: INFINITE)</label><input name="nivel" required>
  <label>Banco</label><input name="banco" required>
  <label>Nome</label><input name="nome" required>
  <label>CPF</label><input name="cpf" required>
  <label>Preço Checker</label><input name="precoChecker" required>
  <label>Preço Sem Checker</label><input name="precoSemChecker" required>
  <button type="submit">Enviar para o Bot</button></form><div id="msg"></div></div>
  <script>document.getElementById('form').addEventListener('submit',async(e)=>{e.preventDefault();
  const body=Object.fromEntries(new FormData(e.target).entries());const msg=document.getElementById('msg');
  msg.textContent='Enviando...';msg.style.color='#ccc';
  try{const resp=await fetch('/addcartao',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await resp.json();if(!resp.ok)throw new Error(data.error||'Erro');
  msg.textContent='✅ Comando enviado!';msg.style.color='#4caf50'}
  catch(err){msg.textContent='❌ Erro: '+err.message;msg.style.color='#f44336'}});</script>
  </body></html>`);
});

app.post('/addcartao', async (req, res) => {
  try {
    const { numero, validade, cvv, bandeira, nivel, banco, nome, cpf, precoChecker, precoSemChecker } = req.body;
    const comando = `/addcartao ${numero}|${validade}|${cvv}|${bandeira}|${nivel}|${banco}|${nome}|${cpf}|${precoChecker}|${precoSemChecker}`;
    await enviarComando(comando);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = app;