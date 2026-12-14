const fs=require('node:fs'); const path=require('node:path'); const cp=require('node:child_process');
const root=path.resolve(__dirname,'..'); process.chdir(root);
const copy=(src,dst)=>{fs.mkdirSync(path.dirname(dst),{recursive:true});fs.cpSync(src,dst,{recursive:true,force:true});};
copy('node_modules/leaflet/dist','www/vendor/leaflet');
copy('node_modules/leaflet-rotate/dist/leaflet-rotate-src.js','www/vendor/leaflet-rotate/leaflet-rotate-src.js');
copy('node_modules/@fortawesome/fontawesome-free/css/all.min.css','www/vendor/fontawesome/css/all.min.css');
copy('node_modules/@fortawesome/fontawesome-free/webfonts','www/vendor/fontawesome/webfonts');
cp.execFileSync(process.execPath,[require.resolve('tailwindcss/lib/cli.js'),'-c','tailwind.config.cjs','-i','assets/tailwind.css','-o','www/vendor/tailwind.css','--minify'],{stdio:'inherit'});
for(let i=1;i<=5;i++){const f='www/route_'+String(i).padStart(2,'0')+'.gpx';if(!fs.existsSync(f))throw Error('Missing bundled route: '+f);}
console.log('Web assets and all five bundled GPX routes are ready.');
