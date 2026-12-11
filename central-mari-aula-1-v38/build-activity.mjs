import fs from 'node:fs';
import path from 'node:path';
const files=fs.readdirSync('dist',{withFileTypes:true});
const plain=value=>String(value??'').replace(/<[^>]+>/g,'').replace(/\\_/g,'_').trim();
function handle(value){
  if(/<mention/i.test(String(value??'')))return '';
  const raw=plain(value).replace(/^@/,'');
  const profile=raw.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-z\d._]+)(?:[/?#)\s]|$)/i);
  const found=profile?.[1]??raw;
  return /^[a-z\d._]{1,30}$/i.test(found)&&!['reel','reels','p','stories'].includes(found.toLowerCase())?found:'';
}
function firstReel(segment){
  const q=String(segment??'').replace(/\\_/g,'_').match(/instagram\.com\/(reels?|p)\/([a-z\d_-]+)/i);
  return q?'https://www.instagram.com/'+(q[1].toLowerCase()==='p'?'p':'reel')+'/'+q[2]+'/':'';
}
function niche(value){
  try{const values=JSON.parse(value);if(Array.isArray(values))return values.join(', ');}catch{}
  return plain(value);
}
const seed={artists:{},activities:{}};
function addArtist(value,artistNiche=''){
  const name=handle(value);
  if(!name)return '';
  const key=name.toLowerCase();
  if(!seed.artists[key]||(!seed.artists[key].niche&&artistNiche)){
    seed.artists[key]={handle:name,niche:artistNiche,url:'https://www.instagram.com/'+name+'/'};
  }
  return '@'+name;
}
const assets={};
for(const file of files){
  if(file.isFile()&&/\.(html|css|js|json)$/.test(file.name))assets['/'+file.name]=fs.readFileSync(path.join('dist',file.name),'utf8');
}
for(const name of fs.readdirSync('dist/data')){
  const key='/data/'+name;
  const text=assets[key]=fs.readFileSync('dist'+key,'utf8');
  const record=JSON.parse(text);
  if(record.id==='modelo')continue;
  const row=record.row;
  addArtist(row['Instagram (@)'],niche(row.Nicho));
  const values={position:plain(row.Posicionamento),niche:niche(row.Nicho)};
  const prefill=[];
  for(let n=1;n<=5;n++){
    const child=record.refs.find(x=>String(x.Referência).endsWith(' '+n));
    const artist=addArtist(child?.['@ do perfil']||row['Ref '+n+' (@)']);
    const segment=record.body.match(new RegExp('Referência '+n+'\\b[\\s\\S]*?</toggle>'))?.[0];
    if(artist)prefill.push([artist,firstReel(segment)]);
  }
  prefill.slice(0,3).forEach(([artist,url],i)=>{values['artist'+i]=artist;if(url)values['url'+i]=url;});
  seed.activities[record.id]=values;
}
assets['/activity-seed.json']=JSON.stringify(seed);
fs.writeFileSync('dist/activity-seed.json',assets['/activity-seed.json']);
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';\nconst seedArtists='+JSON.stringify(seed.artists)+';\n'+
  ['invites.mjs','login.mjs','worker.mjs'].map(file=>fs.readFileSync(file,'utf8')).join('\n'));
console.log(Object.keys(seed.artists).length+' artists, '+Object.keys(seed.activities).length+' existing records');
