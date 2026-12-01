/* ==========================================================================
   MOOD CARIOCA — PIX EMV + QR CODE + DANFE PERSONALIZADO
   ========================================================================== */
(function () {
  "use strict";

  function emvField(id, value) {
    var str = String(value);
    var len = ("0" + str.length).slice(-2);
    return id + len + str;
  }

  function crc16CCITT(payload) {
    var crc = 0xFFFF;
    for (var i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xFFFF;
      }
    }
    return ("0000" + crc.toString(16).toUpperCase()).slice(-4);
  }

  function gerarPayloadPix(opts) {
    var cfg = (window.LOJA_CONFIG && window.LOJA_CONFIG.pix) || {};
    var chave = (opts.chave || cfg.chave || "").trim();
    var nome = (opts.recebedor || cfg.recebedor || "MOOD CARIOCA")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().slice(0, 25);
    var cidade = (opts.cidade || cfg.cidade || "RIO DE JANEIRO")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().slice(0, 15);
    var valor = Number(opts.valor || 0).toFixed(2);
    var txid = String(opts.txid || "MOODCARIOCA").replace(/[^a-zA-Z0-9]/g, "").slice(0, 25) || "***";

    var merchantAccount = emvField("00", "BR.GOV.BCB.PIX") + emvField("01", chave);
    var additionalData = emvField("05", txid);

    var semCrc =
      emvField("00", "01") +
      emvField("26", merchantAccount) +
      emvField("52", "0000") +
      emvField("53", "986") +
      emvField("54", valor) +
      emvField("58", "BR") +
      emvField("59", nome) +
      emvField("60", cidade) +
      emvField("62", additionalData) +
      "6304";

    return semCrc + crc16CCITT(semCrc);
  }

  function criarQrCodeData(texto) {
    var qr = qrcode(0, "M");
    qr.addData(texto, "Byte");
    qr.make();
    return {
      svg: qr.createSvgTag({ cellSize: 5, margin: 4, scalable: true }),
      dataUrl: qr.createDataURL(6, 4)
    };
  }

  function gerarChaveAcesso(pedidoId) {
    var base = String(pedidoId || Date.now()).replace(/\D/g, "");
    while (base.length < 44) base += Math.floor(Math.random() * 10);
    return base.slice(0, 44).replace(/(\d{4})/g, "$1 ").trim();
  }

  function moeda(v) {
    return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function gerarHtmlDanfe(pedido) {
    var loja = window.LOJA_CONFIG || {};
    var chaveAcesso = pedido.chaveAcesso || gerarChaveAcesso(pedido.id);
    var dataEmissao = pedido.data || new Date().toLocaleString("pt-BR");

    var linhasItens = (pedido.itens || []).map(function (it, idx) {
      var unit = Number(it.preco || 0);
      var qtd = Number(it.qtd || 1);
      return (
        "<tr>" +
          "<td style='text-align:center'>" + String(idx + 1).padStart(3, "0") + "</td>" +
          "<td><strong>" + esc(it.nome) + "</strong><br><small style='color:#6b5e50'>Cor: " +
            esc(it.cor || "Padrão") + " · Tam: " + esc(it.tamanho || "Único") + "</small></td>" +
          "<td style='text-align:center'>UN</td>" +
          "<td style='text-align:center'>" + qtd + "</td>" +
          "<td style='text-align:right'>" + moeda(unit) + "</td>" +
          "<td style='text-align:right'><strong>" + moeda(unit * qtd) + "</strong></td>" +
        "</tr>"
      );
    }).join("");

    return (
      "<!DOCTYPE html><html lang='pt-BR'><head><meta charset='UTF-8'>" +
      "<title>DANFE - Mood Carioca #" + esc(pedido.id) + "</title>" +
      "<style>" +
        "body{font-family:'Helvetica Neue',Arial,sans-serif;background:#f5f0e8;color:#1b1815;margin:0;padding:24px}" +
        ".danfe{max-width:820px;margin:0 auto;background:#fff;border:1.5px solid #1b1815;box-shadow:0 12px 32px rgba(0,0,0,.08)}" +
        ".top-bar{background:#1b1815;color:#f7f3ec;padding:16px 22px;display:flex;justify-content:space-between;align-items:center}" +
        ".brand{font-size:22px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}" +
        ".brand span{color:#d49b54}" +
        ".tag-danfe{border:1px solid #d49b54;color:#d49b54;padding:4px 10px;font-size:11px;font-weight:700;letter-spacing:.12em}" +
        ".grid{display:grid;grid-template-columns:1.4fr 1fr;border-bottom:1.5px solid #1b1815}" +
        ".box{padding:14px 18px;border-right:1px solid #d8cfc2}" +
        ".box:last-child{border-right:0}" +
        ".lbl{font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:#7a6d5f;font-weight:700;margin-bottom:4px}" +
        ".val{font-size:13px;line-height:1.45}" +
        ".chave{background:#faf6ef;padding:10px 18px;border-bottom:1.5px solid #1b1815;font-family:monospace;font-size:12px;letter-spacing:.06em;text-align:center}" +
        ".sec-title{background:#efe7da;padding:7px 18px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;border-bottom:1px solid #1b1815}" +
        "table{width:100%;border-collapse:collapse;font-size:12.5px}" +
        "th{background:#faf6ef;text-align:left;padding:9px 12px;border-bottom:1px solid #1b1815;font-size:10.5px;text-transform:uppercase;letter-spacing:.06em}" +
        "td{padding:10px 12px;border-bottom:1px solid #e6dfd5}" +
        ".totais{display:grid;grid-template-columns:1fr 260px;border-top:1.5px solid #1b1815}" +
        ".qr-area{padding:16px 18px;display:flex;gap:14px;align-items:center;border-right:1px solid #d8cfc2}" +
        ".qr-area img{width:108px;height:108px;border:1px solid #d8cfc2;padding:4px;background:#fff}" +
        ".valores{padding:14px 18px;background:#faf6ef}" +
        ".valores div{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}" +
        ".valores .total{border-top:1.5px solid #1b1815;padding-top:8px;margin-top:8px;font-size:16px;font-weight:800;color:#1b1815}" +
        ".foot{padding:12px 18px;font-size:11px;color:#6b5e50;text-align:center;background:#f7f3ec;border-top:1px solid #d8cfc2}" +
        "@media print{body{background:#fff;padding:0}.danfe{box-shadow:none}.no-print{display:none}}" +
      "</style></head><body>" +
      "<div class='danfe'>" +
        "<div class='top-bar'>" +
          "<div><div class='brand'>MOOD <span>CARIOCA</span></div>" +
          "<div style='font-size:11.5px;opacity:.85'>" + esc(loja.razaoSocial || "MOOD CARIOCA") + " · CNPJ: " + esc(loja.cnpj || "") + "</div></div>" +
          "<div style='text-align:right'><div class='tag-danfe'>DANFE SIMPLIFICADO</div>" +
          "<div style='font-size:12px;margin-top:5px'>Pedido <strong>#" + esc(pedido.id) + "</strong></div></div>" +
        "</div>" +
        "<div class='grid'>" +
          "<div class='box'><div class='lbl'>Emitente</div>" +
          "<div class='val'><strong>" + esc(loja.nome || "Mood Carioca") + "</strong><br>" +
          esc(loja.endereco || "Rio de Janeiro - RJ") + "<br>E-mail: " + esc(loja.emailLoja || "") + "</div></div>" +
          "<div class='box'><div class='lbl'>Dados da Emissão</div>" +
          "<div class='val'><strong>Data/Hora:</strong> " + esc(dataEmissao) + "<br>" +
          "<strong>Pagamento:</strong> " + esc(String(pedido.pagamento || "PIX").toUpperCase()) + "<br>" +
          "<strong>Status:</strong> " + esc(pedido.status || "Aguardando confirmação Pix") + "</div></div>" +
        "</div>" +
        "<div class='chave'><span class='lbl' style='display:block'>Chave de Acesso / Autenticação Digital</span>" + esc(chaveAcesso) + "</div>" +
        "<div class='sec-title'>Destinatário / Entrega</div>" +
        "<div class='grid'>" +
          "<div class='box'><div class='lbl'>Cliente</div>" +
          "<div class='val'><strong>" + esc(pedido.nome) + "</strong><br>CPF: " + esc(pedido.cpf) +
          "<br>E-mail: " + esc(pedido.email) + " · Tel: " + esc(pedido.telefone) + "</div></div>" +
          "<div class='box'><div class='lbl'>Endereço de Entrega</div>" +
          "<div class='val'>" + esc(pedido.rua) + ", " + esc(pedido.numero) +
          (pedido.complemento ? " (" + esc(pedido.complemento) + ")" : "") + "<br>" +
          esc(pedido.bairro) + " — " + esc(pedido.cidade) + "/" + esc(pedido.uf) + "<br>CEP: " + esc(pedido.cep) + "</div></div>" +
        "</div>" +
        "<div class='sec-title'>Discriminação das Peças — Mood Carioca</div>" +
        "<table><thead><tr><th style='width:55px;text-align:center'>Item</th><th>Descrição da Peça</th><th style='width:45px;text-align:center'>Un</th><th style='width:45px;text-align:center'>Qtd</th><th style='width:95px;text-align:right'>V. Unit.</th><th style='width:105px;text-align:right'>V. Total</th></tr></thead>" +
        "<tbody>" + linhasItens + "</tbody></table>" +
        "<div class='totais'>" +
          "<div class='qr-area'>" +
            (pedido.qrDataUrl ? "<img src='" + pedido.qrDataUrl + "' alt='QR Code Pix Mood Carioca'>" : "") +
            "<div style='font-size:11.5px;line-height:1.45'><strong>Pagamento via Pix — Mood Carioca</strong><br>" +
            "Escaneie o QR Code ao lado no app do seu banco ou utilize o código Copia e Cola enviado no seu e-mail.</div>" +
          "</div>" +
          "<div class='valores'>" +
            "<div><span>Subtotal:</span><span>" + moeda(pedido.subtotal) + "</span></div>" +
            "<div><span>Frete:</span><span>" + moeda(pedido.frete) + "</span></div>" +
            "<div class='total'><span>TOTAL:</span><span>" + moeda(pedido.total) + "</span></div>" +
          "</div>" +
        "</div>" +
        "<div class='foot'>Comprovante auxiliar personalizado emitido eletronicamente por <strong>Mood Carioca</strong> · Rio de Janeiro - RJ</div>" +
      "</div>" +
      "<div class='no-print' style='text-align:center;margin-top:18px'>" +
        "<button onclick='window.print()' style='background:#1b1815;color:#fff;border:0;padding:12px 24px;border-radius:8px;font-weight:700;cursor:pointer'>Imprimir / Salvar PDF</button>" +
      "</div>" +
      "</body></html>"
    );
  }

  function abrirDanfeJanela(pedido) {
    var html = gerarHtmlDanfe(pedido);
    var win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  }

  window.MoodDanfe = {
    gerarPayloadPix: gerarPayloadPix,
    criarQrCodeData: criarQrCodeData,
    gerarChaveAcesso: gerarChaveAcesso,
    gerarHtmlDanfe: gerarHtmlDanfe,
    abrirDanfeJanela: abrirDanfeJanela
  };
})();
