import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024})
const secrets=['COINGECKO_API_KEY','HELIUS_API_KEY'].map(k=>process.env[k]?.trim()).filter(Boolean)
const badFile=s=>/(^|\/)\.env($|\.(?!example$))/.test(s)
const common=/(?:CG-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/
let count=0
function check(data,file){
  if(badFile(file)||secrets.some(secret=>data.includes(Buffer.from(secret)))||common.test(data.toString('utf8')))throw new Error('Potential secret in '+file+'; release stopped.')
  count++
}
for(const p of git('ls-files','-z','--cached','--others','--exclude-standard').toString().split('\0').filter(Boolean))check(readFileSync(p),p)
for(const line of git('rev-list','--objects','--all').toString().trim().split('\n')){
  const [id,...rest]=line.split(' ');if(!rest.length)continue
  if(git('cat-file','-t',id).toString().trim()==='blob')check(git('cat-file','blob',id),rest.join(' '))
}
check(readFileSync('dist/server/index.js'),'built worker')
console.log('Secret scan passed for '+count+' source, history and build entries.')
