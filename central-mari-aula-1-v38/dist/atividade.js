const activityStorage='central-mari-activity-v1';
let activityLocal={},activityRemote={},activitySeed={},artists={},artistError=false,activityOnline=false;
try{activityLocal=JSON.parse(localStorage.getItem(activityStorage)||'{}')||{};}catch{}
const planRows=[['hook','Gancho'],['body','Desenvolvimento'],['edit','Edição']];
const matrixColumns=[['a','Referência A'],['b','Referência B'],['me','Meu roteiro']];
const indexes3=[0,1,2];
let saveQueue=new Map(),saveTimer=0;
const normalizeHandle=value=>instagram(value)||'';
const artistKey=value=>normalizeHandle(value).toLowerCase();
function activityDraft(id){return {...activitySeed[id],...activityRemote[id],...activityLocal[id]};}
function activityStatus(item){return activityDraft(item.id).status||item.status||'Rascunho';}
function hasActivityEdits(id){return Object.keys(activityLocal[id]??{}).length>0||Object.keys(activityRemote[id]??{}).length>0;}
function activityProgress(id){
  const d=activityDraft(id);
  const used=indexes3.filter(i=>validReference(d,i));
  const refsDone=new Set(used.map(i=>artistKey(d['artist'+i]))).size===3&&used.filter(i=>d['chosen'+i]===true).length===2;
  const structure=planRows.every(([key])=>has(d['a-'+key])&&has(d['b-'+key]));
  const final=planRows.every(([key])=>has(d['me-'+key]));
  return Math.round([refsDone,structure,final].filter(Boolean).length*100/3);
}
function activityMeter(id){
  const value=activityProgress(id);
  const label=value+'%';
  return '<span class="activity-meter"><progress value="'+value+'" max="100" aria-label="Progresso da atividade"></progress><span>'+label+'</span></span>';
}
async function loadActivityData(){
  const [seed,remote]=await Promise.allSettled([getJson('activity-seed.json'),getJson('api/activity')]);
  if(seed.status==='fulfilled'){
    activitySeed=seed.value.activities??{};
    artists=seed.value.artists??{};
  }
  if(remote.status==='fulfilled'){
    activityRemote=remote.value.activities??{};
    artists={...artists,...remote.value.artists};
    activityOnline=true;
    const pending=Object.entries(activityLocal).flatMap(([id,changes])=>Object.entries(changes).map(([key,value])=>[id,key,value]));
    if(pending.length){for(const row of pending)saveQueue.set(row[0]+':'+row[1],row);scheduleSave();}
  }
}
function activitySave(id,key,value){
  const old=activityDraft(id)[key];
  if(old===value)return;
  (activityLocal[id]??={})[key]=value;
  if(activityOnline){saveQueue.set(id+':'+key,[id,key,value]);scheduleSave();}
  try{localStorage.setItem(activityStorage,JSON.stringify(activityLocal));}catch{}
  const feedback=document.getElementById('activity-save-status');
  if(feedback)feedback.textContent=activityOnline?'Salvando…':'Alteração salva neste navegador.';
}
function scheduleSave(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(flushActivity,280);
}
let saving=false;
async function flushActivity(){
  if(saving||!saveQueue.size)return;
  saving=true;
  const batch=[...saveQueue.values()].slice(0,100);
  for(const [id,key] of batch)saveQueue.delete(id+':'+key);
  try{
    const response=await fetch('api/activity',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(batch)});
    if(!response.ok)throw new Error('Falha ao salvar');
    for(const [id,key,value] of batch){
      (activityRemote[id]??={})[key]=value;
      if(activityLocal[id]?.[key]===value)delete activityLocal[id][key];
    }
    try{localStorage.setItem(activityStorage,JSON.stringify(activityLocal));}catch{}
    const feedback=document.getElementById('activity-save-status');
    if(feedback)feedback.textContent=saveQueue.size?'Salvando…':'Salvo na Central.';
  }catch{
    for(const row of batch){const key=row[0]+':'+row[1];if(!saveQueue.has(key))saveQueue.set(key,row);}
    const feedback=document.getElementById('activity-save-status');
    if(feedback)feedback.textContent='Rascunho neste navegador. A sincronização será tentada novamente.';
    saving=false;
    return;
  }
  saving=false;
  if(saveQueue.size)scheduleSave();
}
window.addEventListener('online',()=>{if(saveQueue.size)scheduleSave();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&saveQueue.size)flushActivity();});
function activityInput(key,value,options={}){
  const label=escape(options.label??key);
  const placeholder=options.placeholder?' placeholder="'+escape(options.placeholder)+'"':'';
  const input=options.long?'<textarea rows="'+(options.rows??2)+'" name="'+key+'" aria-label="'+label+'"'+placeholder+'>'+escape(value??'')+'</textarea>':
    '<input type="'+(options.type??'text')+'" name="'+key+'" aria-label="'+label+'" value="'+escape(value??'')+'"'+placeholder+(options.list?' list="'+options.list+'"':'')+'>';
  return options.hiddenLabel?input:'<label class="activity-field"><span>'+label+'</span>'+input+'</label>';
}
function formatArtist(handle){
  const found=artists[artistKey(handle)];
  return found?'@'+found.handle+(found.niche?' · '+found.niche:''):'';
}
function artistOptions(){
  return Object.values(artists).sort((a,b)=>a.handle.localeCompare(b.handle)).map(item=>'<option value="@'+escape(item.handle)+'">'+escape(item.niche||'Instagram')+'</option>').join('');
}
function validReference(d,i){
  if(!artistKey(d['artist'+i]))return false;
  try{return ['https:','http:'].includes(new URL(d['url'+i]).protocol);}catch{return false;}
}
function currentChoices(d){return indexes3.filter(i=>d['chosen'+i]&&validReference(d,i));}
function matrixHeaders(d){
  const selected=currentChoices(d);
  return matrixColumns.map(([col,label],i)=>{
    const handle=i<2&&selected[i]!=null?d['artist'+selected[i]]:'';
    return '<th scope="col" class="'+col+'">'+label+(handle?'<small>'+escape('@'+(normalizeHandle(handle)||plain(handle)))+'</small>':'')+'</th>';
  }).join('');
}
function referenceUsage(){
  const counts={};
  for(const activity of Object.values({...activitySeed,...Object.fromEntries(Object.keys({...activityRemote,...activityLocal}).map(id=>[id,activityDraft(id)]))})){
    const accounts=new Set(indexes3.map(i=>artistKey(activity['artist'+i])).filter(Boolean));
    for(const key of accounts)counts[key]=(counts[key]??0)+1;
  }
  return counts;
}
function renderActivity(record){
  const id=record.id,d=activityDraft(id),inRoster=roster.find(x=>x.id===id)??{};
  const item={...inRoster,id,name:record.row.Aluno,artist:record.row['Nome artístico']};
  const status=activityStatus({...item,status:record.row.Status}), nicho=niche({niche:record.row.Nicho});
  const oldRows=splitBody(record.body);
  const previous=notes(oldRows.slice(0,5).join('\n'));
  main.innerHTML='<a class="back" href="'+(regular(item)?'#':'#registros')+'">Voltar aos alunos</a>'+
    '<header class="activity-head"><div><p class="eyebrow">Aula 1 · Estúdio de conteúdo</p><h1>'+escape(title(item))+'</h1></div><div id="activity-header-meter">'+activityMeter(id)+'</div></header>'+
    '<form id="activity-form" class="activity-form"><p id="activity-save-status" class="muted small" role="status">'+(activityOnline?'Alterações salvas na Central.':'Alterações salvas neste navegador.')+'</p>'+
    '<div class="activity-profile box">'+activityInput('position',d.position??plain(record.row.Posicionamento),{label:'Meu posicionamento',placeholder:'Uma frase ou um link que represente seu trabalho'})+
    activityInput('niche',d.niche??nicho,{label:'Nicho',list:'activity-niches',placeholder:'Escolha um nicho'})+
    '<datalist id="activity-niches">'+['Pop','Sertanejo','Funk','Rap/Trap','Rock','MPB','Gospel','Eletrônica','Pagode/Samba','Forró','Letras autorais','Cover','Performance ao vivo','Bastidores/produção','Humor','Lifestyle'].map(n=>'<option value="'+n+'"></option>').join('')+'</datalist></div>'+
    '<section class="box activity-heart"><div class="activity-heart-title"><span class="activity-heart-logo" aria-hidden="true">♥</span><div><p class="eyebrow">Coração do artista</p><h2>Referências do artista</h2><p>Escolha três artistas, adicione um vídeo de cada e marque dois para o roteiro.</p></div></div>'+
    '<label class="sr-only" for="artists-datalist">Base de artistas</label><datalist id="artists-datalist">'+artistOptions()+'</datalist>'+
    '<div class="activity-references">'+indexes3.map(i=>{
      const summary=formatArtist(d['artist'+i]);
      return '<div class="activity-reference"><div class="reference-number" aria-hidden="true">'+(i+1)+'</div>'+
        '<div>'+activityInput('artist'+i,d['artist'+i],{label:'Artista '+(i+1),list:'artists-datalist',placeholder:'Busque um @'})+
        '<span class="muted small" id="artist-info-'+i+'">'+escape(summary)+'</span></div>'+
        activityInput('url'+i,d['url'+i],{label:'Link do conteúdo '+(i+1),placeholder:'Cole o link do vídeo'})+
        '<label class="activity-checkbox"><input type="checkbox" name="spoken'+i+'" '+(d['spoken'+i]?'checked':'')+'> Falado?</label>'+
        '<label class="activity-checkbox chosen"><input type="checkbox" name="chosen'+i+'" '+(d['chosen'+i]?'checked':'')+'> Escolhida</label></div>';
    }).join('')+'</div><p class="muted small" id="choice-count">'+currentChoices(d).length+' de 2 escolhidas</p>'+
    '<details class="artist-registration"><summary>Cadastrar outro artista</summary><div class="artist-register-fields">'+activityInput('new-handle','',{label:'@ do Instagram',placeholder:'@artista'})+
    activityInput('new-niche','',{label:'Nicho',list:'activity-niches'})+activityInput('new-link','',{label:'Link do perfil',placeholder:'https://www.instagram.com/…'})+
    '<button type="button" class="primary" id="add-shared-artist">Adicionar à base</button><p id="artist-registration-status" role="status"></p></div></details>'+
    '<details><summary>Exemplo preenchido</summary><div class="example-template"><strong>Referência falada · história de bastidor</strong><p><b>Gancho.</b> “Eu quase desisti de tocar essa música no meu primeiro show.”</p><p><b>Desenvolvimento.</b> Conta o que deu errado, mostra um trecho do ensaio e explica o que resolveu.</p><p><b>Edição.</b> Começa com o rosto em primeiro plano, corta para o ensaio e volta para a reação.</p></div></details></section>'+
    '<section class="box activity-script"><h2>Estrutura e roteiro</h2><p class="muted">Use as duas referências para montar sua própria versão na última coluna.</p>'+
    '<div class="table-wrap activity-table-wrap" tabindex="0"><table class="activity-table"><thead><tr><th scope="col">Estrutura</th>'+matrixHeaders(d)+'</tr></thead><tbody>'+
    planRows.map(([key,label])=>'<tr><th scope="row">'+label+'</th>'+matrixColumns.map(([col,heading])=>'<td class="'+col+'">'+
      activityInput(col+'-'+key,d[col+'-'+key],{label:label+' · '+heading,long:true,hiddenLabel:true,placeholder:col==='me'?'Sua versão':''})+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
    '<details><summary>Transcrição manual e notas opcionais</summary>'+activityInput('transcript',d.transcript,{label:'Transcrição e notas',long:true,rows:4})+'</details></section>'+
    '<section class="box activity-review"><h2>Entrega e retorno da Mari</h2><div class="activity-delivery"><label class="activity-field"><span>Status</span><select name="status">'+statuses.map(s=>'<option'+(s===status?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
    activityInput('date',d.date,{label:'Data de entrega',type:'date'})+'</div>'+activityInput('feedback',d.feedback??plain(record.row['Retorno da Mari']),{label:'Retorno da Mari',long:true,rows:5,placeholder:'O que funcionou e o que o artista deve ajustar?'})+'</section>'+
    (previous?'<details class="activity-history"><summary>Consultar respostas anteriores</summary>'+previous+'</details>':'')+'</form>';
  bindActivity(record);
}
function bindActivity(record){
  const id=record.id, form=document.getElementById('activity-form');
  const feedback=document.getElementById('activity-save-status');
  const refresh=()=>{
    const d=activityDraft(id);
    document.getElementById('activity-header-meter').innerHTML=activityMeter(id);
    document.getElementById('choice-count').textContent=currentChoices(d).length+' de 2 escolhidas';
    const head=form.querySelector('thead tr');
    if(head)head.innerHTML='<th scope="col">Estrutura</th>'+matrixHeaders(d);
    const used=referenceUsage();
    for(const i of indexes3){
      const key=artistKey(d['artist'+i]),count=used[key]??0;
      const handle=document.getElementById('artist-info-'+i);
      if(handle){
        const info=formatArtist(d['artist'+i]);
        handle.textContent=info?(info+(count?' · '+count+(count===1?' aluno':' alunos'):'')):'';
        if(info&&artists[key]?.url)handle.innerHTML=link(artists[key].url,handle.textContent);
      }
    }
  };
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('input',e=>{
    const field=e.target,key=field.name;
    if(!key||key.startsWith('new-'))return;
    if(key.startsWith('chosen')&&field.checked){
      const i=Number(key.at(-1)),d=activityDraft(id);
      if(!validReference(d,i)||indexes3.filter(j=>j!==i&&d['chosen'+j]).length>=2){
        field.checked=false;
        feedback.textContent=!validReference(d,i)?'Preencha o @ do artista e um link válido antes de escolher.':'Você já escolheu dois vídeos. Desmarque um para trocar.';
        return;
      }
    }
    activitySave(id,key,field.type==='checkbox'?field.checked:field.value);
    if(key==='status'&&field.value==='Entregue'&&!form.elements.date.value){
      const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
      form.elements.date.value=today;
      activitySave(id,'date',today);
    }
    refresh();
  });
  form.addEventListener('change',e=>{
    if(!e.target.name?.startsWith('artist'))return;
    const handle=normalizeHandle(e.target.value);
    if(handle){
      e.target.value='@'+(artists[handle.toLowerCase()]?.handle??handle);
      activitySave(id,e.target.name,e.target.value);
    }
    refresh();
  });
  document.getElementById('add-shared-artist').addEventListener('click',async()=>{
    const get=key=>form.elements.namedItem('new-'+key);
    const handle=normalizeHandle(get('handle').value);
    const message=document.getElementById('artist-registration-status');
    if(!handle){message.textContent='Digite um @ válido do Instagram.';return;}
    const key=handle.toLowerCase();
    if(artists[key]){message.textContent='Esse artista já aparece na busca.';return;}
    const supplied=get('link').value;
    if(supplied&&artistKey(supplied)!==key){message.textContent='O link precisa ser do perfil desse @.';return;}
    const artist={handle,niche:get('niche').value.trim(),url:'https://www.instagram.com/'+handle+'/'};
    const button=document.getElementById('add-shared-artist');
    button.disabled=true;
    try{
      const response=await fetch('api/artists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(artist)});
      if(!response.ok)throw new Error('Cadastro indisponível');
      const saved=await response.json();
      artists[key]=saved.artist;
      document.getElementById('artists-datalist').innerHTML=artistOptions();
      message.textContent='Artista adicionado à base compartilhada.';
      for(const key of ['handle','niche','link'])get(key).value='';
      refresh();
    }catch{artistError=true;message.textContent='A base compartilhada está indisponível. Você ainda pode usar o @ diretamente.';}
    finally{button.disabled=false;}
  });
  refresh();
}
