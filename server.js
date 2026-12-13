/* CARF — servidor local (Express)
   Serve o site em http://localhost:3000 e guarda anúncios/fotos em disco.
   NÃO faz parte do deploy da Vercel: server.js, package.json, dados/ e uploads/
   estão excluídos em .vercelignore.
   Uso:  npm install  &&  npm start                                        */
"use strict";

var express = require("express");
var multer = require("multer");
var fs = require("fs");
var path = require("path");
var crypto = require("crypto");

var RAIZ = __dirname;
var DIR_DADOS = path.join(RAIZ, "dados");
var DIR_UPLOADS = path.join(RAIZ, "uploads");
var FICHEIRO = path.join(DIR_DADOS, "anuncios.json");
var PORTA = Number(process.env.PORT) || 3000;

var MODELOS = ["CARF ONE", "CARF ATLÂNTICO", "CARF MINHO", "Outro elétrico"];
var DISTRITOS = [
  "Aveiro", "Beja", "Braga", "Bragança", "Castelo Branco", "Coimbra", "Évora", "Faro",
  "Guarda", "Leiria", "Lisboa", "Portalegre", "Porto", "Santarém", "Setúbal",
  "Viana do Castelo", "Vila Real", "Viseu", "Açores", "Madeira"
];
var ESTADOS = ["publicado", "reservado", "vendido"];

fs.mkdirSync(DIR_DADOS, { recursive: true });
fs.mkdirSync(DIR_UPLOADS, { recursive: true });

function idAnuncio() {
  return "a_" + Date.now().toString(36) + "_" + crypto.randomBytes(4).toString("hex");
}

function lerAnuncios() {
  try {
    var lista = JSON.parse(fs.readFileSync(FICHEIRO, "utf8"));
    return Array.isArray(lista) ? lista : [];
  } catch (erro) {
    return [];
  }
}

function guardarAnuncios(lista) {
  var temporario = FICHEIRO + ".tmp";
  fs.writeFileSync(temporario, JSON.stringify(lista, null, 2), "utf8");
  fs.renameSync(temporario, FICHEIRO);
}

/* Exemplos iniciais (só na primeira execução). */
function semear() {
  if (fs.existsSync(FICHEIRO)) return;
  var base = {
    autorNome: "CARF Stand",
    autorEmail: "filipepereira8708311@hotmail.com",
    estado: "publicado",
    exemplo: true
  };
  function capa(src) {
    return [{ src: src, tipo: "image/svg+xml", nome: path.basename(src) }];
  }
  var agora = new Date().toISOString();
  guardarAnuncios([
    Object.assign({}, base, {
      id: idAnuncio(), criadoEm: "2026-11-28T10:15:00.000Z", atualizadoEm: "2026-11-28T10:15:00.000Z",
      titulo: "CARF ONE 450 kW — como novo, poucos km",
      modelo: "CARF ONE", ano: 2025, km: 8400, preco: 49900, distrito: "Santarém",
      fotos: capa("/img/anuncios/exemplo-one.svg"),
      descricao: "Berlina CARF ONE em estado impecável, sempre em garagem. Autonomia de 640 km e carregamento rápido 800 V. Revisão feita na CARF STAND e garantia de fábrica até 2029. Aceita-se retoma."
    }),
    Object.assign({}, base, {
      id: idAnuncio(), criadoEm: "2026-11-20T09:00:00.000Z", atualizadoEm: "2026-11-20T09:00:00.000Z",
      titulo: "CARF ATLÂNTICO — SUV familiar, 7 lugares",
      modelo: "CARF ATLÂNTICO", ano: 2024, km: 21800, preco: 56400, distrito: "Lisboa",
      fotos: capa("/img/anuncios/exemplo-atlantico.svg"),
      descricao: "SUV ATLÂNTICO com pack família, teto panorâmico e interior em pele clara. 590 km de autonomia. Pneus novos e inspeção válida. Possibilidade de test drive na CARF STAND (FLDA), em Pontével."
    }),
    Object.assign({}, base, {
      id: idAnuncio(), criadoEm: "2026-11-12T16:40:00.000Z", atualizadoEm: agora,
      titulo: "CARF MINHO — citadino económico",
      modelo: "CARF MINHO", ano: 2025, km: 5400, preco: 27400, distrito: "Porto",
      fotos: capa("/img/anuncios/exemplo-minho.svg"),
      descricao: "Citadino elétrico ideal para cidade: 420 km de autonomia, 170 kW e custos de utilização baixos. Único dono, sem acidentes. Entrega em todo o país."
    })
  ]);
}

function texto(valor, maximo) {
  return String(valor == null ? "" : valor).trim().slice(0, maximo || 4000);
}

function numero(valor) {
  var n = Number(String(valor == null ? "" : valor).replace(/[^\d.-]/g, ""));
  return isFinite(n) ? n : 0;
}

function normalizar(dados) {
  return {
    titulo: texto(dados.titulo, 90),
    modelo: MODELOS.indexOf(dados.modelo) >= 0 ? dados.modelo : MODELOS[0],
    ano: Math.min(2030, Math.max(1990, Math.round(numero(dados.ano)) || new Date().getFullYear())),
    km: Math.min(900000, Math.max(0, Math.round(numero(dados.km)))),
    preco: Math.min(2000000, Math.max(0, Math.round(numero(dados.preco)))),
    distrito: DISTRITOS.indexOf(dados.distrito) >= 0 ? dados.distrito : "Santarém",
    descricao: texto(dados.descricao, 1600),
    estado: ESTADOS.indexOf(dados.estado) >= 0 ? dados.estado : "publicado",
    autorNome: texto(dados.autorNome, 80) || "Cliente CARF",
    autorEmail: texto(dados.autorEmail, 120).toLowerCase()
  };
}

function validar(dados) {
  if (!dados.titulo || dados.titulo.length < 4) return "O título precisa de pelo menos 4 caracteres.";
  if (!dados.preco || dados.preco < 100) return "Indica um preço válido (mínimo 100 €).";
  if (dados.ano < 1990 || dados.ano > 2030) return "Indica um ano entre 1990 e 2030.";
  return "";
}

var carregamento = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 8 },
  fileFilter: function (pedido, ficheiro, ok) {
    ok(null, /^image\//.test(ficheiro.mimetype || ""));
  }
});

function extensao(tipo) {
  if (tipo === "image/png") return ".png";
  if (tipo === "image/webp") return ".webp";
  if (tipo === "image/svg+xml") return ".svg";
  return ".jpg";
}

function guardarFicheiros(ficheiros, prefixo) {
  return (ficheiros || []).map(function (ficheiro, indice) {
    var nome = prefixo + "-" + (indice + 1) + "-" + crypto.randomBytes(3).toString("hex") + extensao(ficheiro.mimetype);
    fs.writeFileSync(path.join(DIR_UPLOADS, nome), ficheiro.buffer);
    return { src: "/uploads/" + nome, tipo: ficheiro.mimetype, nome: ficheiro.originalname || nome };
  });
}

function apagarFicheiro(src) {
  if (!src || src.indexOf("/uploads/") !== 0) return;
  var nome = path.basename(src);
  var alvo = path.join(DIR_UPLOADS, nome);
  fs.promises.unlink(alvo).catch(function () {});
}

function lerDadosDoPedido(pedido) {
  var dados = pedido.body && pedido.body.dados ? JSON.parse(pedido.body.dados) : (pedido.body || {});
  return normalizar(dados);
}

semear();

var app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

/* Nunca servir código/segredos do servidor. */
app.use(function (pedido, resposta, seguinte) {
  if (/^\/(server\.js|package(-lock)?\.json|node_modules(\/|$)|dados(\/|$)|\.env)/i.test(pedido.path)) {
    return resposta.status(404).json({ ok: false, erro: "Não encontrado." });
  }
  seguinte();
});

app.use("/uploads", express.static(DIR_UPLOADS, { maxAge: "1h" }));

app.get("/api/estado", function (pedido, resposta) {
  resposta.json({ ok: true, modo: "servidor", total: lerAnuncios().length });
});

app.get("/api/anuncios", function (pedido, resposta) {
  var lista = lerAnuncios().slice().sort(function (a, b) {
    return String(b.criadoEm || "").localeCompare(String(a.criadoEm || ""));
  });
  var autor = texto(pedido.query.autor, 120).toLowerCase();
  if (autor) lista = lista.filter(function (a) { return String(a.autorEmail || "").toLowerCase() === autor; });
  resposta.json(lista);
});

app.get("/api/anuncios/:id", function (pedido, resposta) {
  var anuncio = lerAnuncios().find(function (a) { return a.id === pedido.params.id; });
  if (!anuncio) return resposta.status(404).json({ ok: false, erro: "Anúncio não encontrado." });
  resposta.json(anuncio);
});

app.post("/api/anuncios", carregamento.array("fotos", 8), function (pedido, resposta) {
  var dados;
  try {
    dados = lerDadosDoPedido(pedido);
  } catch (erro) {
    return resposta.status(400).json({ ok: false, erro: "Dados inválidos." });
  }
  var erro = validar(dados);
  if (erro) return resposta.status(400).json({ ok: false, erro: erro });

  var lista = lerAnuncios();
  var id = idAnuncio();
  var agora = new Date().toISOString();
  var anuncio = Object.assign({}, dados, {
    id: id,
    fotos: guardarFicheiros(pedido.files, id),
    criadoEm: agora,
    atualizadoEm: agora
  });
  lista.push(anuncio);
  guardarAnuncios(lista);
  resposta.status(201).json(anuncio);
});

app.put("/api/anuncios/:id", carregamento.array("fotos", 8), function (pedido, resposta) {
  var lista = lerAnuncios();
  var anuncio = lista.find(function (a) { return a.id === pedido.params.id; });
  if (!anuncio) return resposta.status(404).json({ ok: false, erro: "Anúncio não encontrado." });

  var dados;
  try {
    dados = lerDadosDoPedido(pedido);
  } catch (erro) {
    return resposta.status(400).json({ ok: false, erro: "Dados inválidos." });
  }
  var erro = validar(dados);
  if (erro) return resposta.status(400).json({ ok: false, erro: erro });

  var manter = [];
  try { manter = JSON.parse(pedido.body.manter || "[]"); } catch (e) { manter = []; }
  manter = (Array.isArray(manter) ? manter : []).filter(function (src) {
    return (anuncio.fotos || []).some(function (f) { return f.src === src; });
  });

  (anuncio.fotos || []).forEach(function (f) {
    if (f.src && manter.indexOf(f.src) < 0) apagarFicheiro(f.src);
  });

  var antigas = (anuncio.fotos || []).filter(function (f) { return manter.indexOf(f.src) >= 0; });
  anuncio.titulo = dados.titulo;
  anuncio.modelo = dados.modelo;
  anuncio.ano = dados.ano;
  anuncio.km = dados.km;
  anuncio.preco = dados.preco;
  anuncio.distrito = dados.distrito;
  anuncio.descricao = dados.descricao;
  anuncio.estado = dados.estado;
  anuncio.fotos = antigas.concat(guardarFicheiros(pedido.files, anuncio.id));
  anuncio.atualizadoEm = new Date().toISOString();
  guardarAnuncios(lista);
  resposta.json(anuncio);
});

app.patch("/api/anuncios/:id/estado", function (pedido, resposta) {
  var lista = lerAnuncios();
  var anuncio = lista.find(function (a) { return a.id === pedido.params.id; });
  if (!anuncio) return resposta.status(404).json({ ok: false, erro: "Anúncio não encontrado." });
  var estado = String((pedido.body && pedido.body.estado) || "");
  if (ESTADOS.indexOf(estado) < 0) return resposta.status(400).json({ ok: false, erro: "Estado inválido." });
  anuncio.estado = estado;
  anuncio.atualizadoEm = new Date().toISOString();
  guardarAnuncios(lista);
  resposta.json(anuncio);
});

app.delete("/api/anuncios/:id", function (pedido, resposta) {
  var lista = lerAnuncios();
  var anuncio = lista.find(function (a) { return a.id === pedido.params.id; });
  if (!anuncio) return resposta.status(404).json({ ok: false, erro: "Anúncio não encontrado." });
  (anuncio.fotos || []).forEach(function (f) { apagarFicheiro(f.src); });
  guardarAnuncios(lista.filter(function (a) { return a.id !== anuncio.id; }));
  resposta.json({ ok: true, id: anuncio.id });
});

app.use("/api", function (pedido, resposta) {
  resposta.status(404).json({ ok: false, erro: "Rota de API desconhecida." });
});

/* Site estático (mesma origem → /api funciona sem CORS). */
app.use(express.static(RAIZ, { extensions: ["html"], index: "index.html" }));

app.use(function (erro, pedido, resposta, seguinte) {
  console.error(erro && erro.message ? erro.message : erro);
  resposta.status(500).json({ ok: false, erro: "Erro no servidor." });
});

app.listen(PORTA, function () {
  console.log("");
  console.log("  CARF — servidor local (Express)");
  console.log("  Site:  http://localhost:" + PORTA);
  console.log("  API:   http://localhost:" + PORTA + "/api/estado");
  console.log("  Dados: " + DIR_DADOS);
  console.log("  Fotos: " + DIR_UPLOADS);
  console.log("  (Este servidor não é usado pela Vercel.)");
  console.log("");
});
