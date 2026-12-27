FROM node:22-alpine
WORKDIR /app
RUN apk add --no-cache gcc musl-dev
COPY . .
RUN gcc -std=c11 -Wall -Wextra -pedantic -O2 src/main.c src/traffic.c -o simulation
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
