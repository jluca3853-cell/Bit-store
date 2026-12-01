# BIT STORE

Plataforma SaaS para criação e gerenciamento de lojas virtuais.

## Estado atual
Esta é a primeira versão de desenvolvimento: página inicial, cadastro, login com senha criptografada, sessão e painel privado básico. O criador de lojas, produtos, pedidos, pagamentos e subdomínios ainda não foi implementado.

## Requisitos
- Node.js 18 ou superior
- npm

## Instalação
```bash
npm install
```

Configure as variáveis de ambiente antes de iniciar:
- `SESSION_SECRET`: chave aleatória longa e privada (obrigatória em produção).
- `NODE_ENV=production` no ambiente de produção.
- `PORT`: porta fornecida pela hospedagem (opcional; padrão 3000).

Inicie com:
```bash
npm start
```

## Importante para hospedagem
A versão inicial guarda usuários e sessões em arquivos locais na pasta `data`. Use somente em ambiente de teste com disco persistente e uma única instância. Antes de abrir ao público ou escalar, migrar usuários e sessões para banco de dados persistente (por exemplo, PostgreSQL) e armazenamento de sessão compartilhado.

Nunca publique sua `SESSION_SECRET` ou credenciais.
