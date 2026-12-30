FROM node:22-slim

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY index.html styles.css app.js favicon.svg ./

ENV NODE_ENV=production
EXPOSE 8080

CMD ["node", "server.js"]
