const studioState=new Map();
const reasonPrompts={
  conteudo:{question:'Por que você gosta do conteúdo desse artista e o que quer aplicar no seu?',watch:'Escolha vídeos com ideias que você gostaria de testar.',notice:'O que te deu vontade de continuar assistindo?'},
  publico:{question:'O que o público desse artista tem em comum com o seu?',watch:'Escolha vídeos que também poderiam interessar ao seu público.',notice:'O que chama a atenção do público logo no início?'},
  imagem:{question:'O que faz você se identificar com esse artista?',watch:'Escolha vídeos em que a imagem ou o estilo do artista mais aparece.',notice:'Qual detalhe visual chamou sua atenção primeiro?'},
  caminho:{question:'O que você acha que precisa fazer para chegar a um ponto parecido?',watch:'Escolha vídeos que mostrem algo que você quer desenvolver.',notice:'O que se destaca logo no início e você gostaria de desenvolver?'}
};
const previousReferencePrompt={question:'O que você quer aprender com essa pessoa?',watch:'Escolha até três Reels do artista.',notice:'O que te prendeu nos primeiros segundos?'};
function studioFor(id){
  if(!studioState.has(id)){
    const position=drafts[id]?.studioPosition;
    studioState.set(id,{ref:[1,2,3,4,5].includes(position?.ref)?position.ref:0,
      reason:heartReasons.some(item=>item.key===position?.reason)?position.reason:'',
      reels:position?.reels??{},resume:position?.resume===true});
  }
  return studioState.get(id);
}
function studioField(record,key,label,options={}){
  const local=fieldsInRow(record.id);
  const stored=Object.hasOwn(local,key)?local[key]:(options.value??record.row[key]);
  return boxField(key,label,stored,options);
}
function studioProfile(record){
  const activity=activityDraft(record.id);
  const field=(key,options)=>studioField(record,key,key,options);
  const group=(id,label,description,fields,layout='')=>'<section class="profile-group" aria-labelledby="profile-'+id+'">'+
    '<header><h3 id="profile-'+id+'">'+label+'</h3><p>'+description+'</p></header>'+
    '<div class="profile-fields '+layout+'">'+fields+'</div></section>';
  return '<section class="studio-panel studio-profile" id="perfil"><h2>Perfil</h2><p class="studio-intro">Apresente seu trabalho e o que você quer desenvolver na mentoria.</p>'+
    '<div class="profile-groups">'+
    group('identity','Identidade artística','Como as pessoas encontram você.',field('Nome artístico')+
      field('Instagram (@)',{placeholder:'@ ou link do perfil'})+
      field('Nicho',{value:activity.niche||niche({niche:record.row.Nicho})}),'profile-fields-identity')+
    group('audience','Público','Quem já escuta ou pode se interessar pelo seu trabalho.',field('Público principal')+field('Público secundário'))+
    group('direction','Direção artística','Inclua uma frase ou um link que represente seu trabalho.',field('Posicionamento',{long:true,value:activity.position||record.row.Posicionamento})+
      field('Objetivo',{long:true})+'<div class="profile-project">'+field('Projeto específico')+'</div>')+
    '</div></section>';
}
function studioSlotIsEmpty(record,n){
  return !refFields.some(key=>has(refValue(record,n,key)))&&
    !Object.entries(fieldsInRow(record.id)).some(([key,value])=>key.startsWith('guia:ref-'+n+'-')&&has(value));
}
function contentResponse(record,n){
  const local=fieldsInRow(record.id),prefix='guia:ref-'+n+'-';
  return local[prefix+'motivo-unificado']??[local[prefix+'motivo'],local[prefix+'aplicar']].filter(has).join('\n\n');
}
function studioReferenceComplete(record,n,reason){
  if(!n||!has(plain(refValue(record,n,'@ do perfil'))))return false;
  const local=fieldsInRow(record.id),prefix='guia:ref-'+n+'-';
  if(!has(reason==='conteudo'?contentResponse(record,n):local[prefix+'motivo']))return false;
  const used=[1,2,3].map(i=>studioReelFill(record,n,i)).filter(fill=>fill!=='empty');
  return used.length>0&&used.every(fill=>fill==='complete');
}
function studioNextAction(record,n,reason){
  if(!n||!plain(refValue(record,n,'@ do perfil')))return 'Adicionar perfil';
  if(studioReferenceComplete(record,n,reason))return 'Concluído';
  const fields=fieldsInRow(record.id),prefix='guia:ref-'+n+'-';
  const answer=reason==='conteudo'?contentResponse(record,n):fields[prefix+'motivo'];
  if(!has(answer))return 'Responder à pergunta';
  return [1,2,3].some(i=>has(fields[prefix+'video-'+i+'-link']))?'Continuar análise':'Adicionar Reel';
}
function studioHeart(record,state){
  const entries=[1,2,3,4,5].filter(n=>!studioSlotIsEmpty(record,n));
  const hasHandle=n=>Boolean(plain(refValue(record,n,'@ do perfil')));
  const byReason=Object.fromEntries(heartReasons.map(reason=>{
    const assigned=entries.filter(n=>refReason(record,n)?.key===reason.key);
    return [reason.key,assigned.find(hasHandle)??assigned[0]];
  }));
  const active=state.ref;
  const theme=(active&&refReason(record,active)?.key)||state.reason;
  const legacy=entries.filter(n=>!Object.values(byReason).includes(n));
  return '<div class="studio-heart-map"><div class="studio-heart-center"><span aria-hidden="true">♥</span></div><h2>Coração do artista</h2><p>Referências do artista</p>'+
    '<div class="studio-reasons reason-tiles" role="group" aria-label="Escolha um motivo para abrir a referência">'+heartReasons.map(reason=>{
      const slot=byReason[reason.key]??(state.reason===reason.key?active:0);
      const shown=slot&&hasHandle(slot);
      return '<button type="button" data-studio-reason="'+reason.key+'"'+(slot?' data-reference-slot="'+slot+'"':'')+' class="'+reason.key+
       (studioReferenceComplete(record,slot,reason.key)?'':' is-incomplete')+'" aria-pressed="'+(state.reason===reason.key)+'"><strong>'+
       reason.label+'</strong><span class="reason-reference'+(shown?'':' empty')+'"'+(slot?' data-reference-name="'+slot+'"':'')+'>'+
       (shown?escape(referenceName(record,slot)):'Adicionar perfil')+'</span><span class="reference-next"'+(slot?' data-reference-next="'+slot+'"':'')+' '+(shown?'':'hidden')+'>'+
       studioNextAction(record,slot,reason.key)+'</span></button>';
    }).join('')+'</div></div>'+
    (legacy.length?'<div class="studio-reference-list legacy-refs" aria-label="Referências anteriores">'+legacy.map(n=>'<button type="button" data-studio-open="'+n+'" aria-pressed="'+(n===active)+'">'+escape(referenceName(record,n))+'</button>').join('')+'</div>':'')+
    (active||state.reason?'<div class="studio-reference-area '+(theme?'themed '+theme:'')+
      (studioReferenceComplete(record,active,theme)?'':' is-incomplete')+'" data-studio-area>'+
      (active?studioReference(record,active,theme,state):'<p class="studio-intro">Os espaços estão ocupados. Abra uma referência anterior para editar.</p>')+'</div>':'');
}
function reelFields(record,n,i){
  const fields=fieldsInRow(record.id);
  const prefix='guia:ref-'+n+'-video-'+i+'-';
  return Object.fromEntries(['link','tipo','frase','gancho','edicao','fonte'].map(key=>[key,fields[prefix+key]??'']));
}
const studioReelRules=[
  {title:'Sua escolha',description:'Um Reel de que você gostou, de preferência dos últimos 30 dias.'},
  {title:'Destaque do mês',description:'O Reel com mais engajamento do último mês.'},
  {title:'Maior viral',description:'O Reel mais viral de qualquer época.'}
];
const studioReelFillLabels={empty:'Não preenchido',partial:'Incompleto',complete:'Preenchido'};
const studioVideoTypes=new Map([
  ['Debate','debate'],['História','historia'],['Prévia/cover','previa'],['Música com frase','musica']
]);
function studioVideoTone(type){return studioVideoTypes.get(type)??'outro';}
function studioReelFill(record,n,i){
  const {link,tipo,frase,gancho,edicao,fonte}=reelFields(record,n,i);
  if(studioReelPlaybackUrl(link)&&[tipo,frase,gancho,edicao].every(has))return 'complete';
  return [link,tipo,frase,gancho,edicao,fonte].some(has)?'partial':'empty';
}
function studioReelPlaybackUrl(input){
  const value=String(input??'').trim();
  try{
    const url=new URL(/^https?:\/\//i.test(value)?value:reelUrl(value));
    if(url.protocol==='http:'||url.protocol==='https:')return url.href;
  }catch{}
  return '';
}
function studioReels(record,n,prompt,state){
  const used=[1,2,3].filter(i=>Object.values(reelFields(record,n,i)).some(has));
  const current=[1,2,3].includes(state.reels[n])?state.reels[n]:(used[0]??1);
  const value=reelFields(record,n,current);
  const fills=[1,2,3].map(i=>studioReelFill(record,n,i));
  const key='guia:ref-'+n+'-video-'+current+'-';
  const extra=(k,label,options={})=>studioField(record,key+k,label,options);
  const types=videoOptions.includes(value.tipo)||!value.tipo?videoOptions:[value.tipo,...videoOptions];
  const playbackUrl=studioReelPlaybackUrl(value.link);
  const archived=record.notionResearch?.archived?.find(item=>item.slot===n);
  return '<section class="studio-reel-focus" id="reel-em-edicao" data-reel-focus="'+current+'" data-reel-fill="'+fills[current-1]+'">'+
    '<div class="reel-focus-top"><h4>Reels que você mais gostou</h4><span class="reel-saved" id="reel-saved" role="status">Rascunho neste navegador</span></div>'+
    '<p class="studio-intro">'+prompt.watch+'</p>'+(archived?.reels.length?'<p class="muted small">Os Reels importados mantêm a numeração usada na pesquisa original.</p>':'')+
    '<div class="reel-rule-cards" data-all-reels-filled="'+fills.every(fill=>fill==='complete')+'" role="group" aria-label="Qual Reel você está analisando?">'+studioReelRules.map((rule,index)=>{
      const i=index+1;
      const tone=studioVideoTone(reelFields(record,n,i).tipo);
      return '<button class="reel-rule" type="button" data-select-reel="'+i+'" data-reel-fill="'+fills[index]+'" data-video-tone="'+tone+'" aria-pressed="'+(i===current)+'">'+
        '<strong>Reel '+i+' · '+rule.title+'</strong><span>'+rule.description+'</span><small data-reel-fill-label>'+studioReelFillLabels[fills[index]]+'</small></button>';
    }).join('')+'</div>'+
    '<h5 class="reel-rule-editor-title">Reel '+current+' · '+studioReelRules[current-1].title+'</h5>'+
    '<div class="reel-link">'+extra('link','Link do Reel',{reel:true,placeholder:'Cole o link do Instagram'})+
    '<a class="reel-play" id="reel-play" target="_blank" rel="noopener noreferrer" aria-label="Assistir ao Reel '+current+' em outra aba"'+
    (playbackUrl?' href="'+escape(playbackUrl)+'"':' hidden')+'><span aria-hidden="true">▶</span></a></div>'+
    '<div data-reel-analysis '+(used.includes(current)?'':'hidden')+'><fieldset class="reel-type"><legend>Tipo de vídeo</legend><div class="reel-types">'+types.map(type=>'<button type="button" data-reel-type="'+escape(type)+'" data-video-tone="'+studioVideoTone(type)+'" aria-pressed="'+(value.tipo===type)+'">'+escape(type)+'</button>').join('')+'</div></fieldset>'+
    '<div class="reel-analysis-grid">'+extra('frase','Frase inicial',{placeholder:'A primeira frase falada ou exibida'})+
    extra('gancho',prompt.notice,{long:true,placeholder:'Uma frase, uma imagem ou um som.'})+
    extra('edicao','Formato de edição',{placeholder:'Ex.: cortes rápidos, plano fixo ou texto na tela'})+
    extra('fonte','Nome da fonte da legenda, se houver',{placeholder:'Ex.: Poppins Bold'})+'</div></div></section>';
}
function studioReference(record,n,reason,state){
  const ref=(key,opts={})=>studioField(record,'ref:'+n+':'+key,key,{...opts,value:refValue(record,n,key)});
  const extra=(key,label,options={})=>studioField(record,'guia:ref-'+n+'-'+key,label,options);
  const prompt=reasonPrompts[reason]??previousReferencePrompt;
  return '<div class="studio-ref-editor compact-reference" id="studio-ref-editor"><h3 data-reference-heading="'+n+'">'+
    (plain(refValue(record,n,'@ do perfil'))?escape(referenceName(record,n)):'Adicionar referência')+'</h3>'+
    '<div class="reference-profile-fields">'+ref('@ do perfil',{placeholder:'@artista ou link do perfil'})+
    (reason==='conteudo'?extra('motivo-unificado',prompt.question,{long:true,value:contentResponse(record,n)}):extra('motivo',prompt.question,{long:true}))+'</div>'+
    studioReels(record,n,prompt,state)+'</div>';
}
function studioResearchLinks(urls,label){
  return urls.length?'<ul>'+urls.map((url,i)=>'<li>'+link(url,label+' '+(i+1))+'</li>').join('')+'</ul>':'';
}
function studioNotionResearch(record){
  const source=record.notionResearch;
  if(!source)return '';
  const {archived,formats,fonts,links}=source;
  const extras=archived.filter(item=>item.leftovers.length||item.reels.some(reel=>reel.duracao||reel.index>3));
  const extraRefs=extras.map(item=>'<h4>'+escape(item.title)+'</h4>'+studioResearchLinks(item.leftovers,'Abrir conteúdo')+
    (item.reels.some(reel=>reel.duracao||reel.index>3)?'<ul>'+item.reels.filter(reel=>reel.duracao||reel.index>3).map(reel=>'<li>'+
      (reel.link?link(reel.link,'Reel '+reel.index):'Reel '+reel.index)+(reel.duracao?' · '+escape(reel.duracao):'')+
      (reel.index>3?[reel.tipo,reel.frase,reel.gancho,reel.edicao,reel.fonte].filter(has).map(x=>' · '+escape(x)).join(''):'')+'</li>').join('')+'</ul>':'')).join('');
  const formatExamples=formats.map(group=>'<h4>'+escape(group.title)+'</h4>'+studioResearchLinks(group.others,'Abrir exemplo')+
    '<ul>'+group.entries.map(entry=>'<li>'+(entry.link?link(entry.link,'Abrir exemplo '+entry.index):'Exemplo '+entry.index)+
      (entry.frase?' · '+escape(entry.frase):'')+'</li>').join('')+'</ul>').join('');
  const captions=fonts.length?'<h3>Fontes de legenda</h3><ul>'+fonts.map(entry=>'<li>'+[entry.referencia,entry.fonte].filter(has).map(escape).join(' · ')+
    (entry.link?' '+link(entry.link,'Ver exemplo'):'')+'</li>').join('')+'</ul>':'';
  if(!extraRefs&&!formatExamples&&!captions&&!links.length&&studentPortal)return '';
  return '<details class="studio-notion-research"><summary>Pesquisa importada do Notion</summary>'+extraRefs+
    (formatExamples?'<h3>Exemplos por formato</h3>'+formatExamples:'')+captions+studioResearchLinks(links,'Abrir conteúdo')+
    (!studentPortal&&record.row.url?'<p>'+link(record.row.url,'Abrir ficha original no Notion')+'</p>':'')+'</details>';
}
function studioPlan(record){
  const newActivity=activityDraft(record.id);
  const hasScript=planRows.some(([key])=>matrixColumns.some(([col])=>has(newActivity[col+'-'+key])));
  return '<section class="studio-panel" id="plano"><h2>Plano de conteúdo</h2><p class="studio-intro">Use sua pesquisa para decidir qual formato e estilo de legenda você vai testar primeiro.</p><div class="studio-fields">'+
    studioField(record,'Tipo de vídeo','Formato prioritário',{choices:videoOptions})+
    studioField(record,'Tipo de legenda','Estilo de legenda',{choices:captionOptions})+
    studioField(record,'Observações para a Mari','Observações para a Mari',{long:true})+
    '</div><div id="plan-reels">'+studioPlanReels(record)+'</div>'+studioNotionResearch(record)+(hasScript?'<h3>Roteiro salvo anteriormente</h3><div class="studio-script-notes">'+matrixColumns.map(([col,label])=>'<div><h4>'+label+'</h4><dl>'+
      planRows.map(([key,caption])=>'<dt>'+caption+'</dt><dd>'+dataValue(key,newActivity[col+'-'+key])+'</dd>').join('')+'</dl></div>').join('')+'</div>':'')+'</section>';
}
function studioPlanReels(record,selected=''){
  const choices=[1,2,3,4,5].flatMap(n=>[1,2,3].map(i=>({id:n+'-'+i,n,i,...reelFields(record,n,i)}))).filter(reel=>has(reel.link)&&has(reel.gancho));
  if(!choices.length)return '';
  const current=choices.find(x=>x.id===selected);
  return '<label class="wizard-field"><span>Consultar um Reel da pesquisa</span><select id="plan-reel-picker"><option value="">Selecione um Reel analisado</option>'+
    choices.map(reel=>'<option value="'+reel.id+'" '+(selected===reel.id?'selected':'')+'>'+escape(referenceName(record,reel.n))+' · Reel '+reel.i+'</option>').join('')+
    '</select></label>'+(current?'<p>'+link(current.link,'Abrir Reel')+'</p><p><strong>O que chamou atenção</strong> '+escape(current.gancho)+'</p>':'');
}
function studioHeaderStatus(item){
  const [tone]=formProgress(item);
  return {tone,label:{new:'Não preenchido',partial:'Incompleto',done:'Preenchido'}[tone]};
}
function renderStudio(record,section){
  const id=record.id,state=studioFor(id);
  const original=roster.find(x=>x.id===id)??{};
  const current={...original,id,name:record.row.Aluno,artist:record.row['Nome artístico'],
    ig:record.row['Instagram (@)']||original.ig,niche:record.row.Nicho||original.niche,
    started:original.started||['Posicionamento','Público principal','Público secundário','Projeto específico','Objetivo'].some(key=>has(record.row[key]))};
  const headerStatus=studioHeaderStatus(current);
  const draft=drafts[id]??={fields:{},step:0};
  const active=activityDraft(id);
  const feedback=active.feedback??record.row['Retorno da Mari'];
  main.innerHTML=(studentPortal?'':'<a href="'+curriculumHref(record)+'" class="back">Voltar às aulas</a>')+
  '<header class="studio-top studio-status-head" id="studio-status-head" data-fill-state="'+headerStatus.tone+'"><div><p class="eyebrow">Aula 0 · '+escape(title(current))+'</p><h1>Estúdio de conteúdo</h1></div>'+
  '<p class="studio-status-banner" id="studio-progress" role="status">'+headerStatus.label+'</p></header>'+lessonNavigation(record,0)+'<form id="studio-page" class="studio-page">'+
    studioProfile(record)+'<section class="studio-panel" id="referencias"><div id="studio-heart">'+studioHeart(record,state)+'</div></section>'+
    studioPlan(record)+
    '<section class="studio-panel" id="retorno"><h2>Revisão da Mari</h2><p class="studio-intro">Leia o retorno sobre o seu conteúdo e veja o que testar ou ajustar no próximo roteiro.</p>'+
    (studentPortal?'<p>'+dataValue('Retorno da Mari',feedback||'Aguardando retorno.')+'</p>':studioField(record,'Retorno da Mari','Retorno da Mari',{long:true,value:feedback}))+
    '<div class="studio-finish"><button type="button" class="primary" id="studio-complete">'+(studentPortal?(isComplete(current)?'Voltar para rascunho':'Enviar atividade'):(isComplete(current)?'Voltar para incompleto':'Marcar como concluído'))+'</button>'+
    '<p id="studio-saved" class="muted small" role="status">Rascunho salvo neste navegador</p></div></section>'+
    '<datalist id="reel-library">'+reelLibrary(record).map(url=>'<option value="'+escape(url)+'"></option>').join('')+'</datalist></form>';
  const form=document.getElementById('studio-page');
  const heart=document.getElementById('studio-heart');
  const saved=document.getElementById('studio-saved');
  bindLessonNavigation(record);
  const savePosition=()=>{
    draft.studioPosition={ref:state.ref,reason:state.reason,reels:{...state.reels},resume:state.resume};
  };
  const update=()=>{
    const fill=studioHeaderStatus(current);
    const banner=document.getElementById('studio-progress');
    document.getElementById('studio-status-head').dataset.fillState=fill.tone;
    if(banner.textContent!==fill.label)banner.textContent=fill.label;
    const status=persist(id);
    saved.textContent=status;
    const reelStatus=document.getElementById('reel-saved');
    if(reelStatus)reelStatus.textContent=status;
  };
  const saveField=(name,value)=>{
    if(!name)return;
    const reel=name.match(/^guia:ref-([1-5])-video-([1-3])-/u);
    const reference=name.match(/^ref:([1-5]):/u)?.[1]??name.match(/^guia:ref-([1-5])-/u)?.[1];
    if(Number(reference)===state.ref&&state.reason&&studioSlotIsEmpty(record,state.ref)){
      const reason=heartReasons.find(item=>item.key===state.reason);
      if(reason)draft.fields['ref:'+state.ref+':Por que é referência']=reason.old;
    }
    draft.fields[name]=value;
    if(studentPortal)queueStudentAnswer(name,value);
    else if(name==='Retorno da Mari')activitySave(id,'feedback',value);
    if(reel){
      state.reels[reel[1]]=Number(reel[2]);
      state.resume=true;
      savePosition();
      const fills=[1,2,3].map(i=>studioReelFill(record,Number(reel[1]),i));
      const editor=heart.querySelector('[data-reel-focus]');
      if(editor)editor.dataset.reelFill=fills[Number(editor.dataset.reelFocus)-1];
      const cards=heart.querySelector('.reel-rule-cards');
      if(cards){
        cards.dataset.allReelsFilled=String(fills.every(fill=>fill==='complete'));
        cards.querySelectorAll('[data-select-reel]').forEach(button=>{
          const number=Number(button.dataset.selectReel);
          const fill=fills[number-1];
          button.dataset.reelFill=fill;
          button.dataset.videoTone=studioVideoTone(reelFields(record,Number(reel[1]),number).tipo);
          const label=button.querySelector('[data-reel-fill-label]');
          if(label.textContent!==studioReelFillLabels[fill])label.textContent=studioReelFillLabels[fill];
        });
      }
      if(name.endsWith('-link')){
        const analysis=heart.querySelector('[data-reel-analysis]');
        if(analysis)analysis.hidden=!Object.values(reelFields(record,Number(reel[1]),Number(reel[2]))).some(has);
        const play=document.getElementById('reel-play');
        const url=studioReelPlaybackUrl(value);
        if(play){
          play.hidden=!url;
          if(url)play.href=url;
          else play.removeAttribute('href');
        }
      }
    }
    if(reference&&name===('ref:'+reference+':@ do perfil')){
      const artistName=plain(value)?referenceName(record,Number(reference)):'';
      heart.querySelectorAll('[data-reference-name="'+reference+'"]').forEach(node=>{
        node.textContent=artistName||'Adicionar perfil';
        node.classList.toggle('empty',!artistName);
      });
      const heading=heart.querySelector('[data-reference-heading="'+reference+'"]');
      if(heading)heading.textContent=artistName||'Adicionar referência';
    }
    if(reference){
      const slot=Number(reference);
      const reason=refReason(record,slot)?.key;
      const incomplete=!studioReferenceComplete(record,slot,reason);
      heart.querySelectorAll('[data-reference-slot="'+slot+'"]').forEach(node=>node.classList.toggle('is-incomplete',incomplete));
      heart.querySelectorAll('[data-reference-next="'+slot+'"]').forEach(node=>{
        node.hidden=!plain(refValue(record,slot,'@ do perfil'));
        node.textContent=studioNextAction(record,slot,reason);
      });
      if(slot===state.ref)heart.querySelector('[data-studio-area]')?.classList.toggle('is-incomplete',incomplete);
    }
    roster=roster.map(item=>item.id===id?mergeRosterItem(item):item);
    update();
  };
  form.addEventListener('input',e=>{
    const f=e.target;
    saveField(f.name,f.type==='number'&&f.value!==''?Number(f.value):f.value);
  });
  form.addEventListener('change',e=>{
    if(e.target.name?.endsWith('-link')){
      document.getElementById('reel-library').innerHTML=reelLibrary(record).map(url=>'<option value="'+escape(url)+'"></option>').join('');
    }
    if(e.target.id==='plan-reel-picker'||e.target.name?.includes('-video-')){
      const selected=e.target.id==='plan-reel-picker'?e.target.value:document.getElementById('plan-reel-picker')?.value;
      document.getElementById('plan-reels').innerHTML=studioPlanReels(record,selected);
      if(e.target.id==='plan-reel-picker')document.getElementById('plan-reel-picker')?.focus();
    }
  });
  form.addEventListener('submit',e=>e.preventDefault());
  document.getElementById('studio-complete').addEventListener('click',()=>{
    completion[id]=!isComplete(current);
    document.getElementById('studio-complete').textContent=studentPortal?(isComplete(current)?'Voltar para rascunho':'Enviar atividade'):(isComplete(current)?'Voltar para incompleto':'Marcar como concluído');
    if(studentPortal)queueStudentSubmission(isComplete(current));
    update();
  });
  form.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const reelNumber=button.dataset.selectReel;
    if(reelNumber){
      state.reels[state.ref]=Number(reelNumber);
      state.resume=true;
      savePosition();
      heart.innerHTML=studioHeart(record,state);
      update();
      heart.querySelector('.reel-link input')?.focus();
      return;
    }
    if(button.dataset.reelType){
      const number=heart.querySelector('[data-reel-focus]')?.dataset.reelFocus;
      if(!number||!state.ref)return;
      const key='guia:ref-'+state.ref+'-video-'+number+'-tipo';
      const next=fieldsInRow(id)[key]===button.dataset.reelType?'':button.dataset.reelType;
      saveField(key,next);
      heart.querySelectorAll('[data-reel-type]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.reelType===next)));
      return;
    }
    if(Object.hasOwn(button.dataset,'studioReason')){
      const reason=button.dataset.studioReason;
      state.reason=reason;
      const slots=[1,2,3,4,5];
      const matches=slots.filter(index=>refReason(record,index)?.key===reason);
      state.ref=matches.find(index=>plain(refValue(record,index,'@ do perfil')))??matches[0]??
        slots.find(index=>studioSlotIsEmpty(record,index))??0;
    }else if(button.dataset.studioOpen){
      state.ref=Number(button.dataset.studioOpen);
      state.reason=heartReasons.some(reason=>reason.key===refReason(record,state.ref)?.key)?refReason(record,state.ref).key:'';
    }else return;
    state.resume=false;
    savePosition();
    heart.innerHTML=studioHeart(record,state);
    update();
    if(state.ref)heart.querySelector('.studio-ref-editor input')?.focus();
    else (heart.querySelector('[data-studio-reason="'+state.reason+'"]')??heart.querySelector('[data-studio-reason]'))?.focus();
  });
  if(state.resume&&state.ref&&!['perfil','plano','retorno'].includes(section)){
    requestAnimationFrame(()=>document.getElementById('reel-em-edicao')?.scrollIntoView({block:'start'}));
  }
}
