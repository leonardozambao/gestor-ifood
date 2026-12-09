# Estoque e precificacao para loja de doces

Aplicacao web para cadastrar compras, acompanhar o estoque restante, registrar consumo parcial e calcular o preco de venda de cada doce. Os dados ficam em uma planilha privada criada automaticamente no Google Drive da conta que publica o app.

## Colocar para funcionar

1. Acesse [script.google.com](https://script.google.com/) com a conta Google que sera dona dos dados e crie um projeto.
2. No editor, substitua o conteudo do arquivo `Code.gs` pelo arquivo deste projeto. Crie um arquivo HTML chamado `Index` e copie o conteudo de `Index.html`.
3. Em **Configuracoes do projeto**, habilite a exibicao do arquivo de manifesto `appsscript.json` e substitua seu conteudo pelo manifesto deste projeto.
4. Clique em **Implantar > Nova implantacao**, escolha **App da Web**, configure **Executar como: eu** e **Quem pode acessar: somente eu**. Conclua a autorizacao do Google.
5. Abra o endereco do app no PC e no celular, sempre conectado a mesma conta Google. Na primeira abertura, a planilha privada sera criada no Drive; o link para ela aparece no proprio app.

Nao compartilhe o endereco publicado. A configuracao de acesso “somente eu” limita o app a conta que o publicou. A planilha criada tambem fica no Drive dessa conta; nao altere suas permissoes para “qualquer pessoa com o link”.

## Como usar

- **Estoque:** cadastre cada compra com quantidade, unidade e valor total pago. Compras futuras do mesmo ingrediente atualizam o saldo e o custo medio ponderado.
- **Uso parcial:** em **Registrar uso**, informe a quantidade consumida; o saldo e o total usado ficam registrados. **Ajustar saldo** serve para corrigir o saldo fisico contado.
- **Precificacao:** informe as quantidades de ingredientes usadas na receita inteira e quantos doces o lote rendeu. O custo dos ingredientes e dividido pelo rendimento; embalagem e outros custos sao informados por doce. O app calcula o custo unitario, o preco sugerido e a margem do preco escolhido.

Exemplo: se a receita inteira usa 1 lata de leite condensado e rende 5 doces, informe quantidade 1 para esse ingrediente e rendimento 5. Para os potes, informe o custo de um pote em **Embalagem por produto**; alternativamente, inclua-os na receita inteira com quantidade 5 e nao repita esse custo no campo de embalagem.

Use unidades consistentes entre compra e receita (por exemplo, cadastre e use sempre gramas, ou sempre quilogramas). A taxa do iFood pode variar conforme o contrato e o plano. O calculo nao substitui a inclusao de impostos, promocionais, mao de obra ou outros custos: adicione-os em “Outros custos” quando aplicavel.
