/* CARF — fotos dos anúncios (IndexedDB, sem servidor)
   As imagens são comprimidas no navegador antes de serem guardadas.
   Metadados dos anúncios ficam em localStorage; os ficheiros ficam aqui. */
(function (global) {
  "use strict";

  var NOME_BD = "carf-anuncios";
  var LOJA = "fotos";
  var VERSAO = 1;
  var cache = {};
  var bdPromessa = null;

  function abrir() {
    if (bdPromessa) return bdPromessa;
    bdPromessa = new Promise(function (ok, falha) {
      if (!global.indexedDB) {
        falha(new Error("Este navegador não suporta IndexedDB. As fotos não podem ser guardadas."));
        return;
      }
      var pedido = global.indexedDB.open(NOME_BD, VERSAO);
      pedido.onupgradeneeded = function () {
        var bd = pedido.result;
        if (!bd.objectStoreNames.contains(LOJA)) {
          bd.createObjectStore(LOJA, { keyPath: "id" });
        }
      };
      pedido.onsuccess = function () { ok(pedido.result); };
      pedido.onerror = function () { falha(pedido.error || new Error("Não foi possível abrir o armazenamento de fotos.")); };
    });
    return bdPromessa;
  }

  function novoId() {
    return "f_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function guardar(id, blob) {
    return abrir().then(function (bd) {
      return new Promise(function (ok, falha) {
        var tx = bd.transaction(LOJA, "readwrite");
        tx.objectStore(LOJA).put({ id: id, blob: blob, em: Date.now() });
        tx.oncomplete = function () { ok(id); };
        tx.onerror = function () { falha(tx.error || new Error("Não foi possível guardar a foto.")); };
      });
    });
  }

  function obter(id) {
    return abrir().then(function (bd) {
      return new Promise(function (ok, falha) {
        var pedido = bd.transaction(LOJA, "readonly").objectStore(LOJA).get(id);
        pedido.onsuccess = function () { ok(pedido.result ? pedido.result.blob : null); };
        pedido.onerror = function () { falha(pedido.error || new Error("Não foi possível ler a foto.")); };
      });
    });
  }

  function apagar(id) {
    return abrir().then(function (bd) {
      return new Promise(function (ok, falha) {
        var tx = bd.transaction(LOJA, "readwrite");
        tx.objectStore(LOJA).delete(id);
        tx.oncomplete = function () { ok(true); };
        tx.onerror = function () { falha(tx.error || new Error("Não foi possível apagar a foto.")); };
      });
    }).then(function (r) {
      if (cache[id]) { URL.revokeObjectURL(cache[id]); delete cache[id]; }
      return r;
    });
  }

  function apagarVarias(ids) {
    return Promise.all((ids || []).map(function (id) { return apagar(id); }));
  }

  /* Redimensiona e converte para JPEG para poupar espaço. */
  function comprimir(ficheiro, maximo, qualidade) {
    maximo = maximo || 1400;
    qualidade = qualidade || 0.78;
    return new Promise(function (ok, falha) {
      if (!ficheiro || !/^image\//.test(ficheiro.type || "")) {
        falha(new Error("O ficheiro “" + (ficheiro && ficheiro.name ? ficheiro.name : "?") + "” não é uma imagem."));
        return;
      }
      var url = URL.createObjectURL(ficheiro);
      var img = new Image();
      img.onload = function () {
        var largura = img.naturalWidth || img.width;
        var altura = img.naturalHeight || img.height;
        var escala = Math.min(1, maximo / Math.max(largura, altura));
        var w = Math.max(1, Math.round(largura * escala));
        var h = Math.max(1, Math.round(altura * escala));
        var tela = document.createElement("canvas");
        tela.width = w;
        tela.height = h;
        var ctx = tela.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        tela.toBlob(function (blob) {
          if (blob) ok(blob);
          else falha(new Error("Não foi possível processar a imagem."));
        }, "image/jpeg", qualidade);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        falha(new Error("Imagem inválida: " + ficheiro.name));
      };
      img.src = url;
    });
  }

  /* URL temporário para mostrar a foto (reutiliza o mesmo por id). */
  function url(id) {
    if (!id) return Promise.resolve(null);
    if (cache[id]) return Promise.resolve(cache[id]);
    return obter(id).then(function (blob) {
      if (!blob) return null;
      if (!cache[id]) cache[id] = URL.createObjectURL(blob);
      return cache[id];
    }).catch(function () { return null; });
  }

  function libertarTudo() {
    Object.keys(cache).forEach(function (id) { URL.revokeObjectURL(cache[id]); delete cache[id]; });
  }

  global.CARFFotos = {
    novoId: novoId,
    guardar: guardar,
    obter: obter,
    apagar: apagar,
    apagarVarias: apagarVarias,
    comprimir: comprimir,
    url: url,
    libertarTudo: libertarTudo
  };
})(window);
