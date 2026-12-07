# Build a single self-contained binary, then ship only that.
FROM oven/bun:1.4.4 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY src ./src
RUN bun run compile

FROM gcr.io/distroless/cc-debian12
COPY --from=build /app/dist/sirpi /sirpi
ENV PORT=3000 SIRPI_DB=/data/sirpi.db
VOLUME /data
EXPOSE 3000
ENTRYPOINT ["/sirpi"]
