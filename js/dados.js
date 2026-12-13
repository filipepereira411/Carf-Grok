/* CARF — camada de dados dos anúncios.
   Deteta se o servidor local (Express, server.js) está a responder em /api/estado:
   - modo "servidor": anúncios e fotos no disco (dados/ e uploads/), partilhados na rede local;
   - modo "local": fallback sem backend (localStorage + IndexedDB), como até aqui.
   Todas as operações devolvem Promises, para as páginas funcionarem igual nos dois modos. */
(function (global) {
  "use strict";

  var modo = "local";
  var promessaDeteccao = null;

  function detetar() {
    if (promessaDeteccao) return promessaDeteccao;
    var protocolo = global.location ? global.location.protocol : "";
    if (!global.fetch || (protocolo !== "http:" && protocolo !== "https:")) {
      promessaDeteccao = Promise.resolve("local");
      return promessaDeteccao;
    }
    /* O /api/estado não existe na Vercel (site estático): se falhar, fica "local". */
    var controlo = global.AbortController ? new global.AbortController() : null;
    var temporizador = null;
    if (controlo) temporizador = global.setTimeout(function () { controlo.abort(); }, 2500);

    promessaDeteccao = global.fetch("/api/estado", {
      headers: { Accept: "application/json" },
      signal: controlo ? controlo.signal : undefined
    }).then(function (resposta) {
      if (!resposta.ok) return null;
      return resposta.json();
    }).then(function (corpo) {
      if (corpo && corpo.ok && corpo.modo === "servidor") modo = "servidor";
      return modo;
    }).catch(function () {
      return "local";
    }).then(function (resultado) {
      if (temporizador) global.clearTimeout(temporizador);
      return resultado;
    });

    return promessaDeteccao;
  }

  function pedirApi(caminho, opcoes) {
    return global.fetch(caminho, opcoes).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (corpo) {
        if (!resposta.ok) {
          var erro = new Error((corpo && corpo.erro) || ("O servidor respondeu " + resposta.status + "."));
          erro.status = resposta.status;
          throw erro;
        }
        return corpo;
      });
    });
  }

  function semear() {
    return detetar().then(function (m) {
      if (m === "local" && global.CARFAnuncios) global.CARFAnuncios.semear();
      return m;
    });
  }

  function listar() {
    return detetar().then(function (m) {
      if (m === "servidor") return pedirApi("/api/anuncios");
      return global.CARFAnuncios.publicados();
    });
  }

  function doAutor(email) {
    var alvo = String(email || "").toLowerCase();
    return listar().then(function (lista) {
      return lista.filter(function (a) { return String(a.autorEmail || "").toLowerCase() === alvo; });
    });
  }

  function obter(id) {
    if (!id) return Promise.resolve(null);
    return detetar().then(function (m) {
      if (m === "servidor") {
        return pedirApi("/api/anuncios/" + encodeURIComponent(id)).catch(function (erro) {
          if (erro && erro.status === 404) return null;
          throw erro;
        });
      }
      return global.CARFAnuncios.obter(id);
    });
  }

  function fotoUrl(foto) {
    if (!foto) return Promise.resolve(null);
    if (foto.src) return Promise.resolve(foto.src);
    return global.CARFFotos ? global.CARFFotos.url(foto.id) : Promise.resolve(null);
  }

  function metadados(fotos) {
    return (fotos || []).slice(0, 8).map(function (f, i) {
      var meta = { tipo: f.tipo || "image/jpeg", nome: f.nome || ("foto-" + (i + 1) + ".jpg") };
      if (f.src) meta.src = f.src;
      else meta.id = f.id;
      return meta;
    });
  }

  /* No modo local as fotos novas vão para o IndexedDB antes de gravar os metadados. */
  function guardarFotosLocais(fotos) {
    var novas = (fotos || []).filter(function (f) { return f.blob && !f.guardada; });
    return Promise.all(novas.map(function (f) {
      if (!f.id) f.id = global.CARFFotos.novoId();
      return global.CARFFotos.guardar(f.id, f.blob).then(function () { f.guardada = true; });
    }));
  }

  function formulario(dados, fotos, manter) {
    var corpo = new FormData();
    corpo.append("dados", JSON.stringify(dados));
    if (manter) corpo.append("manter", JSON.stringify(manter));
    (fotos || []).forEach(function (f, i) {
      if (!f.blob) return;
      corpo.append("fotos", f.blob, f.nome || ("foto-" + (i + 1) + ".jpg"));
    });
    return corpo;
  }

  function dadosComAutor(dados, conta) {
    var copia = {};
    Object.keys(dados || {}).forEach(function (chave) { copia[chave] = dados[chave]; });
    if (conta) {
      copia.autorNome = conta.nome || copia.autorNome || "Cliente CARF";
      copia.autorEmail = String(conta.email || "").toLowerCase();
    }
    return copia;
  }

  function criar(dados, conta, fotos) {
    return detetar().then(function (m) {
      if (m === "servidor") {
        return pedirApi("/api/anuncios", {
          method: "POST",
          body: formulario(dadosComAutor(dados, conta), fotos)
        });
      }
      return guardarFotosLocais(fotos).then(function () {
        return global.CARFAnuncios.criar(dados, conta, metadados(fotos));
      });
    });
  }

  function atualizar(id, dados, fotos) {
    return detetar().then(function (m) {
      if (m === "servidor") {
        var manter = (fotos || []).filter(function (f) { return f.src; }).map(function (f) { return f.src; });
        return pedirApi("/api/anuncios/" + encodeURIComponent(id), {
          method: "PUT",
          body: formulario(dadosComAutor(dados, null), fotos, manter)
        });
      }
      var antes = global.CARFAnuncios.obter(id);
      var idsAntes = ((antes && antes.fotos) || []).map(function (f) { return f.id; }).filter(Boolean);
      return guardarFotosLocais(fotos).then(function () {
        var item = global.CARFAnuncios.atualizar(id, dados, metadados(fotos));
        var idsAgora = metadados(fotos).map(function (f) { return f.id; }).filter(Boolean);
        var removidas = idsAntes.filter(function (idFoto) { return idsAgora.indexOf(idFoto) < 0; });
        if (removidas.length) global.CARFFotos.apagarVarias(removidas);
        return item;
      });
    });
  }

  function mudarEstado(id, estado) {
    return detetar().then(function (m) {
      if (m === "servidor") {
        return pedirApi("/api/anuncios/" + encodeURIComponent(id) + "/estado", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ estado: estado })
        });
      }
      return global.CARFAnuncios.mudarEstado(id, estado);
    });
  }

  function remover(id) {
    return detetar().then(function (m) {
      if (m === "servidor") return pedirApi("/api/anuncios/" + encodeURIComponent(id), { method: "DELETE" });
      return global.CARFAnuncios.remover(id);
    });
  }

  function modoAtual() { return modo; }

  function descricaoModo() {
    return modo === "servidor"
      ? "Servidor local ligado: anúncios e fotos ficam no disco do computador que corre o server.js."
      : "Sem servidor: anúncios e fotos ficam só neste navegador (localStorage + IndexedDB).";
  }

  global.CARFDados = {
    pronto: detetar(),
    detetar: detetar,
    modo: modoAtual,
    descricaoModo: descricaoModo,
    semear: semear,
    listar: listar,
    doAutor: doAutor,
    obter: obter,
    criar: criar,
    atualizar: atualizar,
    mudarEstado: mudarEstado,
    remover: remover,
    fotoUrl: fotoUrl,
    estadoDoServidor: function () { return detetar().then(function (m) { return m === "servidor"; }); }
  };
})(window);
