FROM node:20-alpine

WORKDIR /app

COPY backend ./backend
COPY frontend/index.html ./frontend/index.html
COPY 可登录名单.csv ./可登录名单.csv

ENV PORT=8080
ENV DATA_DIR=/data
VOLUME ["/data"]

EXPOSE 8080

CMD ["node", "backend/server.mjs"]
