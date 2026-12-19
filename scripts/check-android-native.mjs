import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../android/' + path, import.meta.url), 'utf8');
const app = read('app/build.gradle');
const main = read('app/src/main/java/com/wys1110/family/MainActivity.java');
assert.match(app, /applicationId "com\.wys1110\.family"/);
assert.match(app, /sourceSets\.main\.assets\.srcDirs = \['src\/native\/assets'\]/);
assert.doesNotMatch(read('settings.gradle') + main + app, /com\.getcapacitor|:capacitor-|BridgeActivity|\bWebView\b/);
console.log('Android native project verified');
