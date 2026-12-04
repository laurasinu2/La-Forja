/* Theme is a candidate-only preference, not campaign data. */
const key='forja-candidate-theme-v1';
let theme='dark';
try{if(localStorage.getItem(key)==='light')theme='light';}catch{}
const button=document.querySelector('[data-forja-theme-toggle]');
function apply(){document.documentElement.dataset.forjaTheme=theme;if(button){button.textContent=theme==='dark'?'Tema claro':'Tema oscuro';button.setAttribute('aria-pressed',String(theme==='light'));}}
apply();
button?.addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';try{localStorage.setItem(key,theme);}catch{}apply();});
