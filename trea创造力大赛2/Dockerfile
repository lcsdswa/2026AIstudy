FROM node:20-alpine

WORKDIR /app

COPY backend ./backend
COPY frontend/index.html ./frontend/index.html

ENV PORT=8080
ENV DATA_DIR=/data
VOLUME ["/data"]

EXPOSE 8080

CMD ["node", "backend/server.mjs"]
