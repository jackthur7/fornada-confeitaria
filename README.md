# Fornada

Gestão de encomendas, custos e produção por fornadas para confeitaria artesanal.

Versão pública de um sistema feito sob medida para uma confeitaria. Marca, receitas, preços e dados da operação original foram retirados. Tudo que aparece aqui é fictício.

## O problema

Minha namorada vende tortas e cookies. A cada fornada, ela refazia as contas de ingredientes e custos ou consultava o bloco de notas do celular.

## O resultado

Ela informa o que vai produzir, por exemplo 20 cookies, e o sistema calcula quanto usar de cada ingrediente e quanto vai gastar. Ele separa o custo da embalagem inteira do custo da parte usada na receita. Ela usa o sistema na produção dela.

## Como usei IA

Levei o problema para a IA, expliquei quais cálculos precisavam ser automáticos e pedi que ela construísse o sistema. A programação foi feita por ela.

**Como verifiquei:** comparei os ingredientes e o custo de uma receita real com um cálculo feito fora do sistema, e os resultados bateram.

**O que aprendi no uso:** o erro de custo que encontramos veio de um preço digitado errado, não do cálculo. O resultado depende dos dados informados, por isso vale conferir os preços ao cadastrar os ingredientes.

## Uso

- **Hoje** reúne a carga de produção, as próximas entregas e fichas com custo ou preço a conferir.
- **Pedidos** permite lançar, reagendar, duplicar e filtrar encomendas. Registre o valor recebido acumulado, incluindo o sinal. A agenda usa a data de entrega como dia de produção.
- **Receitas e Insumos** separam custo da embalagem inteira, consumo por receita e rendimento. Valores em reais. O campo de venda é sempre por unidade. Vazio usa a sugestão baseada na margem e taxa.
- **Produção** agrupa por data e sabor. A conclusão com baixa consome os ingredientes das fornadas inteiras e reaproveita sobras do mesmo dia. Saldos desconhecidos são sinalizados e permanecem desconhecidos. Para corrigir uma entrega antiga que já foi contabilizada, escolha a opção sem baixa.
- **Compras** calcula o intervalo selecionado, subtrai o estoque conhecido e arredonda a compra para pacotes inteiros. Confirme o recebimento apenas quando os pacotes entrarem na cozinha.
- **Financeiro** estima o resultado de pedidos entregues e o saldo dos pedidos pela data prevista. Recebimento não equivale a venda entregue. Não inclui apuração fiscal nem controle bancário.
- **Dados** exporta e restaura uma cópia JSON da cozinha inteira. Antes de restaurar, salve e confira o arquivo anterior. O app oferece desfazer a última alteração enquanto a tela permanecer aberta.

## Desenvolvimento local

Node.js 24 e npm. Em uma cópia limpa, execute os comandos abaixo. A inicialização do banco local é feita uma única vez, após o primeiro build.

```sh
npm ci
npm run check
npm run build
npm run db:local
npm run dev -- --hostname 127.0.0.1
```

Acesse [o app local](http://127.0.0.1:5173/) ou [a demonstração](http://127.0.0.1:5173/demo). A demonstração ignora o banco operacional e reinicia ao recarregar. Para preparar um HTML portátil, execute `npm run demo` após o build. O arquivo fica em `outputs/Fornada-Demo.html`.

## Operação

Aplicação React e TypeScript com Vinext, Cloudflare D1, Drizzle e validação Zod. O servidor de desenvolvimento usa uma identidade de teste. A versão hospedada depende do acesso restrito do Sites e da identidade verificada pelo provedor. Não publique o servidor de desenvolvimento na internet nem confie em cabeçalhos de identidade fora dessa infraestrutura.

Uma instalação corresponde a uma cozinha. As pessoas autorizadas acessam a mesma base com permissão de edição. A revisão de versão protege contra gravações concorrentes. Em conflito, exporte o rascunho local e a versão do servidor antes de decidir. Não há combinação automática das versões. As alterações enviadas ficam temporariamente no armazenamento do navegador até a confirmação. Evite perfis de navegador compartilhados.

O servidor limita o documento a 900.000 bytes. Os campos adicionais da v4 são opcionais para aceitar os registros da v3. Pedidos históricos sem custos congelados usam uma estimativa pelas fichas atuais. O cadastro inicial é uma referência e precisa ser validado pela cozinha. Não carregue o cadastro operacional, arquivos de backup ou credenciais no Git.

## Entrega

`npm run check` executa verificação de tipos, ESLint e testes das regras de negócio. O fluxo de integração também compila a aplicação e a demonstração em cada envio. O GitHub guarda o código. O deploy no Sites é uma operação separada e exige um `project_id` próprio em `.openai/hosting.json`.

Consulte a [lista de verificação](docs/aceite.md).

## Direitos

Código disponível para leitura e avaliação. Sem licença de uso, cópia ou redistribuição. Os componentes de terceiros, como os de `components/ui`, `vendor/` e `build/`, mantêm as próprias licenças.
