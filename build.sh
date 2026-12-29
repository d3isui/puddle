#!/bin/bash
# Packages Puddle for Windows and Linux into dist/. Run `npm install` first.
# Needs bash, zip, unzip and tar; both packages can be built on Linux.
set -euo pipefail
cd "$(dirname "$0")"
VER=$(node -p "require('./package.json').devDependencies.electron")

runtime() {   # prints the path of the Electron runtime zip for $1, downloading it if needed
  node -e "require('@electron/get').downloadArtifact({version:'$VER',platform:'$1',arch:'x64',artifactName:'electron'}).then(p=>console.log(p)).catch(e=>{console.error(e.message);process.exit(1)})"
}
rm -rf dist stage && mkdir -p dist stage/app
cp desktop/main.js desktop/package.json desktop/icon.png stage/
cp -r app/. stage/app/

pack() {   # $1 = platform zip name, $2 = output folder
  local out="dist/$2"
  local zip; zip=$(runtime "$1")
  mkdir -p "$out" && unzip -q "$zip" -d "$out"
  rm -f "$out/resources/default_app.asar"
  find "$out/locales" -type f ! -name 'en-US.pak' -delete
  mkdir -p "$out/resources/app" && cp -r stage/. "$out/resources/app/"
  cp LICENSE "$out/LICENSE-Puddle.txt"
}

# ---- Windows
pack win32 Puddle-windows
mv dist/Puddle-windows/electron.exe dist/Puddle-windows/Puddle.exe
node -e "
const fs=require('fs'); const PE=require('pe-library'); const R=require('resedit');
const p='dist/Puddle-windows/Puddle.exe';
const exe=PE.NtExecutable.from(fs.readFileSync(p)); const res=PE.NtExecutableResource.from(exe);
const ico=R.Data.IconFile.from(fs.readFileSync('desktop/icon.ico'));
for (const g of R.Resource.IconGroupEntry.fromEntries(res.entries)) R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map(i=>i.data));
const vi=R.Resource.VersionInfo.fromEntries(res.entries)[0]; const lang=vi.getAllLanguagesForStringValues()[0];
vi.setStringValues(lang,{ProductName:'Puddle',FileDescription:'Puddle',CompanyName:'',LegalCopyright:'',InternalName:'Puddle',OriginalFilename:'Puddle.exe'});
vi.setFileVersion(1,0,0,0,lang.lang); vi.setProductVersion(1,0,0,0,lang.lang); vi.outputToResourceEntries(res.entries);
res.outputResource(exe); fs.writeFileSync(p,Buffer.from(exe.generate()));
"
cp desktop/README-windows.txt dist/Puddle-windows/README.txt
(cd dist && zip -q -r -9 Puddle-windows.zip Puddle-windows)

# ---- Linux
pack linux Puddle-linux
mv dist/Puddle-linux/electron dist/Puddle-linux/puddle-bin
cp desktop/puddle.sh dist/Puddle-linux/puddle && chmod 755 dist/Puddle-linux/puddle dist/Puddle-linux/puddle-bin
cp desktop/icon-512.png dist/Puddle-linux/puddle.png
cp desktop/README-linux.txt dist/Puddle-linux/README.txt
tar -C dist -czf dist/Puddle-linux.tar.gz Puddle-linux
ls -la dist/*.zip dist/*.tar.gz
