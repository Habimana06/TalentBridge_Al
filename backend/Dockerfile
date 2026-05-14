# Override when Docker Hub is slow: docker compose build --build-arg NODE_IMAGE=mirror.gcr.io/library/node:20
ARG NODE_IMAGE=node:20
FROM ${NODE_IMAGE}

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 5000

CMD ["npm", "run", "dev"]