# 🚀 Quick Start - Deploy VPS

Guia super rápido para subir a aplicação na VPS em 5 minutos!

## 📋 Método 1: Script Automático (Mais Fácil)

```bash
# 1. Conectar na VPS
ssh root@seu-servidor.com

# 2. Clonar repositório
git clone https://github.com/SEU-USUARIO/webapp.git
cd webapp

# 3. Rodar script de instalação
chmod +x install-vps.sh
./install-vps.sh

# 4. Liberar porta no firewall
sudo ufw allow 3000/tcp
sudo ufw enable

# 5. PRONTO! Acesse:
# http://SEU-IP:3000
```

## 📋 Método 2: Passo a Passo Manual

```bash
# 1. Conectar na VPS
ssh root@seu-servidor.com

# 2. Instalar Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 3. Instalar PM2
sudo npm install -g pm2

# 4. Clonar e configurar
git clone https://github.com/SEU-USUARIO/webapp.git
cd webapp
npm install
cp .env.example .env

# 5. Configurar banco
npm run db:migrate:local
npm run db:seed

# 6. Build e iniciar
npm run build
pm2 start server-vps.js --name dia-criancas-acate
pm2 save
pm2 startup

# 7. Firewall
sudo ufw allow 3000/tcp
sudo ufw enable

# 8. PRONTO! Acesse:
# http://SEU-IP:3000
```

## 🐳 Método 3: Docker (Recomendado)

```bash
# 1. Conectar e instalar Docker
ssh root@seu-servidor.com
sudo apt install -y docker.io docker-compose

# 2. Clonar e configurar
git clone https://github.com/SEU-USUARIO/webapp.git
cd webapp
cp .env.example .env

# 3. Iniciar
docker-compose up -d

# 4. Firewall
sudo ufw allow 3000/tcp
sudo ufw enable

# 5. PRONTO! Acesse:
# http://SEU-IP:3000
```

## 🌐 Adicionar Nginx (Opcional)

```bash
# 1. Instalar Nginx
sudo apt install -y nginx

# 2. Copiar configuração
sudo cp nginx.conf /etc/nginx/sites-available/dia-criancas-acate
sudo ln -s /etc/nginx/sites-available/dia-criancas-acate /etc/nginx/sites-enabled/

# 3. Editar e adicionar seu domínio
sudo nano /etc/nginx/sites-available/dia-criancas-acate
# Substitua: server_name _; por server_name seu-dominio.com;

# 4. Testar e reiniciar
sudo nginx -t
sudo systemctl restart nginx

# 5. Liberar portas
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# 6. PRONTO! Acesse:
# http://seu-dominio.com
```

## 🔒 Adicionar SSL/HTTPS (Opcional)

```bash
# 1. Instalar Certbot
sudo apt install -y certbot python3-certbot-nginx

# 2. Obter certificado
sudo certbot --nginx -d seu-dominio.com

# 3. PRONTO! Acesse:
# https://seu-dominio.com
```

## 📊 Comandos Úteis

```bash
# Ver status
pm2 status

# Ver logs
pm2 logs dia-criancas-acate

# Reiniciar
pm2 restart dia-criancas-acate

# Parar
pm2 stop dia-criancas-acate

# Ver uso de recursos
pm2 monit
```

## 🐛 Problemas Comuns

### Aplicação não inicia
```bash
pm2 logs dia-criancas-acate --lines 50
npm run build
pm2 restart dia-criancas-acate
```

### Porta 3000 em uso
```bash
sudo lsof -i :3000
sudo kill -9 $(sudo lsof -t -i:3000)
pm2 restart dia-criancas-acate
```

### Erro 502 (com Nginx)
```bash
pm2 status  # Verificar se app está rodando
sudo systemctl restart nginx
sudo tail -f /var/log/nginx/error.log
```

## 📝 Informações Importantes

**Login Admin:**
- Email: `rh@acate.com.br`
- Senha: `Senha@nova321`

**Portas:**
- Aplicação direta: `3000`
- Com Nginx HTTP: `80`
- Com Nginx HTTPS: `443`

**Arquivos importantes:**
- Logs: `./logs/*.log`
- Banco: `.wrangler/state/v3/d1/`
- Uploads: `./uploads/`

## 🔐 Segurança (IMPORTANTE!)

Após deploy, faça:

```bash
# 1. Alterar senha do admin (no código ou .env)
nano .env  # Adicionar variáveis de senha

# 2. Configurar firewall
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw allow 3000/tcp  # App (se não usar Nginx)
sudo ufw enable

# 3. Instalar fail2ban (proteção contra brute force)
sudo apt install -y fail2ban
sudo systemctl enable fail2ban

# 4. Configurar backups automáticos
crontab -e
# Adicionar: 0 2 * * * tar -czf ~/backups/webapp-$(date +\%Y\%m\%d).tar.gz /caminho/para/webapp/.wrangler
```

## 🎉 Pronto!

Sua aplicação está rodando! 

**Acesse:**
- Direto: `http://SEU-IP:3000`
- Com domínio: `http://seu-dominio.com`
- Com SSL: `https://seu-dominio.com`

**Precisa de ajuda?** Veja `DEPLOY-VPS.md` para guia completo.

---

**Bom evento do Dia das Crianças! 🎈👶🎉**
