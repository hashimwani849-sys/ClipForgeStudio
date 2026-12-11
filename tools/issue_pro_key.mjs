#!/usr/bin/env node
/**
 * Offline Pro License Key Issuer for ClipForge Studio.
 * Uses the owner's local-only ECDSA P-256 private key (.owner-pro-signing-key.local.pem).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const keyPath = path.resolve(__dirname, '..', '.owner-pro-signing-key.local.pem');
if (!fs.existsSync(keyPath)) {
  console.error('Private key missing:', keyPath);
  process.exit(1);
}

const buyerTag = process.argv[2] || 'lifetime_pro';
const privPem = fs.readFileSync(keyPath, 'utf8');
const privObj = crypto.createPrivateKey(privPem);

const payload = Buffer.from(JSON.stringify({
  tier: 'pro',
  plan: buyerTag,
  issued: new Date().toISOString().slice(0, 10),
}));
const payloadB64 = payload.toString('base64url');
const sig = crypto.sign('sha256', Buffer.from(payloadB64), privObj);
console.log(`CFPRO.${payloadB64}.${sig.toString('base64url')}`);
