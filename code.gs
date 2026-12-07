/**
 * BACKEND TEAM LOBO STORE — GOOGLE APPS SCRIPT (Code.gs)
 * Fluxo:
 * 1. Cliente finaliza compra -> salva na aba "Pedidos" e envia e-mail para o lojista com botão "Confirmar Pix".
 * 2. Lojista clica no botão do e-mail -> marca como PAGO, gera a DANFE em PDF e envia para o e-mail do cliente.
 */

var CONFIG_SCRIPT = {
  // E-mail que vai receber o aviso de nova compra para confirmar o Pix.
  // Se deixar vazio "", usa o e-mail configurado no config.js ou o e-mail dono da planilha.
  EMAIL_LOJISTA: "",

  NOME_LOJA: "Team Lobo Store",
  RAZAO_SOCIAL: "Team Lobo Assessoria Esportiva",
  CNPJ: "00.000.000/0001-00",
  ENDERECO_EMITENTE: "Nova Iguaçu - RJ",
  TELEFONE_LOJA: "(21) 98281-4880",
  FUSO_HORARIO: "America/Sao_Paulo"
};

/* ==========================================================================
   REQUISIÇÕES GET (?action=catalogo ou ?action=confirmar&id=...&token=...)
   ========================================================================== */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = String(params.action || "").toLowerCase();

  if (action === "confirmar") {
    return confirmarPixEEnviarDanfe(params.id, params.token);
  }

  if (action === "catalogo") {
    return jsonResponse({ ok: true, produtos: lerCatalogoPlanilha() });
  }

  return jsonResponse({ ok: true, status: "API Team Lobo Store ativa" });
}

/* ==========================================================================
   REQUISIÇÃO POST (Novo pedido vindo do site)
   ========================================================================== */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, erro: "Dados do pedido não recebidos." });
    }

    var dados = JSON.parse(e.postData.contents);

    // Proteção anti-robô (honeypot)
    if (dados.hp) {
      return jsonResponse({ ok: false, erro: "Requisição inválida." });
    }

    if (!dados.consentimento) {
      return jsonResponse({ ok: false, erro: "Autorização de dados obrigatória." });
    }

    var comp = dados.comprador || {};
    if (!comp.nome || !comp.email || !comp.cpf || !comp.telefone) {
      return jsonResponse({ ok: false, erro: "Preencha todos os dados obrigatórios do comprador." });
    }

    var itensRecebidos = dados.itens || [];
    if (!itensRecebidos.length) {
      return jsonResponse({ ok: false, erro: "Carrinho vazio." });
    }

    // Cruza itens com a aba "Produtos" (se existir) ou usa os valores enviados pelo carrinho
    var catalogoMap = {};
    lerCatalogoPlanilha().forEach(function (p) { catalogoMap[p.id] = p; });

    var itensProcessados = [];
    var subtotalCentavos = 0;

    for (var i = 0; i < itensRecebidos.length; i++) {
      var it = itensRecebidos[i];
      var ref = catalogoMap[it.id];
      var qtd = Math.max(1, Math.min(10, Number(it.qtd) || 1));
      var precoUnit = ref ? Number(ref.preco) : Number(it.preco || 0);
      var nomeProd = ref ? ref.nome : String(it.nome || it.id);

      if (precoUnit <= 0) {
        return jsonResponse({ ok: false, erro: "Preço inválido para o item: " + nomeProd });
      }

      var totalItem = precoUnit * qtd;
      subtotalCentavos += totalItem;

      itensProcessados.push({
        id: it.id,
        nome: nomeProd,
        tam: String(it.tam || ""),
        cor: String(it.cor || ""),
        qtd: qtd,
        precoUnit: precoUnit,
        totalItem: totalItem
      });
    }

    var freteCentavos = Number(dados.freteCentavos || 0);
    var totalCentavos = subtotalCentavos + freteCentavos;
    var pedidoId = "TL-" + gerarCodigo(6);
    var token = Utilities.getUuid().replace(/-/g, "");
    var agora = Utilities.formatDate(new Date(), CONFIG_SCRIPT.FUSO_HORARIO, "dd/MM/yyyy HH:mm:ss");
    var pagamento = String(dados.pagamento || "pix").toLowerCase();

    var lojaInfo = dados.loja || {};
    var pedidoCompleto = {
      id: pedidoId,
      dataHora: agora,
      pagamento: pagamento,
      comprador: {
        nome: String(comp.nome).trim(),
        email: String(comp.email).trim(),
        cpf: String(comp.cpf).trim(),
        telefone: String(comp.telefone).trim(),
        telefone2: String(comp.telefone2 || "").trim(),
        cep: String(comp.cep || "").trim(),
        rua: String(comp.rua || "").trim(),
        numero: String(comp.numero || "").trim(),
        complemento: String(comp.complemento || "").trim(),
        bairro: String(comp.bairro || "").trim(),
        cidade: String(comp.cidade || "").trim(),
        uf: String(comp.uf || "").trim().toUpperCase()
      },
      itens: itensProcessados,
      subtotalCentavos: subtotalCentavos,
      freteCentavos: freteCentavos,
      totalCentavos: totalCentavos,
      loja: {
        nome: lojaInfo.nome || CONFIG_SCRIPT.NOME_LOJA,
        razaoSocial: lojaInfo.razaoSocial || CONFIG_SCRIPT.RAZAO_SOCIAL,
        cnpj: lojaInfo.cnpj || CONFIG_SCRIPT.CNPJ,
        telefone: lojaInfo.telefone || CONFIG_SCRIPT.TELEFONE_LOJA,
        cidade: lojaInfo.cidade || CONFIG_SCRIPT.ENDERECO_EMITENTE,
        email: lojaInfo.email || ""
      },
      endpointUrl: String(dados.endpointUrl || "")
    };

    // Grava na planilha
    var sheet = obterOuCriarAbaPedidos();
    var resumoItensTexto = itensProcessados.map(function (x) {
      var varTxt = [x.tam, x.cor].filter(Boolean).join("/");
      return x.qtd + "x " + x.nome + (varTxt ? " (" + varTxt + ")" : "");
    }).join(" | ");

    var enderecoTexto = comp.rua + ", " + comp.numero +
      (comp.complemento ? " - " + comp.complemento : "") +
      " — " + comp.bairro + ", " + comp.cidade + "/" + comp.uf + " - CEP " + comp.cep;

    var statusInicial = pagamento === "pix" ? "AGUARDANDO CONFIRMAÇÃO PIX" : "AGUARDANDO PAGAMENTO CARTÃO";

    sheet.appendRow([
      agora,
      pedidoId,
      statusInicial,
      pedidoCompleto.comprador.nome,
      pedidoCompleto.comprador.cpf,
      pedidoCompleto.comprador.email,
      pedidoCompleto.comprador.telefone,
      pedidoCompleto.comprador.telefone2,
      pedidoCompleto.comprador.cep,
      enderecoTexto,
      resumoItensTexto,
      formatarMoeda(subtotalCentavos),
      freteCentavos ? formatarMoeda(freteCentavos) : "A combinar",
      formatarMoeda(totalCentavos),
      pagamento.toUpperCase(),
      token,
      "",
      JSON.stringify(pedidoCompleto)
    ]);

    // Envia e-mail para o lojista confirmar o Pix e disparar a DANFE
    enviarEmailConfirmacaoParaLojista(pedidoCompleto, token);

    return jsonResponse({
      ok: true,
      id: pedidoId,
      total: totalCentavos
    });

  } catch (err) {
    return jsonResponse({ ok: false, erro: "Erro interno ao registrar pedido: " + err.message });
  }
}

/* ==========================================================================
   1. E-MAIL PARA O LOJISTA CONFIRMAR O PIX
   ========================================================================== */
function enviarEmailConfirmacaoParaLojista(pedido, token) {
  var emailDestino = CONFIG_SCRIPT.EMAIL_LOJISTA ||
    (pedido.loja && pedido.loja.email) ||
    Session.getEffectiveUser().getEmail();

  if (!emailDestino) return;

  var baseUrl = pedido.endpointUrl || ScriptApp.getService().getUrl();
  var linkConfirmar = baseUrl +
    "?action=confirmar&id=" + encodeURIComponent(pedido.id) +
    "&token=" + encodeURIComponent(token);

  var zapDigits = pedido.comprador.telefone.replace(/\D/g, "");
  if (zapDigits.length <= 11) zapDigits = "55" + zapDigits;
  var linkWhatsApp = "https://wa.me/" + zapDigits +
    "?text=" + encodeURIComponent("Olá " + pedido.comprador.nome + "! Recebemos seu pedido " + pedido.id + " na Team Lobo Store.");

  var linhasItens = pedido.itens.map(function (it) {
    var detalhe = [it.tam ? "Tam: " + it.tam : "", it.cor ? "Cor: " + it.cor : ""].filter(Boolean).join(" · ");
    return '<tr>' +
      '<td style="padding:10px;border-bottom:1px solid #22262e;color:#f1f5f9;"><strong>' + escHtml(it.nome) + '</strong>' +
      (detalhe ? '<br><span style="font-size:12px;color:#94a3b8;">' + escHtml(detalhe) + '</span>' : '') + '</td>' +
      '<td style="padding:10px;border-bottom:1px solid #22262e;text-align:center;color:#e2e8f0;">' + it.qtd + '</td>' +
      '<td style="padding:10px;border-bottom:1px solid #22262e;text-align:right;color:#e2e8f0;">' + formatarMoeda(it.totalItem) + '</td>' +
    '</tr>';
  }).join("");

  var html =
    '<div style="font-family:Arial,Helvetica,sans-serif;background:#07080a;color:#eef2f7;padding:24px;">' +
      '<div style="max-width:620px;margin:0 auto;background:#0f1217;border:1px solid #262c36;border-radius:14px;overflow:hidden;">' +
        '<div style="background:linear-gradient(135deg,#11151c,#1e2530);padding:22px 24px;border-bottom:2px solid #38bdf8;">' +
          '<p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#38bdf8;font-weight:bold;">Novo Pedido Recebido</p>' +
          '<h1 style="margin:6px 0 0;font-size:24px;color:#ffffff;">Pedido ' + escHtml(pedido.id) + ' — ' + formatarMoeda(pedido.totalCentavos) + '</h1>' +
          '<p style="margin:4px 0 0;font-size:13px;color:#9aa3b2;">Forma de pagamento: <strong style="color:#fff;">' + escHtml(pedido.pagamento.toUpperCase()) + '</strong> · ' + escHtml(pedido.dataHora) + '</p>' +
        '</div>' +

        '<div style="padding:24px;">' +
          '<p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:#cbd5e1;">Confira no seu banco se o Pix de <strong style="color:#38bdf8;">' + formatarMoeda(pedido.totalCentavos) + '</strong> caiu na conta. Assim que confirmar, clique no botão abaixo para emitir e enviar automaticamente a <strong>DANFE de venda em PDF</strong> para o e-mail do cliente:</p>' +

          '<div style="text-align:center;margin:24px 0;">' +
            '<a href="' + linkConfirmar + '" style="display:inline-block;padding:15px 28px;background:#38bdf8;color:#041019;font-weight:bold;font-size:15px;text-decoration:none;border-radius:999px;">✅ CONFIRMAR PIX E ENVIAR DANFE AO CLIENTE</a>' +
          '</div>' +

          '<h3 style="margin:24px 0 10px;font-size:14px;text-transform:uppercase;letter-spacing:1px;color:#38bdf8;">Itens Comprados</h3>' +
          '<table style="width:100%;border-collapse:collapse;background:#0a0c10;border-radius:8px;overflow:hidden;">' +
            '<thead><tr style="background:#161b24;color:#94a3b8;font-size:12px;text-transform:uppercase;">' +
              '<th style="padding:10px;text-align:left;">Produto</th>' +
              '<th style="padding:10px;text-align:center;">Qtd</th>' +
              '<th style="padding:10px;text-align:right;">Subtotal</th>' +
            '</tr></thead>' +
            '<tbody>' + linhasItens + '</tbody>' +
          '</table>' +

          '<h3 style="margin:24px 0 10px;font-size:14px;text-transform:uppercase;letter-spacing:1px;color:#38bdf8;">Dados do Cliente</h3>' +
          '<div style="background:#0a0c10;padding:14px 16px;border-radius:8px;font-size:14px;line-height:1.65;color:#cbd5e1;">' +
            '<strong>Nome:</strong> ' + escHtml(pedido.comprador.nome) + '<br>' +
            '<strong>CPF:</strong> ' + escHtml(pedido.comprador.cpf) + '<br>' +
            '<strong>E-mail (receberá a DANFE):</strong> ' + escHtml(pedido.comprador.email) + '<br>' +
            '<strong>Telefone:</strong> ' + escHtml(pedido.comprador.telefone) + ' · <a href="' + linkWhatsApp + '" style="color:#38bdf8;">Chamar no WhatsApp</a><br>' +
            '<strong>Entrega:</strong> ' + escHtml(pedido.comprador.rua + ", " + pedido.comprador.numero + (pedido.comprador.complemento ? " (" + pedido.comprador.complemento + ")" : "") + " - " + pedido.comprador.bairro + ", " + pedido.comprador.cidade + "/" + pedido.comprador.uf + " · CEP " + pedido.comprador.cep) +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: emailDestino,
    subject: "🔔 Novo Pedido " + pedido.id + " (" + formatarMoeda(pedido.totalCentavos) + ") — Confirmar Pix",
    htmlBody: html
  });
}

/* ==========================================================================
   2. CONFIRMAÇÃO DO PIX -> GERA DANFE EM PDF E ENVIA PARA O CLIENTE
   ========================================================================== */
function confirmarPixEEnviarDanfe(pedidoId, token) {
  if (!pedidoId || !token) {
    return htmlPaginaResposta("Link inválido", "Parâmetros de confirmação ausentes.", false);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var sheet = obterOuCriarAbaPedidos();
    var dados = sheet.getDataRange().getValues();

    for (var r = 1; r < dados.length; r++) {
      var idLinha = String(dados[r][1] || "").trim();
      var statusLinha = String(dados[r][2] || "").trim();
      var tokenLinha = String(dados[r][15] || "").trim();

      if (idLinha === String(pedidoId).trim()) {
        if (tokenLinha !== String(token).trim()) {
          return htmlPaginaResposta("Acesso negado", "Token de segurança inválido para este pedido.", false);
        }

        if (statusLinha.indexOf("PAGO") === 0) {
          return htmlPaginaResposta(
            "Pedido já confirmado!",
            "O pagamento do pedido <strong>" + escHtml(pedidoId) + "</strong> já havia sido confirmado anteriormente e a DANFE já foi enviada para o cliente.",
            true
          );
        }

        var pedidoJson = dados[r][17];
        var pedido = pedidoJson ? JSON.parse(pedidoJson) : null;
        if (!pedido) {
          return htmlPaginaResposta("Erro nos dados", "Não foi possível ler os detalhes completos deste pedido.", false);
        }

        var dataConfirmacao = Utilities.formatDate(new Date(), CONFIG_SCRIPT.FUSO_HORARIO, "dd/MM/yyyy HH:mm:ss");
        pedido.dataConfirmacao = dataConfirmacao;

        // Gera o HTML e converte para arquivo PDF oficial da DANFE
        var danfeHtml = gerarHtmlDanfe(pedido);
        var pdfBlob = Utilities.newBlob(danfeHtml, "text/html", "DANFE_" + pedido.id + ".html")
          .getAs("application/pdf")
          .setName("DANFE_" + pedido.id + "_TeamLobo.pdf");

        // Envia e-mail para o cliente com a DANFE em PDF anexada
        var emailClienteHtml =
          '<div style="font-family:Arial,Helvetica,sans-serif;background:#07080a;color:#eef2f7;padding:24px;">' +
            '<div style="max-width:600px;margin:0 auto;background:#0f1217;border:1px solid #262c36;border-radius:14px;overflow:hidden;">' +
              '<div style="background:linear-gradient(135deg,#11151c,#1e2530);padding:22px 24px;border-bottom:2px solid #38bdf8;">' +
                '<p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#38bdf8;font-weight:bold;">Pagamento Confirmado</p>' +
                '<h1 style="margin:6px 0 0;font-size:22px;color:#ffffff;">Obrigado pela sua compra, ' + escHtml(pedido.comprador.nome.split(" ")[0]) + '!</h1>' +
              '</div>' +
              '<div style="padding:24px;font-size:15px;line-height:1.6;color:#cbd5e1;">' +
                '<p style="margin-top:0;">Confirmamos o pagamento do seu pedido <strong style="color:#fff;">' + escHtml(pedido.id) + '</strong> no valor de <strong style="color:#38bdf8;">' + formatarMoeda(pedido.totalCentavos) + '</strong>.</p>' +
                '<p>A sua <strong>DANFE (Documento Auxiliar de Venda)</strong> segue anexada em PDF neste e-mail com todos os detalhes dos produtos adquiridos.</p>' +
                '<div style="background:#0a0c10;padding:14px 16px;border-radius:8px;margin:18px 0;font-size:13px;color:#94a3b8;">' +
                  '<strong style="color:#eef2f7;">Endereço de entrega:</strong><br>' +
                  escHtml(pedido.comprador.rua + ", " + pedido.comprador.numero + (pedido.comprador.complemento ? " - " + pedido.comprador.complemento : "") + " — " + pedido.comprador.bairro + ", " + pedido.comprador.cidade + "/" + pedido.comprador.uf + " · CEP " + pedido.comprador.cep) +
                '</div>' +
                '<p style="margin-bottom:0;font-size:13px;color:#94a3b8;">Qualquer dúvida, fale com nossa equipe pelo WhatsApp: <strong style="color:#eef2f7;">' + escHtml(pedido.loja.telefone || CONFIG_SCRIPT.TELEFONE_LOJA) + '</strong>.</p>' +
              '</div>' +
            '</div>' +
          '</div>';

        MailApp.sendEmail({
          to: pedido.comprador.email,
          subject: "✅ Pagamento Confirmado! Sua DANFE — Pedido " + pedido.id + " (" + (pedido.loja.nome || CONFIG_SCRIPT.NOME_LOJA) + ")",
          htmlBody: emailClienteHtml,
          attachments: [pdfBlob]
        });

        // Atualiza status na planilha
        sheet.getRange(r + 1, 3).setValue("PAGO - DANFE ENVIADA");
        sheet.getRange(r + 1, 17).setValue(dataConfirmacao);

        return htmlPaginaResposta(
          "✅ Pix Confirmado e DANFE Enviada!",
          "O pedido <strong>" + escHtml(pedido.id) + "</strong> foi marcado como <strong>PAGO</strong>.<br><br>" +
          "A DANFE em PDF foi enviada automaticamente para o e-mail do cliente:<br>" +
          "<strong style='color:#38bdf8;font-size:17px;'>" + escHtml(pedido.comprador.email) + "</strong>",
          true
        );
      }
    }

    return htmlPaginaResposta("Pedido não encontrado", "Nenhum pedido foi localizado com o código " + escHtml(pedidoId) + ".", false);

  } catch (err) {
    return htmlPaginaResposta("Erro ao confirmar", "Ocorreu um erro: " + escHtml(err.message), false);
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   3. GERADOR DE LAYOUT DA DANFE (DOCUMENTO AUXILIAR DE VENDA - PDF)
   ========================================================================== */
function gerarHtmlDanfe(pedido) {
  var loja = pedido.loja || {};
  var comp = pedido.comprador || {};
  var chaveAcesso = gerarChaveNumerica44(pedido.id);

  var linhasTabela = pedido.itens.map(function (it, idx) {
    var codigo = String(it.id || ("PROD-" + (idx + 1))).toUpperCase().slice(0, 14);
    var descCompleta = it.nome +
      (it.tam ? " | TAM: " + it.tam : "") +
      (it.cor ? " | COR: " + it.cor : "");

    return '<tr>' +
      '<td class="c">' + escHtml(codigo) + '</td>' +
      '<td>' + escHtml(descCompleta) + '</td>' +
      '<td class="c">6109.10.00</td>' +
      '<td class="c">102</td>' +
      '<td class="c">5102</td>' +
      '<td class="c">UN</td>' +
      '<td class="r">' + it.qtd + ',00</td>' +
      '<td class="r">' + formatarNumeroSemSimbolo(it.precoUnit) + '</td>' +
      '<td class="r"><strong>' + formatarNumeroSemSimbolo(it.totalItem) + '</strong></td>' +
    '</tr>';
  }).join("");

  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">' +
    '<style>' +
      '@page{size:A4;margin:10mm}' +
      'body{font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#111;margin:0;padding:0}' +
      '.danfe{border:1.5px solid #000;padding:6px}' +
      'table{width:100%;border-collapse:collapse;margin-bottom:5px}' +
      'td,th{border:1px solid #000;padding:4px 6px;vertical-align:top}' +
      '.lbl{display:block;font-size:7px;text-transform:uppercase;color:#444;margin-bottom:2px;font-weight:bold}' +
      '.val{font-size:10px;font-weight:bold;color:#000}' +
      '.sec{background:#e5e7eb;font-weight:bold;font-size:8.5px;text-transform:uppercase;letter-spacing:.5px;padding:3px 6px;border:1px solid #000;margin-top:4px}' +
      '.c{text-align:center}.r{text-align:right}' +
      '.itens th{background:#f3f4f6;font-size:8px;text-transform:uppercase;text-align:center}' +
      '.itens td{font-size:9.5px}' +
      '.chave{font-family:"Courier New",monospace;font-size:11px;letter-spacing:1px;font-weight:bold;text-align:center}' +
    '</style></head><body>' +
    '<div class="danfe">' +

      /* Canhoto */
      '<table><tr>' +
        '<td style="width:78%;"><span class="lbl">Recebemos de ' + escHtml(loja.razaoSocial || loja.nome || CONFIG_SCRIPT.NOME_LOJA) + ' os produtos constantes na DANFE / Comprovante abaixo</span><br><br>' +
        '<span style="font-size:8.5px;">DATA DE RECEBIMENTO: ____/____/________ &nbsp;&nbsp;&nbsp;&nbsp; IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR: _______________________________________</span></td>' +
        '<td class="c" style="width:22%;"><strong style="font-size:12px;">DANFE</strong><br><span style="font-size:9px;">PEDIDO Nº <strong>' + escHtml(pedido.id) + '</strong></span><br><span style="font-size:8px;">SÉRIE 001</span></td>' +
      '</tr></table>' +

      '<div style="border-top:1px dashed #666;margin:6px 0;"></div>' +

      /* Cabeçalho Principal */
      '<table><tr>' +
        '<td style="width:42%;">' +
          '<span class="lbl">Identificação do Emitente</span>' +
          '<div style="font-size:14px;font-weight:900;margin:2px 0;">' + escHtml(loja.nome || CONFIG_SCRIPT.NOME_LOJA) + '</div>' +
          '<div style="font-size:9.5px;">' + escHtml(loja.razaoSocial || CONFIG_SCRIPT.RAZAO_SOCIAL) + '</div>' +
          '<div style="font-size:9px;margin-top:3px;">' + escHtml(loja.cidade || CONFIG_SCRIPT.ENDERECO_EMITENTE) + '<br>Tel/WhatsApp: ' + escHtml(loja.telefone || CONFIG_SCRIPT.TELEFONE_LOJA) + '</div>' +
        '</td>' +
        '<td class="c" style="width:22%;">' +
          '<div style="font-size:15px;font-weight:900;">DANFE</div>' +
          '<div style="font-size:8px;line-height:1.25;">Documento Auxiliar de<br>Venda ao Consumidor</div>' +
          '<div style="margin:5px 0;font-size:9px;"><strong>1 - SAÍDA</strong></div>' +
          '<div style="font-size:10px;"><strong>Nº ' + escHtml(pedido.id) + '</strong><br>SÉRIE 001 · FOLHA 1/1</div>' +
        '</td>' +
        '<td style="width:36%;">' +
          '<span class="lbl">Chave de Autenticação do Pedido</span>' +
          '<div class="chave" style="margin:6px 0;">' + chaveAcesso + '</div>' +
          '<span class="lbl">Status do Pagamento</span>' +
          '<div class="val" style="color:#047857;">PAGO E CONFIRMADO (' + escHtml(pedido.pagamento.toUpperCase()) + ')</div>' +
        '</td>' +
      '</tr></table>' +

      '<table><tr>' +
        '<td style="width:55%;"><span class="lbl">Natureza da Operação</span><span class="val">VENDA DE MERCADORIA / ARTIGOS ESPORTIVOS</span></td>' +
        '<td style="width:45%;"><span class="lbl">CNPJ do Emitente</span><span class="val">' + escHtml(loja.cnpj || CONFIG_SCRIPT.CNPJ) + '</span></td>' +
      '</tr></table>' +

      /* Destinatário / Comprador */
      '<div class="sec">Destinatário / Comprador</div>' +
      '<table>' +
        '<tr>' +
          '<td style="width:58%;"><span class="lbl">Nome / Razão Social</span><span class="val">' + escHtml(comp.nome) + '</span></td>' +
          '<td style="width:24%;"><span class="lbl">CPF / CNPJ</span><span class="val">' + escHtml(comp.cpf) + '</span></td>' +
          '<td style="width:18%;"><span class="lbl">Data Emissão</span><span class="val">' + escHtml(pedido.dataConfirmacao || pedido.dataHora) + '</span></td>' +
        '</tr>' +
        '<tr>' +
          '<td><span class="lbl">Endereço</span><span class="val">' + escHtml(comp.rua + ", " + comp.numero + (comp.complemento ? " - " + comp.complemento : "")) + '</span></td>' +
          '<td><span class="lbl">Bairro / Distrito</span><span class="val">' + escHtml(comp.bairro) + '</span></td>' +
          '<td><span class="lbl">CEP</span><span class="val">' + escHtml(comp.cep) + '</span></td>' +
        '</tr>' +
        '<tr>' +
          '<td><span class="lbl">Município</span><span class="val">' + escHtml(comp.cidade) + '</span></td>' +
          '<td><span class="lbl">UF / Fone</span><span class="val">' + escHtml(comp.uf + " · " + comp.telefone) + '</span></td>' +
          '<td><span class="lbl">E-mail</span><span class="val" style="font-size:8.5px;">' + escHtml(comp.email) + '</span></td>' +
        '</tr>' +
      '</table>' +

      /* Cálculo do Valor */
      '<div class="sec">Cálculo do Valor Total da Venda</div>' +
      '<table><tr>' +
        '<td style="width:25%;"><span class="lbl">Valor Total dos Produtos (R$)</span><div class="val r">' + formatarNumeroSemSimbolo(pedido.subtotalCentavos) + '</div></td>' +
        '<td style="width:25%;"><span class="lbl">Valor do Frete (R$)</span><div class="val r">' + formatarNumeroSemSimbolo(pedido.freteCentavos) + '</div></td>' +
        '<td style="width:25%;"><span class="lbl">Desconto (R$)</span><div class="val r">0,00</div></td>' +
        '<td style="width:25%;background:#f3f4f6;"><span class="lbl">Valor Total Pago (R$)</span><div class="val r" style="font-size:12px;">' + formatarNumeroSemSimbolo(pedido.totalCentavos) + '</div></td>' +
      '</tr></table>' +

      /* Produtos */
      '<div class="sec">Dados dos Produtos / Serviços</div>' +
      '<table class="itens">' +
        '<thead><tr>' +
          '<th style="width:11%;">Código</th>' +
          '<th style="width:37%;">Descrição do Produto / Serviço</th>' +
          '<th style="width:10%;">NCM/SH</th>' +
          '<th style="width:6%;">CSOSN</th>' +
          '<th style="width:6%;">CFOP</th>' +
          '<th style="width:5%;">UN</th>' +
          '<th style="width:7%;">Qtde</th>' +
          '<th style="width:9%;">V. Unit.</th>' +
          '<th style="width:9%;">V. Total</th>' +
        '</tr></thead>' +
        '<tbody>' + linhasTabela + '</tbody>' +
      '</table>' +

      /* Dados Adicionais */
      '<div class="sec">Dados Adicionais</div>' +
      '<table><tr>' +
        '<td style="width:68%;height:48px;"><span class="lbl">Informações Complementares</span>' +
          'Pedido realizado na loja oficial <strong>' + escHtml(loja.nome || CONFIG_SCRIPT.NOME_LOJA) + '</strong>.<br>' +
          'Pagamento via <strong>' + escHtml(pedido.pagamento.toUpperCase()) + '</strong> confirmado em ' + escHtml(pedido.dataConfirmacao || pedido.dataHora) + '.' +
        '</td>' +
        '<td style="width:32%;"><span class="lbl">Reservado ao Fisco / Controle Interno</span>Pedido: ' + escHtml(pedido.id) + '</td>' +
      '</tr></table>' +

    '</div>' +
  '</body></html>';
}

/* ==========================================================================
   FUNÇÕES AUXILIARES (PLANILHA, MOEDA, FORMATAÇÃO E RESPOSTAS)
   ========================================================================== */
function lerCatalogoPlanilha() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Produtos");
    if (!sheet) return [];

    var rows = sheet.getDataRange().getValues();
    if (rows.length < 2) return [];

    var lista = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      var id = String(r[0] || "").trim();
      var nome = String(r[1] || "").trim();
      if (!id || !nome) continue;

      var precoRaw = r[3];
      var precoCentavos = 0;
      if (typeof precoRaw === "number") {
        precoCentavos = precoRaw < 1000 ? Math.round(precoRaw * 100) : Math.round(precoRaw);
      } else {
        var limpo = String(precoRaw || "0").replace(/[^\d.,]/g, "").replace(",", ".");
        var num = parseFloat(limpo) || 0;
        precoCentavos = limpo.indexOf(".") >= 0 ? Math.round(num * 100) : Math.round(num);
      }

      var splitList = function (v) {
        return String(v || "").split(/[,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      };

      lista.push({
        id: id,
        nome: nome,
        categoria: String(r[2] || "Geral").trim(),
        preco: precoCentavos,
        tamanhos: splitList(r[4]),
        cores: splitList(r[5]),
        fotos: splitList(r[6]),
        novo: /^(sim|true|1|novo)$/i.test(String(r[7] || "").trim()),
        descricao: String(r[8] || "").trim(),
        indisponiveis: splitList(r[9])
      });
    }
    return lista;
  } catch (e) {
    return [];
  }
}

function obterOuCriarAbaPedidos() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Pedidos");
  if (!sheet) {
    sheet = ss.insertSheet("Pedidos");
    sheet.appendRow([
      "Data/Hora", "Pedido ID", "Status", "Cliente", "CPF", "E-mail",
      "Telefone", "Telefone 2", "CEP", "Endereço Completo", "Itens",
      "Subtotal", "Frete", "Total", "Pagamento", "Token", "Confirmado Em", "Dados JSON"
    ]);
    sheet.getRange(1, 1, 1, 18).setFontWeight("bold");
  }
  return sheet;
}

function formatarMoeda(centavos) {
  return "R$ " + formatarNumeroSemSimbolo(centavos);
}

function formatarNumeroSemSimbolo(centavos) {
  var v = (Number(centavos || 0) / 100).toFixed(2).replace(".", ",");
  return v.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function gerarCodigo(tam) {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var out = "";
  for (var i = 0; i < tam; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

function gerarChaveNumerica44(seed) {
  var nums = "";
  for (var i = 0; i < seed.length; i++) nums += String(seed.charCodeAt(i));
  while (nums.length < 44) nums += String(Math.floor(Math.random() * 10));
  return nums.slice(0, 44).replace(/(\d{4})/g, "$1 ").trim();
}

function escHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function htmlPaginaResposta(titulo, mensagemHtml, sucesso) {
  var cor = sucesso ? "#38bdf8" : "#f87171";
  var html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escHtml(titulo) + ' | Team Lobo Store</title></head>' +
    '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#07080a;color:#eef2f7;font-family:Arial,sans-serif;padding:20px;">' +
      '<div style="max-width:480px;width:100%;background:#0f1217;border:1px solid #262c36;border-top:4px solid ' + cor + ';border-radius:16px;padding:28px;text-align:center;">' +
        '<h1 style="margin:0 0 12px;font-size:24px;color:#fff;">' + escHtml(titulo) + '</h1>' +
        '<p style="margin:0;font-size:15px;line-height:1.6;color:#cbd5e1;">' + mensagemHtml + '</p>' +
      '</div>' +
    '</body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(titulo);
}
