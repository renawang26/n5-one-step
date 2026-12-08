'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<link rel="stylesheet" href="([^"?]+)(?:\?[^\"]*)?">/g,(_,file)=>'<style>\n'+fs.readFileSync(path.join(root,file),'utf8')+'\n</style>');
let first=true;
html=html.replace(/<script defer src="([^"?]+)(?:\?[^\"]*)?"><\/script>/g,(_,file)=>{
 const flag=first?'window.N5_OFFLINE = true;\n':'';first=false;
 const js=fs.readFileSync(path.join(root,file),'utf8').replace(/<\/script/gi,'<\\/script');
 return '<script>\n'+flag+js+'\n</script>';
});
// Inline scripts need the document before executing, unlike the deferred online files.
const scripts=[];html=html.replace(/<script>[\s\S]*?<\/script>/g,block=>{scripts.push(block);return '';});
html=html.replace('</body>',scripts.join('\n')+'\n</body>');
html=html.replace(/^[ \t]+$/gm,'');
fs.writeFileSync(path.join(root,'offline.html'),html);
console.log('Updated offline.html with the current progress schema and online test links.');
