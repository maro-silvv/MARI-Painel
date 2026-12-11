const main = document.querySelector('main');
const studentPortal = document.documentElement?.hasAttribute('data-student-site')??false;
const statuses = ['Rascunho', 'Entregue', 'Revisado pela Mari', 'Ajustar'];
const orderOptions = ['Concluído', ...statuses];
const modalities = ['Todos', 'Grupo', 'Individual', 'Sem modalidade'];
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const plain = value => String(value ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\\([_|*])/g, '$1').trim();
const has = value => Array.isArray(value) ? value.length > 0 : value != null && String(value).trim() !== '';
const title = item => plain(item.artist) || plain(item.name) || 'Registro sem nome';
const regular = item => has(item.name) && normalize(item.name).trim() !== 'template';
const source = 'https://app.notion.com/p/42a2362317b981ae8e65d960a3da95dc';
const sections = [
  ['perfil', 'Perfil e público', ['Aluno','Nome artístico','Instagram (@)','E-mail','Gênero principal','Nicho','Público principal','Público secundário','Posicionamento','Objetivo','Projeto específico','Recursos','Modalidade','Aula atual']],
  ['referencias', 'Cinco referências', []],
  ['reels', 'Formatos de Reels', []],
  ['legendas', 'Fontes das legendas', []],
  ['plano', 'Plano de conteúdo', ['Tipo de vídeo','Tipo de legenda','Observações para a Mari']],
  ['retorno', 'Retorno da Mari', ['Retorno da Mari','Status','Atualizado','Entregas','Ficha do artista']]
];
const criteria = ['@ do perfil','Por que é referência','Seguidores','Cresceu 1 a 3 anos','Posts por semana','Tipo de legenda'];
const format = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle:'medium', timeZone:'America/Sao_Paulo' });
let roster = [];
let filters = { search:'', mode:'Todos', sort:'Concluído', progress:'' };
let completion = {};
try { completion = JSON.parse(localStorage.getItem('central-mari-completion') || '{}') || {}; } catch {}
let lastRoute = '';
let renderVersion = 0;
const cached = new Map();

function link(url, label) {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) return escape(label);
    return '<a href="' + escape(parsed.href) + '" target="_blank" rel="noreferrer noopener">' + escape(label) + '</a>';
  } catch { return escape(label); }
}
function rich(value) {
  const re = /\[((?:\\.|[^\]])*)\]\((https?:\/\/[^)\s]+)\)|<\/?(?:b|i|u|p|table|tr|td|th|tbody|thead)>|<br\s*\/?>|https?:\/\/[^\s<>]+/gi;
  let result = '', cursor = 0;
  for (const match of String(value ?? '').matchAll(re)) {
    result += escape(String(value).slice(cursor,match.index).replace(/\\([_*|])/g,'$1'));
    const token = match[0];
    if (match[2]) result += link(match[2], plain(match[1]).replace(/^https?:\/\//,''));
    else if (token.startsWith('<')) result += token.toLowerCase();
    else result += link(token, token.replace(/^https?:\/\//,''));
    cursor = match.index + token.length;
  }
  return result + escape(String(value ?? '').slice(cursor).replace(/\\([_*|])/g,'$1'));
}
function table(columns, rows) {
  return '<div class="table-wrap" tabindex="0"><table><thead><tr>' +
    columns.map(x=>'<th scope="col">'+rich(x)+'</th>').join('') + '</tr></thead><tbody>' +
    rows.map(row=>'<tr>'+row.map(x=>'<td>'+rich(x)+'</td>').join('')+'</tr>').join('') + '</tbody></table></div>';
}
function notes(raw) {
  const clean = raw.replace(/<database [^>]*>[\s\S]*?<\/database>/g,'')
    .replace(/<colgroup>[\s\S]*?<\/colgroup>/g,'').replace(/<table\s[^>]*>/g,'<table>')
    .replace(/<\/?synced-block[^>]*>/g,'').replace(/<embed\s*\/>/g,'');
  return clean.split(/\r?\n/).reduce((out,line,index,lines)=>{
    if (/^\s*\|/.test(line)) {
      if (/^\s*\|/.test(lines[index-1] ?? '')) return out;
      const rows = [];
      for(let pos=index; /^\s*\|/.test(lines[pos]??''); pos++) {
        const cells = lines[pos].trim().slice(1,-1).split(/(?<!\\)\|/).map(x=>x.trim());
        if (!cells.every(x=>/^:?-+:?$/.test(x))) rows.push(cells);
      }
      return out + table(rows[0] ?? [],rows.slice(1));
    }
    if (/^<toggle/.test(line)) return out + '<details><summary>';
    if (/^<toggle/.test(lines[index-1] ?? '')) return out + rich(line) + '</summary>';
    if (line === '</toggle>') return out + '</details>';
    if (/^<callout/.test(line)) return out + '<blockquote>';
    if (line === '</callout>') return out + '</blockquote>';
    if (/^#{1,6} /.test(line)) return out + '<h3>'+rich(line.replace(/^#+ /,''))+'</h3>';
    if (line === '<table>') return out + '<div class="table-wrap" tabindex="0"><table>';
    if (line === '</table>') return out + '</table></div>';
    if (/^<\/?(?:tr|td|th|p|tbody|thead)>/.test(line)) return out + rich(line);
    if (/^-\s/.test(line)) {
      const start = !/^-\s/.test(lines[index-1]??'') ? '<ul>' : '';
      const end = !/^-\s/.test(lines[index+1]??'') ? '</ul>' : '';
      return out + start + '<li>'+rich(line.slice(2))+'</li>' + end;
    }
    return line.trim() ? out + '<p>'+rich(line)+'</p>' : out;
  },'');
}
function dataValue(key, value) {
  if (!has(value)) return '<span class="muted">—</span>';
  if (Array.isArray(value)) return value.map(x=>dataValue(key,x)).join(' · ');
  if (key === 'Atualizado' && !Number.isNaN(Date.parse(value))) return escape(dateFormat.format(new Date(value)));
  if (key === 'E-mail' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return link('mailto:'+value,value);
  return rich(value);
}
function fields(row, keys) {
  return '<dl class="fields">'+keys.map(key=>'<div><dt>'+escape(key)+'</dt><dd>'+dataValue(key,row[key])+'</dd></div>').join('')+'</dl>';
}
function splitBody(body) {
  const output = Array(6).fill('');
  let index = -1;
  for (const line of body.split('\n')) {
    if (/^## [1-5]\./.test(line)) index = Number(line[3])-1;
    else if (/^## Retorno da Mari/.test(line)) index = 5;
    else if (index >= 0) output[index] += line+'\n';
  }
  return output;
}
function refs(row, children) {
  const heading = ['Referência',...criteria];
  const map = i => ['Ref '+i+' (@)','Ref '+i+' · por que é referência','Ref '+i+' · seguidores','Ref '+i+' · cresceu 1 a 3 anos','Ref '+i+' posts/sem','Ref '+i+' · tipo de legenda'];
  const prof = Array.from({length:5},(_,idx)=>{
    const i = idx+1;
    const child = children.find(x=>String(x.Referência).endsWith(' '+i)) ?? {};
    return map(i).map((key,k)=>has(child[criteria[k]]) ? child[criteria[k]] : (row[key]??''));
  });
  const growth = prof.filter(r=>r[3]==='Sim').length;
  const frequency = prof.map(r=>r[4]).filter(x=>typeof x==='number' && Number.isFinite(x));
  return {
    html: table(heading,prof.map((r,i)=>['Referência '+(i+1),...r])),
    growth,
    frequency: frequency.length ? format.format(frequency.reduce((a,b)=>a+b,0)/frequency.length) : '—'
  };
}
function statusBadge(value) {
  return '<span class="badge '+(value===statuses[1]?'entregue':value===statuses[2]?'revisado':'')+'">'+escape(value||'Sem status')+'</span>';
}
function modality(item) {
  if (item.mode === 'Mentoria em grupo') return 'Grupo';
  if (item.mode === 'Mentoria individual' || /\bacompanhamento individual\b/i.test(plain(item.name).replace(/-/g,' '))) return 'Individual';
  return 'Sem modalidade';
}
function niche(item) {
  if (Array.isArray(item.niche)) return item.niche.join(' · ');
  try { const values=JSON.parse(item.niche); if(Array.isArray(values)) return values.join(' · '); } catch {}
  return plain(item.niche);
}
function instagram(value) {
  if (/<mention\b/i.test(String(value))) return null;
  const raw = plain(value);
  const url = raw.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-z0-9._]+)(?:[/\s?#)\]]|$)/i);
  const handle = url?.[1] ?? raw.replace(/^@/,'');
  return /^[a-z\d._]{1,30}$/i.test(handle) ? handle : null;
}
function instagramLink(handle) {
  return handle ? link('https://www.instagram.com/'+handle+'/', '@'+handle) : '<span class="muted">Instagram não informado</span>';
}
function isComplete(item) {
  return Object.hasOwn(completion,item.id) ? completion[item.id]===true : ['Concluído','Revisado pela Mari'].includes(item.status);
}
function completionBadge(item) {
  const [tone,label]=formProgress(item);
  return '<span class="completion '+tone+'">'+label+'</span>';
}
function dashboard(other=false) {
  const candidates = roster.filter(x=>regular(x)!==other);
  if(other) return '<header class="directory-head"><div class="eyebrow">Mentoria de artistas</div><h1>Outros registros</h1></header><div class="student-list">'+candidates.map(card).join('')+'</div>';
  return '<header class="directory-head"><div class="eyebrow">Mentoria de artistas</div><h1>Meus alunos</h1></header>'+
    '<div class="mode-switch" role="group" aria-label="Modalidade">'+modalities.map(mode=>'<button type="button" data-mode="'+mode+'" aria-pressed="'+(filters.mode===mode)+'">'+mode+' <span>'+candidates.filter(x=>mode==='Todos'||modality(x)===mode).length+'</span></button>').join('')+'</div>'+
    '<div class="toolbar"><label class="search">Buscar aluno<input type="search" id="search" placeholder="Nome artístico, @ ou nicho" autocomplete="off"></label>'+
    '<label>Preenchimento<select id="progress"><option value="">Todos</option><option value="new">Não iniciado</option><option value="partial">Incompleto</option><option value="done">Concluído</option></select></label>'+
    '<label>Ordenar por<select id="sort">'+orderOptions.map(x=>'<option value="'+x+'">'+(x===statuses[2]?'Revisado':x)+'</option>').join('')+'</select></label></div>'+
    '<p id="result" class="muted small" role="status"></p><div id="cards" class="student-list"></div>';
}
function card(item) {
  const name = title(item);
  const href=curriculumHref(item);
  return '<article class="student-row"><div class="identity"><span class="avatar" aria-hidden="true"></span><div><h2><a href="'+href+'">'+escape(name)+'</a></h2>'+instagramLink(instagram(item.ig))+'</div></div>'+
    '<div class="row-cell"><span>Nicho</span><strong>'+escape(niche(item)||'Não informado')+'</strong></div>'+
    '<div class="row-cell"><span>Preenchimento</span>'+activityMeter(item.id)+completionBadge(item)+'</div>'+
    '<div class="row-status">'+statusBadge(activityStatus(item))+'</div><a class="open-profile" href="'+href+'" aria-label="Ver aulas de '+escape(name)+'">Ver aulas</a></article>';
}
function applyFilters() {
  const search = normalize(filters.search).trim();
  const list = roster.filter(x=>regular(x) && (filters.mode==='Todos'||modality(x)===filters.mode) && (!filters.progress||formProgress(x)[0]===filters.progress) &&
    search.split(/\s+/).every(term=>normalize([x.name,x.artist,instagram(x.ig),x.ig,x.genre,niche(x)].map(plain).join(' ')).includes(term.replace(/^@/,''))));
  const order = [filters.sort,...orderOptions.filter(x=>x!==filters.sort)];
  const rank=x=>{
    if (activityStatus(x)===filters.sort || (filters.sort==='Concluído' && formProgress(x)[0]==='done')) return 0;
    const value=order.indexOf(formProgress(x)[0]==='done'?'Concluído':activityStatus(x));
    return value<0?order.length:value;
  };
  list.sort((a,b)=>rank(a)-rank(b)||title(a).localeCompare(title(b),'pt-BR'));
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed',String(button.dataset.mode===filters.mode));
  document.querySelector('#result').textContent = list.length === 1 ? '1 ficha encontrada' : list.length+' fichas encontradas';
  document.querySelector('#cards').innerHTML = list.map(card).join('') || '<p class="muted">Nenhuma ficha corresponde à busca.</p>';
}
function detail(record, guide) {
  const { row,body,refs:children } = record;
  const chunks = splitBody(body);
  const reference = refs(row,children);
  const additional = Object.keys(row).filter(k=>!['url','Aluno','Preenchido (%)','Posts por semana (média)','Refs que cresceram'].includes(k) &&
    !/^Ref [1-5] /.test(k) && !sections.some(section=>section[2].includes(k)));
  const item = {...roster.find(x=>x.id===record.id),id:record.id, name:row.Aluno, artist:row['Nome artístico'], ig:row['Instagram (@)'], status:row.Status, niche:row.Nicho};
  const heading = guide ? 'Guia da atividade' : title(item);
  const original = record.id === 'modelo' ? 'Ver modelo no Notion' : 'Ver ficha original no Notion';
  const review = guide ? '<p class="lede">Atividade de posicionamento, pesquisa de referências e plano inicial de conteúdo.</p>' :
    '<div class="profile-summary"><span class="avatar" aria-hidden="true"></span><div>'+instagramLink(instagram(item.ig))+'<p class="muted">'+escape(niche(item)||'Nicho não informado')+'</p></div>'+
    statusBadge(item.status)+completionBadge(item)+'<a class="open-profile" href="#preencher/'+record.id+'/'+resumeStep(record.id)+'">'+(isComplete(item)?'Editar ficha':formProgress(item)[0]==='new'?'Começar preenchimento':'Continuar preenchimento')+'</a></div>';
  return '<a class="back" href="'+(guide||regular({name:row.Aluno})?'#':'#registros')+'">Voltar a '+(guide||regular({name:row.Aluno})?'alunos':'outros registros')+'</a>'+
    '<header class="detail-head"><div class="eyebrow">Aula 0</div><h1>'+escape(heading)+'</h1>'+review+'</header>'+
    '<nav class="tabs studio-tabs" aria-label="Áreas da atividade">'+[['perfil','Perfil'],['referencias','♥ Referências do artista'],['plano','Plano'],['retorno','Revisão da Mari']].map(([id,label])=>'<a href="#'+(guide?'modelo':'ficha/'+record.id)+'/'+id+'">'+label+'</a>').join('')+'</nav>'+
    sections.map(([id,label,keys],i)=>{
      const guideAlt = i===0?'<p>Preencha todas as etapas e marque a ficha como Entregue ao concluir.</p>':'';
      let prefix = guide ? guideAlt : keys.length ? fields(row,keys) : '';
      if (i===1 && !guide) prefix = reference.html;
      if (i===4 && !guide) prefix = '<p><strong>'+reference.frequency+'</strong> posts por semana em média · <strong>'+reference.growth+'/5</strong> referências marcadas como crescimento confirmado.</p>'+prefix;
      return '<section class="section box" id="'+id+'"><h2>'+label+'</h2>'+prefix+notes(chunks[i])+'</section>';
    }).join('') + (additional.length&&!guide?'<section class="box"><h2>Outros dados da ficha</h2>'+fields(row,additional)+'</section>':'')+
    '<footer class="source">'+link(row.url,original)+' · '+link(source,'Base original da atividade')+'</footer>';
}
async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('HTTP '+response.status);
  return response.json();
}
async function render() {
  const version=++renderVersion;
  const parts = location.hash.slice(1).split('/');
  const [page,id] = parts;
  const guide = page==='modelo';
  const other = page==='registros';
  const wizard = page==='preencher';
  const overview = page==='visao-geral';
  const route = overview?'visao-geral':guide?'modelo':wizard?'preencher/'+id+'/'+(parts[2]??''):page==='ficha'?'ficha/'+id:other?'registros':'';
  const section = guide||overview?parts[1]:parts[2];
  for(const [el,isCurrent] of [['nav-list',!guide&&!other&&!overview],['nav-overview',overview],['nav-guide',guide],['nav-extra',other]]) {
    const node=document.getElementById(el);
    if(isCurrent) node.setAttribute('aria-current','page'); else node.removeAttribute('aria-current');
  }
  if (route===lastRoute && section && document.getElementById(section)) {
    document.getElementById(section).scrollIntoView();
    return;
  }
  try {
    if(overview){
      main.innerHTML=adminOverview();
      bindAdminOverview();
    }else if(guide || page==='ficha' || wizard) {
      const key = guide?'modelo':id;
      if (!guide && !roster.some(x=>x.id===key)) throw new Error('Ficha desconhecida');
      if (guide&&!cached.has(key)) cached.set(key, await getJson('data/'+key+'.json'));
      if(!guide)cached.set(key,await getAdminRecord(key));
      if (version!==renderVersion) return;
      const record=mergedRecord(cached.get(key));
      const lessonMatch=section?.match(/^aula-([0-7])$/);
      const lesson=lessonMatch?Number(lessonMatch[1]):null;
      if(guide) main.innerHTML = detail(record,true);
      else if(page==='ficha'&&!section)showCurriculum(record);
      else if(lesson===1)renderLessonOne(record);
      else if(lesson>=2)showAdminLesson(record,lesson);
      else renderLessonZeroLink(record);
    } else {
      main.innerHTML = dashboard(other);
      if(!other) {
        for (const name of ['search','sort','progress']) {
          const input=document.getElementById(name);
          input.value=filters[name];
          input.addEventListener(name==='search'?'input':'change',()=>{filters[name]=input.value;applyFilters();});
        }
        for (const button of document.querySelectorAll('[data-mode]')) {
          button.addEventListener('click',()=>{filters.mode=button.dataset.mode;applyFilters();});
        }
        applyFilters();
      }
    }
    lastRoute=route;
    if(section && !/^aula-[0-7]$/.test(section) && document.getElementById(section)) document.getElementById(section).scrollIntoView();
    else { window.scrollTo(0,0); main.focus({preventScroll:true}); }
  } catch {
    if (version!==renderVersion) return;
    main.innerHTML='<div class="box"><h1>Ficha indisponível</h1><p><a href="#">Voltar à lista de alunos</a></p></div>';
  }
}
if(!studentPortal)window.addEventListener('hashchange',render);
document.addEventListener('DOMContentLoaded',()=>{
  if(studentPortal)return initializeInvite();
  return Promise.all([getJson('roster.json'),loadActivityData(),loadAdminData()]).then(([items])=>{
  originalRoster=items;
  syncAdminRoster();
  document.getElementById('nav-extra').hidden=!items.some(x=>!regular(x));
  return render();
  }).catch(()=>{main.innerHTML='<p role="alert">Não foi possível carregar a turma. Atualize a página para tentar novamente.</p>';});
});
