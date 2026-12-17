(() => {
'use strict';
const $=id=>document.getElementById(id), STORE_DB='museumArtworkStore', STORE='blobs';
const defaultTexts={siteName:'تالار نقاشی',heroTitle:'هر قاب، پنجره‌ای به جهانی دیگر',heroSubtitle:'به تالاری کوچک از رنگ‌ها، خاطره‌ها و روایت‌های تصویری خوش آمدید.',about:'همان لحظه‌ای که کلمات از بیان احساس عاجز می‌شوند، رنگ‌ها آغاز به سخن گفتن می‌کنند. این مجموعه، گوشه‌ای از جهان شخصی من است؛ جایی میان خاطره، خیال و زندگی.',contact:'برای سفارش اثر یا همکاری هنری، خوشحال می‌شوم پیام شما را دریافت کنم.',email:'hello@atelier.art'};
let artworks=[], textSettings={...defaultTexts}, cloud=null, cloudSession=null, cloudPending=false, appReady=false, isAdmin=false, dragId=null, viewerScale=1,viewerRotation=0,viewerX=0,viewerY=0,pan=null,toastTimer=null;
const config=window.MUSEUM_CONFIG||{};
function notify(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(STORE_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function putBlob(id,blob){const db=await openDB();return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(blob,id);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}
async function getBlob(id){const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).get(id);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function delBlob(id){const db=await openDB();return new Promise(res=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=res})}
const readJSON=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
const saveJSON=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
async function getArtworkSrc(a){if(a.blobKey){const b=await getBlob(a.blobKey);return b?URL.createObjectURL(b):''}return a.image_url||a.file||''}
async function loadLocal(){
 const custom=readJSON('museumCustomArtworks',[]), edits=readJSON('museumArtworkEdits',{}), deleted=readJSON('museumDeletedArtworks',[]);
 artworks=window.DEFAULT_ARTWORKS.filter(a=>!deleted.includes(a.id)).map(a=>({...a,...(edits[a.id]||{})})).concat(custom);
 const order=readJSON('museumArtworkOrder',[]);if(order.length)artworks.sort((a,b)=>{let x=order.indexOf(a.id),y=order.indexOf(b.id);return(x<0?999:x)-(y<0?999:y)});
 textSettings={...defaultTexts,...readJSON('museumTextSettings',{})};
}
function renderTexts(){
 $('siteName').textContent=textSettings.siteName;$('footerName').textContent=textSettings.siteName;
 $('heroTitle').textContent=textSettings.heroTitle;$('heroSubtitle').textContent=textSettings.heroSubtitle;
 $('aboutText').textContent=textSettings.about;$('contactText').textContent=textSettings.contact;
 $('emailLink').href='mailto:'+textSettings.email;$('emailLink').firstChild.textContent='ارسال پیام ';
 document.title=textSettings.siteName+' | گالری آثار هنری';
}
function createFrame(a,src){
 const f=document.createElement('article');f.className='frame';f.draggable=true;f.dataset.id=a.id;f.innerHTML='<i class="chain"></i><img loading="lazy" alt=""><div class="caption nastaliq"></div><div class="short-desc"></div>';
 f.querySelector('img').src=src;f.querySelector('img').alt=a.title;f.querySelector('.caption').textContent=a.title;f.querySelector('.short-desc').textContent=a.description||'';
 f.addEventListener('click',()=>{if(!f.classList.contains('dragging'))openViewer(src,a)});
 f.addEventListener('dragstart',e=>{dragId=a.id;f.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',a.id)});
 f.addEventListener('dragend',()=>{f.classList.remove('dragging');document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'))});
 f.addEventListener('dragover',e=>{e.preventDefault();f.classList.add('drag-over')});
 f.addEventListener('dragleave',()=>f.classList.remove('drag-over'));
 f.addEventListener('drop',e=>{e.preventDefault();f.classList.remove('drag-over');const moving=artworks.find(x=>x.id===dragId),target=artworks.find(x=>x.id===a.id);if(!moving||!target||moving===target)return;const from=artworks.indexOf(moving),to=artworks.indexOf(target);artworks.splice(from,1);artworks.splice(to,0,moving);saveOrder();renderGallery();notify('چیدمان جدید ذخیره شد')});
 return f;
}
async function renderGallery(){
 const grid=$('galleryGrid');grid.innerHTML='';
 for(const a of artworks){const src=await getArtworkSrc(a);if(!src)continue;grid.append(createFrame(a,src))}
 $('artCount').textContent=artworks.length+' اثر';renderAdminList();
}
function saveOrder(){saveJSON('museumArtworkOrder',artworks.map(a=>a.id));if(cloudSession)syncCloudOrder().catch(e=>notify('ذخیره آنلاین انجام نشد'))}
async function openViewer(src,a){const img=$('viewerImage');img.src=src;img.onload=()=>{viewerScale=1;viewerRotation=viewerX=viewerY=0;applyViewer()};$('viewerTitle').textContent=a.title;$('viewerDescription').textContent=a.description||'';viewerScale=1;viewerRotation=viewerX=viewerY=0;applyViewer();$('viewer').classList.add('open');$('viewer').setAttribute('aria-hidden','false')}
function closeViewer(){$('viewer').classList.remove('open');$('viewer').setAttribute('aria-hidden','true')}
function applyViewer(){$('viewerImage').style.transform=`translate(${viewerX}px,${viewerY}px) scale(${viewerScale}) rotate(${viewerRotation}deg)`}
$('viewerClose').onclick=closeViewer;$('viewer').addEventListener('click',e=>{if(e.target===$('viewer'))closeViewer()});
$('zoomIn').onclick=()=>{viewerScale=Math.min(5,viewerScale+.25);applyViewer()};$('zoomOut').onclick=()=>{viewerScale=Math.max(.5,viewerScale-.25);applyViewer()};
$('rotateImage').onclick=()=>{viewerRotation=(viewerRotation+90)%360;applyViewer()};$('resetImage').onclick=()=>{viewerScale=1;viewerRotation=viewerX=viewerY=0;applyViewer()};
$('viewerStage').addEventListener('pointerdown',e=>{if(viewerScale<=1)return;pan={x:e.clientX,y:e.clientY,px:viewerX,py:viewerY};e.currentTarget.setPointerCapture(e.pointerId)});
$('viewerStage').addEventListener('pointermove',e=>{if(!pan)return;viewerX=pan.px+e.clientX-pan.x;viewerY=pan.py+e.clientY-pan.y;applyViewer()});
['pointerup','pointercancel'].forEach(n=>$('viewerStage').addEventListener(n,()=>pan=null));
$('viewerStage').addEventListener('wheel',e=>{e.preventDefault();viewerScale=Math.max(.5,Math.min(5,viewerScale+(e.deltaY<0?.12:-.12)));applyViewer()},{passive:false});

function setScale(v){const scale=Number(v)/100;$('siteCanvas').style.zoom=String(scale);document.querySelector('.topbar').style.zoom=String(scale);document.querySelector('footer').style.zoom=String(scale);$('siteScale').value=String(v);$('adminScale').value=String(v);localStorage.setItem('museumSiteScale',v)}
$('siteScale').addEventListener('change',e=>setScale(e.target.value));$('adminScale').addEventListener('change',e=>setScale(e.target.value));setScale(localStorage.getItem('museumSiteScale')||100);

// Traditional circular rotunda: artwork is arranged around a ring and the hall rotates.
let yaw=0,dragLook=null;
function renderMuseumArt(){
 const ring=$('leftArt'),unused=$('rightArt'),wall=$('museumWorld').querySelector('.rotunda-wall');ring.innerHTML='';unused.innerHTML='';wall.innerHTML='';
 const radius=470;
 for(let n=0;n<18;n++){const a=n*20,panel=document.createElement('div');panel.className='rotunda-panel';panel.style.transform=`rotateY(${a}deg) translateZ(-555px)`;wall.append(panel)}
 artworks.forEach((a,i)=>{
  getArtworkSrc(a).then(src=>{if(!src)return;const angle=(i/Math.max(artworks.length,1))*Math.PI*2;const el=document.createElement('button');el.className='museum-frame';el.type='button';el.innerHTML='<img alt=""><span></span><small></small>';el.querySelector('img').src=src;el.querySelector('img').alt=a.title;el.querySelector('span').textContent=a.title;el.querySelector('small').textContent=a.room||'مجموعه آثار';
   const x=Math.sin(angle)*radius,z=-Math.cos(angle)*radius;el.style.transform=`translate3d(${x}px,0,${z}px) rotateY(${angle*180/Math.PI}deg) translate(-50%,-50%)`;el.addEventListener('click',()=>openViewer(src,a));ring.append(el);
  });
 });
}
function updateCamera(){ $('museumWorld').style.transform=`translate3d(0,0,0) rotateY(${yaw}deg)`;$('museumRoomName').textContent='تالار گرد';$('museumProgress').textContent='تالار نقاشی'}
function enterMuseum(){ $('museum').classList.add('open');$('museum').setAttribute('aria-hidden','false');yaw=0;renderMuseumArt();updateCamera();$('museumViewport').focus()}
function exitMuseum(){ $('museum').classList.remove('open');$('museum').setAttribute('aria-hidden','true')}
$('enterMuseum').onclick=enterMuseum;$('exitMuseum').onclick=exitMuseum;
function turnLeft(){yaw-=18;updateCamera()}function turnRight(){yaw+=18;updateCamera()}
$('moveForward').onclick=turnLeft;$('moveBack').onclick=turnRight;$('turnLeft').onclick=turnLeft;$('turnRight').onclick=turnRight;
$('museumViewport').addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowleft','a','arrowup','w'].includes(k)){e.preventDefault();turnLeft()}if(['arrowright','d','arrowdown','s'].includes(k)){e.preventDefault();turnRight()}});
$('museumViewport').addEventListener('pointerdown',e=>{dragLook={x:e.clientX,y:e.clientY,yaw};$('museumViewport').setPointerCapture(e.pointerId)});
$('museumViewport').addEventListener('pointermove',e=>{if(!dragLook)return;yaw=dragLook.yaw+(dragLook.x-e.clientX)*.28;updateCamera()});
['pointerup','pointercancel'].forEach(n=>$('museumViewport').addEventListener(n,()=>dragLook=null));
$('museumHelp').onclick=()=>$('museumHelpPanel').classList.add('show');$('closeHelp').onclick=()=>$('museumHelpPanel').classList.remove('show');

// Admin drawer and local editor.
function openAdmin(){$('adminBackdrop').classList.add('show');$('adminDrawer').classList.add('open');$('adminDrawer').setAttribute('aria-hidden','false')}
function closeAdmin(){$('adminBackdrop').classList.remove('show');$('adminDrawer').classList.remove('open');$('adminDrawer').setAttribute('aria-hidden','true')}
let logoTapCount=0,logoTapTimer=null;$('siteName').addEventListener('click',()=>{logoTapCount++;clearTimeout(logoTapTimer);logoTapTimer=setTimeout(()=>logoTapCount=0,1800);if(logoTapCount>=5){logoTapCount=0;openAdmin()}});$('adminClose').onclick=closeAdmin;$('adminBackdrop').onclick=closeAdmin;
$('localLogin').onclick=()=>{const pin=$('localPin').value;if(pin!==(config.localAdminPin||'museum2026')){notify('رمز محلی درست نیست');return}unlockAdmin('local')};
function unlockAdmin(mode){isAdmin=true;$('adminLogin').hidden=true;$('adminContent').hidden=false;$('cloudStatus').textContent=mode==='cloud'?'اتصال آنلاین فعال':'ذخیره‌سازی محلی این مرورگر';fillTextForm();renderAdminList()}
$('adminLogout').onclick=()=>{isAdmin=false;$('adminLogin').hidden=false;$('adminContent').hidden=true;$('localPin').value='';closeAdmin();if(cloud)cloud.auth.signOut();cloudSession=null};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.tab-panel').forEach(x=>x.classList.toggle('active',x.id==='tab-'+b.dataset.tab))});
$('cloudLoginToggle').onclick=()=>{$('cloudLogin').hidden=!$('cloudLogin').hidden};
function fillTextForm(){$('editSiteName').value=textSettings.siteName;$('editHeroTitle').value=textSettings.heroTitle;$('editHeroSubtitle').value=textSettings.heroSubtitle;$('editAbout').value=textSettings.about;$('editContact').value=textSettings.contact;$('editEmail').value=textSettings.email}
$('saveTexts').onclick=async()=>{textSettings={siteName:$('editSiteName').value.trim(),heroTitle:$('editHeroTitle').value.trim(),heroSubtitle:$('editHeroSubtitle').value.trim(),about:$('editAbout').value.trim(),contact:$('editContact').value.trim(),email:$('editEmail').value.trim()};saveJSON('museumTextSettings',textSettings);renderTexts();if(cloudSession)await cloudSaveSettings();notify('متن‌های سایت ذخیره شدند')};
$('cancelEdit').onclick=()=>{$('artForm').reset();$('artId').value='';pendingImage=null;$('filePreview').style.backgroundImage='';$('filePreview').textContent='پیش‌نمایش تصویر'};
let pendingImage=null;
$('artFile').onchange=e=>{const file=e.target.files[0];if(!file)return;if(!file.type.startsWith('image/')){notify('فقط فایل تصویری انتخاب کنید');return}pendingImage=file;$('filePreview').style.backgroundImage=`url(${URL.createObjectURL(file)})`;$('filePreview').textContent=''};
$('artForm').onsubmit=async e=>{e.preventDefault();const id=$('artId').value||'art-'+Date.now(),title=$('artTitle').value.trim(),description=$('artDescription').value.trim(),room=$('artRoom').value;if(!title){notify('عنوان اثر را وارد کنید');return}const wordCount=title.split(/\s+/).filter(Boolean).length;if(wordCount>3){notify('عنوان اثر باید بین ۱ تا ۳ کلمه باشد');return}let old=artworks.find(a=>a.id===id),item={id,title,description,room,order:old?.order??artworks.length+1};if(pendingImage){if(cloudSession){try{item.image_url=await cloudUploadImage(id,pendingImage)}catch(err){notify('آپلود آنلاین ناموفق بود: '+err.message);return}}else{await putBlob(id,pendingImage);item.blobKey=id}}else if(old){item.image_url=old.image_url||(old.file?new URL(old.file,document.baseURI).href:'');item.file=old.file;item.blobKey=old.blobKey}else{notify('برای اثر جدید یک تصویر انتخاب کنید');return}
 if(cloudSession){try{await cloudSaveArtwork(item)}catch(err){notify('ذخیره آنلاین ناموفق بود: '+err.message);return}}
 const idx=artworks.findIndex(a=>a.id===id);if(idx>=0)artworks[idx]=item;else artworks.push(item);persistArtworkMetadata();pendingImage=null;$('artForm').reset();$('artId').value='';$('filePreview').style.backgroundImage='';$('filePreview').textContent='پیش‌نمایش تصویر';await renderGallery();renderMuseumArt();notify('اثر با موفقیت ذخیره شد')};
function persistArtworkMetadata(){const edits={},custom=[];for(const a of artworks){if(a.id.startsWith('art-')||a.blobKey)custom.push(a);else edits[a.id]={title:a.title,description:a.description,room:a.room,order:a.order}}saveJSON('museumArtworkEdits',edits);saveJSON('museumCustomArtworks',custom);saveOrder()}
async function renderAdminList(){const list=$('artworkAdminList');if(!list)return;list.innerHTML='';for(const a of artworks){const src=await getArtworkSrc(a),row=document.createElement('div');row.className='admin-art-row';const im=document.createElement('img');im.src=src;const name=document.createElement('span');name.textContent=a.title;const edit=document.createElement('button');edit.textContent='ویرایش';edit.onclick=()=>{ $('artId').value=a.id;$('artTitle').value=a.title;$('artDescription').value=a.description||'';$('artRoom').value=a.room||'تالار نخست';$('filePreview').style.backgroundImage=src?`url(${src})`:'';$('filePreview').textContent='';document.querySelector('[data-tab="artworks"]').click();$('artTitle').focus()};const del=document.createElement('button');del.textContent='حذف';del.onclick=async()=>{if(!confirm('این اثر حذف شود؟'))return;if(cloudSession){try{await cloudDeleteArtwork(a)}catch(err){notify('حذف آنلاین ناموفق بود');return}}if(a.blobKey)await delBlob(a.blobKey);if((window.DEFAULT_ARTWORKS||[]).some(x=>x.id===a.id)){const gone=readJSON('museumDeletedArtworks',[]);if(!gone.includes(a.id))gone.push(a.id);saveJSON('museumDeletedArtworks',gone)}artworks=artworks.filter(x=>x.id!==a.id);persistArtworkMetadata();await renderGallery();renderMuseumArt();notify('اثر حذف شد')};row.append(im,name,edit,del);list.append(row)}}
$('resetOrder').onclick=()=>{artworks.sort((a,b)=>(a.order||0)-(b.order||0));localStorage.removeItem('museumArtworkOrder');renderGallery();notify('ترتیب اولیه بازگردانده شد')};
$('exportBackup').onclick=async()=>{const exportItems=[];for(const a of artworks){const src=await getArtworkSrc(a);let data=null;if(a.blobKey){const blob=await getBlob(a.blobKey);if(blob)data=await blobToDataURL(blob)}exportItems.push({...a,backupImage:data})}const payload={version:1,exportedAt:new Date().toISOString(),texts:textSettings,deleted:readJSON('museumDeletedArtworks',[]),artworks:exportItems};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'museum-backup.json');notify('نسخه پشتیبان آماده شد')};
function blobToDataURL(blob){return new Promise(res=>{const r=new FileReader();r.onload=()=>res(r.result);r.readAsDataURL(blob)})}
function downloadBlob(blob,name){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('importBackup').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Array.isArray(d.artworks))throw Error();textSettings={...defaultTexts,...d.texts};saveJSON('museumTextSettings',textSettings);saveJSON('museumDeletedArtworks',d.deleted|| (window.DEFAULT_ARTWORKS||[]).filter(base=>!(d.artworks||[]).some(a=>a.id===base.id)).map(a=>a.id));artworks=[];for(const a of d.artworks){if(a.backupImage){const blob=await(await fetch(a.backupImage)).blob();await putBlob(a.id,blob);a.blobKey=a.id;delete a.backupImage}artworks.push(a)}persistArtworkMetadata();renderTexts();await renderGallery();renderMuseumArt();notify('نسخه پشتیبان بازیابی شد')}catch{notify('فایل پشتیبان معتبر نیست')}e.target.value=''};

// Supabase: configured only when URL + anon key are supplied in config.js.
async function maybeLoadCloud(){if(!cloud)return;if(cloudSession){await loadCloudArtworks();return}const {data:rows,error}=await cloud.from('artworks').select('*').order('sort_order');if(!error&&rows?.length)await loadCloudArtworks()}
async function initCloud(){if(!config.supabaseUrl||!config.supabaseAnonKey||!/^https:\/\//.test(config.supabaseUrl))return;try{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';script.onload=async()=>{cloud=window.supabase.createClient(config.supabaseUrl,config.supabaseAnonKey);const {data}=await cloud.auth.getSession();cloudSession=data.session;if(appReady)await maybeLoadCloud();else cloudPending=true};script.onerror=()=>console.warn('Supabase SDK load failed');document.head.append(script)}catch(e){console.warn(e)}}
async function cloudLogin(){if(!cloud){notify('ابتدا آدرس و کلید Supabase را در config.js تنظیم کنید');return}const {data,error}=await cloud.auth.signInWithPassword({email:$('cloudEmail').value,password:$('cloudPassword').value});if(error){notify('ورود ناموفق: '+error.message);return}cloudSession=data.session;await loadCloudArtworks();unlockAdmin('cloud');notify('ورود آنلاین موفق بود')}
$('cloudLoginButton').onclick=cloudLogin;
async function loadCloudArtworks(){const {data,error}=await cloud.from('artworks').select('*').order('sort_order');if(error)throw error;if(data?.length){const remote=data.map(r=>({id:r.id,title:r.title,description:r.description,room:r.room,order:r.sort_order,image_url:r.image_url,is_deleted:r.is_deleted}));const deleted=new Set(remote.filter(a=>a.is_deleted).map(a=>a.id));const byId=new Map(remote.filter(a=>!a.is_deleted).map(a=>[a.id,a]));const built=(window.DEFAULT_ARTWORKS||[]).filter(a=>!deleted.has(a.id)).map(a=>byId.get(a.id)||a);const extras=remote.filter(a=>!a.is_deleted&&!(window.DEFAULT_ARTWORKS||[]).some(d=>d.id===a.id));artworks=built.concat(extras)}const {data:settings}=await cloud.from('site_settings').select('content').eq('id',1).maybeSingle();if(settings?.content)textSettings={...defaultTexts,...settings.content};renderTexts();await renderGallery();renderMuseumArt()}
async function cloudUploadImage(id,file){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('فرمت مجاز: JPG، PNG یا WebP');if(file.size>10*1024*1024)throw Error('حجم عکس باید کمتر از ۱۰ مگابایت باشد');const ext=(file.name.split('.').pop()||'jpg').toLowerCase(),path=id+'/'+Date.now()+'.'+ext;const {error}=await cloud.storage.from('artworks').upload(path,file,{upsert:true,contentType:file.type});if(error)throw error;const {data}=cloud.storage.from('artworks').getPublicUrl(path);return data.publicUrl}
async function cloudSaveArtwork(a){const row={id:a.id,title:a.title,description:a.description,room:a.room,sort_order:artworks.findIndex(x=>x.id===a.id)>=0?artworks.findIndex(x=>x.id===a.id):artworks.length,image_url:a.image_url,is_deleted:false};const {error}=await cloud.from('artworks').upsert(row);if(error)throw error}
async function cloudDeleteArtwork(a){const image=a.image_url||(a.file?new URL(a.file,document.baseURI).href:'');const {error}=await cloud.from('artworks').upsert({id:a.id,title:a.title,description:a.description||'',room:a.room||'تالار نخست',sort_order:a.order||0,image_url:image,is_deleted:true});if(error)throw error}
async function cloudSaveSettings(){const {error}=await cloud.from('site_settings').upsert({id:1,content:textSettings});if(error)throw error}
async function syncCloudOrder(){for(let i=0;i<artworks.length;i++){const {error}=await cloud.from('artworks').update({sort_order:i}).eq('id',artworks[i].id);if(error)throw error}}
initCloud().catch(e=>console.warn('Cloud setup:',e));

async function init(){await loadLocal();renderTexts();await renderGallery();renderMuseumArt();setScale(readJSON('museumScale',localStorage.getItem('museumSiteScale')||'100'));$('adminScale').value=$('siteScale').value}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeViewer();exitMuseum();closeAdmin()}});
init().then(()=>{appReady=true;if(cloudPending)maybeLoadCloud().catch(e=>console.warn('Cloud load:',e))}).catch(e=>{console.error(e);notify('خطا در بارگذاری گالری')});
})();