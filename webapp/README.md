# 🎈 Dia das Crianças ACATE 2024 - Versão Final

Aplicação web interativa para o evento do Dia das Crianças da ACATE com **controle total do administrador em tempo real**!

## 🌐 URLs

- **Aplicação (Sandbox)**: https://3000-imx19tpdcrfx9u2c61xfg-02b9cc79.sandbox.novita.ai
- **Login de Usuário**: `/` (requer email @acate.com.br)
- **Jogo**: `/game` (participantes jogam ao vivo)
- **Login Admin**: `/admin` (rh@acate.com.br / Senha@nova321)
- **Dashboard Admin**: `/admin/dashboard` (controle completo do evento)

## ✨ Funcionalidades Completas

### 🎯 Para Usuários:
- ✅ Login com nome completo e email @acate.com.br
- ✅ **Timer de 30 segundos** para responder (visual e informativo)
- ✅ **Campo bloqueado após enviar** - não pode alterar resposta
- ✅ Autocomplete de nomes ao digitar
- ✅ Tela "Resposta Enviada" após submissão
- ✅ Aguarda admin passar para próxima foto
- ✅ Estatísticas pessoais de percentual de acertos
- ✅ **Mensagem de finalização** ao completar todas as fotos
- ✅ Polling automático para detectar novas fotos

### 🎮 Para Administradores:

#### **Controle Ao Vivo:**
- ✅ **"Liberar Próxima Foto"** - Libera a próxima na ordem (botão verde)
- ✅ **"Pausar Evento"** - Pausa o fluxo (botão laranja)
- ✅ **"Resetar Tudo"** - Reinicia evento do zero (botão vermelho)
- ✅ **Admin controla quando avançar** - Sem limite de tempo

#### **Gerenciamento de Pessoas:**
- ✅ **Cadastrar** - Upload de foto + nome
- ✅ **Editar** - Atualizar nome e/ou foto (modal)
- ✅ **Excluir** - Remover pessoa e suas tentativas
- ✅ **Listar** - Ver todas com status (liberada/bloqueada)

#### **Organização:**
- ✅ **Drag & Drop** - Arrastar para reordenar sequência
- ✅ **Salvar Ordem** - Persistir ordem personalizada
- ✅ Indicador visual da ordem (#1, #2, #3...)

#### **Métricas:**
- ✅ Cards com totais (usuários, fotos, tentativas)
- ✅ Ranking completo de participantes
- ✅ Percentual de acertos por pessoa
- ✅ Medalhas para top 3 (🥇🥈🥉)

## 🎪 Como Funciona no Evento Ao Vivo

### **Fluxo Recomendado:**

```
1. PREPARAÇÃO (Admin):
   └─ Cadastrar todas as pessoas
   └─ Organizar ordem de apresentação
   └─ Testar com um participante

2. INÍCIO DO EVENTO (Admin):
   └─ Clica "Liberar Próxima Foto"
   └─ Foto aparece para todos os participantes
   
3. RODADA (30 segundos):
   └─ Participantes digitam nomes
   └─ Timer visual de 30s
   └─ Podem enviar antes do tempo acabar
   └─ Após enviar: Campo bloqueado

4. REVELAÇÃO (Admin controla):
   └─ Admin aguarda todos enviarem
   └─ Revela quem era no telão
   └─ Celebra os acertos! 🎉
   └─ Clica "Liberar Próxima Foto"

5. REPETIR até acabar as fotos

6. FINALIZAÇÃO:
   └─ Ver ranking na aba "Métricas"
   └─ Anunciar os vencedores! 🏆
```

## 🎈 Tema: Dia das Crianças

### **Visual Atualizado:**
- 🎈 **Cores**: Azul e Rosa (cores alegres e infantis)
- 👶 **Ícones**: Criança ao invés de fantasma
- 🎉 **Tema**: Celebração do Dia das Crianças
- 🎪 **Atmosfera**: Divertida e colorida

## 🆕 Características desta Versão

### ✅ Funcionalidades Principais:

1. **Timer de 30 segundos**: Visual, sem auto-submit
2. **Campo bloqueado**: Após enviar, não pode alterar
3. **Controle admin**: Total controle de quando avançar
4. **CRUD completo**: Criar, editar, excluir pessoas
5. **Drag & Drop**: Reordenar fotos facilmente
6. **Métricas**: Ranking em tempo real

### 🎯 Fluxo do Participante:

```
Login → Aguarda foto ser liberada → Foto aparece + Timer 30s
→ Digite nome (autocomplete) → Envia resposta
→ CAMPO BLOQUEADO → "Resposta Enviada - Aguarde próxima"
→ Admin avança → Nova foto aparece → Repete
→ Ao final → "Parabéns! Pontuação: X%"
```

### 🎮 Fluxo do Admin:

```
Login → Dashboard → Aba "Gerenciar"
→ Ver lista de pessoas (Editar/Excluir)
→ Aba "Cadastrar" → Adicionar novas
→ Aba "Ordem" → Drag & Drop → Salvar
→ Controle Ao Vivo: "Liberar Próxima" quando pronto
→ Aguarda respostas → Revela no telão → Repete
→ Aba "Métricas" → Ver ranking final
```

## 🗄️ Arquitetura de Dados

### Banco de Dados: Cloudflare D1 (SQLite)

**Tabelas:**
- `users` - Participantes
- `people` - Pessoas/fotos cadastradas
  - `display_order` - Ordem de apresentação
  - `is_unlocked` - Se foi liberada
  - `unlocked_at` - Data/hora da liberação
- `attempts` - Tentativas/respostas
  - Verificação única: user_id + person_id
- `game_sessions` - Sessões de jogo
- `live_event_control` - Estado do evento ao vivo

### Storage: Cloudflare R2
- Fotos enviadas pelos administradores
- Acesso via CDN

## 🛠️ Tecnologias

- **Backend**: Hono (Framework web)
- **Frontend**: HTML/CSS/JavaScript + TailwindCSS
- **Database**: Cloudflare D1 (SQLite distribuído)
- **Storage**: Cloudflare R2 (Object storage)
- **Libraries**:
  - SortableJS (drag & drop)
  - Axios (HTTP client)
  - FontAwesome (ícones)
- **Deploy**: Cloudflare Pages
- **Runtime**: Cloudflare Workers

## 🚀 Guia Rápido de Uso

### **1️⃣ Preparação (Antes do Evento)**

**Admin acessa `/admin/dashboard`:**

1. **Aba "Cadastrar"**:
   - Digite nome completo
   - Selecione foto de criança
   - Clique "Cadastrar Pessoa"
   - Repita para todos

2. **Aba "Gerenciar"** (opcional):
   - Clique ✏️ para editar nome/foto
   - Clique 🗑️ para excluir

3. **Aba "Ordem"**:
   - Arraste fotos para ordem desejada
   - Clique "Salvar Ordem"

### **2️⃣ Durante o Evento (Ao Vivo)**

**Admin controla:**

```
1. Clique "Liberar Próxima Foto"
2. Aguarde 30s ou até todos responderem
3. Revele quem era (telão)
4. Celebre! 🎉
5. Clique "Liberar Próxima Foto" novamente
6. Repita até o final
```

**Participantes:**
- Acessam URL e fazem login
- Veem foto quando admin libera
- Têm 30s para responder
- Campo bloqueia após enviar
- Aguardam próxima foto

### **3️⃣ Após o Evento**

**Admin:**
- Aba "Métricas" → Ver ranking
- Anunciar top 3 🥇🥈🥉

## 📊 Status do Projeto

- ✅ **Ativo** e funcionando no sandbox
- ✅ Timer de 30 segundos
- ✅ Campo bloqueado após resposta
- ✅ Admin controla fluxo completo
- ✅ Editar/excluir pessoas
- ✅ Tema Dia das Crianças (azul e rosa)
- ⚠️ Para produção:
  - Criar banco D1 na Cloudflare
  - Criar bucket R2
  - Executar migrations
  - Deploy: `npm run deploy`

## 🔧 Comandos

```bash
# Build
npm run build

# Migrations local
npm run db:migrate:local

# Seed dados
npm run db:seed

# Reset banco
npm run db:reset

# Dev (sandbox)
npm run dev:sandbox

# Deploy produção
npm run deploy
```

## 🎯 Características Principais

| Aspecto | Detalhes |
|---------|----------|
| **Timer** | 30 segundos (visual) |
| **Auto-submit** | NÃO - Admin controla |
| **Campo após enviar** | BLOQUEADO |
| **Editar pessoa** | ✅ Modal de edição |
| **Excluir pessoa** | ✅ Com confirmação |
| **Gerenciamento** | CRUD completo |
| **Controle admin** | 100% manual |
| **Tema** | Dia das Crianças 🎈 |
| **Cores** | Azul e Rosa |

## 📝 Dicas para o Evento

### **Para o Admin:**
- ✅ Teste antes com 2-3 pessoas
- ✅ Cadastre todas as fotos com antecedência
- ✅ Defina ordem cronológica ou por dificuldade
- ✅ Tenha notebook + projetor para telão
- ✅ Aguarde maioria enviar antes de revelar
- ✅ Celebre cada acerto!

### **Para Participantes:**
- ✅ Use celular/tablet
- ✅ Login antes do evento começar
- ✅ Preste atenção no timer
- ✅ Use autocomplete para ajudar
- ✅ Após enviar, aguarde próxima
- ✅ Acompanhe seu percentual

## 🎉 Melhorias Futuras (Opcional)

- Som quando nova foto é liberada
- Modo telão (fullscreen para projetor)
- Export ranking em CSV/Excel
- Gráficos de desempenho
- Sistema de pontuação por tempo
- Modo de equipes
- Animações mais divertidas

## 📄 Licença

Projeto desenvolvido para uso interno da ACATE.

---

**Desenvolvido com ❤️ para o Dia das Crianças ACATE 2024** 🎈👶🎉

**Versão Final - Tema Dia das Crianças + Controle Total + CRUD Completo!** 🎪🎯⚡
