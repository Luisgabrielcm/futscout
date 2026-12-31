import { defineConfig } from 'prisma/config'

// Intentionally no dotenv/catalogue fallback. Administrative URL is distinct.
export default defineConfig({
  schema:'prisma/accounts/schema.prisma',
  migrations:{path:'prisma/accounts/migrations'},
  datasource:{url:process.env.AUTH_DIRECT_URL},
})
