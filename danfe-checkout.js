/* ==========================================================================
   QR CODE PIX + DANFE PERSONALIZADA MOOD CARIOCA + ENVIO AUTOMÁTICO POR E-MAIL
   Integrado com qrcode.js e Google Apps Script
   ========================================================================== */
(function () {
  "use strict";

  /* Configurações da Loja Mood Carioca (edite conforme seus dados reais) */
  var LOJA_DANFE = {
    nome: "MOOD CARIOCA CONFECÇÕES E ATELIÊ LTDA",
    fantasia: "MOOD CARIOCA",
    cnpj: "54.892.310/0001-42",
    ie: "87.412.905",
    endereco: "Polo de Moda Feminina · Rio de Janeiro, RJ",
    whatsapp: "(21) 98281-4880",
    instagram: "@mood_carioca",
    emailLoja: "contato@moodcarioca.com.br",
    chavePix: "+5521982814880",
    cidadePix: "RIO DE JANEIRO",
    /* Cole aqui a URL /exec do seu Google Apps Script para envio real de e-mail com PDF */
    appsScriptUrl: (window.CONFIG && window.CONFIG.appsScriptUrl) || ""
  };

  /* ---------- Gerador de Payload Pix EMVCo com CRC16 ---------- */
  function crc16Pix(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      }
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, "0");
  }

  function emvTag(id, val) {
    var s = String(val);
    return id + String(s.length).padStart(2, "0") + s;
  }

  function gerarPayloadPix(valor, txid) {
    var gui = emvTag("00", "br.gov.bcb.pix");
    var chave = emvTag("01", LOJA_DANFE.chavePix);
    var mai = emvTag("26", gui + chave);
    var nome = LOJA_DANFE.fantasia.slice(0, 25);
    var cidade = LOJA_DANFE.cidadePix.slice(0, 15);
    var amt = Number(valor || 0).toFixed(2);
    var cleanTx = String(txid || "MOODCARIOCA").replace(/[^a-zA-Z0-9]/g, "").slice(0, 25) || "MOODCARIOCA";

    var payload =
      emvTag("00", "01") +
      mai +
      emvTag("52", "0000") +
      emvTag("53", "986") +
      emvTag("54", amt) +
      emvTag("58", "BR") +
      emvTag("59", nome) +
      emvTag("60", cidade) +
      emvTag("62", emvTag("05", cleanTx)) +
      "6304";

    return payload + crc16Pix(payload);
  }

  /* ---------- Renderiza QR Code usando seu arquivo qrcode.js ---------- */
  function criarQrSvg(texto, cellSize) {
    if (typeof window.qrcode !== "function") return "";
    var qr = window.qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    return qr.createSvgTag(cellSize || 4, 2);
  }

  /* ---------- Gera Chave de Acesso 44 dígitos e HTML da DANFE ---------- */
  function gerarChaveAcesso() {
    var base = "332612" + LOJA_DANFE.cnpj.replace(/\D/g, "") + "55001";
    while (base.length < 44) base += Math.floor(Math.random() * 10);
    return base.slice(0, 44).replace(/(\d{4})(?=\d)/g, "$1 ").trim();
  }

  function formatMoney(v) {
    return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function montarHtmlDanfe(pedido, qrDanfeSvg) {
    var rows = pedido.itens.map(function (it, idx) {
      var sub = it.preco * it.qtd;
      return (
        "<tr>" +
          "<td>00" + (idx + 1) + "</td>" +
          "<td><strong>" + it.nome + "</strong>" + (it.cor || it.tam ? " (" + [it.cor, it.tam].filter(Boolean).join(" · ") + ")" : "") + "</td>" +
          "<td>" + it.qtd + "</td>" +
          "<td>" + formatMoney(it.preco) + "</td>" +
          "<td><strong>" + formatMoney(sub) + "</strong></td>" +
        "</tr>"
      );
    }).join("");

    return (
      '<div class="danfe-wrap" id="danfeDocumento">' +
        '<div class="danfe-header">' +
          '<div class="danfe-brand">' +
            '<img src="assets/logo-mood-carioca.png" alt="Mood Carioca" onerror="this.style.display=\'none\'">' +
            '<div>' +
              '<strong style="color:#140910;font-size:.92rem">' + LOJA_DANFE.fantasia + '</strong><br>' +
              '<span>' + LOJA_DANFE.nome + '</span><br>' +
              '<span>CNPJ: ' + LOJA_DANFE.cnpj + ' · IE: ' + LOJA_DANFE.ie + '</span><br>' +
              '<span>' + LOJA_DANFE.endereco + ' · ' + LOJA_DANFE.whatsapp + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="danfe-title-box">' +
            '<strong>DANFE SIMPLIFICADA</strong>' +
            '<span>Documento Auxiliar da Nota Fiscal Eletrônica</span><br>' +
            '<b>Nº ' + pedido.numeroNF + ' · SÉRIE 001</b><br>' +
            '<span>Emissão: ' + pedido.dataEmissao + '</span>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:.5rem">' +
            '<div class="danfe-chave"><small style="color:#b80f56;font-weight:700">CHAVE DE ACESSO NF-e</small><br>' + pedido.chaveAcesso + '</div>' +
            '<div style="width:68px;flex:none">' + qrDanfeSvg + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="danfe-grid-2">' +
          '<div class="danfe-box">' +
            '<small>Destinatário / Cliente</small>' +
            '<strong>' + pedido.cliente.nome + '</strong> · CPF: ' + pedido.cliente.cpf + '<br>' +
            'E-mail: <b>' + pedido.cliente.email + '</b> · Tel: ' + pedido.cliente.telefone +
          '</div>' +
          '<div class="danfe-box">' +
            '<small>Endereço de Entrega &amp; Pagamento</small>' +
            pedido.cliente.rua + ', ' + pedido.cliente.numero + (pedido.cliente.complemento ? ' - ' + pedido.cliente.complemento : '') + '<br>' +
            pedido.cliente.bairro + ' · ' + pedido.cliente.cidade + '/' + pedido.cliente.uf + ' · CEP ' + pedido.cliente.cep + '<br>' +
            'Pagamento: <strong>' + pedido.pagamento.toUpperCase() + '</strong>' +
          '</div>' +
        '</div>' +

        '<table class="danfe-table">' +
          '<thead><tr><th>Cód.</th><th>Descrição da Peça</th><th>Qtd</th><th>Vl. Unit.</th><th>Total</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +

        '<div style="display:flex;justify-content:space-between;align-items:center;padding-top:.4rem;font-weight:700">' +
          '<span>Autenticação Digital · ' + LOJA_DANFE.instagram + '</span>' +
          '<span style="font-size:1rem;color:#e6196e">VALOR TOTAL DA NOTA: ' + formatMoney(pedido.total) + '</span>' +
        '</div>' +
      '</div>'
    );
  }

  /* ---------- Envio Automático da DANFE para o E-mail do Cliente ---------- */
  function enviarDanfePorEmail(pedido, htmlDanfe, statusEl) {
    if (!LOJA_DANFE.appsScriptUrl) {
      if (statusEl) {
        statusEl.textContent = "DANFE gerada para " + pedido.cliente.email + " (configure appsScriptUrl para disparo automático)";
      }
      return;
    }

    if (statusEl) statusEl.textContent = "Enviando DANFE em PDF para " + pedido.cliente.email + "...";

    fetch(LOJA_DANFE.appsScriptUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "ENVIAR_DANFE",
        loja: LOJA_DANFE.fantasia,
        pedido: pedido,
        danfeHtml: htmlDanfe
      })
    }).then(function () {
      if (statusEl) statusEl.textContent = "Comprovante DANFE enviado para " + pedido.cliente.email + " ✓";
    }).catch(function () {
      if (statusEl) statusEl.textContent = "Falha de rede ao enviar e-mail. Use o botão Imprimir/Salvar PDF.";
    });
  }

  /* ---------- Integração com o Formulário de Checkout ---------- */
  var form = document.getElementById("form");
  var checkBody = document.getElementById("checkBody");
  if (!form || !checkBody) return;

  form.addEventListener("submit", function (e) {
    /* Captura os dados antes do submit para renderizar QR Code Pix + DANFE personalizada */
    var fd = new FormData(form);
    var nome = String(fd.get("nome") || "").trim();
    var email = String(fd.get("email") || "").trim();
    var cpf = String(fd.get("cpf") || "").trim();
    var telefone = String(fd.get("telefone") || "").trim();
    var cep = String(fd.get("cep") || "").trim();
    var numero = String(fd.get("numero") || "").trim();
    var rua = String(fd.get("rua") || "").trim();
    var complemento = String(fd.get("complemento") || "").trim();
    var bairro = String(fd.get("bairro") || "").trim();
    var cidade = String(fd.get("cidade") || "").trim();
    var uf = String(fd.get("uf") || "").trim().toUpperCase();
    var pagamento = String(fd.get("pagamento") || "pix");

    if (!nome || !email || !cpf || !telefone || !rua || !numero || !cidade || !uf || !fd.get("ok")) {
      return; /* Deixa a validação padrão do app.js exibir a mensagem de erro */
    }

    e.preventDefault();
    e.stopImmediatePropagation();

    var sacola = (window.LojaCore && typeof window.LojaCore.itens === "function")
      ? window.LojaCore.itens()
      : JSON.parse(localStorage.getItem("mc-cart") || "[]");

    if (!sacola.length) return;

    var total = sacola.reduce(function (acc, it) { return acc + Number(it.preco || 0) * Number(it.qtd || 1); }, 0);
    var numeroNF = String(Math.floor(100000 + Math.random() * 899999));
    var chaveAcesso = gerarChaveAcesso();
    var agora = new Date();
    var dataEmissao = agora.toLocaleDateString("pt-BR") + " " + agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    var pedido = {
      numeroNF: numeroNF,
      chaveAcesso: chaveAcesso,
      dataEmissao: dataEmissao,
      pagamento: pagamento,
      total: total,
      itens: sacola,
      cliente: {
        nome: nome, email: email, cpf: cpf, telefone: telefone,
        cep: cep, rua: rua, numero: numero, complemento: complemento,
        bairro: bairro, cidade: cidade, uf: uf
      }
    };

    var payloadPix = gerarPayloadPix(total, "MC" + numeroNF);
    var qrPixSvg = criarQrSvg(payloadPix, 4);
    var qrDanfeSvg = criarQrSvg("https://moodcarioca.com.br/danfe?nf=" + numeroNF + "&chave=" + chaveAcesso.replace(/\s+/g, ""), 2);
    var htmlDanfe = montarHtmlDanfe(pedido, qrDanfeSvg);

    checkBody.innerHTML =
      '<div class="pix-box">' +
        '<span class="eyebrow">Pedido #' + numeroNF + ' Confirmado · Mood Carioca</span>' +
        '<h2>' + (pagamento === "pix" ? "Pague com QR Code Pix" : "Comprovante &amp; DANFE Emitidos") + '</h2>' +
        '<div class="email-status-pill" id="danfeEmailStatus">Preparando envio da DANFE para ' + email + '...</div>' +

        (pagamento === "pix"
          ? '<div class="qr" aria-label="QR Code Pix Mood Carioca">' + qrPixSvg + '</div>' +
            '<p>Escaneie o QR Code acima no app do seu banco ou copie o código Pix abaixo:</p>' +
            '<textarea id="cola" rows="3" readonly>' + payloadPix + '</textarea>'
          : '') +

        '<div class="pix-actions">' +
          (pagamento === "pix" ? '<button type="button" class="btn btn-accent" id="btnCopiarPix">Copiar código Pix</button>' : '') +
          '<button type="button" class="btn" id="btnReenviarDanfe">Reenviar DANFE por e-mail</button>' +
          '<button type="button" class="btn ghost" id="btnImprimirDanfe">Salvar / Imprimir DANFE (PDF)</button>' +
        '</div>' +

        htmlDanfe +
      '</div>';

    var statusEl = document.getElementById("danfeEmailStatus");
    enviarDanfePorEmail(pedido, htmlDanfe, statusEl);

    var btnCopy = document.getElementById("btnCopiarPix");
    if (btnCopy) {
      btnCopy.addEventListener("click", function () {
        navigator.clipboard.writeText(payloadPix);
        btnCopy.textContent = "Código Pix copiado ✓";
      });
    }

    var btnResend = document.getElementById("btnReenviarDanfe");
    if (btnResend) {
      btnResend.addEventListener("click", function () {
        enviarDanfePorEmail(pedido, htmlDanfe, statusEl);
      });
    }

    var btnPrint = document.getElementById("btnImprimirDanfe");
    if (btnPrint) {
      btnPrint.addEventListener("click", function () {
        var w = window.open("", "_blank", "width=840,height=720");
        w.document.write(
          "<html><head><title>DANFE Mood Carioca #" + numeroNF + "</title>" +
          '<link rel="stylesheet" href="style.css">' +
          "</head><body style='background:#fff;padding:20px'>" + htmlDanfe +
          "<script>window.onload=function(){window.print();}</script></body></html>"
        );
        w.document.close();
      });
    }
  }, true);
})();
