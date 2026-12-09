# Guia de Fechamento no Google Apps Script

Esta versão do guia roda no Google Workspace da empresa, como o Quality Insights.
Cada pessoa entra com a conta de trabalho, e os dados ficam no seu Google Drive:

- uma **Planilha** chamada "Guia de Fechamento - Dados", com as abas FAQ, Duvidas, Mensagens, Gestao e Feedback;
- uma **pasta** chamada "Guia de Fechamento - Prints", com os prints enviados.

As duas são criadas automaticamente no passo 4.

## Arquivos

| Arquivo | O que é |
|---|---|
| `Código.gs` | O servidor: lê e grava a planilha, salva os prints e controla quem pode fazer o quê. |
| `Index.html` | A página: o guia de fechamento, o FAQ Tasks 99 e a aba de Dúvidas. |
| `appsscript.json` | Configurações (fuso horário, permissões, publicação). Opcional. |

## Passo a passo

1. Abra **script.google.com** com a conta de trabalho e clique em **Novo projeto**. Dê o nome **Guia de Fechamento**.
2. No arquivo **Código.gs** que já vem aberto, apague tudo e cole o conteúdo de `Código.gs`.
3. Clique no **+** ao lado de "Arquivos" → **HTML**, dê o nome **Index** (sem ".html") e cole o conteúdo de `Index.html`.
4. Na barra de cima, escolha a função **configurar** e clique em **Executar**. O Google vai pedir autorização: clique em **Revisar permissões**, escolha a sua conta e **Permitir**.
   Depois disso, a planilha e a pasta aparecem no seu Drive. O link da planilha aparece em **Registro de execução**.
5. Clique em **Implantar** → **Nova implantação** → no ícone de engrenagem, escolha **App da Web**:
   - **Executar como:** Eu
   - **Quem pode acessar:** Qualquer pessoa em 99app.com (a opção com o domínio da empresa)

   Clique em **Implantar** e copie o **URL do app da Web**. É esse link que a equipe vai usar.
6. **Quem é da Gestão:** abra a planilha "Guia de Fechamento - Dados", aba **Gestao**, e escreva um e-mail por linha na coluna A.
   Você já está lá como responsável. Quem estiver nessa lista vê as dúvidas de todos, responde, muda o status e publica no FAQ.

## Como cada um usa

- **Analistas:** procuram no FAQ; se não encontrarem, enviam a dúvida com prints (opcionais, até 3, até 5 MB cada). A dúvida entra na hora como **Em análise** e já aparece no FAQ assim, para ninguém perguntar de novo. Na aba **Dúvidas da equipe** veem as dúvidas de todos e acompanham as respostas, mas não respondem.
- **QA/Gestão:** veem tudo na aba **Dúvidas recebidas** (com o número de dúvidas esperando resposta) e respondem com texto e prints. Ao responder, a dúvida fica **Respondida** e, com a caixinha **"Incluir no FAQ"** marcada (padrão), a pergunta e a resposta vão para o FAQ automaticamente. Desmarque a caixinha quando a resposta não deve ir para o FAQ. Se a pergunta já estiver no FAQ, a caixinha vem desmarcada; marque para trocar o passo a passo pela nova resposta. Título e passos podem ser ajustados depois com **Editar** no FAQ.
- **Ver como (no topo):** para demonstrações, quem é da Gestão pode alternar entre a visão de **Analista** e a de **QA/Gestão**. Para quem não está na lista da Gestão, a opção QA/Gestão fica desativada, e o servidor também recusa respostas e publicações dessas pessoas.

## Link para apresentações (só a visão de analista)

Acrescente `?visao=analista` no fim do link do app, por exemplo:
`https://script.google.com/a/99app.com/macros/s/SEU-ID/exec?visao=analista`

Nesse link não aparecem o seletor "Ver como", os controles da Gestão nem a aba Feedback recebido, nem para o responsável.
Tudo o mais funciona como para um analista. O link normal continua igual.

## Atualizar depois de mudar o código

Cole o código novo e vá em **Implantar** → **Gerenciar implantações** → ícone de lápis → em "Versão", escolha **Nova versão** → **Implantar**.
O link continua o mesmo.

## Bom saber

- A planilha e a pasta ficam no **seu** Drive e não são compartilhadas: as pessoas só veem os dados pelo app. Para a Gestão abrir a planilha direto, compartilhe com ela.
  Se o app for passar para outra pessoa ou área, transfira o projeto, a planilha e a pasta.
- A pasta de prints guarda dados de lojas e clientes: siga as regras de dados da empresa.
- **Feedback:** o botão "Dar feedback" leva a um formulário dentro do próprio app. Os comentários ficam na aba **Feedback** da planilha e na aba **Feedback recebido** do app, que só o responsável pelo app (quem publicou) vê. Quem marca "Enviar anonimamente" não tem o e-mail gravado.
- Se alguma aba da planilha for apagada sem querer, o app recria a aba (vazia) na próxima vez que for aberto.
- Para juntar ao Quality Insights, quem mantém aquele projeto pode copiar estes dois arquivos para lá. Como os dois projetos têm uma função `doGet`, a página precisa virar uma seção do Quality Insights em vez de um app separado.
