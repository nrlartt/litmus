const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function isAddress(address:string){
  if(address.length<32 || address.length>44) return false
  let value=0n
  for(const c of address){
    const digit=alphabet.indexOf(c)
    if(digit<0) return false
    value=value*58n+BigInt(digit)
  }
  const zeros=address.match(/^1*/)?.[0].length??0
  return zeros+(value===0n?0:Math.ceil(value.toString(2).length/8))===32
}
