export function normalizeNewName(value){
 if(typeof value!=='string')return null;
 const normalized=value.normalize('NFC').trim().replace(/\s+/gu,' ');
 return normalized.length>=2&&normalized.length<=160?normalized:null;
}
export function normalizeChangedPhone(value){
 if(value==null||value==='')return '';
 if(typeof value!=='string'||!/^[+\d() .-]+$/.test(value))return null;
 const compact=value.replace(/[() .-]/g,'');
 const digits=compact.startsWith('+')?compact.slice(1):compact;
 if(!/^\d{8,15}$/.test(digits))return null;
 return digits.startsWith('08')?'+62'+digits.slice(1):digits.startsWith('62')?'+'+digits:compact;
}
