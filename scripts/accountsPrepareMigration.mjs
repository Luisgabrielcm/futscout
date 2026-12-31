import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const file=path.join(__dirname,'../prisma/accounts/migrations/20261231190000_accounts/migration.sql');let sql=fs.readFileSync(file,'utf8');
if(!sql.includes('CREATE TABLE "User"'))throw Error('GENERATED_ACCOUNTS_SCHEMA_REQUIRED');if(/\b(?:DROP|TRUNCATE|DELETE)\s+(?:TABLE|FROM)\b/i.test(sql))throw Error('DESTRUCTIVE_MIGRATION_REJECTED');
if(!sql.startsWith('-- Account database only.')){
 sql='-- Account database only. Never apply through the catalogue database connection.\nBEGIN;\n'+sql+`\nALTER TABLE "User" ADD CONSTRAINT "account_role_allowed" CHECK (role IN ('USER','ADMIN'));
ALTER TABLE "User" ADD CONSTRAINT "account_free_only" CHECK (plan = 'FREE');
CREATE UNIQUE INDEX "account_email_casefold_unique" ON "User" (lower(email));
ALTER TABLE "PersonalWorkspace" ADD CONSTRAINT "personal_document_bounded" CHECK (octet_length(document::text) <= 256000 AND revision >= 0);
ALTER TABLE "AudienceEvent" ADD CONSTRAINT "engagement_bounded" CHECK ("activeMs" >= 0 AND "activeMs" <= 30000);
COMMIT;\n`;
 fs.writeFileSync(file,sql);
}
console.log({migration:'20261231190000_accounts',sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),additive:true,catalogueSchemaChanged:false});
