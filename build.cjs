const fs=require('fs'),path=require('path');
const root=__dirname;
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const name of ['engine','app','preview'])html=html.replace('<script src="'+name+'.js"></script>',()=>'<script>'+fs.readFileSync(path.join(root,name+'.js'),'utf8')+'</script>');
fs.writeFileSync(path.join(root,'织图-本地版.html'),html);
console.log('已生成：织图-本地版.html');
