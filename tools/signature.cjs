// Check a formula against the shared rulebook and print its IDs.
// usage: node tools/signature.cjs FORMULA.json [still|batch|motion] [as-kept|matched] [off|crisp|original]
// Prints JSON {"look_id","signature_id","name"}; on a problem prints the plain reason to stderr and exits 2.
const fs=require('fs'),crypto=require('crypto'),path=require('path'),e=require(path.join(__dirname,'../engine.cjs'));
const [file,instrument='still',mode='as-kept',guard='off']=process.argv.slice(2),h=x=>crypto.createHash('sha256').update(x).digest('hex');
let f;try{f=JSON.parse(fs.readFileSync(file,'utf8'))}catch(err){console.error('Could not read the formula file.');process.exit(2)}
try{e.authorizeSignature(f,instrument,mode,guard)}catch(err){console.error(err.message);process.exit(2)}
console.log(JSON.stringify({look_id:h(e.lookPayload(f)),signature_id:h(e.signaturePayload(f)),name:f.name}));
