function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var pedido = body.pedido || {};
    var htmlDanfe = body.htmlDanfe || "";

    // 1. Grava o pedido na aba "Pedidos"
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Pedidos") || ss.insertSheet("Pedidos");
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "Pedido ID", "Data", "Cliente", "CPF", "E-mail", "Telefone",
        "Endereço", "Itens", "Pagamento", "Total", "Chave DANFE"
      ]);
    }

    var resumoItens = (pedido.itens || [])
      .map(function (i) { return i.qtd + "x " + i.nome + " (" + i.cor + "/" + i.tamanho + ")"; })
      .join(" | ");

    var enderecoCompleto =
      pedido.rua + ", " + pedido.numero + " - " + pedido.bairro +
      " - " + pedido.cidade + "/" + pedido.uf + " (CEP: " + pedido.cep + ")";

    sheet.appendRow([
      pedido.id,
      pedido.data,
      pedido.nome,
      pedido.cpf,
      pedido.email,
      pedido.telefone,
      enderecoCompleto,
      resumoItens,
      pedido.pagamento,
      pedido.total,
      pedido.chaveAcesso
    ]);

    // 2. Converte o HTML do DANFE personalizado da Mood Carioca em PDF real
    var pdfBlob = Utilities.newBlob(htmlDanfe, "text/html", "DANFE-Mood-Carioca-" + pedido.id + ".html")
      .getAs("application/pdf")
      .setName("DANFE-Mood-Carioca-" + pedido.id + ".pdf");

    // 3. Envia e-mail para o cliente com o DANFE em PDF anexo + Pix Copia e Cola
    var assunto = "Mood Carioca — Comprovante & DANFE do Pedido #" + pedido.id;
    var corpoHtml =
      "<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#faf6ef;border:1px solid #dfd5c5;padding:24px;color:#1b1815'>" +
        "<h2 style='margin:0 0 8px;letter-spacing:.05em'>MOOD <span style='color:#c88a4b'>CARIOCA</span></h2>" +
        "<p>Olá, <strong>" + pedido.nome + "</strong>! Recebemos o seu pedido <strong>#" + pedido.id + "</strong>.</p>" +
        "<p>Segue em anexo o seu <strong>DANFE Simplificado personalizado (PDF)</strong> com todos os detalhes das suas peças e dados de entrega.</p>" +
        (pedido.pagamento === "pix"
          ? "<div style='background:#fff;border:1px solid #d8cfc2;padding:14px;border-radius:8px;margin:16px 0'>" +
              "<strong>Pix Copia e Cola:</strong><br>" +
              "<code style='display:block;word-break:break-all;font-size:11px;margin-top:6px;background:#f4efe6;padding:8px'>" +
                pedido.payloadPix +
              "</code>" +
            "</div>"
          : "") +
        "<p style='font-size:13px;color:#6b5e50'>Qualquer dúvida, basta responder este e-mail ou chamar a equipe Mood Carioca no WhatsApp.</p>" +
      "</div>";

    MailApp.sendEmail({
      to: pedido.email,
      bcc: Session.getActiveUser().getEmail(), // Cópia para o e-mail da Mood Carioca
      subject: assunto,
      htmlBody: corpoHtml,
      attachments: [pdfBlob]
    });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, pedidoId: pedido.id }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, erro: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
