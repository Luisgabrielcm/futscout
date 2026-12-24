export const FC27_TRAIT_FIELDS=['trait1','trait2','icontrait1','icontrait2'] as const
type Field=typeof FC27_TRAIT_FIELDS[number]
export type ExplicitPlayStyle={id:string;field:Field;mask:number;level:'normal'|'plus';name:string;code:string}
export function explicitPlayStyle(ability:{id:string;label:string;type:{id:string}}):ExplicitPlayStyle{
 const match=/^(icontrait[12]|trait[12])_([1-9][0-9]*)$/.exec(ability.id)
 if(!match||!ability.label.trim())throw Error('EXPLICIT_ABILITY_FIELD_MASK_REQUIRED')
 const mask=BigInt(match[2]),level=match[1].startsWith('icon')?'plus':'normal';if(mask>BigInt(0x80000000)||(mask&(mask-BigInt(1)))!==BigInt(0)||ability.type.id!==(level==='plus'?'playStylePlus':'playStyle'))throw Error('ABILITY_MASK_OR_LEVEL_INVALID')
 const name=ability.label.replace(/\+$/,'').trim(),code=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
 return{id:ability.id,field:match[1] as Field,mask:Number(mask),level,name,code}
}
/** Decodes only explicit official field/mask identities. Unknown bits survive;
 * no role ordinal, image appearance or missing Plus variant is inferred. */
export function decodeFC27PlayStyles(raw:Record<Field,number>,dictionary:readonly ExplicitPlayStyle[]){
 const relations:ExplicitPlayStyle[]=[],unknown:{field:Field;mask:number}[]=[];let allZero=true
 for(const field of FC27_TRAIT_FIELDS){const n=raw[field];if(!Number.isInteger(n)||n< -2147483648||n>4294967295)throw Error('VALID_INT32_REQUIRED');const value=BigInt(n>>>0);if(value!==BigInt(0))allZero=false;let known=BigInt(0);const seen=new Set<number>();for(const d of dictionary.filter(d=>d.field===field)){if(seen.has(d.mask))throw Error('DUPLICATE_ABILITY_MASK');seen.add(d.mask);known|=BigInt(d.mask);if((value&BigInt(d.mask))!==BigInt(0))relations.push(d)}const unmatched=value&(~known&BigInt(0xffffffff));if(unmatched!==BigInt(0))unknown.push({field,mask:Number(unmatched)})}
 return{status:allZero?'CONFIRMED_ABSENT':unknown.length?'PARTIAL_OR_UNKNOWN':'IDENTIFIED',relations,unknown}
}
