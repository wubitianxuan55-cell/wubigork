#!/usr/bin/env node
// Write hvigor's signing config (tools/gaea-mobile-shell/.sign/sign-config.json5)
// from Gaea's signing material, with the passwords in the encrypted form hvigor
// requires (plaintext passwords shorter than 32 characters are rejected as
// INVALID_DATA by hvigor-ohos-plugin's DecipherUtil).
//
//   node scripts/hvigor-sign-config.mjs --signing-dir home/mobile/signing/release --name release [--out <file>]
//
// The signing dir is the one build-mobile-shell.ps1 already uses:
//   key.p12, cert.cer, profile.p7b, key.properties (keyAlias / storePassword / keyPassword)
// It gets a material/ folder next to the keystore (fd/, ac/, ce/ -- what hvigor's
// DecipherUtil.getKey reads from the keystore's own directory), and the config is
// written to tools/gaea-mobile-shell/.sign/sign-config.json5 unless --out says otherwise.
//
// Passwords never leave the process on stdout: the script only reports paths.
// The format mirrored here is read from hvigor-ohos-plugin/src/utils/decipher-util.js
// (DevEco Studio 26.0.1 / hvigor 6.26) and every run ends with a self-test that
// decrypts the material the way hvigor does, so a hvigor change breaks loudly here
// rather than at signing time.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPONENT = Int8Array.from([49, 243, 9, 115, 214, 175, 91, 184, 211, 190, 177, 88, 101, 131, 192, 119]);
const DIRS = ['fd', 'ac', 'ce'];

function xor(a, b) {
  const out = new Int8Array(a.byteLength);
  for (let i = 0; i < a.byteLength; i += 1) out[i] = a[i] ^ b[i];
  return out;
}

// DecipherUtil.decrypt reads: [4-byte BE length of ciphertext+tag][iv][ciphertext][16-byte tag]
function seal(key, plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-128-gcm', key, iv);
  const text = Buffer.concat([cipher.update(plain), cipher.final()]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(text.length + 16, 0);
  return Buffer.concat([head, iv, text, cipher.getAuthTag()]);
}

function unseal(key, blob) {
  const rest = blob.readUInt32BE(0);
  const ivLength = blob.length - 4 - rest;
  const decipher = crypto.createDecipheriv('aes-128-gcm', key, blob.subarray(4, 4 + ivLength));
  decipher.setAuthTag(blob.subarray(blob.length - 16));
  return Buffer.concat([decipher.update(blob.subarray(4 + ivLength, blob.length - 16)), decipher.final()]);
}

function rootKey(fdParts, salt) {
  let acc = xor(fdParts[0], fdParts[1]);
  for (const part of [...fdParts.slice(2), COMPONENT]) acc = xor(acc, part);
  // hvigor xors into a Buffer and calls Buffer.toString(): the PBKDF2 password is the
  // UTF-8 decoding of the 16 xor bytes, not the byte array itself.
  return Buffer.from(crypto.pbkdf2Sync(Buffer.from(acc).toString(), salt, 1e4, 16, 'sha256'));
}

// DecipherUtil.getKey + readDirBytes + readFd + decryptPwd, read from disk the way
// hvigor does. Returns the plaintext password, or throws with the first step that
// did not match.
//   material/fd/<3 entries>/   each entry a directory holding exactly one file
//   material/ac/<one file>     readDirBytes(material/ac): the dir holds exactly one entry, read as a file
//   material/ce/<one file>
function decryptLikeHvigor(materialDir, encrypted) {
  const material = path.join(materialDir, 'material');
  // DecipherUtil.readDirBytes: `dir` must be a directory with exactly one entry, which it reads as a file.
  const readDirBytes = (dir) => {
    if (!fs.statSync(dir).isDirectory()) throw new Error(`${path.relative(materialDir, dir)}: expected a directory`);
    const names = fs.readdirSync(dir);
    if (names.length !== 1) throw new Error(`${path.relative(materialDir, dir)}: expected exactly 1 entry, found ${names.length}`);
    return fs.readFileSync(path.join(dir, names[0]));
  };
  // DecipherUtil.readFd: material/fd holds exactly 3 entries, each through readDirBytes.
  const fdParts = fs.readdirSync(path.join(material, 'fd')).map((name) => readDirBytes(path.join(material, 'fd', name)));
  if (fdParts.length !== 3) throw new Error(`material/fd: expected exactly 3 entries, found ${fdParts.length}`);
  for (const part of [...fdParts, COMPONENT]) {
    if (part.length !== 16) throw new Error('material parts must be 16 bytes each');
  }
  const work = unseal(rootKey(fdParts, readDirBytes(path.join(material, 'ac'))), readDirBytes(path.join(material, 'ce')));
  return unseal(work, Buffer.from(encrypted, 'hex')).toString('utf8');
}

function readArguments(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--')) continue;
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`missing value for ${key}`);
    args[key.slice(2)] = value;
    i += 1;
  }
  return args;
}

function readProperties(file) {
  const kv = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^([^=#\s]+)\s*=\s*(.*)$/.exec(line);
    if (match) kv[match[1]] = match[2];
  }
  return kv;
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const args = readArguments(process.argv.slice(2));
  if (!args['signing-dir'] || !args.name) {
    console.error('usage: hvigor-sign-config.mjs --signing-dir <dir with key.p12, cert.cer, profile.p7b, key.properties> --name <config name> [--out <sign-config.json5>]');
    process.exit(2);
  }
  const dir = path.resolve(root, args['signing-dir']);
  const out = path.resolve(root, args.out || 'tools/gaea-mobile-shell/.sign/sign-config.json5');
  const files = {
    storeFile: path.join(dir, 'key.p12'),
    certpath: path.join(dir, 'cert.cer'),
    profile: path.join(dir, 'profile.p7b'),
  };
  for (const [field, file] of Object.entries(files)) {
    if (!fs.existsSync(file)) throw new Error(`missing ${field}: ${file}`);
  }
  const kv = readProperties(path.join(dir, 'key.properties'));
  const plaintext = { storePassword: kv.storePassword, keyPassword: kv.keyPassword };
  if (!plaintext.storePassword || !plaintext.keyPassword || !kv.keyAlias) {
    throw new Error(`key.properties in ${dir} must define keyAlias, storePassword, keyPassword`);
  }

  // Fresh random material every time: the three fd parts, the salt and the work key
  // are all independent of the password, so each run is a self-consistent set.
  // Layout hvigor reads (DecipherUtil): material/fd/<3 dirs>/<one file each>,
  // material/ac/<one file>, material/ce/<one file>.
  const material = path.join(dir, 'material');
  fs.rmSync(material, { recursive: true, force: true });
  const fdParts = [crypto.randomBytes(16), crypto.randomBytes(16), crypto.randomBytes(16)];
  const salt = crypto.randomBytes(16);
  const work = crypto.randomBytes(16);
  fdParts.forEach((part, index) => {
    fs.mkdirSync(path.join(material, 'fd', `part${index}`), { recursive: true });
    fs.writeFileSync(path.join(material, 'fd', `part${index}`, '0'), part);
  });
  fs.mkdirSync(path.join(material, 'ac'), { recursive: true });
  fs.writeFileSync(path.join(material, 'ac', 'salt'), salt);
  fs.mkdirSync(path.join(material, 'ce'), { recursive: true });
  fs.writeFileSync(path.join(material, 'ce', 'work'), seal(rootKey(fdParts, salt), work));

  const encrypted = {
    storePassword: seal(work, Buffer.from(plaintext.storePassword, 'utf8')).toString('hex'),
    keyPassword: seal(work, Buffer.from(plaintext.keyPassword, 'utf8')).toString('hex'),
  };
  for (const [field, hex] of Object.entries(encrypted)) {
    const back = decryptLikeHvigor(dir, hex);
    if (back !== plaintext[field]) throw new Error(`self-test failed for ${field}: hvigor-style decryption did not return the password`);
  }

  const config = {
    signingConfigs: [
      {
        name: args.name,
        type: args.type || 'HarmonyOS',
        material: {
          certpath: toPosix(files.certpath),
          storePassword: encrypted.storePassword,
          keyAlias: kv.keyAlias,
          keyPassword: encrypted.keyPassword,
          profile: toPosix(files.profile),
          signAlg: 'SHA256withECDSA',
          storeFile: toPosix(files.storeFile),
        },
      },
    ],
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`Signing config written: ${out} (name "${args.name}", passwords encrypted, self-test ok)`);
}

main().catch((error) => {
  console.error(`hvigor-sign-config: ${error.message}`);
  process.exit(1);
});
