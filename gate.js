'use strict';
(() => {
  // 防止刚切换 HTTPS 时，旧的边缘缓存仍直接返回 HTTP 首页。
  if(location.protocol==='http:'&&['jhforever.love','www.jhforever.love','cinesigil0.github.io'].includes(location.hostname)){
    location.replace('https://jhforever.love/');
    return;
  }
  const form=document.querySelector('form'), field=document.getElementById('pass');
  const status=document.getElementById('status'), btn=form.querySelector('button');
  const message=(text,error=false)=>{
    status.textContent=text;
    status.classList.toggle('error',error);
  };
  async function derive(value){
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(value.trim()),'PBKDF2',false,['deriveKey']);
    const salt=Uint8Array.from('6077ff627db0077d4e4e0bbb5e136adb'.match(/../g),pair=>parseInt(pair,16));
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:1200000},material,{name:'AES-GCM',length:256},false,['decrypt']);
  }
  const boxes=new Map();
  let retryAfter=0;
  const options={credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'};
  function decrypt(key,name,data){
    return crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:new TextEncoder().encode(name)},key,data.subarray(12));
  }
  async function readBox(key,name,pack){
    if(pack && Date.now()>retryAfter){
      try{
        const [file,offset,size]=pack;
        if(!boxes.has(file)){
          const task=fetch('https://jhforever-media.pages.dev/'+file,{...options,signal:AbortSignal.timeout(12000)})
            .then(r=>{if(!r.ok)throw Error('cdn');return r.arrayBuffer()});
          boxes.set(file,task);
          if(boxes.size>12)boxes.delete(boxes.keys().next().value);
        }
        const contents=await boxes.get(file);
        return await decrypt(key,name,new Uint8Array(contents,offset,size));
      }catch{
        retryAfter=Date.now()+60000;
        boxes.clear();
      }
    }
    const response=await fetch(name,options);
    if(!response.ok)throw Error('network');
    return decrypt(key,name,new Uint8Array(await response.arrayBuffer()));
  }
  function mountAssets(key,assets){
    const urls=new Map(),inflight=new Map();
    async function getURL(path){
      if(!Object.hasOwn(assets,path))throw Error('media');
      if(urls.has(path)){
        const url=urls.get(path);urls.delete(path);urls.set(path,url);return url;
      }
      if(inflight.has(path))return inflight.get(path);
      const [name,type,pack]=assets[path];
      const load=readBox(key,name,pack).then(data=>{
        const url=URL.createObjectURL(new Blob([data],{type}));
        urls.set(path,url);
        if(urls.size>90){
          const active=new Set([...document.querySelectorAll('img[src],video[src],audio[src]')].map(e=>e.src));
          for(const [p,src] of urls){
            if(urls.size<=72)break;
            if(src!==url&&!active.has(src)&&!assets[p][1].startsWith('audio/')){
              URL.revokeObjectURL(src);urls.delete(p);
            }
          }
        }
        return url;
      }).finally(()=>inflight.delete(path));
      inflight.set(path,load);
      return load;
    }
    window.getAssetURL=getURL;
    const visible=new IntersectionObserver(items=>{
      for(const {target:el,isIntersecting} of items){
        if(!isIntersecting)continue;
        visible.unobserve(el);
        const path=el.dataset.media;
        getURL(path).then(src=>{
          if(!el.isConnected)return;
          el.src=src;
          if(el.parentElement.matches('a[download]'))el.parentElement.href=src;
        }).catch(()=>{
          if(!el.isConnected)return;
          el.alt='加载失败，轻点重试';
          el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();visible.observe(el)},{once:true});
        });
      }
    },{rootMargin:'340px 0px'});
    function observe(node,add){
      if(node.nodeType!==1)return;
      const act=el=>add?visible.observe(el):visible.unobserve(el);
      if(node.matches('[data-media]'))act(node);
      node.querySelectorAll('[data-media]').forEach(act);
    }
    new MutationObserver(changes=>{
      for(const change of changes){
        if(change.type==='attributes')observe(change.target,true);
        else{
          change.removedNodes.forEach(node=>observe(node,false));
          change.addedNodes.forEach(node=>observe(node,true));
        }
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-media']});
  }
  async function unseal(value){
    if(btn.disabled)return;
    if(!window.isSecureContext||!window.crypto?.subtle||!window.DecompressionStream){
      message('请在新版 Safari 或 Chrome 中用安全链接打开。',true);return;
    }
    btn.disabled=true;field.value='';message('小狗正在拆蝴蝶结…');
    try{
      const key=await derive(value);
      const zipped=await readBox(key,'book.bin');
      const stream=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
      const book=await new Response(stream).json();
      mountAssets(key,book.assets);
      window.LOVE_DATA = book.chat;
      window.LOVE_ALBUM = book.album;
      window.LOVE_FACES = book.faceMap;
      document.title=book.title;
      document.querySelector('link[rel="stylesheet"]').remove();
      const style=document.createElement('style');
      style.textContent=book.css;document.head.append(style);
      document.body.className='';
      document.body.innerHTML=book.body;
      const script=document.createElement('script');
      script.src=URL.createObjectURL(new Blob([book.script],{type:'text/javascript'}));
      script.onload=()=>URL.revokeObjectURL(script.src);
      script.onerror=()=>{document.getElementById('loading').textContent='请用浏览器重新打开手帐。'};
      document.body.append(script);
    }catch(error){
      const wrong=error.name==='OperationError'||error.message==='format';
      message(wrong?'口令不对，再试一次吧。':'信还没送到，请检查网络后重试。',true);
      btn.disabled=false;
    }
  }
  form.addEventListener('submit',e=>{e.preventDefault();unseal(field.value)});

})();
