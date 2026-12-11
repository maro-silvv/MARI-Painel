const studioTabs=[[0,'Perfil'],[1,'Coração do artista'],[4,'Plano'],[5,'Revisão']];
const stepNames=['Perfil','Referências do artista','Reels','Legendas','Plano','Revisão da Mari'];
const storageKey='central-mari-drafts-v1';
const draftFieldStore=new Map();
let drafts={};
const serverStudioFields={};
const sourceStudioFields={};
try {drafts=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};} catch {}
const profileInputs=['Nome artístico','Instagram (@)','E-mail','Gênero principal','Nicho','Público principal','Público secundário','Posicionamento','Objetivo','Projeto específico','Recursos'];
const refFields=['@ do perfil','Por que é referência','Seguidores','Cresceu 1 a 3 anos','Posts por semana','Tipo de legenda'];
const captionOptions=['Curta e direta','Storytelling','Pergunta ao público','CTA','Trecho da letra','Bastidor/diário','Sem legenda'];
const videoOptions=['Debate','História','Prévia/cover','Música com frase','Outro'];
const reelFormats=[
  {name:'Debate',tone:'debate',hint:'Uma opinião ou pergunta que dá vontade de responder. Procure a frase que abre a conversa.',hook:'Ex.: Todo artista precisa postar todo dia?'},
  {name:'História',tone:'historia',hint:'Uma cena ou lembrança que prende a atenção. Observe se o vídeo começa pelo momento mais interessante.',hook:'Ex.: Na noite do meu primeiro show…'},
  {name:'Prévia ou cover',tone:'previa',hint:'Um trecho de música ou performance. Repare em quanto tempo a voz ou o instrumento entra.',hook:'Ex.: Gravei esse refrão de outro jeito.'},
  {name:'Música com frase',tone:'frase',hint:'Um verso ou uma frase aparece logo na tela. Veja como o texto muda o jeito de ouvir o trecho.',hook:'Ex.: A primeira linha do refrão.'}
];
const population=['Menos de 100k','100k a 200k','200k a 500k','500k a 1 milhão','Mais de 1 milhão'];
const lessonAnswerLimit=10000;
const lessonTranscriptLimit=1000;
function lessonAnswerLimitFor(key){
  return /^aula1:(?:debate|referencia|desejo)-transcricao$/.test(key)?lessonTranscriptLimit:lessonAnswerLimit;
}
function draftFieldPrefix(id){
  return 'central-mari-field-v2:'+(studentPortal?'aluno:':'mari:')+encodeURIComponent(id)+':';
}
function readDraftField(raw){
  try{
    const entry=JSON.parse(raw);
    return typeof entry?.revision==='string'&&typeof entry.value==='string'?entry:null;
  }catch{return null;}
}
function refreshDraftFields(id){
  const prefix=draftFieldPrefix(id);
  const local={...draftFieldStore.get(id)};
  try{
    const stored=Object.fromEntries(Object.entries(local).filter(([,entry])=>entry.temporary));
    for(let index=0;index<localStorage.length;index++){
      const address=localStorage.key(index);
      if(!address?.startsWith(prefix))continue;
      const entry=readDraftField(localStorage.getItem(address));
      const key=address.slice(prefix.length);
      if(entry&&!stored[key])stored[key]=entry;
    }
    draftFieldStore.set(id,stored);
    return stored;
  }catch{
    return local;
  }
}
function rememberDraftField(id,key,value){
  const entries=draftFieldStore.get(id)??refreshDraftFields(id);
  const revision=typeof crypto.randomUUID==='function'?crypto.randomUUID():String(crypto.getRandomValues(new Uint32Array(4)));
  const entry={value:String(value??''),revision};
  try{localStorage.setItem(draftFieldPrefix(id)+key,JSON.stringify(entry));}
  catch{entry.temporary=true;}
  entries[key]=entry;
  draftFieldStore.set(id,entries);
  return !entry.temporary;
}
function acknowledgeDraftField(id,key,revision){
  const entries=draftFieldStore.get(id);
  const address=draftFieldPrefix(id)+key;
  try{
    if(readDraftField(localStorage.getItem(address))?.revision===revision)localStorage.removeItem(address);
  }catch{}
  if(entries?.[key]?.revision===revision)delete entries[key];
}
function migrateStudentDraft(id,answers){
  const legacy=drafts[id]?.fields;
  if(!legacy)return;
  const latest=refreshDraftFields(id);
  for(const [key,value] of Object.entries(legacy)){
    if(Object.hasOwn(latest,key)||String(value??'')===answers[key]||
      rememberDraftField(id,key,value))delete legacy[key];
  }
  persist(id);
}
function fieldsInRow(id){
  const pending=Object.fromEntries(Object.entries(draftFieldStore.get(id)??{}).map(([key,entry])=>[key,entry.value]));
  const edits={...serverStudioFields[id],...drafts[id]?.fields,...pending};
  const source=sourceStudioFields[id];
  if(!source)return edits;
  const imported={...source.fields};
  const handle=value=>normalize(instagram(value)??plain(value));
  for(const [slot,profile] of source.profiles){
    const field='ref:'+slot+':@ do perfil';
    if(!Object.hasOwn(edits,field)||handle(edits[field])===handle(profile))continue;
    for(const key of Object.keys(imported))if(key.startsWith('guia:ref-'+slot+'-'))delete imported[key];
  }
  return {...imported,...edits};
}
function resumeStep(id){const value=Number(drafts[id]?.step)||0;return [2,3].includes(value)?1:Math.min(5,Math.max(0,value));}
function mergeRosterItem(item){
  const v=fieldsInRow(item.id);
  return {...item,artist:v['Nome artístico']??item.artist,ig:v['Instagram (@)']??item.ig,
    niche:v.Nicho??item.niche,genre:v['Gênero principal']??item.genre,mode:v.Modalidade??item.mode};
}
function formProgress(item){
  if(Object.hasOwn(completion,item.id)&&completion[item.id]===true)return ['done','Concluído'];
  if(typeof hasActivityEdits==='function'&&hasActivityEdits(item.id)){
    const score=activityProgress(item.id);
    return score===100&&completion[item.id]!==false?['done','Concluído']:['partial','Incompleto'];
  }
  if(isComplete(item))return ['done','Concluído'];
  if(item.started||['Entregue','Revisado pela Mari'].includes(item.status)||
    [item.artist,item.ig,item.niche,item.genre].some(v=>has(v))||
    (drafts[item.id]?.reels?.length??0)>0||Object.entries(fieldsInRow(item.id)).some(([key,value])=>!key.startsWith('aula1:')&&has(value)))return ['partial','Incompleto'];
  return ['new','Não iniciado'];
}
function mergedRecord(record){
  refreshDraftFields(record.id);
  if(record.notionFields)sourceStudioFields[record.id]??={fields:record.notionFields,profiles:record.refs.flatMap(ref=>{
    const slot=String(ref.Referência).match(/([1-5])$/)?.[1];
    return slot?[[slot,ref['@ do perfil']]]:[];
  })};
  const changes=fieldsInRow(record.id);
  const row={...record.row,...Object.fromEntries(Object.entries(changes).filter(([key])=>!key.startsWith('guia:')&&!key.startsWith('ref:')))};
  const refs=Array.from({length:5},(_,i)=>{
    const n=i+1;
    const original=record.refs.find(x=>String(x.Referência).endsWith(' '+n))??{};
    return {...original,Referência:'Referência '+n,...Object.fromEntries(refFields.filter(k=>Object.hasOwn(changes,'ref:'+n+':'+k)).map(k=>[k,changes['ref:'+n+':'+k]]))};
  });
  return {...record,row,refs};
}
function persist(id){
  try{
    const previous=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};
    const previousCompletion=JSON.parse(localStorage.getItem('central-mari-completion')||'{}')||{};
    if(Object.hasOwn(drafts,id))previous[id]=drafts[id];
    else delete previous[id];
    if(Object.hasOwn(completion,id))previousCompletion[id]=completion[id];
    else delete previousCompletion[id];
    localStorage.setItem(storageKey,JSON.stringify(previous));
    localStorage.setItem('central-mari-completion',JSON.stringify(previousCompletion));
    return 'Salvo neste navegador.';
  }catch{return 'Salvo para esta sessão.';}
}
function boxField(key,label,value,options={}){
  const current=Array.isArray(value)?value.join(', '):plain(value);
  const name=escape(key);
  const description=options.hint?'<small>'+escape(options.hint)+'</small>':'';
  let control;
  if(options.choices){
    const choices=options.choices.includes(current)||!current?options.choices:[current,...options.choices];
    control='<select name="'+name+'"><option value="">Selecione</option>'+choices.map(x=>'<option'+(x===current?' selected':'')+'>'+escape(x)+'</option>').join('')+'</select>';
  }else if(options.long)control='<textarea rows="'+(options.rows??3)+'" name="'+name+'"'+(options.characterLimit?' aria-describedby="limit-'+name+'"':'')+(options.placeholder?' placeholder="'+escape(options.placeholder)+'"':'')+'>'+escape(current)+'</textarea>'+
    (options.characterLimit?'<small class="lesson-field-limit" id="limit-'+name+'" data-field-limit="'+options.characterLimit+'">'+current.length.toLocaleString('pt-BR')+' / '+options.characterLimit.toLocaleString('pt-BR')+'</small>':'');
  else control='<input name="'+name+'" type="'+(options.type??'text')+'" value="'+escape(current)+'"'+(options.type==='number'?' min="0" step="1"':'')+(options.reel?' list="reel-library" inputmode="url" autocomplete="off"':'')+(options.placeholder?' placeholder="'+escape(options.placeholder)+'"':'')+'>';
  return '<label class="wizard-field"><span>'+escape(label)+'</span>'+description+control+'</label>';
}
function refValue(record,n,key){
  const local='ref:'+n+':'+key;
  if(Object.hasOwn(fieldsInRow(record.id),local))return fieldsInRow(record.id)[local];
  const fallback=['Ref '+n+' (@)','Ref '+n+' · por que é referência','Ref '+n+' · seguidores',
    'Ref '+n+' · cresceu 1 a 3 anos','Ref '+n+' posts/sem','Ref '+n+' · tipo de legenda'];
  return record.refs[n-1]?.[key]||record.row[fallback[refFields.indexOf(key)]]||'';
}
function reelUrl(value){
  const cleaned=String(value??'').trim().replace(/\\_/g,'_');
  try{
    const url=new URL(/^https?:\/\//i.test(cleaned)?cleaned:'https://'+cleaned);
    if(!/^(www\.|m\.)?instagram\.com$/i.test(url.hostname)||url.username||url.password||url.port)return '';
    const post=url.pathname.match(/^\/(reels?|p)\/([a-z\d_-]+)\/?$/i);
    if(!post)return '';
    return 'https://www.instagram.com/'+(post[1].toLowerCase()==='p'?'p':'reel')+'/'+post[2]+'/';
  }catch{return '';}
}
function findReels(value){
  return [...new Set((String(value??'').match(/(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/(?:reels?|p)\/[a-z\d_\\-]+\/?/gi)??[]).map(reelUrl).filter(Boolean))];
}
function reelLibrary(record){
  const existing=Object.entries(fieldsInRow(record.id)).filter(([k])=>k.endsWith('-link')).map(([,v])=>reelUrl(v));
  return [...new Set([...(drafts[record.id]?.reels??[]),...existing,...findReels(record.body)].filter(Boolean))];
}
function shortReel(url){
  return (url.includes('/reel/')?'Reel':'Post')+' · '+url.split('/').filter(Boolean).at(-1);
}
function reelsWorkspace(record){
  return '<section class="reel-capture"><div><h3>Colar links do Instagram</h3><p>Pode colar vários de uma vez. Salve agora e analise depois.</p></div>'+
    '<label class="sr-only" for="reel-capture">Links do Instagram</label><textarea id="reel-capture" rows="2" placeholder="https://www.instagram.com/reel/…"></textarea>'+
    '<div class="capture-actions"><button type="button" class="primary" id="add-reels">Salvar links</button><span id="reel-feedback" role="status"></span></div></section>'+
    '<div class="reel-layout"><section class="reel-shelf"><h3>Reels salvos <span id="reel-count"></span></h3><div id="reel-items"></div></section>'+
    '<section class="reel-analysis"><h3>Encontre o formato</h3><div class="format-grid">'+reelFormats.map((format,i)=>
    '<details class="format-card '+format.tone+'"'+(i===0?' open':'')+'><summary><span>'+format.name+'</span><span class="format-count" id="format-count-'+i+'"></span></summary>'+
    '<p>'+format.hint+'</p><label class="format-picker">Usar um Reel salvo<select data-reel-format="'+i+'"></select></label>'+
    '<div class="format-examples">'+Array.from({length:3},(_,j)=>{
      const key='guia:reels-'+i+'-'+j;
      const values=fieldsInRow(record.id);
      return '<details class="example" '+(values[key+'-link']?'open':'')+'><summary>Exemplo '+(j+1)+'</summary>'+
        boxField(key+'-link','Link do Reel',values[key+'-link'],{reel:true})+
        boxField(key+'-gancho','O que prende nos primeiros segundos?',values[key+'-gancho'],{hint:format.hook})+'</details>';
    }).join('')+'</div></details>').join('')+'</div></section></div>';
}
function bindReelsWorkspace(record,form){
  const id=record.id;
  const draft=drafts[id];
  const field=document.getElementById('reel-capture');
  const feedback=document.getElementById('reel-feedback');
  const options=()=>reelLibrary(record).map(url=>'<option value="'+escape(url)+'">'+escape(shortReel(url))+'</option>').join('');
  function refresh(){
    const library=reelLibrary(record);
    document.getElementById('reel-count').textContent=library.length;
    document.getElementById('reel-items').innerHTML=library.length?
      '<ul>'+library.map(url=>'<li>'+link(url,shortReel(url))+'</li>').join('')+'</ul>':'<p class="muted">Os links aparecem aqui assim que forem salvos.</p>';
    document.getElementById('reel-library').innerHTML=options();
    for(const field of form.querySelectorAll('[data-reel-format]')){
      field.innerHTML='<option value="">Selecione um link</option>'+options();
      field.disabled=!library.length;
      const i=field.dataset.reelFormat;
      const count=Array.from({length:3},(_,j)=>form.elements.namedItem('guia:reels-'+i+'-'+j+'-link')?.value).filter(value=>reelUrl(value)).length;
      document.getElementById('format-count-'+i).textContent=count+' de 3';
    }
  }
  function capture(value){
    const candidates=findReels(value);
    if(!candidates.length){feedback.textContent='Cole o link de um Reel ou post do Instagram.';return false;}
    const before=reelLibrary(record);
    const added=candidates.filter(url=>!before.includes(url));
    draft.reels=[...new Set([...(draft.reels??[]),...added])];
    if(added.length)persist(id);
    refresh();
    document.getElementById('wizard-progress').innerHTML=completionBadge(roster.find(x=>x.id===id)??{id});
    feedback.textContent=added.length?(added.length===1?'1 link salvo.':added.length+' links salvos.'):'Esses links já estão salvos.';
    field.value='';
    return true;
  }
  document.getElementById('add-reels').addEventListener('click',()=>{capture(field.value);field.focus();});
  field.addEventListener('paste',event=>{
    if(field.value.trim())return;
    const value=event.clipboardData?.getData('text')??'';
    if(findReels(value).length){event.preventDefault();capture(value);}
  });
  for(const picker of form.querySelectorAll('[data-reel-format]')){
    picker.addEventListener('change',()=>{
      const url=picker.value;
      if(!url)return;
      const cells=Array.from({length:3},(_,j)=>form.elements.namedItem('guia:reels-'+picker.dataset.reelFormat+'-'+j+'-link'));
      if(cells.some(cell=>reelUrl(cell.value)===url)){feedback.textContent='Esse vídeo já está neste formato.';picker.value='';return;}
      const cell=cells.find(cell=>!cell.value.trim());
      if(!cell){feedback.textContent='Este formato já tem três exemplos. Abra um para trocar o link.';picker.value='';return;}
      cell.value=url;
      cell.dispatchEvent(new Event('input',{bubbles:true}));
      cell.closest('.example').open=true;
      cell.closest('.example').querySelector('input:not([list])')?.focus();
      refresh();
    });
  }
  form.addEventListener('change',event=>{if(event.target.name?.endsWith('-link'))refresh();});
  refresh();
}
function stepBody(record,step){
  const row=record.row;
  const extra=(key,label,options={})=>boxField('guia:'+key,label,fieldsInRow(record.id)['guia:'+key],options);
  const profileField=k=>boxField(k,k,k==='Nicho'&&String(row[k]).startsWith('[')?niche({niche:row[k]}):row[k],{
    long:['Público principal','Público secundário','Posicionamento','Objetivo','Projeto específico','Recursos'].includes(k),
    type:k==='E-mail'?'email':'text',
    hint:k==='Público principal'?'Quem é, onde mora e o que escuta.':k==='Instagram (@)'?'Pode usar o @ ou o link do perfil.':''});
  if(step===0){
    const basic=['Nome artístico','Instagram (@)','Nicho','Público principal'];
    return '<div class="wizard-fields">'+basic.map(profileField).join('')+'</div><details><summary>Mais sobre o projeto e o artista</summary><div class="wizard-fields">'+
      profileInputs.filter(k=>!basic.includes(k)).map(profileField).join('')+
      boxField('Modalidade','Modalidade',row.Modalidade,{choices:['Mentoria em grupo','Mentoria individual']})+'</div></details>';
  }
  if(step===1)return Array.from({length:5},(_,i)=>{
    const n=i+1, name=plain(refValue(record,n,refFields[0]));
    return '<details'+(!i?' open':'')+'><summary>Referência '+n+(name?' · '+escape(name):'')+'</summary><div class="wizard-fields">'+
    refFields.map((k,j)=>boxField('ref:'+n+':'+k,k,refValue(record,n,k),j===2?{choices:population}:j===3?{choices:['Sim','Não']}:j===4?{type:'number'}:j===5?{choices:captionOptions}:{})).join('')+
    '</div><details><summary>Análise dos três conteúdos</summary><div class="wizard-fields">'+
    Array.from({length:3},(_,j)=>{const key='ref-'+n+'-video-'+(j+1);return '<fieldset><legend>Conteúdo '+(j+1)+'</legend>'+
      extra(key+'-link','Link do Reel',{reel:true})+extra(key+'-tipo','Tipo de vídeo',{choices:videoOptions})+extra(key+'-gancho','Frase inicial')+extra(key+'-edicao','Forma de edição')+'</fieldset>';}).join('')+
    '</div>'+extra('ref-'+n+'-motivo','Por que você se identifica?',{long:true})+'</details></details>';
  }).join('');
  if(step===2)return reelsWorkspace(record);
  if(step===3)return '<p><a href="https://fonts.google.com/" target="_blank" rel="noopener noreferrer">Pesquisar no Google Fonts</a></p>'+
    Array.from({length:5},(_,i)=>'<details'+(!i?' open':'')+'><summary>Legenda da referência '+(i+1)+'</summary><div class="wizard-fields">'+
      extra('fonte-'+i+'-ref','Perfil de referência')+extra('fonte-'+i+'-link','Link do Reel',{reel:true})+extra('fonte-'+i+'-estilo','Nome e estilo da fonte',{hint:'Ex.: Poppins Bold, branca e em maiúsculas.'})+'</div></details>').join('');
  if(step===4)return '<p><strong>'+refs(row,record.refs).frequency+'</strong> posts por semana, em média, conforme as referências.</p><div class="wizard-fields">'+
    boxField('Tipo de vídeo','Formato de vídeo prioritário',row['Tipo de vídeo'],{choices:videoOptions})+
    boxField('Tipo de legenda','Estilo de legenda',row['Tipo de legenda'],{choices:captionOptions})+
    boxField('Observações para a Mari','Observações para a Mari',row['Observações para a Mari'],{long:true})+'</div>';
  const count=Array.from({length:5},(_,i)=>refValue(record,i+1,refFields[0])).filter(has).length;
  const growth=Array.from({length:5},(_,i)=>refValue(record,i+1,refFields[3])).filter(x=>x==='Sim').length;
  const checks=[['Perfil básico',has(row['Nome artístico'])&&has(row['Público principal'])],['Cinco referências',count===5],['Três referências com crescimento',growth>=3],['Formato e estilo de legenda',has(row['Tipo de vídeo'])&&has(row['Tipo de legenda'])]];
  return '<ul class="review-checks">'+checks.map(([label,ok])=>'<li><span>'+label+'</span><span class="completion '+(ok?'done':'partial')+'">'+(ok?'Preenchido':'A conferir')+'</span></li>').join('')+'</ul>'+
    '<p class="muted">Confira as respostas antes de marcar a atividade como concluída.</p>'+mariReview(record);
}
function renderWizard(record,rawStep){
  const id=record.id, draft=drafts[id]??={fields:{},step:0};
  const requested=/^[0-5]$/.test(rawStep??'')?Number(rawStep):resumeStep(id);
  const step=[2,3].includes(requested)?1:requested;
  const position=studioTabs.findIndex(([index])=>index===step);
  draft.step=step;
  const item={...roster.find(x=>x.id===id),id,artist:record.row['Nome artístico'],name:record.row.Aluno,ig:record.row['Instagram (@)'],niche:record.row.Nicho,status:record.row.Status};
  const guide=[
    'Preencha o perfil e descreva primeiro quem você quer alcançar.',
    'Pesquise cinco perfis. Procure pelo menos três que tenham crescido nos últimos 1 a 3 anos.',
    'Salve os vídeos enquanto pesquisa. Depois escolha um formato e anote o que fez você parar de rolar.',
    'Registre a fonte e como ela aparece na tela em cada referência.',
    'Escolha o formato de vídeo e o estilo de legenda que você quer testar.',
    'Confira os dados antes de encerrar o preenchimento.'
  ];
  const route=n=>'#preencher/'+id+'/'+n;
  const sourceNotes=splitBody(record.body)[step];
  main.innerHTML='<a class="back" href="#ficha/'+id+'">Voltar ao perfil</a><div class="wizard-header"><div><p class="eyebrow">Aula 1 · '+escape(title(item))+'</p><h1>Estúdio de conteúdo</h1></div><div id="wizard-progress">'+completionBadge(item)+'</div></div>'+
    '<nav aria-label="Áreas do estúdio" class="steps studio-tabs">'+studioTabs.map(([i,label])=>'<a href="'+route(i)+'" '+(i===step?'aria-current="page"':'')+'>'+(i===1?'<span class="tab-heart" aria-hidden="true">♥</span> ':'')+label+'</a>').join('')+
    '</nav><form id="wizard-form" class="box wizard-form'+(step===1?' heart-form':'')+'"><h2>'+stepNames[step]+'</h2>'+
    (step===1?heartWorkspace(record,requested):'<p>'+guide[step]+'</p>'+stepBody(record,step))+
    (sourceNotes&&step<5&&step!==1?'<details class="original-notes"><summary>Consultar atividade e respostas anteriores</summary>'+notes(sourceNotes)+'</details>':'')+
    '<datalist id="reel-library">'+reelLibrary(record).map(url=>'<option value="'+escape(url)+'"></option>').join('')+'</datalist>'+
    '<div class="wizard-actions">'+(position>0?'<a class="secondary" href="'+route(studioTabs[position-1][0])+'">Voltar para '+studioTabs[position-1][1]+'</a>':'')+
    '<span id="wizard-saved" class="muted small" role="status">Rascunho neste navegador</span>'+
    (step<5?'<button class="primary" type="submit">Continuar para '+studioTabs[position+1][1]+'</button>':
      '<button class="primary" type="submit">'+(isComplete(item)?'Voltar para incompleto':'Marcar como concluído')+'</button>')+'</div></form>';
  const form=document.getElementById('wizard-form');
  const saveControl=event=>{
    const el=event.target;
    if(!el.name)return;
    const value=el.type==='number'&&el.value!==''?Number(el.value):el.value;
    draft.fields[el.name]=value;
    roster=roster.map(x=>x.id===id?mergeRosterItem(x):x);
    document.getElementById('wizard-progress').innerHTML=completionBadge(item);
    document.getElementById('wizard-saved').textContent=persist(id);
  };
  form.addEventListener('input',saveControl);
  if(step===1)bindHeartWorkspace(record,form);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(step<5){draft.step=studioTabs[position+1][0];persist(id);location.hash=route(draft.step);return;}
    completion[id]=!isComplete(item);
    persist(id);
    location.hash='#ficha/'+id;
  });
}
