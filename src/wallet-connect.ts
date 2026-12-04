import {getWallets} from '@wallet-standard/app'
import type {Wallet,WalletAccount} from '@wallet-standard/base'
import type {StandardConnectFeature,StandardDisconnectFeature,StandardEventsFeature} from '@wallet-standard/features'
import {isAddress} from '../core/address'
import './wallet-connect.css'

type Connection={address:string;name:string}
type Provider={isPhantom?:boolean;isConnected?:boolean;publicKey?:{toString():string};connect:(options?:{onlyIfTrusted:boolean})=>Promise<{publicKey?:{toString():string}}|void>;disconnect?:()=>Promise<void>;on?:(event:string,fn:(key?:{toString():string}|null)=>void)=>void;removeListener?:(event:string,fn:(key?:{toString():string}|null)=>void)=>void}
type Choice={name:string;icon?:string;standard?:Wallet;provider?:Provider}
let connection:Connection|null=null
const subscribers=new Set<(value:Connection|null)=>void>()
let open=()=>{}
export const getConnection=()=>connection
export const openWallet=()=>open()
export function onWalletChange(fn:(value:Connection|null)=>void){subscribers.add(fn);fn(connection);return()=>{subscribers.delete(fn)}}
const selectedAccount=(accounts:readonly WalletAccount[])=>accounts.find(a=>a.chains.some(c=>c.startsWith('solana:'))&&isAddress(a.address))

export function mountWallet(){
  const registry=getWallets()
  const button=document.createElement('button');button.className='wallet-connect';button.type='button';button.textContent='Connect wallet';document.querySelector('body>header')!.append(button)
  const dialog=document.createElement('dialog');dialog.className='wallet-dialog';dialog.setAttribute('aria-labelledby','wallet-heading')
  dialog.innerHTML='<button class="wallet-close" aria-label="Close wallet selection">×</button><span class="wallet-kicker">YOUR CORNER OF SOLANA</span><h2 id="wallet-heading">Make it personal.</h2><p class="wallet-description">Connect your wallet to create your film and explore your garden.</p><div class="wallet-options"></div><p class="wallet-message" role="status"></p><p class="wallet-permission">Public address only. No signatures or transactions.</p>'
  document.body.append(dialog)
  const options=dialog.querySelector<HTMLElement>('.wallet-options')!,message=dialog.querySelector<HTMLElement>('.wallet-message')!
  let active:Choice|undefined,unsubscribe:(()=>void)|undefined,busy=false,attempt=0,restoring=false
  const set=(value:Connection|null)=>{
    connection=value;button.textContent=value?value.address.slice(0,4)+'…'+value.address.slice(-4):'Connect wallet'
    button.classList.toggle('is-connected',!!value);button.ariaLabel=value?'Wallet connected: '+value.name+'. Manage connection.':'Connect wallet'
    subscribers.forEach(fn=>fn(value))
  }
  const choices=()=>{
    const standards=registry.get().filter(w=>w.chains.some(c=>c.startsWith('solana:'))&&'standard:connect' in w.features).map(w=>({name:w.name,icon:w.icon,standard:w} as Choice))
    const host=window as Window&{phantom?:{solana?:Provider};solflare?:Provider;backpack?:Provider;solana?:Provider}
    const injected:[string,Provider|undefined][]=[['Phantom',host.phantom?.solana??(host.solana?.isPhantom?host.solana:undefined)],['Solflare',host.solflare],['Backpack',host.backpack]]
    for(const [name,provider] of injected)if(provider&&!standards.some(w=>w.name.toLowerCase()===name.toLowerCase()))standards.push({name,provider})
    return standards
  }
  function bind(choice:Choice){
    unsubscribe?.();active=choice
    if(choice.standard&&'standard:events' in choice.standard.features){
      const feature=choice.standard.features as StandardEventsFeature
      unsubscribe=feature['standard:events'].on('change',event=>{
        if(event.accounts){const account=selectedAccount(event.accounts);set(account?{address:account.address,name:choice.name}:null);render()}
      })
    }else if(choice.provider?.on){
      const change=(key?:{toString():string}|null)=>{const address=key?.toString();set(address&&isAddress(address)?{address,name:choice.name}:null);render()}
      const disconnected=()=>{set(null);render()}
      choice.provider.on('accountChanged',change);choice.provider.on('disconnect',disconnected)
      unsubscribe=()=>{choice.provider?.removeListener?.('accountChanged',change);choice.provider?.removeListener?.('disconnect',disconnected)}
    }
  }
  async function connect(choice:Choice){
    if(busy)return
    const id=++attempt;busy=true;message.textContent='Approve the connection in '+choice.name+'.';render()
    try{
      let address:string|undefined
      if(choice.standard){const f=choice.standard.features as StandardConnectFeature;address=selectedAccount((await f['standard:connect'].connect()).accounts)?.address}
      else if(choice.provider){const result=await choice.provider.connect();address=(result?.publicKey??choice.provider.publicKey)?.toString()}
      if(id!==attempt)return
      if(!address||!isAddress(address))throw Error('Select a Solana account in your wallet and try again.')
      bind(choice);localStorage.setItem('portrait-wallet',choice.name);set({address,name:choice.name});message.textContent='Connected. Your public address is ready.';dialog.close()
    }catch(e){if(id===attempt){const code=(e as {code?:number}).code;message.textContent=code===4001?'Connection cancelled. Choose a wallet to try again.':(e as Error).message?.includes('Select a Solana')?(e as Error).message:'Could not connect. Unlock your wallet and try again.'}}
    finally{if(id===attempt){busy=false;render()}}
  }
  async function disconnect(){
    const current=active;++attempt;busy=false;unsubscribe?.();unsubscribe=undefined;active=undefined;localStorage.removeItem('portrait-wallet');set(null);render()
    try{if(current?.standard){const f=current.standard.features as Partial<StandardDisconnectFeature>;await f['standard:disconnect']?.disconnect()}else await current?.provider?.disconnect?.()}catch{}
    message.textContent='Disconnected from this site.'
  }
  function render(){
    options.replaceChildren()
    if(connection){
      const card=document.createElement('div');card.className='wallet-account'
      const name=document.createElement('strong');name.textContent=connection.name
      const address=document.createElement('code');address.textContent=connection.address;card.append(name,address);options.append(card)
      const copy=document.createElement('button');copy.textContent='Copy address';copy.onclick=()=>{void navigator.clipboard.writeText(connection!.address).then(()=>message.textContent='Address copied.').catch(()=>message.textContent='Select the address above to copy it.')}
      const garden=document.createElement('a');garden.href='/forest#garden';garden.textContent='Open my garden'
      const film=document.createElement('button');film.textContent='Create my film';film.onclick=()=>{
        dialog.close()
        const input=document.getElementById('address') as HTMLInputElement|null
        if(input){input.value=connection!.address;input.dispatchEvent(new Event('input'));(document.getElementById('wallet-form') as HTMLFormElement).requestSubmit()}
        else{sessionStorage.setItem('portrait-use-wallet','film');location.href='/'}
      }
      const out=document.createElement('button');out.textContent='Disconnect';out.className='wallet-disconnect';out.onclick=()=>void disconnect()
      options.append(film,garden,copy,out);return
    }
    const wallets=choices()
    for(const choice of wallets){
      const row=document.createElement('button');row.className='wallet-choice';row.disabled=busy
      if(choice.icon?.startsWith('data:image/')){const icon=document.createElement('img');icon.src=choice.icon;icon.alt='';row.append(icon)}
      else{const icon=document.createElement('span');icon.className='wallet-letter';icon.textContent=choice.name.slice(0,1);row.append(icon)}
      const name=document.createElement('strong');name.textContent=choice.name;const detected=document.createElement('span');detected.textContent='Detected';row.append(name,detected);row.onclick=()=>void connect(choice);options.append(row)
    }
    if(!wallets.length){
      const empty=document.createElement('p');empty.className='wallet-empty';empty.textContent='No Solana wallet detected. On mobile, open this site inside your wallet’s browser.';options.append(empty)
      for(const [name,url] of [['Get Phantom','https://phantom.com/'],['Get Solflare','https://solflare.com/']]){
        const a=document.createElement('a');a.textContent=name;a.href=url;a.target='_blank';a.rel='noreferrer';options.append(a)
      }
      const manual=document.createElement('button');manual.textContent='Use a public address instead';manual.onclick=()=>{dialog.close();if(location.pathname!=='/')location.href='/';else document.getElementById('address')?.focus()};options.append(manual)
    }
  }
  const restore=()=>{
    if(connection||busy||restoring)return
    const name=localStorage.getItem('portrait-wallet');const choice=choices().find(w=>w.name===name)
    const address=choice?.standard?selectedAccount(choice.standard.accounts)?.address:choice?.provider?.isConnected?choice.provider.publicKey?.toString():undefined
    if(choice&&address&&isAddress(address)){bind(choice);set({address,name:choice.name});return}
    if(choice){
      restoring=true;const id=attempt
      const reconnect=choice.standard
        ?(choice.standard.features as StandardConnectFeature)['standard:connect'].connect({silent:true}).then(r=>selectedAccount(r.accounts)?.address)
        :choice.provider?.isPhantom?choice.provider.connect({onlyIfTrusted:true}).then(r=>(r?.publicKey??choice.provider?.publicKey)?.toString()):Promise.resolve(undefined)
      void reconnect.then(address=>{if(id===attempt&&!connection&&address&&isAddress(address)){bind(choice);set({address,name:choice.name})}}).catch(()=>{}).finally(()=>{restoring=false})
    }
  }
  open=()=>{message.textContent='';render();dialog.showModal()}
  button.onclick=open;dialog.querySelector<HTMLButtonElement>('.wallet-close')!.onclick=()=>dialog.close()
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}})
  const registration=registry.on('register',()=>{restore();if(dialog.open)render()})
  const removed=registry.on('unregister',(...wallets)=>{if(active?.standard&&wallets.includes(active.standard)){unsubscribe?.();active=undefined;set(null)}if(dialog.open)render()})
  restore()
  return ()=>{unsubscribe?.();registration();removed();dialog.remove();button.remove()}
}
