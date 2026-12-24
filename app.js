{
const $=i=>document.getElementById(i),TZ='Asia/Riyadh',root=document.documentElement;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const mem={get:k=>{try{return localStorage['wasl:'+k]}catch{}},set:(k,v)=>{try{v==null?delete localStorage['wasl:'+k]:localStorage['wasl:'+k]=v}catch{}}};
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isApp=()=>navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;

/* ---------- الوقت والفصول ---------- */
const dark=()=>{const h=+new Intl.DateTimeFormat('en',{timeZone:TZ,hour:'numeric',hourCycle:'h23'}).format(new Date());return h>=18||h<5};
const SEA={spring:['الربيع','جبل فيترهورن','Rennett Stowe','https://www.flickr.com/photos/tomsaint/15404388871/','by'],summer:['الصيف','بحيرة أوشينن','Jorge Cancela','https://www.flickr.com/photos/jorgecancela/48346747051/','by'],autumn:['الخريف','زيرمات','mendhak','https://www.flickr.com/photos/mendhak/54199421724/','by-sa'],winter:['الشتاء','سان سيرغ','rocketheo','https://www.flickr.com/photos/rocketheo/46095432694/','by-sa']},SK=Object.keys(SEA);
const season=d=>{const m=d.slice(5);return m>='12-21'||m<'03-20'?'winter':m<'06-21'?'spring':m<'09-22'?'summer':'autumn'};
const ymd=x=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(x),today=()=>ymd(new Date());
const utc=d=>new Date(d+'T12:00:00Z');
const shift=(d,n)=>{const x=utc(d);x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const fmt=(d,o)=>new Intl.DateTimeFormat('ar-u-ca-gregory-nu-latn',{timeZone:'UTC',...o}).format(utc(d));
let shown='',front=0,pick='';
function paint(k){if(k===shown)return;shown=k;const p=[$('pA'),$('pB')],i=new Image;i.onload=()=>{if(shown!==k)return;front^=1;p[front].style.backgroundImage=`url(${k}.jpg)`;p[1].style.opacity=front};i.src=k+'.jpg'}

/* ---------- الاتصال بـ Supabase ---------- */
const CFG=window.WASL||{},BASE=String(CFG.url||'').trim().replace(/\/+$/,''),KEY=String(CFG.key||'').trim();
const ready_=/^https?:\/\/[^\s/]+$/.test(BASE)&&KEY.length>10&&!/ضع/.test(BASE+KEY);
let ses=null,refreshing=null;try{ses=JSON.parse(mem.get('ses')||'null')}catch{}
const net=async(path,o={})=>{let r;try{r=await fetch(BASE+path,o)}catch{throw{code:'offline'}}return r};
const keep=j=>{ses={a:j.access_token,r:j.refresh_token,e:Date.now()+(j.expires_in||3600)*1000};mem.set('ses',JSON.stringify(ses))};
async function auth(path,body){const r=await net('/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw{code:r.status>=500||r.status===429?'busy':'auth',info:j.error_code||j.msg};keep(j)}
async function token(){
  if(ses&&ses.e-Date.now()>60000)return ses.a;
  refreshing??=(async()=>{if(ses)try{await auth('token?grant_type=refresh_token',{refresh_token:ses.r});return}catch(e){if(e.code!=='auth')throw e;ses=null;mem.set('ses',null)}
    await auth('signup',{data:{}})})().finally(()=>refreshing=null);
  await refreshing;return ses.a}
async function api(path,o={},again){const{method='POST',json,body,type}=o;
  const r=await net(path,{method,headers:{apikey:KEY,Authorization:'Bearer '+await token(),...(json||type?{'Content-Type':type||'application/json'}:{})},body:json?JSON.stringify(json):body});
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}
  if(!r.ok){if(!again&&(r.status===401||/jwt|exp. claim/i.test(t))&&ses){ses.e=0;return api(path,o,1)}throw{code:r.status>=500?'busy':j?.message||j?.error||'http',status:r.status}}return j}
const rpc=(f,a={})=>api('/rest/v1/rpc/'+f,{json:a});
const drop=l=>l.length&&api('/storage/v1/object/photos',{method:'DELETE',json:{prefixes:l}}).catch(()=>{});

/* روابط مؤقتة للصور، لأن مكانها خاص ولا رابط عام لها */
const urls=new Map(),need=new Set();let signing=false;
const src=v=>{if(!v)return'';if(mode==='demo')return v;const u=urls.get(v);if(u&&u.e>Date.now())return u.u;need.add(v);return''};
async function sign(){if(signing||!need.size||mode!=='live')return;signing=true;const l=[...need].slice(0,100);l.forEach(x=>need.delete(x));
  try{const r=await api('/storage/v1/object/sign/photos',{json:{paths:l,expiresIn:21600}});
    for(const x of r)urls.set(x.path,x.signedURL?{u:BASE+'/storage/v1'+x.signedURL,e:Date.now()+2e7}:{u:'',e:Date.now()+30000})}
  catch{l.forEach(x=>urls.set(x,{u:'',e:Date.now()+15000}))}signing=false;render()}

/* ---------- الحالة ---------- */
const ideas=['ضوء يمر بين الأوراق','السماء فوقك الآن','ظلك على الأرض','ورقة شجر لفتت نظرك','غيمة لها شكل','أول ضوء رأيته اليوم','زهرة أو نبتة قريبة منك','أثر الماء على شيء','القمر أو مكانه الليلة','طائر أو ما تركه خلفه','لون من الطبيعة يشبهكما','حجر أو صدفة في يدك','الطريق الذي مشيته اليوم','ما يُرى من نافذتك','شيء حرّكه الهواء','انعكاس في ماء أو زجاج','جذع شجرة من قريب','الغروب من حيث أنت','شيء أخضر وسط المدينة','مكان طبيعي تتمنى لو كنتما فيه'];
const REACT={love:'أحببتها',rose:'وردة لك',miss:'اشتقت لك'};
const WORDS=['اشتقت لك','في بالي الآن','صباح جميل','ليلة هادئة'],REPLIES=['وأنا أيضًا','أكثر','أفكر فيك','ليلة سعيدة'];
const blank=()=>({them:false,name:'الطرف الآخر',my:'',qf:null,qt:null,vapid:null,left:5,breezes:[],shots:{me:{},them:{}},reacts:{me:{},them:{}}});
let mode='load',S=blank(),pend=null,busy=false,month=today().slice(0,7),day=today(),tab='day',sel='',hold=0,quiet=false,toastT,seq=0,form={code:'',name:''},inbox=[],net_=true;
const seen=new Set(),opened=new Set();
const shot=(u,d)=>S.shots[u][d],has=(u,d)=>{const x=shot(u,d);return!!(x?.img||x?.sealed)};
const both=d=>{const t=shot('them',d);return!!shot('me',d)?.img&&!!(t?.img||t?.hidden)};
const met=d=>both(d)&&(d!==day||opened.has(d)||(mode==='live'&&mem.get('open:'+d)==='1'));
const on_=()=>mode==='live'||mode==='demo';
const allDays=()=>[...new Set([...Object.keys(S.shots.me),...Object.keys(S.shots.them)])].filter(d=>has('me',d)||has('them',d));
const week=()=>{const s=shift(day,-utc(day).getUTCDay());return Object.entries(S.shots.me).filter(([d,x])=>x.rest&&d>=s&&d<=day).length};

const SAY={offline:'لا يوجد اتصال الآن. أعد المحاولة بعد قليل.',busy:'الخادم مشغول. أعد المحاولة بعد قليل.',already_met:'ظهرت الصورتان، فلم يعد التغيير ممكنًا.',rest_limit:'يوما راحة في الأسبوع هما الحد.',breeze_limit:'خمس نسمات في اليوم هي الحد. غدًا نسمات جديدة.',has_shot:'أرسلت صورة اليوم من قبل.',bad_path:'بدأ يوم جديد أثناء الإرسال. أعد الإرسال.',auth:'تعذّر الدخول. تأكد أن الدخول المجهول (Anonymous sign-ins) مفعّل في Supabase.'};
const err=m=>{$('err').textContent=m||'';$('err').hidden=!m};
const explain=e=>e?.say||SAY[e?.code]||(/row-level/.test(e?.code||'')?SAY.bad_path:'لم تُحفظ العملية. أعد المحاولة بعد قليل.');
const btn=(a,t,c='',x='')=>`<button data-a="${a}" class="${c}" ${x} ${busy?'disabled':''}>${t}</button>`;
const put=(e,h)=>{if(e._h!==h){e._h=h;e.innerHTML=h}};

async function pullState(){
  if(mode==='demo'||!ready_)return;const my=++seq;
  try{const r=await rpc('get_state');if(my!==seq||mode==='demo')return;net_=true;
    if(r.day!==day){if(month===day.slice(0,7))month=r.day.slice(0,7);day=r.day}
    S={them:!!r.them,name:r.them?.name||'الطرف الآخر',my:r.me.name,qf:r.me.quiet_from,qt:r.me.quiet_to,vapid:r.vapid,left:r.breezes_left,breezes:r.breezes,shots:{me:r.mine,them:r.theirs},reacts:{me:r.my_reacts,them:r.their_reacts}};
    const first=mode!=='live';mode='live';if(first)live();render();if(S.breezes.length)arrive(S.breezes)}
  catch(e){if(my!==seq||mode==='demo')return;if(/not_member/.test(e.code)){mode='enter';render();return}
    net_=false;if(mode==='load'){err(explain(e));render()}}}

/* ---------- العرض ---------- */
function setFrame(i,{img,blur,near,sealed,msg}){
  const f=$('f'+i);if(!f.firstChild)f.innerHTML='<img alt="" hidden><span class="veil"></span><span class="msg"><span></span></span>';
  const im=f.querySelector('img');im.hidden=!img;if(img){if(im.getAttribute('src')!==img)im.src=img}else im.removeAttribute('src');
  im.alt=img?(i?'صورة الطرف الآخر اليوم':'صورتك اليوم'):'';im.classList.toggle('blur',!!blur);
  f.classList.toggle('near',!!near);f.classList.toggle('sealed',!!sealed);f.querySelector('.msg span').textContent=msg||''}

const installCard=()=>isIOS?`<h2 class="h">وَصْل على الشاشة الرئيسية</h2><p>التنبيهات في الآيفون لا تعمل إلا بعد إضافة التطبيق:</p><ol><li>اضغط زر المشاركة في Safari.</li><li>اختر «إضافة إلى الشاشة الرئيسية».</li><li>افتح «وصل» من أيقونته، وأدخل رمزك هناك.</li></ol>`:'';

function day_(){
  const m=shot('me',day),t=shot('them',day),open=on_()&&met(day),ready=on_()&&both(day)&&!open;
  if(mode==='load')return`<p>${$('err').hidden?'جارٍ التحميل…':'ما زلنا نحاول.'}</p>`;
  if(mode==='setup')return`<h2 class="h">بقيت خطوة الربط</h2><p>ضع عنوان مشروع Supabase ومفتاحه العام في ملف config.js، ثم أعد فتح الصفحة.</p>${btn('demo','تجربة مع طرف وهمي','p')}`;
  if(mode==='enter')return`${isApp()?'':installCard()}${isIOS&&!isApp()&&!form.web?`<div class="row">${btn('web','المتابعة من المتصفح')}${btn('demo','تجربة أولًا')}</div>`
    :`<p>صورة من كل منكما في اليوم، ولا تظهران إلا معًا. بعدها لا تُحذف الصورة، لكن يمكنك إخفاء صورتك من الألبوم متى شئت.</p><input id="code" class="fld" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" aria-label="رمز الدخول" placeholder="رمز الدخول" value="${esc(form.code)}"><input id="nm" class="fld" maxlength="24" autocomplete="off" aria-label="اسمك كما يظهر للطرف الآخر" placeholder="اسمك كما يظهر للطرف الآخر" value="${esc(form.name)}">${btn('enter',busy?'جارٍ الدخول…':'دخول','p')}<div class="row">${btn('demo','تجربة أولًا مع طرف وهمي')}</div>`}`;
  if(pend)return`<input id="note" class="fld" maxlength="90" autocomplete="off" aria-label="همسة مع الصورة" placeholder="همسة تظهر مع الصورة (اختياري)" value="${esc(pend.note||'')}">${btn('send',busy?'جارٍ الإرسال…':'إرسال الصورة','p')}<div class="row">${btn('cam','إعادة التصوير')}${btn('blur','مموّهة حتى اللمس','',`aria-pressed="${pend.blur}"`)}${btn('drop','إلغاء')}</div>`;
  if(ready)return`<p>صورتاكما جاهزتان. ضغطة مطوّلة وينقشع الضباب.</p>${btn('meet','ضغطة مطوّلة لتلتقيا','p hold')}`;
  const bz=S.them?btn('breeze','إرسال نسمة'):'';
  if(open){const r=S.reacts.me[day],q=S.reacts.them[day],tn=!t.hidden&&t.note;
    return`${tn||m.note?`<div class="say">${tn?`<p>${esc(tn)}</p>`:''}${m.note?`<p class="m">${esc(m.note)}</p>`:''}</div>`:''}<p>${REACT[q]?'وصلك: <b>'+REACT[q]+'</b>':'انقشع الضباب والتقيتما. ما ردّك؟'}</p>${mems(day)}<div class="row three">${Object.entries(REACT).map(([i,x])=>btn('react',x,'',`data-r="${i}" aria-pressed="${r===i}"`)).join('')}</div><div class="row">${bz}</div>`}
  if(m?.img)return`<p>${S.them?'أُرسلت صورتك. لن يراها الطرف الآخر حتى يرسل صورته.':'حُفظت صورتك، وتنتظر انضمام الطرف الآخر برمزه.'}${t?.has_mem?' ومعها ذكرى تنتظر.':''}</p>${memRow()}<div class="row">${btn('cam','تغييرها')}${btn('pull','سحبها')}${bz}</div>`;
  return`${has('them',day)?`<p>وصلت صورة${t?.has_mem?' ومعها ذكرى':''} يخفيها الضباب، وينقشع مع صورتك.</p>`:''}${btn('cam','فتح الكاميرا','p')}<div class="row">${m?.rest?btn('unrest','إلغاء يوم الراحة'):week()<2?btn('rest','ليس اليوم'):''}${bz}</div>${m?.rest?'<p class="sub">اليوم راحة، ولن يُرسل تذكير.</p>':''}`}

const perm=()=>!('Notification'in window)||!('PushManager'in window)||!navigator.serviceWorker?'none':Notification.permission;
function card(){
  if(mode!=='live'||pend||tab!=='day')return'';
  const p=perm();
  if(p==='default'&&mem.get('later')!==day)return`<h3>هل تصلك التنبيهات؟</h3><p>حين تصل صورة أو نسمة، وتذكير في الثانية عشرة ظهرًا والسادسة مساءً إن نقصت صورة. لا يظهر محتوى أي منها على شاشة القفل.</p><div class="row">${btn('notify','تفعيل التنبيهات','p')}${btn('later','ليس الآن')}</div>`;
  return''}

function render(){
  const m=shot('me',day),t=shot('them',day),on=on_(),open=on&&met(day),ready=on&&both(day)&&!open,p=document.querySelector('.pair');
  root.dataset.s=open&&tab==='day'?'met':'';root.dataset.n=dark()?1:0;
  p.classList.toggle('beat',on&&!pend&&!open&&has('them',day));p.classList.toggle('hold',ready&&!pend);
  $('demo').hidden=mode!=='demo';root.style.setProperty('--dh',$('demo').offsetHeight+'px');
  document.querySelector('nav').hidden=!on;root.dataset.nav=on?1:0;if(!on)tab='day';
  document.querySelectorAll('[data-v]').forEach(x=>x.hidden=x.dataset.v!==tab);
  document.querySelectorAll('nav button').forEach(x=>x.dataset.t===tab?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'));
  $('date').textContent=fmt(day,{weekday:'long',day:'numeric',month:'long'});
  $('idea').textContent=ideas[Math.floor(utc(day)/864e5)%ideas.length];$('name').textContent=S.name;$('names').hidden=!on;
  const now=season(day);paint(tab==='album'?season(month+'-15'):now);$('sea').hidden=true;root.dataset.w=tab==='album'?'':W.w||'';sky();
  setFrame(0,pend?{img:pend.url,msg:'لم تُرسل بعد'}:m?.img?{img:src(m.img),near:1}:{msg:!on?'':m?.rest?'يوم راحة':'نصفك ينتظر'});
  const bl=t?.blur&&!seen.has(day);
  setFrame(1,!on?{}:open?(t.hidden?{near:1,sealed:1,msg:'أخفاها صاحبها'}:{img:src(t.img),near:1,blur:bl,msg:bl?'لمسة لتتضح':''}):has('them',day)?{near:1,sealed:1,msg:ready?'ضغطة مطوّلة':'خلف الضباب'}:{msg:!S.them?'لم ينضم بعد':t?.rest?'يوم راحة':'لا صورة بعد'});
  if(ready&&t.img){const u=src(t.img);if(u)new Image().src=u}
  const typing=$('act').contains(document.activeElement)&&document.activeElement.tagName==='INPUT'&&!busy;
  if(!typing)put($('act'),day_());
  const c=card();put($('card'),c);$('card').hidden=!c;
  const q=S.reacts.them[day];if(open&&REACT[q]&&!hold&&mem.get('q')!==day+q){mem.set('q',day+q);setTimeout(()=>{fly(16);toast(REACT[q])},900)}
  album(on);if($('sheet').open)sheet();if(tab==='set')settings();
  if(need.size)sign()}

const pic=(v,c,alt)=>{const u=src(v);return u?`<img class="${c}" src="${esc(u)}" alt="${alt}">`:'<span></span>'};
function cell(u,d){const x=shot(u,d),mine=u==='me';
  if(!has(u,d))return`<div class="cell">${x?.rest?'يوم راحة':'لا صورة'}</div>`;
  if(!mine&&!met(d))return'<div class="cell">صورة لم تُفتح</div>';
  if(!mine&&x.hidden)return'<div class="cell">أخفاها صاحبها</div>';
  return`<button class="cell" data-a="cell" data-u="${u}" data-d="${d}">${pic(x.img,(!mine&&x.blur&&!seen.has(d)?'blur ':'')+(x.hidden?'off':''),mine?'صورتك':'صورة الطرف الآخر')}</button>`}
function half(u,d){const x=shot(u,d),mine=u==='me',c=mine?'a':'b';if(!has(u,d))return'<span></span>';
  const s=met(d)&&!x.hidden&&(mine||!x.blur||seen.has(d))?src(x.th||x.img):'';return s?`<img class="${c}" loading="lazy" alt="" src="${esc(s)}">`:`<span class="${c}"></span>`}
function album(on){
  if(tab!=='album')return;
  const l=on?allDays():[],n=l.filter(met).length,f=month+'-01',len=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
  $('count').textContent=n;const g=[7,30,50,100,200,365,500,1000,2000].find(x=>x>n)||n;$('goal').textContent=`المحطة القادمة: اليوم ${g}`;document.querySelector('.track i').style.width=n/g*100+'%';$('none').hidden=l.some(d=>d.startsWith(month));
  $('mname').textContent=fmt(f,{month:'long',year:'numeric'});
  let h=['أحد','اثن','ثلا','أرب','خمي','جمع','سبت'].map(x=>`<i>${x}</i>`).join('')+'<i></i>'.repeat(utc(f).getUTCDay());
  for(let k=1;k<=len;k++){const d=month+'-'+String(k).padStart(2,'0'),now=d===day?' now':'';
    h+=l.includes(d)?`<button class="d${now}" data-a="open" data-d="${d}" aria-label="${fmt(d,{day:'numeric',month:'long'})}"><span class="disc">${half('me',d)}${half('them',d)}</span>${k}</button>`:`<div class="d${now}"><span class="disc"></span>${k}</div>`}
  put($('cal'),h)}
function sheet(){const d=sel,x=shot('me',d),t=shot('them',d),q=REACT[S.reacts.them[d]],k=season(d),tn=t?.note;
  put($('sheet'),`<div class="sc" style="background-image:linear-gradient(#06131ab3,#06131a33 45%,#06131a66),url(${k}.jpg)"><div class="hd"><div><h3>${fmt(d,{weekday:'long',day:'numeric',month:'long'})}</h3><p>${SEA[k][0]}</p></div><button data-a="shut">إغلاق</button></div><div class="duo">${cell('me',d)}${cell('them',d)}</div></div><div class="bd">${met(d)?mems(d):''}${met(d)&&(x?.note||tn)?`<div class="say">${tn?`<p>${esc(tn)}</p>`:''}${x.note?`<p class="m">${esc(x.note)}</p>`:''}</div>`:''}${q&&met(d)?`<p>وصلك: <b>${q}</b></p>`:''}${x?.img&&met(d)?btn('hide',x.hidden?'إعادة صورتي إلى الألبوم':'إخفاء صورتي من الألبوم','',`data-d="${d}"`):''}</div>`)}

const CRED=SK.map(k=>{const[a,b,c,u,l]=SEA[k];return`<p>${a}، ${b}: <a href="${u}" target="_blank" rel="noopener">${c}</a>، <a href="https://creativecommons.org/licenses/${l}/2.0/" target="_blank" rel="noopener">CC ${l.toUpperCase()} 2.0</a></p>`}).join('')+'<p>قُصّت الصور وأضيف إليها الضباب وتعتيم الليل.</p>';
function settings(){
  if($('set').contains(document.activeElement)&&/INPUT/.test(document.activeElement.tagName)&&!busy)return;
  const p=perm(),demo=mode==='demo';
  put($('set'),`<section><h2>التنبيهات</h2><p>${demo?'تعمل في التطبيق الحقيقي بعد الدخول برمزك.':p==='granted'?'مفعّلة على هذا الجوال.':p==='denied'?'متوقفة من إعدادات الجوال. يمكنك السماح بها من إشعارات «وصل» هناك.':p==='none'?(isIOS?'أضف «وصل» إلى الشاشة الرئيسية أولًا، ثم افتحه من أيقونته.':'هذا المتصفح لا يدعم التنبيهات.'):'غير مفعّلة بعد.'}</p><div class="row">${!demo&&p==='default'?btn('notify','تفعيل التنبيهات','p'):''}${!demo&&p!=='none'&&p!=='denied'?btn('testpush','تجربة التنبيه'):''}</div></section>
<section><h2>ساعات الهدوء</h2><p>ما يصل خلالها يُحفظ ويصلك تنبيهه عند انتهائها.</p><div class="row two"><label>من<input id="qf" class="fld" type="time" value="${esc(S.qf||'')}"></label><label>إلى<input id="qt" class="fld" type="time" value="${esc(S.qt||'')}"></label></div><div class="row">${btn('quiet','حفظ ساعات الهدوء')}${S.qf?btn('noquiet','إيقافها'):''}</div></section>
<section><h2>اسمك</h2><input id="myname" class="fld" maxlength="24" autocomplete="off" aria-label="اسمك كما يظهر للطرف الآخر" value="${esc(S.my)}"><div class="row">${btn('rename','حفظ الاسم')}</div></section>
<section><h2>الخلفية</h2><p>تتغير تلقائيًا حسب فصل السنة وطقس مدينتك الآن.</p><p class="sub">${esc(wxLine())}</p>${W.st==='off'||W.st==='fail'?`<div class="row">${btn('geo','استخدام موقعي')}</div>`:''}</section>
<button class="credl" data-a="cred" aria-expanded="${!!form.cred}">صور الطبيعة وحقوقها</button>${form.cred?`<div class="cred">${CRED}</div>`:''}`)}

/* ---------- الطقس ---------- */
// الموقع يبقى في الجوال؛ تُرسل إحداثيات مقرّبة (نحو كيلومتر) إلى خدمة الطقس فقط
let W={w:'',st:'',city:'',at:0};try{Object.assign(W,JSON.parse(mem.get('wx')||'{}'))}catch{}
const WXN={clear:'صحو',cloud:'غائم',rain:'مطر',dust:'غبار'};
const wxLine=()=>W.st==='off'?'الموقع غير مسموح، فالخلفية حسب الفصل فقط.':W.st==='fail'?'تعذّرت معرفة الطقس الآن، فالخلفية حسب الفصل.':W.w?`مدينتك الآن: ${W.city||'موقعك'} · ${WXN[W.w]}`:'جارٍ معرفة طقس مدينتك…';
const code2w=(c,dust)=>dust>=150?'dust':[0,1].includes(c)?'clear':c>=51&&c<=67||c>=80&&c<=82||c>=95?'rain':'cloud';
async function weather(la,lo){
  const q=`latitude=${la}&longitude=${lo}`,get=u=>fetch(u).then(r=>r.ok?r.json():Promise.reject(r.status));
  const [f,a,g]=await Promise.allSettled([get(`https://api.open-meteo.com/v1/forecast?${q}&current=weather_code&timezone=auto`),
    get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=dust`),
    W.city&&W.la===la&&W.lo===lo?Promise.resolve(null):get(`https://api.bigdatacloud.net/data/reverse-geocode-client?${q}&localityLanguage=ar`)]);
  if(f.status!=='fulfilled')throw 0;
  const city=g.value?(g.value.city||g.value.locality||g.value.principalSubdivision||''):W.city;
  W={w:code2w(f.value.current.weather_code,a.value?.current?.dust||0),st:'ok',city,la,lo,at:Date.now()};mem.set('wx',JSON.stringify(W));render()}
function locate(asked){
  if(mode==='demo'||!navigator.geolocation||(!asked&&mem.get('geo')==='off'))return;
  if(!asked&&W.st==='ok'&&Date.now()-W.at<18e5)return;
  navigator.geolocation.getCurrentPosition(p=>{const la=+p.coords.latitude.toFixed(2),lo=+p.coords.longitude.toFixed(2);weather(la,lo).catch(()=>{if(!W.w){W.st='fail';render()}})},
    e=>{if(e.code===1){mem.set('geo','off');W={w:'',st:'off',city:'',at:0};mem.set('wx',null)}else if(!W.w)W.st='fail';render()},{maximumAge:36e5,timeout:15000})}
/* المطر والغبار يتحركان بهدوء */
let skyK='',skyRaf=0;
function sky(){const k=root.dataset.w;const box=document.querySelector('.wx');if(!box||k===skyK)return;skyK=k;cancelAnimationFrame(skyRaf);box.innerHTML='';
  if(k!=='rain'&&k!=='dust')return;const c=document.createElement('canvas');box.append(c);const g=c.getContext('2d'),dpr=Math.min(2,devicePixelRatio||1);
  let w,h,P=[];const size=()=>{w=c.width=innerWidth*dpr;h=c.height=innerHeight*dpr;P=Array.from({length:k==='rain'?150:260},()=>({x:Math.random()*w,y:Math.random()*h,v:k==='rain'?(9+Math.random()*9)*dpr:(.3+Math.random()*.9)*dpr,l:(14+Math.random()*22)*dpr,a:.2+Math.random()*.5,z:(1+Math.random()*2)*dpr}))};size();addEventListener('resize',size);
  const step=()=>{if(skyK!==k)return;g.clearRect(0,0,w,h);
    for(const p of P){if(k==='rain'){g.strokeStyle=`rgba(225,235,242,${p.a})`;g.lineWidth=dpr;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.l*.22,p.y+p.l);g.stroke();p.y+=p.v;p.x-=p.v*.22;if(p.y>h){p.y=-p.l;p.x=Math.random()*w*1.2}}
      else{g.fillStyle=`rgba(150,110,62,${p.a})`;g.fillRect(p.x,p.y,p.z,p.z);p.x+=p.v;p.y+=Math.sin((p.x+p.y)/90)*.3*dpr;if(p.x>w)p.x=0}}
    if(!still()&&!document.hidden)skyRaf=requestAnimationFrame(step)};
  step();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&skyK===k){cancelAnimationFrame(skyRaf);step()}})}

/* ---------- الحركة ---------- */
const buzz=x=>{try{navigator.vibrate?.(x)}catch{}};
function toast(m){$('toast').textContent=m;$('toast').classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>$('toast').classList.remove('on'),3200)}
const mid=()=>{const b=document.querySelector('.pair').getBoundingClientRect();return b.width?[b.left+b.width/2,b.top+b.height/2,b.width]:[innerWidth/2,innerHeight/2,260]};
function puff(c,x,y,z,f,o){const e=document.createElement('i');e.className=c;e.style.cssText=`width:${z}px;height:${z}px;left:${x-z/2}px;top:${y-z/2}px`;$('fly').append(e);e.animate(f,{fill:'both',...o}).onfinish=()=>e.remove()}
function fly(n=20){if(still())return;const[x,y,w]=mid();for(let i=0;i<n;i++){const z=8+Math.random()*26,a=Math.random()*6.283,R=w*(.2+Math.random()*.45),k=(Math.random()-.5)*90;
  puff('mote',x+Math.cos(a)*R,y+Math.sin(a)*R,z,[{transform:'none',opacity:0},{opacity:.95,offset:.25},{transform:`translate(${k}px,${-120-Math.random()*160}px)`,opacity:0}],{duration:3200+Math.random()*2600,delay:Math.random()*900,easing:'ease-out'})}}
function ripple(){buzz([30,80,50]);if(still())return;const[x,y,w]=mid();for(let i=0;i<3;i++)puff('rip',x,y,w,[{transform:'scale(1)',opacity:.9},{transform:'scale(1.9)',opacity:0}],{duration:2600,delay:i*480,easing:'cubic-bezier(.1,.6,.4,1)'})}
function meet(){if(!both(day)||met(day))return;opened.add(day);if(mode==='live')mem.set('open:'+day,'1');buzz([40,60,160]);render();fly(34);if(!still())$('act').animate([{opacity:0},{opacity:1}],{duration:900,delay:1700,fill:'backwards'})}
function holdOn(e){quiet=false;if(!e.target.closest?.('.hold')||hold||pend||!both(day)||met(day))return;
  const p=document.querySelector('.pair'),t0=performance.now();let on=true;quiet=true;const off=()=>on=false;hold=1;p.classList.add('holding');
  for(const n of['pointerup','pointercancel'])addEventListener(n,off,{once:true});
  (function step(){const k=Math.min(1,(performance.now()-t0)/1600);p.style.setProperty('--p',on?k:0);if(on&&k<1)return requestAnimationFrame(step);
    hold=0;p.classList.remove('holding');p.style.setProperty('--p',0);for(const n of['pointerup','pointercancel'])removeEventListener(n,off);if(on)meet()})()}

/* ---------- النسمات ---------- */
function breezeBox(){put($('brz'),`<div class="hd"><h3>نسمة إلى ${esc(S.name)}</h3><button data-a="shutb">إغلاق</button></div><p class="sub">يظهر على شاشة القفل «نسمة وصلت لك 🍃» فقط، وتُقرأ الكلمة داخل التطبيق.</p><div class="words">${WORDS.map(w=>`<button data-a="word" data-w="${w}">${w}</button>`).join('')}</div><input id="own" class="fld" maxlength="80" autocomplete="off" aria-label="كلمة منك" placeholder="أو كلمة منك"><button class="p" data-a="own">إرسال</button><p class="sub" id="left"></p><button class="lnk" data-a="log">سجل النسمات</button>`);
  $('left').textContent=S.left?`بقي لك اليوم: ${S.left} من 5`:SAY.breeze_limit;$('own').value='';$('brz').showModal()}
async function breeze(w,reply=false){w=(w||'').trim();if(!w||busy)return;if(!reply&&!S.left){$('left').textContent=SAY.breeze_limit;return}
  $('brz').close();busy=true;err();render();
  try{if(mode==='demo'){if(!reply){S.left--;setTimeout(()=>mode==='demo'&&arrive([{id:Date.now(),body:'وأنا أيضًا',reply:true}]),3600)}}else await rpc('send_breeze',{p_body:w,p_reply:reply});ripple();toast(reply?'وصل ردّك':'أُرسلت نسمتك')}
  catch(e){err(explain(e))}busy=false;render();pullState()}
function arrive(l){const k=l.at(-1).id;if($('in').open||document.hidden||hold||pend||inbox.at(-1)?.id===k)return;inbox=l;
  put($('in'),`<p class="from">${l.length>1?'نسمات':'نسمة'} من ${esc(S.name)}</p>${l.map(x=>`<p class="word">${esc(x.body)}</p>`).join('')}<p class="sub">ردّ سريع</p><div class="words">${REPLIES.map(w=>`<button data-a="rq" data-w="${w}">${w}</button>`).join('')}</div><div class="reply"><input id="rown" class="fld" maxlength="80" autocomplete="off" aria-label="ردّك" placeholder="أو اكتب ردّك…"><button class="p" data-a="rsend">إرسال</button></div><div class="row"><button class="lnk" data-a="log">سجل النسمات</button><button data-a="shuti">إغلاق</button></div>`);
  $('rown').value='';$('in').showModal();buzz([30,80,50]);if(mode==='live')rpc('seen_breezes',{p_last:k}).catch(()=>{});try{navigator.clearAppBadge?.()}catch{}}
const reply=w=>{w=(w||'').trim();if(!w)return;$('in').close();breeze(w,true)};
const hm=t=>{const[h,m]=t.slice(11,16).split(':');const n=+h%12||12;return`${n}:${m} ${+h<12?'ص':'م'}`};
const dayName=d=>d===today()?'اليوم':d===ymd(new Date(Date.now()-864e5))?'أمس':new Date(d+'T12:00').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{weekday:'long',day:'numeric',month:'long'});
async function showLog(){$('brz').close();$('in').close();const d=$('log');put(d,`<div class="hd"><h3>سجل النسمات</h3><button data-a="shutl">إغلاق</button></div><p class="sub">جارٍ التحميل…</p>`);d.showModal();
  let l;try{l=mode==='demo'?demoLog():await rpc('breeze_log',{})}catch(e){put(d,`<div class="hd"><h3>سجل النسمات</h3><button data-a="shutl">إغلاق</button></div><p class="sub">${esc(explain(e))}</p>`);return}
  let last='',h='';for(const x of l){const dd=x.at.slice(0,10);if(dd!==last){last=dd;h+=`<p class="lday">${esc(dayName(dd))}</p>`}
    const who=x.mine?(x.reply?'ردّك':'أنت'):(x.reply?'ردّ '+esc(S.name):esc(S.name));
    h+=`<div class="bub${x.mine?' me':''}"><p>${esc(x.body)}</p><small>${who} · ${hm(x.at)}${x.mine?(x.seen?' · قُرئت ✓✓':' · لم تُقرأ بعد ✓'):''}</small></div>`}
  put(d,`<div class="hd"><h3>سجل النسمات</h3><button data-a="shutl">إغلاق</button></div><p class="sub">آخر سبعة أيام</p>${h||'<p class="sub">لا نسمات بعد.</p>'}`);d.scrollTop=d.scrollHeight}
function demoLog(){const t=today(),y=ymd(new Date(Date.now()-864e5));return[{mine:true,body:'صباح جميل',reply:false,at:y+'T07:49',seen:true},{mine:false,body:'وصباحك أجمل',reply:true,at:y+'T08:02',seen:true},{mine:false,body:'اشتقت لك',reply:false,at:t+'T20:12',seen:true},{mine:true,body:'وأنا اشتقت لك أكثر من أمس',reply:true,at:t+'T20:13',seen:false}]}

/* ---------- التنبيهات ---------- */
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
async function keys(){if(S.vapid)return S.vapid;
  const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  S.vapid=await rpc('init_push',{p_url:BASE,p_pub:b64(await crypto.subtle.exportKey('raw',k.publicKey)),p_prv:(await crypto.subtle.exportKey('jwk',k.privateKey)).d});return S.vapid}
const report=x=>mode==='live'&&rpc('diag',{p:{ios:isIOS,app:isApp(),perm:perm(),ctrl:!!navigator.serviceWorker?.controller,ua:navigator.userAgent.slice(0,180),...x}}).catch(()=>{});
const within=(p,ms,code)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no({code}),ms))]);
const STEP={keys:'تجهيز المفتاح',sw:'تشغيل خدمة الخلفية',sub:'اشتراك الجوال',save:'حفظ الجوال'};
async function subscribe(){let st='keys';
  try{const pub=await within(keys(),15000,'timeout');st='sw';
    const reg=await within(navigator.serviceWorker.getRegistration().then(r=>r||navigator.serviceWorker.register('sw.js')).then(()=>navigator.serviceWorker.ready),15000,'timeout');st='sub';
    let s=await reg.pushManager.getSubscription();
    const old=s?.options?.applicationServerKey;if(s&&old&&b64(old)!==pub){await s.unsubscribe();s=null}
    s??=await within(reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:un64(pub)}),20000,'timeout');st='save';
    const j=s.toJSON();await rpc('save_sub',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});report({ev:'ok',host:new URL(j.endpoint).host})}
  catch(e){report({ev:'fail',step:st,err:String(e?.name||e?.code||'')+' '+String(e?.message||'').slice(0,120)});throw{say:`توقف التفعيل عند: ${STEP[st]} (${String(e?.name||e?.code||'')} ${String(e?.message||'').slice(0,80)})`.trim()}}}
async function ask(){const p=await Notification.requestPermission();render();report({ev:'ask',got:p});
  if(p!=='granted')throw{say:p==='denied'?'التنبيهات مرفوضة لهذا التطبيق في إعدادات الجوال. اسمح بها من الإعدادات ثم أعد المحاولة.':'لم يُسمح بالتنبيهات بعد. أعد المحاولة واختر «السماح».'}}
const notify=()=>run(async()=>{await ask();await subscribe();toast('فُعّلت التنبيهات')});
const testPush=()=>run(async()=>{if(perm()!=='granted')await ask();await subscribe();await rpc('test_push');toast('أُرسل تنبيه تجريبي، يصلك خلال ثوانٍ')});
function live(){report({ev:'open'});locate();try{navigator.clearAppBadge?.()}catch{}keys().catch(()=>{});if(perm()==='granted')subscribe().catch(e=>console.warn(e))}

/* ---------- الأفعال ---------- */
async function run(f){if(busy)return;busy=true;seq++;err();render();try{await f();}catch(e){console.warn(e);err(explain(e))}busy=false;render();if(mode==='live')await pullState()}
function shrink(file){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),i=new Image,bad=()=>no({say:'تعذّرت قراءة الصورة. أعد التصوير.'});
  const draw=(s,w,h,k)=>{const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(s,0,0,c.width,c.height);return c},blob=(c,q)=>new Promise(r=>c.toBlob(r,'image/jpeg',q));
  i.onload=async()=>{const w=i.naturalWidth,h=i.naturalHeight,c=draw(i,w,h,Math.min(1,1600/Math.max(w,h)));URL.revokeObjectURL(u);const z=draw(c,c.width,c.height,Math.min(1,160/Math.min(c.width,c.height)));
    const b=await blob(c,.82),t=await blob(z,.7);b&&t?ok({b,t}):bad()};i.onerror=()=>{URL.revokeObjectURL(u);bad()};i.src=u})}
$('cam').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  run(async()=>{if(Math.abs(Date.now()-f.lastModified)>9e5)throw{say:'هذه صورة قديمة. التقط صورة جديدة من الكاميرا.'};
    const{b,t}=await shrink(f);pend={b,t,url:URL.createObjectURL(b),blur:pend?.blur||false,note:pend?.note||''}})});
const uuid=()=>crypto.randomUUID?.()||'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16));
async function send(){const old=shot('me',day),note=(pend.note||'').trim().slice(0,90);
  if(both(day)){pend=null;throw{say:'ظهرت الصورتان قبل الإرسال، فبقيت صورتك الأولى.'}}
  if(mode==='demo'){S.shots.me[day]={img:pend.url,note,blur:pend.blur,mem:old?.mem};if(S.shots.them[day]?.sealed)S.shots.them[day]=DEMO;pend=null;return}
  const slot=await rpc('get_state').then(r=>{day=r.day;return r.slot}),p=`${slot}/${day}/${uuid()}`,f=[p+'.jpg',p+'_t.jpg'];
  try{await Promise.all([[f[0],pend.b],[f[1],pend.t]].map(([n,b])=>api('/storage/v1/object/photos/'+n,{body:b,type:'image/jpeg'})));
    await rpc('send_shot',{p_path:f[0],p_thumb:f[1],p_note:note,p_blur:pend.blur})}
  catch(e){drop(f);if(e.code==='already_met')pend=null;throw e}
  urls.set(f[0],{u:pend.url,e:Infinity});S.shots.me[day]={img:f[0],th:f[1],note,blur:pend.blur,mem:old?.mem,mem_th:old?.mem_th};pend=null;if(old?.img)drop([old.img,old.th])}
async function pull(){const x=shot('me',day);if(mode!=='demo'){await rpc('withdraw');if(x?.img)drop([x.img,x.th,x.mem,x.mem_th].filter(Boolean))}delete S.shots.me[day]}
const memRow=()=>{const m=shot('me',day);return m?.mem?`<div class="mems">${memBtn('me',day,'ذكراك')}</div><div class="row">${btn('gal','تغيير الذكرى')}${btn('unmem','إزالة الذكرى')}</div>`:`<div class="row">${btn('gal','إضافة ذكرى من الصور')}</div>`};
const memBtn=(u,d,l)=>{const x=shot(u,d),ok=x?.mem&&!(u==='them'&&x.hidden),s=ok?src(x.mem_th||x.mem):'';if(ok)src(x.mem);return s?`<button class="mem" data-a="memv" data-u="${u}" data-d="${d}"><img alt="${l}" src="${esc(s)}">${l}</button>`:''};
const mems=d=>{const a=memBtn('me',d,'ذكراك'),b=memBtn('them',d,'ذكرى '+esc(S.name));return a||b?`<div class="mems">${a}${b}</div>`:''};
const lookMem=(u,d)=>{const x=shot(u,d),s=x?.mem&&src(x.mem);if(s){$('box').querySelector('img').src=s;$('box').showModal()}};
async function setMem(f){const{b,t}=await shrink(f);const x=shot('me',day);
  if(mode==='demo'){x.mem=URL.createObjectURL(b);return}
  const slot=await rpc('get_state').then(r=>r.slot),p=`${slot}/${day}/${uuid()}`,n=[p+'_m.jpg',p+'_mt.jpg'];
  try{await Promise.all([[n[0],b],[n[1],t]].map(([k,v])=>api('/storage/v1/object/photos/'+k,{body:v,type:'image/jpeg'})));await rpc('set_memory',{p_path:n[0],p_thumb:n[1]})}
  catch(e){drop(n);throw e.code==='no_shot'?{say:'أرسل صورة اليوم أولًا، ثم أضف الذكرى.'}:e}
  const old=[x.mem,x.mem_th].filter(Boolean);urls.set(n[0],{u:URL.createObjectURL(b),e:Infinity});urls.set(n[1],{u:URL.createObjectURL(t),e:Infinity});x.mem=n[0];x.mem_th=n[1];drop(old)}
async function unMem(){const x=shot('me',day),old=[x.mem,x.mem_th].filter(Boolean);if(mode!=='demo'){await rpc('set_memory',{p_path:null,p_thumb:null});drop(old)}delete x.mem;delete x.mem_th}
$('gal').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)run(()=>setMem(f))});
const look=(u,d)=>{const x=shot(u,d);if(!x?.img)return;if(u==='them'&&x.blur&&!seen.has(d)){seen.add(d);render();return}const s=src(x.img);if(s){$('box').querySelector('img').src=s;$('box').showModal()}};

const DEMO={img:'spring.jpg',blur:true,note:'كنت أفكر فيك عند الغروب',mem:'summer.jpg'};
function demo(){S=blank();mode='demo';seq++;day=today();month=day.slice(0,7);pend=null;S.them=true;S.name='طرف وهمي';const y=shift(day,-1),z=shift(day,-2);
  S.shots={me:{[y]:{img:'winter.jpg'},[z]:{img:'spring.jpg'}},them:{[day]:{sealed:true,has_mem:true},[y]:{img:'autumn.jpg'},[z]:{img:'summer.jpg'}}};S.reacts={me:{},them:{[y]:'rose',[z]:'miss'}};seen.clear();opened.clear();mem.set('q','');tab='day';err();render()}
const prefs=(n,a,b,m)=>run(async()=>{if(mode!=='demo')await rpc('set_prefs',{p_name:n,p_from:a||'',p_to:b||''});S.my=n;S.qf=a;S.qt=b;toast(m)});

const acts={
  web:()=>{form.web=1;render()},
  enter:()=>{document.activeElement?.blur();run(async()=>{if(!form.code.trim())throw{say:'اكتب رمز الدخول الذي وصلك.'};const r=await rpc('enter',{p_code:form.code,p_name:form.name});
    if(r.error)throw{say:r.error==='wait'?'محاولات كثيرة. أعد المحاولة بعد ساعة.':'الرمز غير صحيح. راجع الأحرف والأرقام.'};mode='load';form.code=''}).then(pullState)},
  cam:()=>{err();$('cam').click()},gal:()=>{err();$('gal').click()},unmem:()=>run(unMem),memv:b=>lookMem(b.dataset.u,b.dataset.d),drop:()=>{pend=null;render()},blur:()=>{pend.blur=!pend.blur;render()},breeze:breezeBox,word:b=>breeze(b.dataset.w),own:()=>breeze($('own').value),
  rq:b=>reply(b.dataset.w),rsend:()=>reply($('rown').value),log:showLog,shutl:()=>$('log').close(),shuti:()=>$('in').close(),shutb:()=>$('brz').close(),
  meet:(b,e)=>{if(!e.detail)meet()},send:()=>{document.activeElement?.blur();run(send)},pull:()=>run(pull),unrest:()=>run(pull),
  rest:()=>run(async()=>{if(mode!=='demo')await rpc('rest_today');S.shots.me[day]={rest:true}}),
  react:b=>run(async()=>{const r=S.reacts.me[day]===b.dataset.r?null:b.dataset.r;if(r){fly(14);buzz(40)}if(mode!=='demo')await rpc('react',{p_day:day,p_r:r});r?S.reacts.me[day]=r:delete S.reacts.me[day];
    if(mode==='demo'&&r)setTimeout(()=>{if(mode==='demo'){S.reacts.them[day]=r==='rose'?'miss':'rose';mem.set('q','');render()}},2600)}),
  hide:b=>run(async()=>{const d=b.dataset.d,x=shot('me',d),h=!x.hidden;if(mode!=='demo')await rpc('set_hidden',{p_day:d,p_hidden:h});x.hidden=h}),
  view:b=>{const i=+b.dataset.i;if(!on_()||(pend&&!i))return;if(i&&!met(day)){if(!both(day)&&S.them)breezeBox();return}look(i?'them':'me',day)},
  cell:b=>look(b.dataset.u,b.dataset.d),close:()=>$('box').close(),shut:()=>$('sheet').close(),open:b=>{sel=b.dataset.d;sheet();$('sheet').showModal();if(need.size)sign()},
  sea:()=>{const n=SK[(SK.indexOf(pick||season(day))+1)%4];pick=n===season(day)?'':n;render()},tab:b=>{tab=b.dataset.t;err();render();scrollTo(0,0)},
  prev:()=>{month=shift(month+'-01',-1).slice(0,7);render()},next:()=>{const n=shift(month+'-28',5).slice(0,7);if(n<=day.slice(0,7))month=n;render()},
  notify,testpush:testPush,later:()=>{mem.set('later',day);render()},geo:()=>{mem.set('geo',null);locate(true)},cred:()=>{form.cred=!form.cred;render()},
  quiet:()=>{const a=$('qf').value,b=$('qt').value;if(!a||!b)return toast('اختر وقت البداية والنهاية');document.activeElement?.blur();prefs(S.my,a,b,'حُفظت ساعات الهدوء')},noquiet:()=>prefs(S.my,null,null,'أُوقفت ساعات الهدوء'),
  rename:()=>{const n=$('myname').value.trim();document.activeElement?.blur();if(n)prefs(n,S.qf,S.qt,'حُفظ الاسم')},
  demo,reset:demo,exit:()=>{S=blank();pend=null;mode='load';err();render();boot()},
  draw:()=>{if(both(day))return;pend={url:'summer.jpg',blur:false};run(send)}
};
document.addEventListener('pointerdown',holdOn);document.addEventListener('contextmenu',e=>{if(e.target.closest?.('.hold'))e.preventDefault()});
document.addEventListener('input',e=>{const{id,value}=e.target;if(id==='note'&&pend)pend.note=value;if(id==='code')form.code=value;if(id==='nm')form.name=value});
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(quiet&&e.detail){quiet=false;return}if(b&&!b.disabled)acts[b.dataset.a]?.(b,e)});

function boot(){if(!ready_){mode='setup';return render()}pullState()}
const wake=()=>{if(document.hidden)return;if(mode==='live')locate();if(mode==='live'||mode==='load'){if(!busy)pullState()}else{const d=today();if(mode==='demo'&&d!==day)demo();else render()}};
setInterval(wake,20000);document.addEventListener('visibilitychange',wake);addEventListener('online',wake);
if('serviceWorker'in navigator){navigator.serviceWorker.register('sw.js').catch(e=>console.warn(e));navigator.serviceWorker.addEventListener('message',wake)}
render();boot();
}
