// node scripts/gen-vapid.mjs   Prints a new VAPID key pair. Run it yourself; do not save the output in the repository.
const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
console.log('VAPID_PUBLIC_KEY=' + Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url'));
console.log('VAPID_PRIVATE_KEY=' + (await crypto.subtle.exportKey('jwk', privateKey)).d);
