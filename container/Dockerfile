# The container worker.js sends the Microsoft Store's requests through, which
# trusts Microsoft's root for them (see proxy.mjs). Cloudflare builds it from
# this file when it builds the website, and starts it when someone adds a
# theme from the Store, until a few minutes after the last one.
FROM node:22-alpine
WORKDIR /app
COPY proxy.mjs microsoft-root-2011.pem ./
USER node
EXPOSE 8080
CMD ["node", "proxy.mjs"]
