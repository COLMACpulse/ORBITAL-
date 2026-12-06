#!/bin/sh
# Same engine, three JavaScript engines: V8 (Chrome, Edge), JavaScriptCore (Safari, every iPhone browser), SpiderMonkey (Firefox).
# Prints the device-check hash from each; they must all equal DEVICE_REF.math in src/app.js.
# Shells on Ubuntu: apt-get install libjavascriptcoregtk-bin libmozjs-115-dev
cd "$(dirname "$0")/.." || exit 1
REF=$(grep -o "math:'[0-9a-f]*'" src/app.js | cut -d"'" -f2)
cat > /tmp/orbital-engine-check.js <<JS
var R=typeof read==='function'?read:function(p){return require('fs').readFileSync(p,'utf8')};
(0,eval)(R('$PWD/src/kernel.js')+'\n'+R('$PWD/src/guard.js')+'\n'+R('$PWD/src/print.js'));
(typeof print==='function'&&typeof window==='undefined'&&typeof process==='undefined'?print:console.log)(engineCheck());
JS
ok=0
for e in node jsc js115; do command -v $e >/dev/null 2>&1 || { echo "$e: not installed"; continue; }
  h=$($e /tmp/orbital-engine-check.js); if [ "$h" = "$REF" ]; then echo "$e: $h MATCH"; else echo "$e: $h DIFFERS (ref $REF)"; ok=1; fi; done
exit $ok
