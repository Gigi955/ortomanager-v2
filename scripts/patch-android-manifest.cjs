// Aggiunge al manifest Android i permessi richiesti dall'app.
// "npx cap add android" ricrea il manifest da zero con il solo INTERNET:
// senza questo passaggio posizione, fotocamera e microfono non funzionano nell'APK.
// Uso: node patch-android-manifest.cjs <percorso AndroidManifest.xml>
const fs = require('fs');

const PERMISSIONS = [
  ['INTERNET'],
  ['POST_NOTIFICATIONS'],
  ['SCHEDULE_EXACT_ALARM'],
  ['USE_EXACT_ALARM'],
  ['ACCESS_FINE_LOCATION'],
  ['ACCESS_COARSE_LOCATION'],
  ['CAMERA'],
  ['RECORD_AUDIO'],
  ['MODIFY_AUDIO_SETTINGS'],
  ['READ_MEDIA_IMAGES'],
  ['READ_EXTERNAL_STORAGE', 32],
  ['WRITE_EXTERNAL_STORAGE', 29],
];
const FEATURES = ['android.hardware.camera', 'android.hardware.location.gps', 'android.hardware.microphone'];

const file = process.argv[2];
if (!file) { console.error('Manca il percorso del manifest'); process.exit(1); }

let xml = fs.readFileSync(file, 'utf8');
const lines = [];
for (const [name, maxSdk] of PERMISSIONS) {
  const full = `android.permission.${name}`;
  if (xml.includes(`"${full}"`)) continue;
  lines.push(`    <uses-permission android:name="${full}"${maxSdk ? ` android:maxSdkVersion="${maxSdk}"` : ''} />`);
}
for (const f of FEATURES) {
  if (xml.includes(`"${f}"`)) continue;
  lines.push(`    <uses-feature android:name="${f}" android:required="false" />`);
}
if (lines.length > 0) {
  if (!xml.includes('</manifest>')) { console.error('Manifest non valido: ' + file); process.exit(1); }
  xml = xml.replace('</manifest>', `${lines.join('\n')}\n</manifest>`);
  fs.writeFileSync(file, xml);
}
console.log(`Patch permessi OK (${lines.length} voci aggiunte)`);
