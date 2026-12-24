# Two servers sharing Redis: A runs the simulator, B only serves fans.
# Needs a running Redis and MongoDB. Start A, then B, in separate terminals:
#   REDIS_URL=redis://localhost:6379 PORT=4000 npm run start -w server
#   REDIS_URL=redis://localhost:6379 PORT=4001 SIMULATOR=0 npm run start -w server
# Then: node scripts/loadtest.mjs http://localhost:4001
