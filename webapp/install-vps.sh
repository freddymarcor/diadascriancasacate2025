#!/bin/bash

# Script de instalação automática para VPS
# Dia das Crianças ACATE 2024

set -e

echo "🎈 Instalação Dia das Crianças ACATE - VPS"
echo "=========================================="
echo ""

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Função para printar com cor
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Verificar se é root
if [ "$EUID" -eq 0 ]; then 
    print_warning "Rodando como root. Recomendamos criar um usuário específico."
fi

# 1. Atualizar sistema
echo "📦 Atualizando sistema..."
sudo apt update && sudo apt upgrade -y
print_success "Sistema atualizado"

# 2. Instalar Node.js 20
echo ""
echo "📥 Instalando Node.js 20..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
    print_success "Node.js instalado: $(node --version)"
else
    print_success "Node.js já instalado: $(node --version)"
fi

# 3. Instalar PM2
echo ""
echo "📥 Instalando PM2..."
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
    print_success "PM2 instalado"
else
    print_success "PM2 já instalado"
fi

# 4. Instalar dependências da aplicação
echo ""
echo "📦 Instalando dependências da aplicação..."
npm install
print_success "Dependências instaladas"

# 5. Criar arquivo .env
echo ""
echo "📝 Configurando ambiente..."
if [ ! -f .env ]; then
    cp .env.example .env
    print_success "Arquivo .env criado"
else
    print_warning ".env já existe, não foi sobrescrito"
fi

# 6. Criar diretórios necessários
echo ""
echo "📁 Criando diretórios..."
mkdir -p .wrangler/state/v3/d1
mkdir -p uploads
mkdir -p data
mkdir -p logs
print_success "Diretórios criados"

# 7. Configurar banco de dados
echo ""
echo "💾 Configurando banco de dados..."
npm run db:migrate:local
npm run db:seed
print_success "Banco de dados configurado"

# 8. Build da aplicação
echo ""
echo "🔨 Fazendo build da aplicação..."
npm run build
print_success "Build concluído"

# 9. Configurar PM2
echo ""
echo "⚙️ Configurando PM2..."

# Criar ecosystem.config.cjs se não existir
if [ ! -f ecosystem.config.cjs ]; then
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
    print_success "ecosystem.config.cjs criado"
fi

# 10. Iniciar aplicação
echo ""
echo "🚀 Iniciando aplicação..."
pm2 delete dia-criancas-acate 2>/dev/null || true
pm2 start ecosystem.config.cjs
pm2 save
print_success "Aplicação iniciada"

# 11. Configurar PM2 startup
echo ""
echo "🔄 Configurando inicialização automática..."
pm2 startup systemd -u $USER --hp $HOME

# 12. Verificar se está rodando
echo ""
echo "🔍 Verificando status..."
sleep 3
if pm2 show dia-criancas-acate > /dev/null 2>&1; then
    print_success "Aplicação rodando!"
else
    print_error "Erro ao iniciar aplicação"
    echo "Verifique os logs com: pm2 logs dia-criancas-acate"
    exit 1
fi

# 13. Mostrar informações
echo ""
echo "=========================================="
echo -e "${GREEN}✓ Instalação concluída com sucesso!${NC}"
echo "=========================================="
echo ""
echo "📋 Informações importantes:"
echo ""
echo "URL da aplicação:"
echo "  http://$(hostname -I | awk '{print $1}'):3000"
echo ""
echo "Login Admin:"
echo "  Email: rh@acate.com.br"
echo "  Senha: Senha@nova321"
echo ""
echo "Comandos úteis:"
echo "  pm2 status           - Ver status"
echo "  pm2 logs             - Ver logs"
echo "  pm2 restart all      - Reiniciar"
echo "  pm2 stop all         - Parar"
echo ""
echo "Logs da aplicação:"
echo "  ./logs/out.log       - Logs normais"
echo "  ./logs/err.log       - Logs de erro"
echo ""
echo "Próximos passos:"
echo "  1. Configure o firewall: sudo ufw allow 3000/tcp"
echo "  2. (Opcional) Instale Nginx para proxy reverso"
echo "  3. (Opcional) Configure SSL com Certbot"
echo ""
echo "🎉 Bom evento do Dia das Crianças! 🎈"
