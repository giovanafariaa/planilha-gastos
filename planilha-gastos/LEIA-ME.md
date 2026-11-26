# 💰 Meus Gastos

Planilha de gastos mensal que funciona como **site** e como **app no celular**, com **conta na nuvem (MongoDB)**: se a pessoa perder ou trocar o celular, é só entrar de novo com e-mail e senha que os dados voltam.

## O que tem
- Saldo do início do mês, entradas e saídas com **data e hora**
- Categorias com emoji e cor (Lazer, Escola, Van, Roupa, Casa…), que dá para criar e editar
- Busca e filtros por tipo e categoria
- Gráfico de rosca por categoria, gráfico por dia com a linha do saldo e resumo do mês
- Tema claro/escuro, funciona offline, exporta para Excel (CSV), backup em arquivo
- **Conta opcional**: sem conta, os dados ficam só no aparelho. Com conta, sincronizam sozinhos.

## Estrutura
```
public/          → o app (HTML, CSS, JS, ícones, modo offline)
server.js        → servidor Node.js: entrega o site + API de login e dados
package.json     → dependências (express, mongodb, bcryptjs, jsonwebtoken…)
.env.example     → modelo das configurações
render.yaml      → configuração pronta para o Render
```

---

## Passo a passo para colocar no ar (tudo grátis)

São três serviços gratuitos: **MongoDB Atlas** (o banco de dados), **GitHub** (guardar o código) e **Render** (rodar o servidor).

### 1. Criar o banco no MongoDB Atlas
1. Crie uma conta em https://www.mongodb.com/cloud/atlas/register
2. Clique em **Create** → escolha o plano **M0 (Free)** → região mais próxima (ex.: São Paulo) → **Create Deployment**.
3. Na tela que aparece, crie um **usuário e senha do banco** (anote; evite caracteres especiais como `@ : / ?` na senha).
4. Vá em **Network Access** → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`) → Confirm.
   (É necessário porque o Render não tem IP fixo no plano grátis. A proteção fica por conta do usuário/senha do banco.)
5. Vá em **Database** → **Connect** → **Drivers** e copie a *connection string*, algo como:
   `mongodb+srv://usuario:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority`
   Troque `<db_password>` pela senha do passo 3.

### 2. Subir o código para o GitHub
1. Crie uma conta em https://github.com e um repositório novo (pode ser privado).
2. Clique em **uploading an existing file** e arraste **todo o conteúdo desta pasta** (a pasta `public`, `server.js`, `package.json`, `render.yaml` etc.). **Não** envie a pasta `node_modules` nem um arquivo `.env`.
3. Clique em **Commit changes**.

### 3. Publicar no Render
1. Crie uma conta em https://render.com (pode entrar com o GitHub).
2. **New +** → **Blueprint** → escolha o repositório. O Render lê o `render.yaml` sozinho.
   (Ou: **New +** → **Web Service** → repositório → Build: `npm install` → Start: `npm start` → plano **Free**.)
3. Em **Environment**, preencha:
   - `MONGODB_URI` = a connection string do passo 1
   - `JWT_SECRET` = qualquer frase longa e aleatória (no Blueprint ela já é gerada sozinha)
4. Aguarde o deploy. Você recebe um link tipo `https://meus-gastos.onrender.com`. Pronto!

> ⏳ **Detalhe do plano grátis do Render:** depois de ~15 min sem uso o servidor "dorme" e o primeiro acesso demora uns 30–60 segundos para acordar. O app abre na hora mesmo assim (os dados do aparelho aparecem direto), e a sincronização acontece assim que o servidor responde.

### 4. Instalar como app no celular
Abra o link do Render no celular:
- **Android (Chrome):** menu ⋮ → **Instalar app** (ou o botão 📲 no topo do app)
- **iPhone (Safari):** Compartilhar → **Adicionar à Tela de Início**

---

## Como funciona a conta
- Toque no 👤 no topo → **Criar conta** (e-mail + senha de pelo menos 6 caracteres).
- Os lançamentos que já estavam no aparelho são enviados para a conta.
- Cada alteração é salva no aparelho na hora e enviada para a nuvem em seguida. A bolinha no 👤 mostra o estado: 🟢 sincronizado, 🟡 enviando, ⚪ sem internet (envia quando voltar).
- **Perdeu ou trocou de celular?** Instale o app no novo, toque em 👤 → **Entrar** → os dados voltam.
- Dá para usar a mesma conta no celular e no computador ao mesmo tempo. Ao abrir o app, ele busca a versão mais recente.

**Segurança:** as senhas são guardadas criptografadas (bcrypt), o login usa token (JWT) e há limite de tentativas contra força bruta. Cada pessoa só acessa os próprios dados.

**Limitação:** ainda não existe "esqueci minha senha" por e-mail, porque isso exige um serviço de envio de e-mails. Por enquanto, quem estiver logado pode trocar a senha em 👤 → Trocar senha. Se alguém esquecer a senha, o administrador pode apagar o usuário no Atlas (coleção `usuarios`) e a pessoa cria a conta de novo (os dados ficam na coleção `dados`).

## Rodar no computador
```bash
npm install
cp .env.example .env     # e preencha MONGODB_URI e JWT_SECRET
npm start                # abre em http://localhost:3000
```

## Usar só como site, sem conta (opcional)
A pasta `public/` funciona sozinha em qualquer hospedagem estática (Netlify Drop, GitHub Pages). Nesse caso os dados ficam só no aparelho e o login não funciona. Para ter a conta na nuvem, use o Render, que entrega o site e a API juntos.
