/* MOTOR DE E-COMMERCE & VENDAS — MOD CARIOCA */
(function () {
  "use strict";

  var CFG = window.LOJA_CONFIG || {};
  var PRODUTOS = window.PRODUTOS || [];
  var CART_KEY = "mc-sacola-v1";

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  function money(v) {
    return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  /* ---------- Estado da Sacola ---------- */
  var cart = [];
  try {
    var saved = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    if (Array.isArray(saved)) cart = saved;
  } catch (e) {}

  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    atualizarBadge();
  }

  function atualizarBadge() {
    var totalQtd = cart.reduce(function (acc, it) { return acc + it.qtd; }, 0);
    var b = $("#cartN");
    if (b) b.textContent = String(totalQtd);
  }

  function findProduto(id) {
    for (var i = 0; i < PRODUTOS.length; i++) {
      if (PRODUTOS[i].id === id) return PRODUTOS[i];
    }
    return null;
  }

  function adicionar(id, tam, cor, qtd) {
    var p = findProduto(id);
    if (!p) return;
    qtd = Math.max(1, qtd || 1);
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].id === id && cart[i].tam === tam && cart[i].cor === cor) {
        cart[i].qtd += qtd;
        saveCart();
        return;
      }
    }
    cart.push({
      id: p.id,
      nome: p.nome,
      preco: p.preco,
      foto: (p.fotos && p.fotos[0]) || "",
      tam: tam || (p.tamanhos && p.tamanhos[0]) || "U",
      cor: cor || (p.cores && p.cores[0]) || "Padrão",
      qtd: qtd
    });
    saveCart();
  }

  function alterarQtd(idx, delta) {
    if (!cart[idx]) return;
    cart[idx].qtd += delta;
    if (cart[idx].qtd <= 0) cart.splice(idx, 1);
    saveCart();
    renderCart();
  }

  function calcularTotais() {
    var subtotal = cart.reduce(function (acc, it) { return acc + it.preco * it.qtd; }, 0);
    var gratisAcima = Number(CFG.freteGratisAcimaDe || 199.90);
    var frete = subtotal === 0 ? 0 : (subtotal >= gratisAcima ? 0 : Number(CFG.fretePadrao || 18.90));
    return { subtotal: subtotal, frete: frete, total: subtotal + frete, gratisAcima: gratisAcima };
  }

  /* ---------- Sacola Modal ---------- */
  function abrirCart() {
    renderCart();
    var dlg = $("#dlgCart");
    if (dlg && !dlg.open) dlg.showModal();
  }

  function renderCart() {
    var body = $("#cartBody");
    if (!body) return;
    if (!cart.length) {
      body.innerHTML =
        '<h2>Sua sacola</h2>' +
        '<p style="margin:1.2rem 0">Sua sacola está vazia. Escolha um modelo exclusivo da Mod Carioca na vitrine!</p>' +
        '<button type="button" class="btn btn-accent" data-close>Explorar coleção</button>';
      return;
    }

    var t = calcularTotais();
    var faltaGratis = Math.max(0, t.gratisAcima - t.subtotal);

    var itensHtml = cart.map(function (it, idx) {
      var mono = esc((it.nome || "MC").slice(0, 2).toUpperCase());
      var media = it.foto
        ? '<img src="' + esc(it.foto) + '" alt="" onerror="this.remove()">'
        : mono;
      return (
        '<div class="item">' +
          '<div class="item-badge">' + media + '</div>' +
          '<div>' +
            '<strong>' + esc(it.nome) + '</strong>' +
            '<small>Cor: ' + esc(it.cor) + ' · Tam: ' + esc(it.tam) + '</small>' +
            '<small>' + money(it.preco) + ' cada</small>' +
          '</div>' +
          '<div class="stp">' +
            '<button type="button" data-step="' + idx + '" data-d="-1" aria-label="Diminuir">−</button>' +
            '<b>' + it.qtd + '</b>' +
            '<button type="button" data-step="' + idx + '" data-d="1" aria-label="Aumentar">+</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    body.innerHTML =
      '<h2>Sua sacola (' + cart.reduce(function (a, b) { return a + b.qtd; }, 0) + ')</h2>' +
      (faltaGratis > 0
        ? '<p class="hint">Faltam <strong>' + money(faltaGratis) + '</strong> para ganhar <strong>Frete Grátis</strong>!</p>'
        : '<p class="hint" style="color:#0f8a4b;font-weight:700">Parabéns! Você ganhou Frete Grátis direto da fábrica.</p>') +
      '<div>' + itensHtml + '</div>' +
      '<div class="tot"><span>Total estimado</span><b>' + money(t.total) + '</b></div>' +
      '<div class="panel-actions">' +
        '<button type="button" class="btn btn-accent" id="goCheckoutBtn">Finalizar compra</button>' +
        '<button type="button" class="btn ghost" id="quickZapCartBtn">Pedir pelo WhatsApp</button>' +
      '</div>';
  }

  /* ---------- Checkout, Pix & WhatsApp ---------- */
  function abrirCheckout() {
    var dCart = $("#dlgCart");
    if (dCart && dCart.open) dCart.close();
    if (!cart.length) {
      abrirCart();
      return;
    }
    renderResumoCheckout();
    var dlg = $("#dlgCheck");
    if (dlg && !dlg.open) dlg.showModal();
  }

  function renderResumoCheckout() {
    var box = $("#resumo");
    if (!box) return;
    var t = calcularTotais();
    var linhas = cart.map(function (it) {
      return '<div><span>' + it.qtd + 'x ' + esc(it.nome) + ' (' + esc(it.cor) + ', ' + esc(it.tam) + ')</span><b>' + money(it.preco * it.qtd) + '</b></div>';
    }).join("");
    linhas += '<div><span>Frete</span><b>' + (t.frete === 0 ? "Grátis" : money(t.frete)) + '</b></div>';
    linhas += '<div class="t"><span>Total do pedido</span><b>' + money(t.total) + '</b></div>';
    box.innerHTML = linhas;
  }

  /* Gerador de Payload EMV Pix + QR SVG */
  function crc16(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xFFFF;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function emvField(id, val) {
    var len = String(val.length).padStart(2, "0");
    return id + len + val;
  }

  function gerarPayloadPix(valor, txid) {
    var chave = String(CFG.pixChave || "21982814880");
    var nome = String(CFG.pixTitular || "MOD CARIOCA").slice(0, 25);
    var cidade = String(CFG.pixCidade || "RIO DE JANEIRO").slice(0, 15);
    var gui = emvField("00", "br.gov.bcb.pix") + emvField("01", chave);
    var payload =
      emvField("00", "01") +
      emvField("26", gui) +
      emvField("52", "0000") +
      emvField("53", "986") +
      emvField("54", Number(valor).toFixed(2)) +
      emvField("58", "BR") +
      emvField("59", nome) +
      emvField("60", cidade) +
      emvField("62", emvField("05", txid || "MODCARIOCA")) +
      "6304";
    return payload + crc16(payload);
  }

  function montarMensagemWhatsApp(dados, pedidoId, pagamentoLabel) {
    var t = calcularTotais();
    var linhas = [
      "Olá *Mod Carioca*! Acabei de montar meu pedido no site:",
      "",
      "*Pedido:* #" + pedidoId,
      "*Cliente:* " + dados.nome,
      "*Telefone:* " + dados.telefone,
      "*Pagamento:* " + pagamentoLabel,
      "",
      "*Peças escolhidas:*"
    ];
    cart.forEach(function (it) {
      linhas.push("• " + it.qtd + "x " + it.nome + " | Cor: " + it.cor + " | Tam: " + it.tam + " — " + money(it.preco * it.qtd));
    });
    linhas.push("");
    linhas.push("*Subtotal:* " + money(t.subtotal));
    linhas.push("*Frete:* " + (t.frete === 0 ? "Grátis" : money(t.frete)));
    linhas.push("*Total:* " + money(t.total));
    if (dados.rua) {
      linhas.push("");
      linhas.push("*Entrega:* " + dados.rua + ", " + dados.numero + (dados.complemento ? " - " + dados.complemento : "") + " - " + dados.bairro + ", " + dados.cidade + "/" + dados.uf + " (CEP " + dados.cep + ")");
    }
    return "https://wa.me/" + (CFG.whatsappNumero || "5521982814880") + "?text=" + encodeURIComponent(linhas.join("\n"));
  }

  function validarCPF(cpf) {
    cpf = String(cpf || "").replace(/\D/g, "");
    if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
    var s = 0, r;
    for (var i = 1; i <= 9; i++) s += parseInt(cpf.substring(i - 1, i), 10) * (11 - i);
    r = (s * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    if (r !== parseInt(cpf.substring(9, 10), 10)) return false;
    s = 0;
    for (var j = 1; j <= 10; j++) s += parseInt(cpf.substring(j - 1, j), 10) * (12 - j);
    r = (s * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    return r === parseInt(cpf.substring(10, 11), 10);
  }

  function bindCheckoutForm() {
    var form = $("#form");
    if (!form) return;

    /* Máscaras de CPF, Telefone e CEP */
    form.cpf.addEventListener("input", function () {
      var v = this.value.replace(/\D/g, "").slice(0, 11);
      v = v.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
      this.value = v;
    });

    form.telefone.addEventListener("input", function () {
      var v = this.value.replace(/\D/g, "").slice(0, 11);
      if (v.length > 6) v = v.replace(/^(\d{2})(\d{5})(\d{0,4}).*/, "($1) $2-$3");
      else if (v.length > 2) v = v.replace(/^(\d{2})(\d{0,5})/, "($1) $2");
      this.value = v;
    });

    form.cep.addEventListener("input", function () {
      var v = this.value.replace(/\D/g, "").slice(0, 8);
      if (v.length > 5) v = v.replace(/^(\d{5})(\d{0,3})/, "$1-$2");
      this.value = v;
      if (v.replace(/\D/g, "").length === 8) {
        fetch("https://viacep.com.br/ws/" + v.replace(/\D/g, "") + "/json/")
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d.erro) {
              if (d.logradouro) form.rua.value = d.logradouro;
              if (d.bairro) form.bairro.value = d.bairro;
              if (d.localidade) form.cidade.value = d.localidade;
              if (d.uf) form.uf.value = d.uf;
            }
          })
          .catch(function () {});
      }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = $("#erro");
      err.textContent = "";

      if (form.hp && form.hp.value) return;
      var fd = new FormData(form);
      var dados = {
        nome: String(fd.get("nome") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        cpf: String(fd.get("cpf") || "").trim(),
        telefone: String(fd.get("telefone") || "").trim(),
        cep: String(fd.get("cep") || "").trim(),
        numero: String(fd.get("numero") || "").trim(),
        rua: String(fd.get("rua") || "").trim(),
        complemento: String(fd.get("complemento") || "").trim(),
        bairro: String(fd.get("bairro") || "").trim(),
        cidade: String(fd.get("cidade") || "").trim(),
        uf: String(fd.get("uf") || "").trim().toUpperCase(),
        pagamento: String(fd.get("pagamento") || "pix"),
        ok: fd.get("ok")
      };

      if (dados.nome.length < 3) { err.textContent = "Informe seu nome completo."; return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) { err.textContent = "Informe um e-mail válido."; return; }
      if (!validarCPF(dados.cpf)) { err.textContent = "CPF inválido. Verifique os números digitados."; return; }
      if (dados.telefone.replace(/\D/g, "").length < 10) { err.textContent = "Informe um telefone/WhatsApp válido."; return; }
      if (dados.cep.replace(/\D/g, "").length !== 8 || !dados.rua || !dados.numero || !dados.bairro || !dados.cidade) {
        err.textContent = "Preencha o endereço completo de entrega.";
        return;
      }
      if (!dados.ok) { err.textContent = "Marque a caixa de autorização para concluir o pedido."; return; }

      var pedidoId = "MC" + String(Date.now()).slice(-6);
      var t = calcularTotais();
      var mapPag = { pix: "Pix", credito: "Cartão de Crédito", debito: "Cartão de Débito", whatsapp: "Combinar no WhatsApp" };
      var zapUrl = montarMensagemWhatsApp(dados, pedidoId, mapPag[dados.pagamento] || "Pix");
      var pixCode = gerarPayloadPix(t.total, pedidoId);

      var body = $("#checkBody");
      body.innerHTML =
        '<div class="pix-box">' +
          '<span class="eyebrow">Pedido #' + pedidoId + ' registrado</span>' +
          '<h2>Obrigada, ' + esc(dados.nome.split(" ")[0]) + '!</h2>' +
          '<p>Valor total: <strong>' + money(t.total) + '</strong> (' + esc(mapPag[dados.pagamento]) + ')</p>' +
          (dados.pagamento === "pix"
            ? '<p>Copie o código <strong>Pix Copia e Cola</strong> abaixo e pague no aplicativo do seu banco:</p>' +
              '<textarea id="cola" rows="3" readonly>' + esc(pixCode) + '</textarea>' +
              '<div class="pix-actions">' +
                '<button type="button" class="btn btn-accent" id="copyPixBtn">Copiar código Pix</button>' +
                '<a class="btn ghost" href="' + esc(zapUrl) + '" target="_blank" rel="noopener">Enviar comprovante no WhatsApp</a>' +
              '</div>'
            : '<p>Clique abaixo para enviar seu pedido completo diretamente para a equipe da <strong>Mod Carioca</strong> no WhatsApp e finalizar o pagamento:</p>' +
              '<div class="pix-actions">' +
                '<a class="btn btn-accent" href="' + esc(zapUrl) + '" target="_blank" rel="noopener">Finalizar no WhatsApp (21) 98281-4880</a>' +
              '</div>') +
        '</div>';

      var copyBtn = $("#copyPixBtn");
      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          var ta = $("#cola");
          if (ta) {
            ta.select();
            try { navigator.clipboard.writeText(ta.value); } catch (e) { document.execCommand("copy"); }
            copyBtn.textContent = "Código Pix copiado ✓";
          }
        });
      }

      cart = [];
      saveCart();
    });
  }

  /* ---------- Filtros, Busca & Ordenação ---------- */
  var filtroCat = "Todas";
  var termoBusca = "";
  var ordem = "novos";

  function renderCategorias() {
    var host = $("#cats");
    if (!host) return;
    var cats = ["Todas"];
    PRODUTOS.forEach(function (p) {
      if (p.categoria && cats.indexOf(p.categoria) < 0) cats.push(p.categoria);
    });
    host.innerHTML = cats.map(function (c) {
      return '<button type="button" class="chip" data-cat="' + esc(c) + '" aria-pressed="' + (c === filtroCat) + '">' + esc(c) + '</button>';
    }).join("");
  }

  function aplicarFiltros() {
    var q = termoBusca.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    var filtrados = PRODUTOS.filter(function (p) {
      if (filtroCat !== "Todas" && p.categoria !== filtroCat) return false;
      if (!q) return true;
      var hay = (p.nome + " " + p.categoria + " " + p.descricao + " " + (p.cores || []).join(" "))
        .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return hay.indexOf(q) >= 0;
    });

    if (ordem === "menor") filtrados.sort(function (a, b) { return a.preco - b.preco; });
    else if (ordem === "maior") filtrados.sort(function (a, b) { return b.preco - a.preco; });
    else filtrados.sort(function (a, b) { return (b.novo ? 1 : 0) - (a.novo ? 1 : 0); });

    if (window.Vitrine) window.Vitrine.render(filtrados);
  }

  /* ---------- Efeitos Visuais (Tema, Partículas, Tilt & Reveal) ---------- */
  function initUI() {
    var rodape = $("#rodape");
    if (rodape) {
      rodape.textContent = "© " + new Date().getFullYear() + " " + (CFG.nome || "Mod Carioca") + " — Modelos Exclusivos & Fábrica Própria · " + (CFG.cidade || "Rio de Janeiro - RJ");
    }

    var themeBtn = $(".theme");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        var cur = document.documentElement.dataset.theme === "light" ? "rosa" : "light";
        document.documentElement.dataset.theme = cur;
        try { localStorage.setItem("mc-theme", cur); } catch (e) {}
      });
    }

    var cartBtn = $("#cartBtn");
    if (cartBtn) cartBtn.addEventListener("click", abrirCart);

    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) {
        var d = e.target.closest("dialog");
        if (d && d.open) d.close();
      }
      var stepBtn = e.target.closest("[data-step]");
      if (stepBtn) {
        alterarQtd(+stepBtn.dataset.step, +stepBtn.dataset.d);
      }
      if (e.target.closest("#goCheckoutBtn")) {
        abrirCheckout();
      }
      if (e.target.closest("#quickZapCartBtn")) {
        var url = montarMensagemWhatsApp({ nome: "Cliente pelo Site", telefone: "" }, "MC" + String(Date.now()).slice(-5), "Atendimento WhatsApp");
        window.open(url, "_blank", "noopener");
      }
      var catBtn = e.target.closest("[data-cat]");
      if (catBtn) {
        filtroCat = catBtn.dataset.cat;
        renderCategorias();
        aplicarFiltros();
      }
    });

    var searchInput = $("#q");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        termoBusca = this.value.trim();
        aplicarFiltros();
      });
    }

    var ordSelect = $("#ord");
    if (ordSelect) {
      ordSelect.addEventListener("change", function () {
        ordem = this.value;
        aplicarFiltros();
      });
    }

    /* Animação suave de entrada das seções */
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) en.target.classList.add("in");
      });
    }, { threshold: 0.1 });
    $$(".reveal").forEach(function (el) { io.observe(el); });

    /* Partículas douradas e pérola no Hero */
    var cv = $("#heroParticles");
    if (cv && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      var ctx = cv.getContext("2d");
      var pts = [];
      var resize = function () { cv.width = cv.offsetWidth; cv.height = cv.offsetHeight; };
      resize();
      window.addEventListener("resize", resize);
      for (var i = 0; i < 34; i++) {
        pts.push({
          x: Math.random() * cv.width,
          y: Math.random() * cv.height,
          r: 1 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 0.35,
          vy: -0.15 - Math.random() * 0.4,
          gold: i % 3 === 0
        });
      }
      (function tick() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        pts.forEach(function (p) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < 0) p.y = cv.height;
          if (p.x < 0) p.x = cv.width;
          if (p.x > cv.width) p.x = 0;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.gold ? "rgba(255,209,102,0.55)" : "rgba(255,255,255,0.45)";
          ctx.fill();
        });
        requestAnimationFrame(tick);
      })();
    }
  }

  /* Exposição global exigida pela vitrine3d.js */
  window.LojaCore = {
    money: money,
    adicionar: adicionar,
    abrirCheckout: abrirCheckout,
    abrirCart: abrirCart
  };

  atualizarBadge();
  renderCategorias();
  bindCheckoutForm();
  initUI();
  aplicarFiltros();
})();
