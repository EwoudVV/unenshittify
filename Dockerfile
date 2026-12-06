# builds the site for orchard, hack club's hosting. setup is in the readme under "deploying on orchard"

# debian rather than alpine, so prisma's engines work without extra setup
FROM oven/bun:1.4-debian AS build
WORKDIR /app

# dependencies first, so a code change doesn't reinstall them
COPY package.json bun.lock .npmrc ./
RUN bun install --frozen-lockfile

COPY . .
# --bun runs vite under bun, which adapter-bun requires
RUN bunx prisma generate && bun run --bun build

# the same image as the build stage, so the prisma engines installed there run here too
FROM oven/bun:1.4-debian
WORKDIR /app

# prisma's engines need openssl
RUN apt-get update \
	&& apt-get install -y --no-install-recommends openssl \
	&& rm -rf /var/lib/apt/lists/*

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build

ENV HOST=0.0.0.0
ENV PORT=3000
EXPOSE 3000

USER bun

# brings the database in line with prisma/schema.prisma, adds the triggers that keep
# audit_events and rolls_ledger append-only (prisma runs the sql, so the image needs no psql),
# then starts the site
CMD ["sh", "-c", "bunx prisma db push --skip-generate && bunx prisma db execute --schema prisma/schema.prisma --file prisma/audit-immutability.sql && exec bun ./build"]
