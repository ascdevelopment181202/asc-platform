/* Refresh Revive multi-step quote form. Posts to the ASC lead API, falls back to WhatsApp. */
(function(){
var API='https://app.ascdev.tech',T='f38cd05724d94a40',WA='447549064190';
var f=document.getElementById('qf');if(!f)return;
var steps=[].slice.call(f.querySelectorAll('.qs')),cur=0,photos=[];
var bar=document.getElementById('qbar'),qn=document.getElementById('qn');
function $$(s){return [].slice.call(f.querySelectorAll(s))}
function val(n){var e=f.querySelector('[name='+n+']:checked');return e?e.value:''}
function svcs(){return $$('input[name=svc]:checked').map(function(i){return i.value})}
function waText(extra){var s=svcs();var l=['Hi Paul, I found you on your website and would like a quote'+(s.length?' for: '+s.join(', ').toLowerCase():'')+'.'];
if(extra)l=l.concat(extra);l.push('','I will send a few photos now.');return 'https://wa.me/'+WA+'?text='+encodeURIComponent(l.join('\n'))}
function refreshWa(extra){$$('[data-wa]').forEach(function(a){a.href=waText(extra)})}
f.addEventListener('change',function(e){if(e.target.name==='svc')refreshWa()});
refreshWa();

function err(i,on){var p=steps[i].querySelector('.qerr');if(p)p.hidden=!on}
function show(i,dir){steps[cur].classList.remove('on','back');cur=i;var s=steps[i];s.classList.toggle('back',dir<0);s.classList.add('on');
bar.style.width=((i+1)/steps.length*100)+'%';qn.textContent=i+1;
var r=f.getBoundingClientRect();if(r.top<70)document.getElementById('quote').scrollIntoView({behavior:'smooth',block:'start'});
var first=s.querySelector('input:not([type=hidden]):not(.hp),textarea');if(first&&dir>0&&matchMedia('(min-width:761px)').matches&&first.type!=='checkbox'&&first.type!=='radio'&&first.type!=='file')setTimeout(function(){first.focus({preventScroll:true})},350)}

var PC=/^([A-Z]{1,2}[0-9][A-Z0-9]?) ?([0-9][A-Z]{2})?$/;
var OURS={BL:'Bolton and Bury',WN:'Wigan',PR:'Chorley and Preston',M:'Manchester',OL:'Oldham and Rochdale',SK:'Stockport',WA:'Warrington',BB:'Blackburn'};
var pc=f.postcode,pcm=f.querySelector('.qpc');
pc.addEventListener('input',function(){var v=pc.value.toUpperCase().replace(/\s+/g,' ').trim();pc.parentNode.classList.remove('bad');
var m=v.replace(' ','').match(/^([A-Z]{1,2})[0-9]/);pcm.className='qpc';
if(!m||v.length<2){pcm.textContent='';return}
var area=OURS[m[1]];if(area){pcm.textContent='✓ Good news, we cover '+area+'.';pcm.className='qpc y'}else pcm.textContent='Outside our usual patch, but send it over and Paul will let you know.'});

function check(i){
if(i===0){var ok=svcs().length>0;err(0,!ok);return ok}
if(i===1){var v=pc.value.toUpperCase().trim(),ok=v.length>=2&&/^[A-Z]{1,2}[0-9]/.test(v.replace(/\s/g,''));err(1,!ok);pc.parentNode.classList.toggle('bad',!ok);if(!ok)pc.focus();return ok}
if(i===3){var n=f.name.value.trim(),d=f.phone.value.replace(/[^0-9]/g,''),ok=n.length>1&&d.length>=10&&d.length<=13;err(3,!ok);
f.name.parentNode.classList.toggle('bad',n.length<2);f.phone.parentNode.classList.toggle('bad',!(d.length>=10&&d.length<=13));
if(!ok)(n.length<2?f.name:f.phone).focus();return ok}
return true}

f.addEventListener('click',function(e){var b=e.target.closest('[data-go]');if(!b)return;e.preventDefault();
if(b.getAttribute('data-go')==='back'){if(cur>0)show(cur-1,-1);return}
if(check(cur)&&cur<steps.length-1)show(cur+1,1)});
f.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.tagName==='INPUT'&&cur<steps.length-1){e.preventDefault();if(check(cur))show(cur+1,1)}});
f.addEventListener('change',function(e){if(e.target.name==='svc'&&svcs().length)err(0,false);
if(cur===1&&e.target.name==='when'&&val('prop')&&!pc.value)setTimeout(function(){pc.focus()},150)});

/* photos */
var drop=document.getElementById('qdrop'),inp=drop.querySelector('input'),th=document.getElementById('qthumbs'),lbl=steps[2].querySelector('[data-lbl]');
function shrink(file){return new Promise(function(res){if(!file||!/^image\//.test(file.type||'image/')){res(null);return}
var url=URL.createObjectURL(file),img=new Image();
img.onload=function(){try{var m=1600,w=img.naturalWidth,h=img.naturalHeight,s=Math.min(1,m/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',0.8))}catch(x){res(null)}URL.revokeObjectURL(url)};
img.onerror=function(){URL.revokeObjectURL(url);res(null)};img.src=url})}
function draw(){th.innerHTML='';photos.forEach(function(p,i){var d=document.createElement('div');d.innerHTML="<img alt='Photo "+(i+1)+"'><button type='button' aria-label='Remove photo "+(i+1)+"'>&times;</button>";d.querySelector('img').src=p;d.querySelector('button').onclick=function(){photos.splice(i,1);draw()};th.appendChild(d)});
lbl.textContent=photos.length?'Next':'Skip photos';drop.querySelector('b').textContent=photos.length?(photos.length<4?'Add another photo':'4 photos added'):'Add photos'}
function add(files){files=[].slice.call(files||[]).slice(0,4-photos.length);Promise.all(files.map(shrink)).then(function(a){a.forEach(function(p){if(p&&photos.length<4)photos.push(p)});draw()})}
inp.addEventListener('change',function(){add(inp.files);inp.value=''});
['dragenter','dragover'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add('over')})});
['dragleave','drop'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove('over')})});
drop.addEventListener('drop',function(e){add(e.dataTransfer&&e.dataTransfer.files)});

/* send */
var send=f.querySelector('.qsend');
f.addEventListener('submit',function(e){e.preventDefault();if(cur!==steps.length-1){if(check(cur))show(cur+1,1);return}if(!check(3))return;
var extra=[val('prop')&&'Property: '+val('prop'),val('when')&&'When: '+val('when'),'Best way to reply: '+(val('via')||'Call')].filter(Boolean);
var note=f.msg.value.trim();
var d={t:T,name:f.name.value.trim(),phone:f.phone.value.trim(),email:f.email.value.trim(),postcode:f.postcode.value.trim().toUpperCase(),service:svcs().join(', '),
message:(note?note+'\n\n':'')+extra.join('\n'),company:f.company.value,path:location.pathname||'/'};
if(photos.length)d.photos=photos.slice(0,4);
send.disabled=true;send.classList.add('busy');send.firstChild.textContent='Sending ';
var ctl=window.AbortController?new AbortController():null,to=setTimeout(function(){if(ctl)ctl.abort()},photos.length?45000:15000);
fetch(API+'/api/lead',{method:'POST',mode:'cors',body:JSON.stringify(d),signal:ctl?ctl.signal:undefined})
.then(function(r){return r.json().then(function(j){return r.ok&&j.ok})}).then(function(s){clearTimeout(to);done(!!s,d,extra)},function(){clearTimeout(to);done(false,d,extra)})});

function done(sent,d,extra){var fn=d.name.split(' ')[0].replace(/[<>&]/g,'');
refreshWa(['Name: '+d.name,'Postcode: '+d.postcode].concat(extra));
steps.forEach(function(s){s.classList.remove('on')});f.querySelector('.qhead').style.display='none';bar.parentNode.style.display='none';
var dn=document.getElementById('qdone');dn.hidden=false;
document.getElementById('qdh').textContent='Thanks, '+fn+'.';
if(sent){document.getElementById('qdp').textContent='Your quote request'+(d.photos?' and photos are':' is')+' with Paul.';document.getElementById('qdph').style.display=d.photos?'':'none'}
else{document.getElementById('qdp').textContent='We could not send that just now, so WhatsApp is opening with your details ready. Just press send.';dn.querySelector('.next').style.display='none';window.open(waText(['Name: '+d.name,'Phone: '+d.phone,'Postcode: '+d.postcode].concat(extra)),'_blank')}
dn.focus({preventScroll:true});document.getElementById('quote').scrollIntoView({behavior:'smooth',block:'start'})}

/* Any "quote" link on the page jumps to the form; a link like #contact?roof pre-ticks a service */
var map={roof:'Roof cleaning',render:'Render cleaning',driveway:'Driveway cleaning',patio:'Patio cleaning',gutter:'Gutters, fascias and soffits',window:'Windows and frames',commercial:'Commercial site'};
function pre(){var q=(location.hash+location.search).toLowerCase();Object.keys(map).forEach(function(k){if(q.indexOf(k)>-1){var i=f.querySelector('input[value="'+map[k]+'"]');if(i)i.checked=true}});refreshWa()}
pre();
})();
