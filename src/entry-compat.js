// Preserve old projection URLs when upgrading the development branch.
const p=new URLSearchParams(location.search);
if(p.get('player')==='1'||p.get('projection')==='1')location.replace('./legacy.html'+location.search+location.hash);
else if('serviceWorker' in navigator&&window.isSecureContext)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline cache unavailable',e)),{once:true});
