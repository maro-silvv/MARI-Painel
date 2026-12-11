const heartReasons=[
  {key:'conteudo',old:'Gosto do conteúdo dela',label:'Gosto do conteúdo dele(a)',caption:'Ideias ou formatos que eu gostaria de testar.'},
  {key:'imagem',old:'Me identifico com a imagem/estilo',label:'Me identifico com a imagem',caption:'Estética, presença ou jeito de se comunicar.'},
  {key:'publico',old:'Público parecido com o meu',label:'Público parecido com o meu',caption:'Pessoas que também poderiam se conectar com meu trabalho.'},
  {key:'caminho',old:'Quero chegar onde ele chegou',label:'Quero chegar onde chegou',caption:'Uma trajetória ou resultado que quero alcançar.'}
];
const extraReason={key:'musica',old:'Me identifico com a música',label:'Me identifico com a música'};
const allReasons=[...heartReasons,extraReason];
const heartStates=new Map();
const refTabs=[['artist','Artista'],['reels','Reels'],['why','Por que escolhi']];
function heartState(id){
  if(!heartStates.has(id))heartStates.set(id,{filter:'',ref:0,tab:'artist'});
  return heartStates.get(id);
}
function refReason(record,n){return allReasons.find(item=>[item.old,item.label].includes(refValue(record,n,'Por que é referência')));}
function hasReference(record,n){
  return (drafts[record.id]?.openedRefs??[]).includes(n)||refFields.some(key=>has(refValue(record,n,key)))||
    Object.entries(fieldsInRow(record.id)).some(([k,v])=>k.startsWith('guia:ref-'+n+'-')&&has(v));
}
function referenceName(record,n){
  const raw=plain(refValue(record,n,'@ do perfil'));
  const handle=instagram(raw);
  return handle?'@'+handle:raw||'Referência '+n;
}
function heartWorkspace(record,requested){
  const parts=splitBody(record.body);
  return '<p>Escolha artistas que te inspiram e descubra o que você quer levar para o seu conteúdo.</p>'+
    '<div id="heart-experience">'+heartPanel(record)+'</div>'+
    '<details class="heart-extra"'+(requested===2?' open':'')+'><summary>Coleção de Reels e formatos</summary>'+reelsWorkspace(record)+'</details>'+
    '<details class="heart-extra"'+(requested===3?' open':'')+'><summary>Fontes das legendas</summary>'+stepBody(record,3)+'</details>'+
    (parts[1]||parts[2]||parts[3]?'<details class="original-notes"><summary>Consultar pesquisa e respostas anteriores</summary>'+notes(parts[1]+parts[2]+parts[3])+'</details>':'');
}
function heartPanel(record){
  const state=heartState(record.id);
  if(state.ref)return referencePanel(record,state);
  const indexes=[1,2,3,4,5].filter(n=>hasReference(record,n));
  const selected=indexes.filter(n=>!state.filter||refReason(record,n)?.key===state.filter);
  return '<div class="heart-map"><div class="heart-core"><span aria-hidden="true" class="heart-symbol">♥</span><strong>Coração do artista</strong></div>'+
    '<div class="heart-reasons" role="group" aria-label="Filtrar pelo motivo da referência">'+heartReasons.map(item=>{
      const count=indexes.filter(n=>refReason(record,n)?.key===item.key).length;
      return '<button type="button" data-heart-filter="'+item.key+'" class="heart-reason '+item.key+'" aria-pressed="'+(state.filter===item.key)+'"><strong>'+item.label+'</strong><span>'+item.caption+'</span><small>'+count+(count===1?' referência':' referências')+'</small></button>';
    }).join('')+'</div></div>'+
    '<div class="reference-heading"><div><h3>Minhas referências</h3><p class="muted">'+(state.filter?'Filtrando por motivo.':indexes.length+' de 5 espaços usados.')+'</p></div>'+
    (state.filter?'<button type="button" data-heart-filter="" class="secondary">Ver todas</button>':'')+
    '<button type="button" id="add-reference" class="primary"'+(indexes.length===5?' disabled':'')+'>Adicionar referência</button></div>'+
    '<div class="reference-gallery">'+(selected.length?selected.map(n=>{
      const reason=refReason(record,n);
      return '<button type="button" class="reference-card" data-open-reference="'+n+'"><span class="reference-icon" aria-hidden="true">♥</span><strong>'+
        escape(referenceName(record,n))+'</strong><span class="reason-chip '+(reason?.key??'')+'">'+(reason?.label??'Escolher motivo')+'</span></button>';
    }).join(''):'<p class="muted">'+(state.filter?'Você ainda não tem referências para esse motivo.':'Adicione um artista para começar sua pesquisa.')+'</p>')+'</div>';
}
function referencePanel(record,state){
  const n=state.ref;
  const field=(key,val=refValue(record,n,key),opts={})=>boxField('ref:'+n+':'+key,key,val,opts);
  const value=(key,label,opts={})=>{
    const full='guia:ref-'+n+'-'+key;
    return boxField(full,label,fieldsInRow(record.id)[full],opts);
  };
  const reason=refReason(record,n);
  let body;
  if(state.tab==='artist'){
    body='<div class="wizard-fields">'+field('@ do perfil',undefined,{hint:'Digite o @ ou cole o link do perfil.'})+
      field('Seguidores',undefined,{choices:population})+field('Cresceu 1 a 3 anos',undefined,{choices:['Sim','Não']})+
      field('Posts por semana',undefined,{type:'number'})+field('Tipo de legenda',undefined,{choices:captionOptions})+'</div>';
  }else if(state.tab==='reels'){
    const options=reelLibrary(record);
    body='<p class="muted">Escolha até três vídeos desse artista. Para cada um, anote o gancho e como ele foi editado.</p>'+
      '<div class="heart-reel-grid">'+Array.from({length:3},(_,i)=>{
        const j=i+1, prefix='video-'+j+'-';
        return '<details class="heart-video"'+(i===0||has(fieldsInRow(record.id)['guia:ref-'+n+'-'+prefix+'link'])?' open':'')+'><summary>Reel '+j+'</summary>'+
          (options.length?'<label class="format-picker">Usar um link salvo<select data-copy-reel="guia:ref-'+n+'-'+prefix+'link"><option value="">Escolher um Reel</option>'+options.map(url=>'<option value="'+escape(url)+'">'+escape(shortReel(url))+'</option>').join('')+'</select></label>':'')+
          value(prefix+'link','Link do Reel',{reel:true})+value(prefix+'tipo','Tipo de vídeo',{choices:videoOptions})+
          value(prefix+'gancho','Frase inicial',{hint:'O que a pessoa ouve ou lê nos primeiros segundos?'})+
          value(prefix+'edicao','Forma de edição',{hint:'Ex.: cortes rápidos, legenda grande ou câmera parada.'})+'</details>';
      }).join('')+'</div>';
  }else{
    body='<p class="muted">Escolha o motivo principal e conte o que essa referência tem a ver com você.</p>'+
      '<div class="reason-options" role="group" aria-label="Por que é referência">'+allReasons.map(item=>'<button type="button" class="reason-chip '+item.key+'" data-pick-reason="'+item.key+'" aria-pressed="'+(reason?.key===item.key)+'">'+item.label+'</button>').join('')+'</div>'+
      value('motivo','O que você quer aprender ou testar a partir dessa referência?',{long:true});
  }
  return '<div class="reference-editor"><button type="button" class="secondary" id="heart-back">Voltar às referências</button><h3 id="reference-title">'+escape(referenceName(record,n))+'</h3>'+
    '<div class="reference-tabs" role="group" aria-label="Seções da referência">'+refTabs.map(([key,label])=>'<button type="button" data-reference-tab="'+key+'" aria-pressed="'+(state.tab===key)+'">'+label+'</button>').join('')+'</div>'+body+'</div>';
}
function bindHeartWorkspace(record,form){
  const id=record.id, state=heartState(id), zone=document.getElementById('heart-experience');
  const refresh=(selector)=>{
    zone.innerHTML=heartPanel(record);
    zone.querySelector(selector??'button')?.focus();
  };
  const open=(n,tab='artist')=>{state.ref=n;state.tab=tab;refresh('[data-reference-tab="'+tab+'"]');};
  zone.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.id==='add-reference'){
      const n=[1,2,3,4,5].find(i=>!hasReference(record,i));
      if(!n)return;
      const draft=drafts[id];
      draft.openedRefs=[...(draft.openedRefs??[]),n];
      if(state.filter){
        const selected=allReasons.find(reason=>reason.key===state.filter);
        if(selected)draft.fields['ref:'+n+':Por que é referência']=selected.old;
      }
      persist(id);
      open(n);
      zone.querySelector('input')?.focus();
    }else if(button.id==='heart-back'){
      const n=state.ref;
      state.ref=0;
      refresh('[data-open-reference="'+n+'"]');
    }else if(Object.hasOwn(button.dataset,'heartFilter')){
      const filter=button.dataset.heartFilter;
      state.filter=state.filter===filter?'':filter;
      refresh(state.filter?'[data-heart-filter="'+state.filter+'"]':'[data-heart-filter]');
    }else if(button.dataset.openReference){
      open(Number(button.dataset.openReference));
    }else if(button.dataset.referenceTab){
      open(state.ref,button.dataset.referenceTab);
    }else if(button.dataset.pickReason){
      const reason=allReasons.find(item=>item.key===button.dataset.pickReason);
      if(!reason)return;
      drafts[id].fields['ref:'+state.ref+':Por que é referência']=reason.old;
      document.getElementById('wizard-saved').textContent=persist(id);
      document.getElementById('wizard-progress').innerHTML=completionBadge(roster.find(x=>x.id===id)??{id});
      refresh('[data-pick-reason="'+reason.key+'"]');
    }
  });
  zone.addEventListener('change',event=>{
    const select=event.target;
    if(!select.dataset.copyReel||!select.value)return;
    const input=form.elements.namedItem(select.dataset.copyReel);
    if(!input)return;
    input.value=select.value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    select.value='';
    input.focus();
  });
  bindReelsWorkspace(record,form);
}
function mariReview(record){
  const response=record.row['Retorno da Mari'];
  return '<section class="mari-review"><h3>Retorno da Mari</h3>'+
    (has(response)?'<p class="mari-response">'+dataValue('Retorno da Mari',response)+'</p>':'<p class="muted">O retorno da Mari aparece aqui quando for registrado.</p>')+
    '<details><summary>Registrar ou atualizar retorno</summary>'+boxField('Retorno da Mari','Feedback da Mari',response,{long:true,hint:'O que funcionou e qual é o próximo passo para esse artista?'})+
    '<p class="muted small">O retorno registrado aqui é salvo neste navegador.</p></details></section>';
}
