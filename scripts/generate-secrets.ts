#!/usr/bin/env ts-node

/**
 * Helper script to generate secure secrets for Laminar deployment
 * Usage: npx ts-node scripts/generate-secrets.ts
 */

import * as crypto from 'crypto';

interface GeneratedSecrets {
  NEXTAUTH_SECRET: string;
  RABBITMQ_ERLANG_COOKIE: string;
  RABBITMQ_DEFAULT_USER: string;
  RABBITMQ_DEFAULT_PASS: string;
  RABBITMQ_URL: string;
  CLICKHOUSE_USER: string;
  CLICKHOUSE_PASSWORD: string;
  CLICKHOUSE_URL: string;
  POSTGRES_USER: string;
  POSTGRES_PASSWORD: string;
  POSTGRES_DB: string;
  DATABASE_URL: string;
  AEAD_SECRET_KEY: string;
  SHARED_SECRET_TOKEN: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  S3_TRACE_PAYLOADS_BUCKET: string;
}

function generateRandomString(length: number): string {
  return crypto.randomBytes(length).toString('base64').slice(0, length);
}

function generateHexString(length: number): string {
  return crypto.randomBytes(length / 2).toString('hex');
}

function generateSecurePassword(): string {
  // Generate a 32-character password with letters, numbers, and special characters
  const length = 32;
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let password = '';
  const randomBytes = crypto.randomBytes(length);
  
  for (let i = 0; i < length; i++) {
    password += charset[randomBytes[i] % charset.length];
  }
  
  return password;
}

function generateSecrets(): GeneratedSecrets {
  const postgresUser = 'lmnr';
  const postgresDb = 'lmnr';
  const postgresPassword = generateSecurePassword();
  const clickhouseUser = 'default';
  const clickhousePassword = generateSecurePassword();
  const rabbitmqUser = 'admin';
  const rabbitmqPassword = generateSecurePassword();

  return {
    NEXTAUTH_SECRET: generateRandomString(32),
    RABBITMQ_ERLANG_COOKIE: generateRandomString(32),
    RABBITMQ_DEFAULT_USER: rabbitmqUser,
    RABBITMQ_DEFAULT_PASS: rabbitmqPassword,
    RABBITMQ_URL: `amqp://${rabbitmqUser}:${rabbitmqPassword}@rabbitmq.laminar.local:5672`,
    CLICKHOUSE_USER: clickhouseUser,
    CLICKHOUSE_PASSWORD: clickhousePassword,
    CLICKHOUSE_URL: 'http://clickhouse.laminar.local:8123',
    POSTGRES_USER: postgresUser,
    POSTGRES_PASSWORD: postgresPassword,
    POSTGRES_DB: postgresDb,
    DATABASE_URL: `postgresql://${postgresUser}:${postgresPassword}@postgres.laminar.local:5432/${postgresDb}`,
    AEAD_SECRET_KEY: generateHexString(64),
    SHARED_SECRET_TOKEN: generateHexString(64),
    AWS_ACCESS_KEY_ID: '<AWS_ACCESS_KEY_ID>',
    AWS_SECRET_ACCESS_KEY: '<AWS_SECRET_ACCESS_KEY>',
    S3_TRACE_PAYLOADS_BUCKET: '<s3-bucket-name>',
  };
}

function main() {
  const secrets = generateSecrets();
  console.log(JSON.stringify(secrets, null, 2));
}

if (require.main === module) {
  main();
}

export { generateSecrets, GeneratedSecrets };


