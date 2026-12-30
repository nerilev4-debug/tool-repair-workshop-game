FROM node:22-alpine
WORKDIR /app
COPY . .
RUN mkdir -p /data && chown node /data
USER node
ENV PORT=8000 DATA=/data/club.json
VOLUME /data
EXPOSE 8000
CMD ["node", "server/server.js"]
