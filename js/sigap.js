/* SIGAP - logika aplikasi (peta Leaflet, filter, radius 2 km, popup, bottom sheet mobile) */

/* 1) Dijalankan segera (sebelum halaman tampil) agar tema & halaman peta tidak berkedip */
(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:'light';if(location.hash==='#peta')document.documentElement.classList.add('in-map')})()

/* 2) Aplikasi utama: dijalankan setelah seluruh HTML selesai dimuat */
document.addEventListener('DOMContentLoaded',function(){
(function(){
var RADIUS=2000;
var CLUSTER_OFF_ZOOM=15,CLUSTER_RADIUS=40; /* mulai zoom ini titik tidak digabung lagi; radius gabung (px), makin kecil makin jarang digabung */
var SUMBER_DATA='Google Maps dan GADM (batas kecamatan)',TGL_DATA='November 2026';
var KEC={'Banjarmasin Barat':'#8b5cf6','Banjarmasin Selatan':'#3e9cfe','Banjarmasin Tengah':'#48f882','Banjarmasin Timur':'#e2dc38','Banjarmasin Utara':'#ef5911'};
var EARTH_R=6371000,RAD=Math.PI/180,LAT_DEG_PAD=0.025,LNG_DEG_PAD=0.03;
var $=function(id){return document.getElementById(id)};
function esc(s){return s==null?'':String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function debounce(fn,ms){var t;return function(){var ctx=this,args=arguments;clearTimeout(t);t=setTimeout(function(){fn.apply(ctx,args)},ms)}}
function throttle(fn,ms){var last=0,timer;return function(){var now=Date.now(),ctx=this,args=arguments,rem=ms-(now-last);if(rem<=0){clearTimeout(timer);last=now;fn.apply(ctx,args)}else{clearTimeout(timer);timer=setTimeout(function(){last=Date.now();fn.apply(ctx,args)},rem)}}}
function haversine(lat1Rad,cos1,lng1Rad,b){var dLat=b.latRad-lat1Rad,dLng=b.lngRad-lng1Rad,s1=Math.sin(dLat*0.5),s2=Math.sin(dLng*0.5);return 2*EARTH_R*Math.asin(Math.min(1,Math.sqrt(s1*s1+cos1*b.cosLat*s2*s2)))}

/* ---- baca & pre-parsing data GeoJSON sekali saja ---- */
function catOf(it){var s=String(it.jenis||'').toLowerCase();
 if(s.indexOf('motor')>-1)return 'Motor'; if(s.indexOf('mobil')>-1)return 'Mobil';
 return it.brand==='Daihatsu'?'Mobil':'Motor'}
function addrOf(p){
 var nm=String(p['Nama Bengkel']||p['Nama bengkel']||'').trim(),v,k;
 if(typeof p.Alamat==='string'&&p.Alamat.trim())return p.Alamat.trim();
 for(k in p){v=p[k];if(/alamat|address|vicinity/i.test(k)&&typeof v==='string'&&v.trim()&&!/^https?:/i.test(v.trim()))return v.trim()}
 var best='',re=/\b(jl\.?|jalan|gg\.?|gang|kec\.?|kel\.?|kota|kalimantan selatan|kalsel)\b|\b70\d{3}\b/i;
 for(k in p){v=p[k];if(typeof v!=='string')continue;v=v.trim();
  if(v.length<12||v===nm||/^https?:/i.test(v)||/jam|buka|tutup|link|nama|jenis|brand/i.test(k))continue;
  if(re.test(v)&&v.length>best.length)best=v}
 return best}
var NEXT_ID=1;
function load(json,kind,sp){var out=[],feats=(json&&json.features)||[];
 for(var i=0;i<feats.length;i++){var f=feats[i],g=f.geometry;if(!g)continue;
  var c=g.type==='Point'?g.coordinates:g.coordinates[0];if(!c)continue;
  var lat=+c[1],lng=+c[0];if(isNaN(lat)||isNaN(lng))continue;
  var p=f.properties||{},latRad=lat*RAD,lngRad=lng*RAD,ratingNum=parseFloat(p.Rating);
  var it={id:NEXT_ID++,kind:kind,sp:sp,lat:lat,lng:lng,latRad:latRad,lngRad:lngRad,cosLat:Math.cos(latRad),ll:L.latLng(lat,lng),
   name:p['Nama Bengkel']||p['Nama bengkel']||'(tanpa nama)',jenis:p.Jenis,brand:p.Brand,rating:p.Rating,_rating:isFinite(ratingNum)?ratingNum:-1,
   n:p['Jumlah Perating'],addr:addrOf(p),link:p['Link Google Map']||p['Link Map'],jam:String(p['Jam Operasional']||'').trim(),dist:Infinity};
  it.cat=catOf(it);it.spr=/sparepart/i.test(it.jenis||'');
  it._sub=kind==='dealer'?('Dealer '+(it.brand||it.cat)):(it.spr?it.cat+' Sparepart':'Bengkel '+it.cat);
  it._rate=isFinite(ratingNum)?'\u2605 '+ratingNum.toFixed(1)+(it.n!=null?' ('+esc(it.n)+' ulasan)':''):'';
  it._search=(it.name+' '+(it.addr||'')+' '+(it.brand||'')).toLowerCase();
  out.push(it)}return out}
function pick(re,not){var k=Object.keys(window).filter(function(n){return /^json_/.test(n)&&re.test(n)&&!(not&&not.test(n))}).sort()[0];return k?window[k]:null}
var jDealer=pick(/dealer/i),jBengkel=pick(/bengkel/i,/tanpa/i),jTanpa=pick(/tanpa/i),jBatas=pick(/batas/i);
if(!(jBatas&&jBatas.features&&jBatas.features[0]&&jBatas.features[0].properties&&jBatas.features[0].properties.NAME_3))jBatas=pick(/gadm/i)||jBatas;
var dealers=load(jDealer,'dealer',false);
var seen={},bengkels=[];
/* bengkel yang sama ada di dua layer: yang pertama dipakai, tetapi kolom yang kosong (mis. alamat) dilengkapi dari layer kedua */
load(jBengkel,'bengkel').concat(load(jTanpa,'bengkel')).forEach(function(b){
 var k=b.name+'|'+b.lat.toFixed(5)+'|'+b.lng.toFixed(5),f=seen[k];
 if(f){['addr','link','jam','rating','n'].forEach(function(p){if(!f[p]&&b[p])f[p]=b[p]});
  if(f._rating<0&&b._rating>=0){f._rating=b._rating;f._rate=b._rate}
  f._search=(f.name+' '+(f.addr||'')+' '+(f.brand||'')).toLowerCase()}
 else{seen[k]=b;bengkels.push(b)}});
var noAddr=bengkels.filter(function(b){return !b.addr}).length;
if(noAddr)console.info('SIGAP: '+noAddr+' bengkel/toko tidak punya alamat di data.');
var hasSpr=bengkels.some(function(b){return b.spr});
var brands=dealers.map(function(d){return d.brand}).filter(function(b,i,a){return b&&a.indexOf(b)===i}).sort();
var miss=[];if(!jDealer)miss.push('Dealer');if(!jBengkel)miss.push('Bengkel');if(!jBatas)miss.push('Batas wilayah');

/* ---- peta (Canvas renderer + smooth fractional wheel zoom) ---- */
var map=L.map('map',{preferCanvas:true,renderer:L.canvas({padding:0.5}),zoomControl:false,maxZoom:19,minZoom:10,zoomSnap:0.25,zoomDelta:0.25,zoomAnimation:true,markerZoomAnimation:true,fadeAnimation:false,wheelDebounceTime:80,wheelPxPerZoomLevel:120});
L.control.zoom({position:'topleft'}).addTo(map);
map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
map.attributionControl.addAttribution('Batas wilayah &copy; GADM');
var GADM=jBatas;
/* warna basemap buatan untuk tiap tema */
var TH={
 light:{land:'#f6f9fb',edge:'#b9c8d6',kedge:'#8fa3b5',kfill:.3,road:'#fff',roadCase:'#d3dde6',water:'#cfe3f4',waterEdge:'#bcd6ec'},
 dark:{land:'#1b232b',edge:'#2f3943',kedge:'#46515c',kfill:.3,road:'#2f3943',roadCase:'#12181e',water:'#0e2230',waterEdge:'#143044'}
};
var themeName=document.documentElement.dataset.theme==='light'?'light':'dark';
function kecStyle(f){var c=KEC[f.properties.NAME_3]||'#888',t=TH[themeName];return{color:t.kedge,weight:1,fillColor:c,fillOpacity:t.kfill}}
/* basemap buatan sendiri (gaya terang ala Positron) dari data lokal, tanpa tile dari luar */
var baseLayer=L.geoJson(GADM,{interactive:false,style:{weight:1.2,fillOpacity:1}}).addTo(map);
/* opsional: layer jalan dan sungai otomatis ikut kalau ada variabel json_Jalan* / json_Sungai* di folder data/ */
var extras=[];
Object.keys(window).filter(function(n){return /^json_(jalan|sungai)/i.test(n)}).sort().forEach(function(n){
 var water=/sungai/i.test(n),g=window[n];
 if(!water)extras.push({role:'case',l:L.geoJson(g,{interactive:false}).addTo(map)});
 extras.push({role:water?'water':'road',l:L.geoJson(g,{interactive:false}).addTo(map)})});
function extraStyle(role,c){return function(f){var poly=f.geometry&&/Polygon/.test(f.geometry.type);
 if(role==='case')return{color:c.roadCase,weight:4,opacity:1,lineCap:'round'};
 if(role==='road')return{color:c.road,weight:2.2,opacity:1,lineCap:'round'};
 return poly?{color:c.waterEdge,weight:1,fillColor:c.water,fillOpacity:1}:{color:c.water,weight:5,opacity:1,lineCap:'round'}}}
var kec=L.geoJson(GADM,{
 style:kecStyle,
 onEachFeature:function(f,l){l.bindTooltip(esc(f.properties.NAME_3),{permanent:true,direction:'center',className:'kl'})}}).addTo(map);
function syncDistrictLabels(){var z=map.getZoom();map.getContainer().classList.toggle('nolbl',z<11.5||z>15)}
map.on('zoomstart',function(){map.getContainer().classList.add('nolbl')});
map.on('zoomend',throttle(syncDistrictLabels,60));
/* ---- tema terang / gelap ---- */
var SUN='<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
var MOON='<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
function applyTheme(t,save){
 themeName=t;var c=TH[t];
 document.documentElement.dataset.theme=t;
 baseLayer.setStyle({color:c.edge,fillColor:c.land});
 extras.forEach(function(e){e.l.setStyle(extraStyle(e.role,c))});
 kec.setStyle(kecStyle);
 $('thIcon').innerHTML=t==='dark'?SUN:MOON;$('thLbl').textContent=t==='dark'?'Mode terang':'Mode gelap';
 $('theme').setAttribute('aria-label',t==='dark'?'Ganti ke mode terang':'Ganti ke mode gelap');
 if(save)try{localStorage.setItem('theme',t)}catch(e){}}
function toggleTheme(){applyTheme(themeName==='dark'?'light':'dark',true)}
$('theme').onclick=toggleTheme;
applyTheme(themeName,false);
$('dlg').innerHTML=Object.keys(KEC).map(function(k){return '<div class="lg"><i class="sw" style="background:'+KEC[k]+';opacity:.7"></i>'+k+'</div>'}).join('');
$('tgDist').onchange=function(){this.checked?map.addLayer(kec):map.removeLayer(kec)};

var MQ=window.matchMedia('(max-width:860px)'),SH=0,sheetState='half';
function snaps(){var H=$('work').clientHeight||innerHeight-60;return{peek:($('side').querySelector('.sd-head').offsetHeight||52),half:Math.round(H*.5),full:Math.round(H*.9)}}
function setSheet(st){var w=$('work');if(!MQ.matches){SH=0;w.style.removeProperty('--sh');return}
 sheetState=st;SH=snaps()[st];if(st==='peek')$('side').scrollTop=0;w.style.setProperty('--sh',SH+'px');$('side').dataset.state=st}
(function(){var h=$('side').querySelector('.sd-head'),w=$('work'),y0=null,h0=0,t0=0,moved=false,dragSnaps=null,rafId=0;
 h.addEventListener('pointerdown',function(e){if(!MQ.matches)return;y0=e.clientY;h0=SH;t0=e.timeStamp;moved=false;dragSnaps=snaps();try{h.setPointerCapture(e.pointerId)}catch(_){}w.classList.add('drag')});
 h.addEventListener('pointermove',function(e){if(y0==null)return;var dy=y0-e.clientY;if(Math.abs(dy)>5)moved=true;SH=Math.max(dragSnaps.peek,Math.min(dragSnaps.full,h0+dy));
  if(!rafId)rafId=requestAnimationFrame(function(){rafId=0;w.style.setProperty('--sh',SH+'px')})});
 function end(e){if(y0==null)return;if(rafId){cancelAnimationFrame(rafId);rafId=0}w.classList.remove('drag');var s=dragSnaps||snaps(),v=(y0-e.clientY)/Math.max(1,e.timeStamp-t0);y0=null;dragSnaps=null;
  if(!moved){setSheet(sheetState==='peek'?'half':'peek');return}
  var tgt=SH+v*180,best='half',bd=1e9;['peek','half','full'].forEach(function(k){var d=Math.abs(s[k]-tgt);if(d<bd){bd=d;best=k}});setSheet(best)}
 h.addEventListener('pointerup',end);h.addEventListener('pointercancel',end)})();
setSheet('half');
if(MQ.addEventListener)MQ.addEventListener('change',function(){setSheet(sheetState)});else MQ.addListener(function(){setSheet(sheetState)});
window.addEventListener('resize',debounce(function(){setSheet(sheetState)},100));
function pad(){return innerWidth>860?{paddingTopLeft:[260,60],paddingBottomRight:[30,30]}:{paddingTopLeft:[135,20],paddingBottomRight:[20,SH+12]}}
function hpad(){return innerWidth>860?{paddingTopLeft:[40,50],paddingBottomRight:[40,30]}:{paddingTopLeft:[36,20],paddingBottomRight:[16,SH+10]}}
function home(fly){var b=kec.getBounds();if(!b.isValid())map.setView([-3.32,114.59],12);else if(fly)map.flyToBounds(b,L.extend({duration:.55,easeLinearity:.25},hpad()));else map.fitBounds(b,hpad())}
home();

/* ---- state & persistent layer groups ---- */
var S={mode:'dealer',cat:'all',sp:'all',br:'all',r:'all',q:'',sort:'name',sel:null,circle:null,radiusAll:[]};
var cur=[],me=null,meLayer=null,lastClusterSig='',selectTimer=0,selectOpenFn=null,focusMoveFn=null;
var TITLE={dealer:'Dealer',bengkel:'Bengkel',radius:'Dealer Dan Bengkel Radius 2 Km'};

var BRAND_ICON={'Honda':'markers/honda.jpeg?v=2','Yamaha':'markers/yamaha.png?v=2','Daihatsu':'markers/daihatsu.jpeg?v=2'};
var BENGKEL_ICON={'Motor':'markers/motor.jpeg?v=2','Mobil':'markers/mobil.png?v=2','Mobil Sparepart':'markers/sparepart.png?v=2'};
var ICON_CACHE={},ME_ICON=L.divIcon({className:'',html:'<i class="me"></i>',iconSize:[20,20],iconAnchor:[10,10]});
function getFallbackIcon(it,st){
 if(it.kind==='dealer'){var pk='pin:'+st;if(!ICON_CACHE[pk])ICON_CACHE[pk]=L.divIcon({className:'',html:'<i class="pin '+st+'"></i>',iconSize:[24,24],iconAnchor:[12,25]});return ICON_CACHE[pk]}
 var dc='dot '+(it.spr?'spr':'sp')+(it.cat==='Motor'?' mtr':''),fk='dot:'+dc;
 if(!ICON_CACHE[fk])ICON_CACHE[fk]=L.divIcon({className:'',html:'<i class="'+dc+'"></i>',iconSize:[20,20],iconAnchor:[10,10]});return ICON_CACHE[fk]}
function getIcon(it,st){
 if(it.kind==='dealer'){var src=BRAND_ICON[it.brand];
  if(src&&st!=='sel'){var dk='d:'+it.brand+':'+st;if(!ICON_CACHE[dk]){var sz=st==='dim'?22:26;ICON_CACHE[dk]=L.icon({iconUrl:src,iconSize:[sz,sz],iconAnchor:[sz/2,sz/2],className:st==='dim'?'bi dim-img':'bi'})}return ICON_CACHE[dk]}
  return getFallbackIcon(it,st)}
 var bkey=it.cat+(it.spr?' Sparepart':''),bi=BENGKEL_ICON[bkey];
 if(bi){var bk='b:'+bkey;if(!ICON_CACHE[bk])ICON_CACHE[bk]=L.icon({iconUrl:bi,iconSize:[22,22],iconAnchor:[11,11],className:'bi sm'});return ICON_CACHE[bk]}
 return getFallbackIcon(it,st)}
function km(m){return (m/1000).toFixed(2)+' km'}
function rate(it){return it._rate||''}
function sub(it){return it.kind==='me'?'Titik pusat radius':(it._sub||'')}
var DAYS=/senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad/i;
function jamHtml(it){
 var t=String(it.jam||'').replace(/\r/g,'').trim();if(!t)return '';
 var rows;
 if(it.kind==='dealer'||DAYS.test(t)){
  t=t.replace(/\s*[;|]\s*/g,'\n').replace(/([\d,.)])\s*(?=(?:Minggu|Ahad)\b)/gi,'$1\n');
  rows=t.split(/\n+/).map(function(l){l=l.trim().replace(/[,;]\s*$/,'');var m=l.match(/^([^:]+?)\s*:\s*(.+)$/);return m?[m[1],m[2]]:[null,l]}).filter(function(r){return r[1]});
 }else rows=[['Senin - Sabtu',t],['Minggu','Libur']];
 return '<div class="jam"><span class="jh">Jam operasional</span><div class="g">'+rows.map(function(r){return r[0]?'<span>'+esc(r[0])+':</span><span>'+esc(r[1])+'</span>':'<span class="one">'+esc(r[1])+'</span>'}).join('')+'</div></div>'}
function popup(it){
 var h='<div class="pp"><b>'+esc(it.name)+'</b><div class="sub">'+esc(sub(it))+'</div>';
 var r=rate(it);if(r)h+='<p>'+r+'</p>';
 h+=jamHtml(it);
 if(it.dist!=null&&isFinite(it.dist)&&S.mode==='radius'&&it.kind==='bengkel')h+='<p>'+km(it.dist)+' dari dealer terpilih</p>';
 if(it.addr)h+='<p>'+esc(it.addr)+'</p>';
 if(/^https?:\/\//i.test(it.link||''))h+='<p><a href="'+esc(it.link)+'" target="_blank" rel="noopener">Buka di Google Maps</a></p>';
 h+='<p><a href="https://www.google.com/maps/dir/?api=1&amp;destination='+it.lat+','+it.lng+'" target="_blank" rel="noopener">Petunjuk arah</a></p>';
 if(it===S.sel)h+='<button class="btn" onclick="resetRadius()">Reset / Pilih Dealer Lain</button>';
 return h+'</div>'}

var dealerLayer=L.layerGroup(),radiusBengkelLayer=L.layerGroup();
var bengkelClusterLayer=L.markerClusterGroup({showCoverageOnHover:false,maxClusterRadius:CLUSTER_RADIUS,disableClusteringAtZoom:CLUSTER_OFF_ZOOM,spiderfyOnMaxZoom:false,animate:false,animateAddingMarkers:false,chunkedLoading:true,
 iconCreateFunction:function(c){return L.divIcon({html:'<b>'+c.getChildCount()+'</b>',className:'mc',iconSize:[34,34]})}});
var radiusCircle=L.circle([-3.32,114.59],{radius:RADIUS,color:'#d49a06',weight:2.5,dashArray:'7 7',fillColor:'#facc15',fillOpacity:.12,interactive:false});
function createMarker(it){
 var mk=L.marker(it.ll,{icon:getIcon(it,''),zIndexOffset:0,riseOnHover:true});
 mk.on('add',function(){var el=mk._icon;if(el&&el.tagName==='IMG'&&!el._errBound){el._errBound=true;el.addEventListener('error',function(){mk.setIcon(getFallbackIcon(it,it._st||''))},{once:true})}});
 if(it.kind==='dealer'){it._st='';it._role='popup';mk.bindPopup(function(){return popup(it)},{maxWidth:270});mk.on('click',function(){if(S.mode==='radius'&&it!==S.sel)select(it)})}
 else mk.bindPopup(function(){return popup(it)},{maxWidth:270});
 it.m=mk;return mk}
dealers.forEach(createMarker);bengkels.forEach(createMarker);
function syncDealerMarker(d){
 var isRad=S.mode==='radius',st=isRad?(d===S.sel?'sel':(S.sel?'dim':'')):'',role=(isRad&&d!==S.sel)?'select':'popup',mk=d.m;
 if(d._st!==st){d._st=st;mk.setIcon(getIcon(d,st));mk.setZIndexOffset(st==='sel'?1000:0)}
 if(d._role!==role){d._role=role;
  if(role==='select'){if(mk.getPopup())mk.unbindPopup();if(!mk.getTooltip())mk.bindTooltip(esc(d.name),{direction:'top',offset:[0,-24]})}
  else{if(mk.getTooltip())mk.unbindTooltip();if(!mk.getPopup())mk.bindPopup(function(){return popup(d)},{maxWidth:270})}}}
function syncLayerGroup(group,targetItems){
 var nextSet=new Set(),toAdd=[],i;
 for(i=0;i<targetItems.length;i++){var mk=targetItems[i].m;nextSet.add(mk);if(!group.hasLayer(mk))toAdd.push(mk)}
 var existing=group.getLayers();
 for(i=0;i<existing.length;i++){if(!nextSet.has(existing[i]))group.removeLayer(existing[i])}
 for(i=0;i<toAdd.length;i++)group.addLayer(toAdd[i])}

/* ---- data aktif menurut mode & filter ---- */
function baseSet(){
 if(S.mode==='bengkel')return bengkels;
 if(S.mode==='radius'&&S.sel)return S.radiusAll;
 return dealers}
function computePanelData(base,showSp){
 var q=S.q.trim().toLowerCase(),hasQ=!!q,dl=base===dealers,brCounts={all:0},catCounts={all:0,Mobil:0,Motor:0},spCounts={all:0,bengkel:0,spr:0},n4=0,filtered=[];
 if(dl){for(var bi=0;bi<brands.length;bi++)brCounts[brands[bi]]=0}
 for(var i=0;i<base.length;i++){var it=base[i];if(hasQ&&it._search.indexOf(q)<0)continue;
  var mRating=S.r==='all'||it._rating>=4,mCat=S.cat==='all'||it.cat===S.cat,mBr=it.kind!=='dealer'||S.br==='all'||it.brand===S.br,mSp=it.kind==='dealer'||S.sp==='all'||(S.sp==='spr')===it.spr;
  if(dl){if(mRating&&mCat&&mSp){brCounts.all++;if(it.brand&&brCounts[it.brand]!==undefined)brCounts[it.brand]++}}
  else{if(mRating&&mBr&&mSp){catCounts.all++;if(it.cat==='Mobil')catCounts.Mobil++;else if(it.cat==='Motor')catCounts.Motor++}}
  if(mCat&&mBr&&mSp&&it._rating>=4)n4++;
  if(showSp&&hasSpr&&mRating&&mCat&&mBr){spCounts.all++;if(it.spr)spCounts.spr++;else spCounts.bengkel++}
  if(mRating&&mCat&&mBr&&mSp)filtered.push(it)}
 return{dl:dl,brCounts:brCounts,catCounts:catCounts,spCounts:spCounts,n4:n4,list:filtered}}
function sorter(){
 var rs=S.sel&&S.mode==='radius';
 if(S.sort==='dist'&&!rs)S.sort='name';
 if(S.sort==='dist')return function(a,b){return a.dist-b.dist};
 if(S.sort==='rating')return function(a,b){return ((b._rating>0?b._rating:0)-(a._rating>0?a._rating:0))||byName(a,b)};
 if(S.sort==='near'&&me)return function(a,b){return me.distanceTo(a.ll)-me.distanceTo(b.ll)};
 return byName}
function byName(a,b){return a.name.localeCompare(b.name)}

function draw(opts){
 var radiusSel=!!(S.mode==='radius'&&S.sel),showSp=S.mode==='bengkel'||radiusSel,base=baseSet();
 var data=computePanelData(base,showSp),list=data.list.sort(sorter());
 cur=list;
 if(!opts||!opts.sortOnly){
  if(S.mode==='bengkel'){
   if(map.hasLayer(dealerLayer))map.removeLayer(dealerLayer);if(map.hasLayer(radiusBengkelLayer))map.removeLayer(radiusBengkelLayer);
   if(map.hasLayer(radiusCircle))map.removeLayer(radiusCircle);S.circle=null;
   var sig=list.map(function(it){return it.id}).join(',');
   if(!map.hasLayer(bengkelClusterLayer))map.addLayer(bengkelClusterLayer);
   if(sig!==lastClusterSig){lastClusterSig=sig;bengkelClusterLayer.clearLayers();if(list.length)bengkelClusterLayer.addLayers(list.map(function(it){return it.m}))}
  }else if(radiusSel){
   if(map.hasLayer(bengkelClusterLayer))map.removeLayer(bengkelClusterLayer);
   if(!map.hasLayer(dealerLayer))map.addLayer(dealerLayer);if(!map.hasLayer(radiusBengkelLayer))map.addLayer(radiusBengkelLayer);
   for(var i=0;i<dealers.length;i++)syncDealerMarker(dealers[i]);
   syncLayerGroup(dealerLayer,dealers);syncLayerGroup(radiusBengkelLayer,list);
   radiusCircle.setLatLng(S.sel.ll);if(!map.hasLayer(radiusCircle))radiusCircle.addTo(map);S.circle=radiusCircle;
  }else{
   if(map.hasLayer(bengkelClusterLayer))map.removeLayer(bengkelClusterLayer);if(map.hasLayer(radiusBengkelLayer))map.removeLayer(radiusBengkelLayer);
   if(map.hasLayer(radiusCircle))map.removeLayer(radiusCircle);S.circle=null;
   if(!map.hasLayer(dealerLayer))map.addLayer(dealerLayer);
   for(var j=0;j<list.length;j++)syncDealerMarker(list[j]);syncLayerGroup(dealerLayer,list);
  }
 }
 panel(data,radiusSel,showSp)}

function panel(data,radiusSel,showSp){
 $('ptitle').textContent=radiusSel?'Bengkel Radius 2 Km':TITLE[S.mode];
 var od=$('sort').querySelector('[value=dist]');od.hidden=od.disabled=!radiusSel;od.textContent='Jarak Terdekat Dari Pusat';var on=$('sort').querySelector('[value=near]');on.hidden=radiusSel;
 $('sort').value=S.sort;
 $('pcount').textContent=cur.length+' lokasi';
 var hint=$('hint'),sel=$('sel');
 hint.hidden=!(S.mode==='radius'&&!S.sel);$('useMe').hidden=!(S.mode==='radius'&&!(S.sel&&S.sel.kind==='me'));
 hint.textContent='Pilih satu dealer dari peta atau daftar ini untuk melihat bengkel dalam radius 2 km.';
 sel.hidden=!radiusSel;
 if(radiusSel)sel.innerHTML='<small>'+(S.sel.kind==='me'?'Pusat radius':'Dealer terpilih')+'</small><b>'+esc(S.sel.name)+'</b><span>'+esc(sub(S.sel))+'</span>'+'<button class="btn2" id="rst">'+(S.sel.kind==='me'?'Pilih dealer':'Pilih dealer lain')+'</button>';
 function chip(k,v,label,n){return '<button class="chip" data-k="'+k+'" data-v="'+v+'" aria-pressed="'+(S[k]===v)+'">'+label+'<i>'+n+'</i></button>'}
 var h=data.dl?'<div class="grp">'+chip('br','all','Semua',data.brCounts.all)+brands.map(function(b){return chip('br',b,esc(b),data.brCounts[b]||0)}).join('')+'</div>'
  :'<div class="grp">'+chip('cat','all','Semua',data.catCounts.all)+chip('cat','Mobil','Mobil',data.catCounts.Mobil)+chip('cat','Motor','Motor',data.catCounts.Motor)+'</div>';
 h=h.slice(0,-6)+chip('r','4','\u2605 4,0 ke atas',data.n4)+'</div>';
 if(showSp&&hasSpr)h+='<div class="grp">'+chip('sp','all','Semua',data.spCounts.all)+chip('sp','bengkel','Bengkel',data.spCounts.bengkel)+chip('sp','spr','Toko sparepart',data.spCounts.spr)+'</div>';
 $('chips').innerHTML=h;
 var meLatRad=me?me.lat*RAD:0,meLngRad=me?me.lng*RAD:0,meCos=me?Math.cos(meLatRad):0;
 if(cur.length){var cards=new Array(cur.length);for(var i=0;i<cur.length;i++){var it=cur[i],r=rate(it),dd=radiusSel?it.dist:(me?haversine(meLatRad,meCos,meLngRad,it):null),m=it.kind==='dealer'?(it.brand||it.cat):sub(it);
  cards[i]='<button class="card" data-i="'+i+'"><span class="top"><span class="nm">'+esc(it.name)+'</span>'+(dd!=null?'<span class="km">'+km(dd)+'</span>':'')+'</span><span class="mt">'+esc(m)+(r?'  '+r:'')+'</span></button>'}
  $('list').innerHTML=cards.join('')}
 else $('list').innerHTML='<div class="empty">'+(radiusSel?'Tidak ada bengkel dalam radius 2 km dengan filter ini.':'Tidak ada data dengan filter ini.')+'</div>'}

/* ---- aksi ---- */
function clearPendingSelect(){if(selectTimer){clearTimeout(selectTimer);selectTimer=0}if(selectOpenFn){map.off('moveend',selectOpenFn);selectOpenFn=null}}
function select(d){
 clearPendingSelect();
 S.sel=d;S.sort='dist';S.cat='all';S.sp='all';S.br='all';S.r='all';S.q='';$('q').value='';
 var dLat=d.lat!=null?d.lat:d.ll.lat,dLng=d.lng!=null?d.lng:d.ll.lng,dLatRad=d.latRad!=null?d.latRad:dLat*RAD,dLngRad=d.lngRad!=null?d.lngRad:dLng*RAD,dCos=d.cosLat!=null?d.cosLat:Math.cos(dLatRad);
 var nearList=[];
 for(var i=0;i<bengkels.length;i++){var b=bengkels[i];if(Math.abs(b.lat-dLat)>LAT_DEG_PAD||Math.abs(b.lng-dLng)>LNG_DEG_PAD){b.dist=Infinity;continue}
  var dist=haversine(dLatRad,dCos,dLngRad,b);b.dist=dist;if(dist<=RADIUS)nearList.push(b)}
 S.radiusAll=nearList;
 map.closePopup();draw();
 var done=false;selectOpenFn=function(){if(done)return;done=true;clearPendingSelect();if(d.m)d.m.openPopup()};
 map.once('moveend',selectOpenFn);selectTimer=setTimeout(selectOpenFn,800);
 map.flyToBounds(S.circle.getBounds(),L.extend({duration:.55,easeLinearity:.25},pad()))}
function reset(){clearPendingSelect();S.sel=null;S.radiusAll=[];if(S.sort==='dist')S.sort='name';S.cat='all';S.sp='all';S.br='all';S.r='all';map.closePopup();draw();home(true)}
window.resetRadius=reset;
function setMode(m){
 clearPendingSelect();S.mode=m;S.cat='all';S.sp='all';S.br='all';S.r='all';S.q='';$('q').value='';S.sel=null;S.radiusAll=[];map.closePopup();
 document.body.dataset.mode=m;
 document.querySelectorAll('#rail button[data-m]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.m===m)});
 draw();home(true)}
function focusIt(it){
 if(S.mode==='radius'&&it.kind==='dealer'&&it!==S.sel){select(it);return}
 if(focusMoveFn){map.off('moveend',focusMoveFn);focusMoveFn=null}
 var open=function(){focusMoveFn=null;it.m.openPopup()};
 if(S.mode==='bengkel'){map.flyTo(it.ll,Math.max(map.getZoom(),17),{duration:.45,easeLinearity:.25});bengkelClusterLayer.zoomToShowLayer(it.m,open)}
 else{focusMoveFn=open;map.once('moveend',focusMoveFn);map.flyTo(it.ll,Math.max(map.getZoom(),16),{duration:.45,easeLinearity:.25})}}

document.querySelectorAll('#rail button[data-m]').forEach(function(b){b.onclick=function(){setMode(b.dataset.m)}});
$('chips').onclick=function(e){var b=e.target.closest('.chip');if(!b)return;var k=b.dataset.k,v=b.dataset.v;S[k]=(k==='r'&&S.r===v)?'all':v;map.closePopup();draw()};
$('list').onclick=function(e){var c=e.target.closest('.card');if(c){if(MQ.matches)setSheet('peek');focusIt(cur[+c.dataset.i])}};
$('sel').onclick=function(e){if(e.target.id==='rst')reset()};

function say(t){var e=$('err');e.hidden=!t;e.textContent=t||''}
function locate(cb){
 if(!navigator.geolocation){say('Browser tidak mendukung lokasi.');return}
 say('Mencari lokasi...');
 navigator.geolocation.getCurrentPosition(function(p){
  var ll=L.latLng(p.coords.latitude,p.coords.longitude);
  if(!kec.getBounds().pad(.3).contains(ll)){me=null;say('Lokasi kamu berada di luar area peta Banjarmasin.');return}
  me=ll;if(!meLayer){meLayer=L.marker(me,{icon:ME_ICON,interactive:false,zIndexOffset:500}).addTo(map)}
  else{meLayer.setLatLng(me);if(!map.hasLayer(meLayer))meLayer.addTo(map)}
  $('sort').querySelector('[value=near]').disabled=false;say('');$('loc').querySelector('span').textContent='Perbarui lokasi saya';cb()
 },function(){say('Lokasi tidak bisa diakses. Izinkan akses lokasi, dan buka peta lewat HTTPS atau localhost.')},{enableHighAccuracy:true,timeout:10000})}
$('loc').onclick=function(){locate(function(){S.sort=(S.sel&&S.mode==='radius')?'dist':'near';$('sort').value=S.sort;map.flyTo(me,15,{duration:.45});draw({sortOnly:true})})};
$('useMe').onclick=function(){if(MQ.matches)setSheet('peek');var go=function(){select({kind:'me',name:'Lokasi saya',ll:me,lat:me.lat,lng:me.lng,addr:'',m:null})};me?go():locate(go)};
$('sort').onchange=function(){S.sort=this.value;draw({sortOnly:true})};
var qt;$('q').oninput=function(){var v=this.value;clearTimeout(qt);qt=setTimeout(function(){S.q=v;draw()},180)};
$('lgd').innerHTML='<p>Dealer</p>'+Object.keys(BRAND_ICON).map(function(b){return '<div class="lg"><img class="bi" width="20" height="20" style="width:20px;height:20px;border-width:1px" src="'+BRAND_ICON[b]+'" alt="" onerror="this.remove()">'+esc(b)+'</div>'}).join('');
var LBL={'Motor':'Bengkel motor','Mobil':'Bengkel mobil','Mobil Sparepart':'Toko sparepart','Motor Sparepart':'Toko sparepart motor'};
$('lgbk').innerHTML=Object.keys(BENGKEL_ICON).map(function(k){return '<div class="lg"><img class="bi" width="20" height="20" style="width:20px;height:20px;border-width:1px" src="'+BENGKEL_ICON[k]+'" alt="" onerror="this.remove()">'+(LBL[k]||k)+'</div>'}).join('');
$('src').textContent='Sumber data: '+SUMBER_DATA+'. Diperbarui: '+TGL_DATA+'.';
if(miss.length)say('Data gagal dimuat: '+miss.join(', ')+'. Pastikan folder data/ lengkap dan buka peta lewat server.');
/* ---- landing page: #peta = tampilan peta, selain itu = beranda ---- */
$('lbr').innerHTML=Object.keys(BRAND_ICON).map(function(b){return '<img width="22" height="22" src="'+BRAND_ICON[b]+'" alt="'+esc(b)+'" title="'+esc(b)+'" onerror="this.remove()">'}).join('');
function navSync(){var h=location.hash,cur=h==='#peta'?'peta':(h==='#cara-kerja'?'cara':'home');
 document.querySelectorAll('#nav a[data-nav]').forEach(function(a){if(a.dataset.nav===cur)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})}
function fmtJam(it){var t=String(it.jam||'').trim();return(t&&t.length<=24&&!DAYS.test(t)&&t.indexOf('\n')<0)?t.replace(/\s*-\s*/,'\u2013'):''}
function sample(){
 if(dealers.length)$('sDealer').textContent=dealers.length;
 if(bengkels.length)$('sBengkel').textContent=bengkels.length;
 var best=null;
 for(var i=0;i<dealers.length&&!best;i++){var d=dealers[i],near=[];
  for(var j=0;j<bengkels.length;j++){var b=bengkels[j];if(b.spr||Math.abs(b.lat-d.lat)>LAT_DEG_PAD||Math.abs(b.lng-d.lng)>LNG_DEG_PAD)continue;
   var dist=haversine(d.latRad,d.cosLat,d.lngRad,b);if(dist<=RADIUS)near.push({b:b,d:dist})}
  if(near.length>=3){near.sort(function(a,b){return a.d-b.d});best={d:d,n:near.slice(0,3)}}}
 if(!best)return;
 $('resTitle').textContent='Bengkel terdekat dari '+best.d.name;
 $('hvDealer').textContent=best.d.name;
 function meta(x){var r=x.b._rating,j=fmtJam(x.b);return (r>=0?'\u2605 '+r.toFixed(1):'')+(j?(r>=0?' \u00b7 ':'')+j:'')}
 $('res').innerHTML=best.n.map(function(x){var m=meta(x);
  return '<article class="rc"><div class="rc-bar"></div><div class="rc-body"><div class="rc-top"><span>'+esc(x.b.name)+'</span><span class="rc-km">'+km(x.d)+'</span></div><div class="rc-m">Bengkel '+esc(x.b.cat)+'</div>'+(m?'<div class="rc-m">'+m+'</div>':'')+'</div></article>'}).join('');
 var f=best.n[0],fm=meta(f);$('hvName').textContent=f.b.name;$('hvMeta').textContent=km(f.d)+(fm?' \u00b7 '+fm:'')}
function sync(){var m=location.hash==='#peta';document.documentElement.classList.toggle('in-map',m);
 var w=$('work');if(w)w.inert=!m;
 $('home').inert=m;navSync();if(m)setTimeout(function(){map.invalidateSize();if(!sync.fit){sync.fit=1;home(false)}},60)}
window.addEventListener('hashchange',sync);sync();sample();
/* ---- jam operasional dari data/jam_operasional.csv (opsional, tanpa ekspor ulang QGIS) ---- */
var JAM_FILE='data/jam_operasional.csv';
function norm(s){return String(s||'').toLowerCase().replace(/\s+/g,' ').trim()}
function parseCSV(t){t=t.replace(/^\uFEFF/,'');var d=(t.split('\n')[0].indexOf(';')>-1)?';':',',rows=[],row=[],f='',q=false;
 for(var i=0;i<t.length;i++){var c=t[i];
  if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
  else if(c==='"')q=true;
  else if(c===d){row.push(f);f=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';rows.push(row);row=[]}
  else f+=c}
 if(f||row.length){row.push(f);rows.push(row)}return rows}
function loadJam(){
 if(typeof fetch!=='function')return;
 fetch(JAM_FILE,{cache:'no-cache'}).then(function(r){return r.ok?r.text():''}).then(function(t){
  if(!t)return;var rows=parseCSV(t),h=rows.shift().map(norm),ni=h.indexOf('nama'),ji=h.indexOf('jam');
  if(ni<0||ji<0){say('jam_operasional.csv harus punya kolom Nama dan Jam.');return}
  var m={};rows.forEach(function(r){if(r[ni]&&r[ji]&&r[ji].trim())m[norm(r[ni])]=r[ji].trim()});
  for(var i=0;i<dealers.length;i++)dealers[i].jam=m[norm(dealers[i].name)]||dealers[i].jam||'';
  for(var j=0;j<bengkels.length;j++)bengkels[j].jam=m[norm(bengkels[j].name)]||bengkels[j].jam||'';
  sample()
 }).catch(function(){})}
loadJam();
/* buka index.html?template untuk mengunduh daftar nama sebagai template CSV */
if(/[?&]template\b/.test(location.search)){
 var seenN={},rowsT=['Nama;Jenis;Jam'];
 dealers.concat(bengkels).forEach(function(it){var k=norm(it.name);if(seenN[k])return;seenN[k]=1;
  rowsT.push('"'+it.name.replace(/"/g,'""')+'";'+(it.kind==='dealer'?'Dealer':sub(it))+';')});
 var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+rowsT.join('\r\n')],{type:'text/csv;charset=utf-8'}));
 a.download='jam_operasional.csv';document.body.appendChild(a);a.click();a.remove()}
draw();
})();
});
