# 📦 Resumo - Deploy VPS

## 🎯 O que foi criado para você:

### 📄 Arquivos de Configuração:
- ✅ `Dockerfile` - Para rodar em container Docker
- ✅ `docker-compose.yml` - Orquestração Docker
- ✅ `server-vps.js` - Servidor Node.js para VPS
- ✅ `.env.example` - Exemplo de variáveis de ambiente
- ✅ `ecosystem.config.cjs` - Configuração PM2
- ✅ `nginx.conf` - Configuração Nginx pronta

### 📚 Guias:
- ✅ `QUICKSTART-VPS.md` - **Guia rápido (5 minutos)**
- ✅ `DEPLOY-VPS.md` - Guia completo e detalhado

### 🔧 Scripts:
- ✅ `install-vps.sh` - **Script de instalação automática**

---

## 🚀 Como Fazer Deploy (3 Opções)

### Opção 1: Script Automático (MAIS FÁCIL) ⭐

```bash
# Na sua VPS
git clone SEU-REPOSITORIO
cd webapp
chmod +x install-vps.sh
./install-vps.sh

# Liberar firewall
sudo ufw allow 3000/tcp
sudo ufw enable

# Acesse: http://SEU-IP:3000
```

### Opção 2: Docker (RECOMENDADO)

```bash
# Na sua VPS
git clone SEU-REPOSITORIO
cd webapp
sudo apt install -y docker.io docker-compose
docker-compose up -d

# Acesse: http://SEU-IP:3000
```

### Opção 3: Manual

```bash
# Na sua VPS
# 1. Instalar Node.js 20 e PM2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

# 2. Clonar e configurar
git clone SEU-REPOSITORIO
cd webapp
npm install
npm run db:migrate:local
npm run db:seed
npm run build

# 3. Iniciar
pm2 start server-vps.js --name dia-criancas-acate
pm2 save
pm2 startup

# Acesse: http://SEU-IP:3000
```

---

## 📋 Requisitos da VPS

### Mínimo:
- **Sistema:** Ubuntu 20.04+ ou Debian 11+
- **RAM:** 1GB
- **Disco:** 10GB
- **Porta:** 3000 liberada

### Software (será instalado):
- Node.js 20+
- PM2 ou Docker
- Nginx (opcional)

---

## 🔑 Informações Importantes

### Login Admin:
- **Email:** `rh@acate.com.br`
- **Senha:** `Senha@nova321`
- ⚠️ **ALTERE A SENHA EM PRODUÇÃO!**

### URLs de Acesso:
- **Aplicação direta:** `http://SEU-IP:3000`
- **Com Nginx:** `http://seu-dominio.com`
- **Com SSL:** `https://seu-dominio.com`

### Comandos Úteis:

**PM2 (sem Docker):**
```bash
pm2 status                  # Ver status
pm2 logs                    # Ver logs
pm2 restart all             # Reiniciar
pm2 stop all                # Parar
```

**Docker:**
```bash
docker-compose ps           # Ver status
docker-compose logs -f      # Ver logs
docker-compose restart      # Reiniciar
docker-compose down         # Parar
```

---

## 📁 Estrutura de Arquivos

```
webapp/
├── src/                    # Código fonte
├── dist/                   # Build (gerado)
├── .wrangler/             # Banco de dados SQLite
├── uploads/               # Fotos enviadas
├── logs/                  # Logs da aplicação
├── Dockerfile             # Configuração Docker
├── docker-compose.yml     # Orquestração Docker
├── server-vps.js          # Servidor VPS
├── ecosystem.config.cjs   # Configuração PM2
├── install-vps.sh         # Script instalação
├── nginx.conf             # Config Nginx
├── QUICKSTART-VPS.md      # Guia rápido
└── DEPLOY-VPS.md          # Guia completo
```

---

## 🔒 Segurança (CRÍTICO!)

### Após Deploy, FAÇA:

1. **Alterar senha do admin** (no código ou .env)
2. **Configurar firewall:**
   ```bash
   sudo ufw allow 22/tcp    # SSH
   sudo ufw allow 80/tcp    # HTTP  
   sudo ufw allow 443/tcp   # HTTPS
   sudo ufw allow 3000/tcp  # App (se sem Nginx)
   sudo ufw enable
   ```

3. **Instalar fail2ban:**
   ```bash
   sudo apt install -y fail2ban
   ```

4. **Configurar SSL (se usar domínio):**
   ```bash
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d seu-dominio.com
   ```

5. **Configurar backups:**
   ```bash
   # Backup manual
   tar -czf backup-$(date +%Y%m%d).tar.gz .wrangler/ uploads/
   
   # Backup automático (crontab)
   crontab -e
   # Adicionar: 0 2 * * * tar -czf ~/backup-$(date +\%Y\%m\%d).tar.gz /caminho/webapp/.wrangler
   ```

---

## 🌐 Adicionar Nginx (Opcional mas Recomendado)

```bash
# 1. Instalar
sudo apt install -y nginx

# 2. Copiar config
sudo cp nginx.conf /etc/nginx/sites-available/dia-criancas-acate
sudo ln -s /etc/nginx/sites-available/dia-criancas-acate /etc/nginx/sites-enabled/

# 3. Editar e adicionar domínio
sudo nano /etc/nginx/sites-available/dia-criancas-acate
# Mudar: server_name _; para server_name seu-dominio.com;

# 4. Testar e aplicar
sudo nginx -t
sudo systemctl restart nginx
```

---

## 🐛 Problemas Comuns

### Aplicação não inicia:
```bash
pm2 logs dia-criancas-acate --lines 50
pm2 restart dia-criancas-acate
```

### Porta 3000 em uso:
```bash
sudo lsof -i :3000
sudo kill -9 $(sudo lsof -t -i:3000)
pm2 restart dia-criancas-acate
```

### Banco de dados com erro:
```bash
npm run db:reset
pm2 restart dia-criancas-acate
```

### Erro 502 (Nginx):
```bash
pm2 status
sudo systemctl restart nginx
```

---

## 📞 Checklist Pós-Deploy

- [ ] Aplicação rodando (teste `curl http://localhost:3000`)
- [ ] Login admin funciona
- [ ] Upload de fotos funciona
- [ ] Firewall configurado
- [ ] PM2/Docker iniciando no boot
- [ ] Senha do admin alterada
- [ ] Nginx configurado (se aplicável)
- [ ] SSL configurado (se aplicável)
- [ ] Backups configurados
- [ ] Domínio apontando (se aplicável)

---

## 🎓 Guias Disponíveis

1. **`QUICKSTART-VPS.md`** ⚡ - Guia super rápido (5 min)
2. **`DEPLOY-VPS.md`** 📖 - Guia completo e detalhado
3. **`install-vps.sh`** 🤖 - Script automático

---

## 🎯 Próximos Passos

1. **Escolha um método** de deploy (recomendo script automático)
2. **Execute na VPS** seguindo um dos guias
3. **Configure firewall** e libere as portas
4. **Teste o acesso** via navegador
5. **(Opcional) Configure Nginx** para usar domínio
6. **(Opcional) Configure SSL** com Let's Encrypt

---

## 💡 Dicas

- **Desenvolvimento:** Use `npm run dev:sandbox`
- **Produção VPS:** Use PM2 ou Docker
- **Logs:** Sempre verifique os logs em caso de erro
- **Backup:** Faça backup do diretório `.wrangler/` (banco de dados)
- **SSL Grátis:** Use Let's Encrypt com Certbot
- **Monitoramento:** Use `pm2 monit` para ver uso de recursos

---

## 📞 Suporte

Se tiver problemas:

1. **Veja os logs:**
   - PM2: `pm2 logs dia-criancas-acate`
   - Docker: `docker-compose logs -f`

2. **Verifique status:**
   - PM2: `pm2 status`
   - Docker: `docker-compose ps`

3. **Teste conexão:**
   ```bash
   curl http://localhost:3000
   ```

4. **Reinicie:**
   - PM2: `pm2 restart dia-criancas-acate`
   - Docker: `docker-compose restart`

---

## 🎉 Pronto!

Agora você tem tudo para fazer deploy na VPS!

**Escolha um método e siga o guia correspondente:**
- 🚀 Rápido: `./install-vps.sh`
- 🐳 Docker: `docker-compose up -d`
- 📖 Manual: Veja `DEPLOY-VPS.md`

**Bom evento do Dia das Crianças! 🎈👶🎉**
