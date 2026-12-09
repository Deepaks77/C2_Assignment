FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# nginx runs the scripts in /docker-entrypoint.d when it starts: this one prints where the UI is
RUN echo 'echo "UI running on http://localhost:8080"' > /docker-entrypoint.d/99-show-url.sh \
 && chmod +x /docker-entrypoint.d/99-show-url.sh
EXPOSE 80
