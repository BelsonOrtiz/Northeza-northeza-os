FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node packages ./packages
COPY --chown=node:node apps ./apps
COPY --chown=node:node package.json ./
ENV HOST=0.0.0.0 PORT=8080 NODE_ENV=production
EXPOSE 8080
USER node
CMD ["node", "apps/api/src/server.ts"]
