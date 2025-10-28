# Dockerfile para VPS
FROM node:20-alpine

# Instalar dependências do sistema
RUN apk add --no-cache sqlite

# Definir diretório de trabalho
WORKDIR /app

# Copiar arquivos de dependências
COPY package*.json ./

# Instalar dependências
RUN npm ci --only=production

# Copiar código da aplicação
COPY . .

# Build da aplicação
RUN npm run build

# Criar diretório para banco de dados
RUN mkdir -p /app/.wrangler/state/v3/d1

# Expor porta
EXPOSE 3000

# Comando para iniciar
CMD ["npm", "run", "start:vps"]
