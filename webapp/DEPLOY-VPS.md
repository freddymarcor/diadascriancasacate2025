# 🚀 Guia de Deploy para VPS - Dia das Crianças ACATE

Este guia te ajudará a fazer o deploy da aplicação em uma VPS (Virtual Private Server).

## 📋 Pré-requisitos na VPS

### Obrigatório:
- ✅ Ubuntu 20.04+ ou Debian 11+
- ✅ Acesso root ou sudo
- ✅ Mínimo 1GB RAM
- ✅ Mínimo 10GB espaço em disco
- ✅ Porta 3000 ou 80 liberada no firewall

### Software necessário:
- Node.js 20+
- npm ou yarn
- PM2 (gerenciador de processos)
- Nginx (opcional, para proxy reverso)

## 🎯 Opção 1: Deploy Simples (Sem Docker)

### 1️⃣ Preparar VPS

```bash
# Conectar na VPS via SSH
ssh root@seu-servidor.com

# Atualizar sistema
sudo apt update && sudo apt upgrade -y

# Instalar Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verificar instalação
node --version  # Deve mostrar v20.x.x
npm --version

# Instalar PM2 globalmente
sudo npm install -g pm2

# Criar usuário para a aplicação (opcional mas recomendado)
sudo useradd -m -s /bin/bash webapp
sudo usermod -aG sudo webapp
```

### 2️⃣ Transferir Aplicação

**Opção A: Via Git (Recomendado)**
```bash
# Na VPS
cd /home/webapp
git clone https://github.com/SEU-USUARIO/webapp.git
cd webapp
```

**Opção B: Via SCP/RSYNC**
```bash
# No seu computador local
cd /home/user/webapp
rsync -avz --exclude 'node_modules' --exclude '.wrangler' . root@seu-servidor:/home/webapp/dia-criancas-acate/
```

### 3️⃣ Configurar Aplicação

```bash
# Na VPS, dentro da pasta do projeto
cd /home/webapp/webapp

# Instalar dependências
npm install

# Criar arquivo .env
cp .env.example .env
nano .env  # Edite se necessário

# Configurar banco de dados
npm run db:migrate:local
npm run db:seed

# Build da aplicação
npm run build
```

### 4️⃣ Configurar PM2

Criar arquivo `ecosystem.config.cjs`:

```bash
cat > ecosystem.config.cjs << 'EOF'
module.exports = {
  apps: [{
    name: 'dia-criancas-acate',
    script: 'server-vps.js',
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s'
  }]
}
EOF

# Criar pasta de logs
mkdir -p logs
```

### 5️⃣ Iniciar Aplicação

```bash
# Iniciar com PM2
pm2 start ecosystem.config.cjs

# Ver status
pm2 status

# Ver logs
pm2 logs dia-criancas-acate --lines 50

# Salvar configuração do PM2
pm2 save

# Configurar PM2 para iniciar no boot
pm2 startup
# Copie e execute o comando que aparecer
```

### 6️⃣ Configurar Firewall

```bash
# Permitir porta 3000
sudo ufw allow 3000/tcp

# Ou se usar Nginx (porta 80)
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Ativar firewall
sudo ufw enable
```

### 7️⃣ Acessar Aplicação

```
http://SEU-IP:3000
```

---

## 🐳 Opção 2: Deploy com Docker (Recomendado para Produção)

### 1️⃣ Instalar Docker

```bash
# Na VPS
sudo apt update
sudo apt install -y docker.io docker-compose

# Iniciar Docker
sudo systemctl start docker
sudo systemctl enable docker

# Adicionar usuário ao grupo docker
sudo usermod -aG docker $USER
# Faça logout e login novamente
```

### 2️⃣ Preparar Aplicação

```bash
# Transferir aplicação (via git ou scp)
cd /home/webapp
git clone https://github.com/SEU-USUARIO/webapp.git
cd webapp

# Criar arquivo .env
cp .env.example .env
nano .env  # Edite se necessário
```

### 3️⃣ Build e Iniciar

```bash
# Build da imagem
docker-compose build

# Iniciar container
docker-compose up -d

# Ver logs
docker-compose logs -f

# Ver status
docker-compose ps
```

### 4️⃣ Comandos Úteis Docker

```bash
# Parar
docker-compose stop

# Reiniciar
docker-compose restart

# Ver logs
docker-compose logs -f webapp

# Executar comando no container
docker-compose exec webapp npm run db:migrate:local

# Parar e remover
docker-compose down
```

---

## 🌐 Configurar Nginx (Opcional mas Recomendado)

### 1️⃣ Instalar Nginx

```bash
sudo apt install -y nginx
```

### 2️⃣ Configurar Site

```bash
sudo nano /etc/nginx/sites-available/dia-criancas-acate
```

Cole:

```nginx
server {
    listen 80;
    server_name seu-dominio.com www.seu-dominio.com;
    
    # Logs
    access_log /var/log/nginx/dia-criancas-acate-access.log;
    error_log /var/log/nginx/dia-criancas-acate-error.log;
    
    # Proxy para aplicação Node.js
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }
    
    # Limite de upload (para fotos)
    client_max_body_size 10M;
}
```

### 3️⃣ Ativar Site

```bash
# Criar link simbólico
sudo ln -s /etc/nginx/sites-available/dia-criancas-acate /etc/nginx/sites-enabled/

# Testar configuração
sudo nginx -t

# Reiniciar Nginx
sudo systemctl restart nginx
```

### 4️⃣ Configurar SSL (HTTPS) - Opcional

```bash
# Instalar Certbot
sudo apt install -y certbot python3-certbot-nginx

# Obter certificado SSL (gratuito)
sudo certbot --nginx -d seu-dominio.com -d www.seu-dominio.com

# Renovação automática
sudo certbot renew --dry-run
```

---

## 📊 Monitoramento e Logs

### PM2 (Sem Docker)

```bash
# Ver status
pm2 status

# Logs em tempo real
pm2 logs dia-criancas-acate

# Logs das últimas 100 linhas
pm2 logs dia-criancas-acate --lines 100

# Monitoramento
pm2 monit

# Informações detalhadas
pm2 show dia-criancas-acate
```

### Docker

```bash
# Logs em tempo real
docker-compose logs -f

# Logs das últimas 100 linhas
docker-compose logs --tail=100

# Status dos containers
docker-compose ps

# Estatísticas de uso
docker stats
```

### Logs da Aplicação

```bash
# Sem Docker
tail -f /home/webapp/webapp/logs/*.log

# Com Docker
docker-compose exec webapp tail -f /app/logs/*.log
```

---

## 🔧 Manutenção

### Atualizar Aplicação

**Sem Docker:**
```bash
cd /home/webapp/webapp
git pull
npm install
npm run build
pm2 restart dia-criancas-acate
```

**Com Docker:**
```bash
cd /home/webapp/webapp
git pull
docker-compose down
docker-compose build
docker-compose up -d
```

### Backup do Banco de Dados

```bash
# Criar backup
tar -czf backup-$(date +%Y%m%d).tar.gz .wrangler/state/v3/d1/ uploads/

# Restaurar backup
tar -xzf backup-20241017.tar.gz
```

### Limpar Logs

```bash
# PM2
pm2 flush

# Docker
docker-compose logs --tail=0 > /dev/null
```

---

## 🐛 Troubleshooting

### Aplicação não inicia

```bash
# Verificar logs
pm2 logs dia-criancas-acate --lines 50

# Verificar se a porta está em uso
sudo lsof -i :3000

# Matar processo na porta
sudo kill -9 $(sudo lsof -t -i:3000)

# Reiniciar
pm2 restart dia-criancas-acate
```

### Banco de dados não funciona

```bash
# Verificar se o diretório existe
ls -la .wrangler/state/v3/d1/

# Recriar banco
npm run db:reset

# Verificar permissões
sudo chown -R $USER:$USER .wrangler/
```

### Erro 502 Bad Gateway (Nginx)

```bash
# Verificar se a aplicação está rodando
pm2 status

# Verificar logs do Nginx
sudo tail -f /var/log/nginx/error.log

# Reiniciar Nginx
sudo systemctl restart nginx
```

### Porta 3000 bloqueada

```bash
# Verificar firewall
sudo ufw status

# Liberar porta
sudo ufw allow 3000/tcp
```

---

## 📝 Checklist Pós-Deploy

- [ ] Aplicação acessível via IP ou domínio
- [ ] Login admin funciona (rh@acate.com.br / Senha@nova321)
- [ ] Upload de fotos funciona
- [ ] Timer de 30s funciona
- [ ] Ranking é exibido corretamente
- [ ] PM2 está salvando configuração (`pm2 save`)
- [ ] PM2 inicializa no boot (`pm2 startup`)
- [ ] Firewall configurado
- [ ] Nginx funcionando (se aplicável)
- [ ] SSL configurado (se aplicável)
- [ ] Backup configurado

---

## 🔒 Segurança

### Recomendações Importantes:

1. **Altere a senha do admin** no código ou via variável de ambiente
2. **Configure firewall** para bloquear portas não utilizadas
3. **Use HTTPS** (Certbot gratuito)
4. **Mantenha sistema atualizado**: `sudo apt update && sudo apt upgrade`
5. **Configure fail2ban**: Protege contra brute force
6. **Use usuário não-root**: Não rode tudo como root
7. **Backups regulares**: Configure cron job para backups

### Configurar Fail2Ban

```bash
sudo apt install -y fail2ban
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

---

## 📞 Suporte

Se encontrar problemas:

1. Verifique os logs (`pm2 logs` ou `docker-compose logs`)
2. Confirme que todas as dependências estão instaladas
3. Verifique se as portas estão liberadas
4. Teste conexão: `curl http://localhost:3000`

---

## 🎉 Pronto!

Sua aplicação deve estar rodando em:

- **Direto**: http://seu-ip:3000
- **Com Nginx**: http://seu-dominio.com
- **Com SSL**: https://seu-dominio.com

**Bom evento do Dia das Crianças! 🎈👶🎉**
