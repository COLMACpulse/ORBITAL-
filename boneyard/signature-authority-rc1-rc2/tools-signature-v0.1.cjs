const fs=require('fs'),crypto=require('crypto'),a=require('../signature.cjs');
const f=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));a.authorizeSignature(f,process.argv[3]||'still',process.argv[4]||'as-kept',process.argv[5]||'off');console.log(crypto.createHash('sha256').update(a.signaturePayload(f)).digest('hex'));
