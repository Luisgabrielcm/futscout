// Reuses the bounded RefPack routine already validated by the 1199 reader.
// Only the I/O was factored out: accepts bytes, never reads/writes game files.
import assert from 'node:assert/strict'
export function unwrapOfficialSquad(input){
 assert.equal(input.readUInt16BE(0),0x10fb,'UNSUPPORTED_COMPRESSION')
 const size=input.readUIntBE(2,3);assert(size>4&&size<33554432,'INVALID_OUTPUT_SIZE')
 const output=Buffer.alloc(size);let ip=5,op=0,terminated=false
 function literals(n){assert(ip+n<=input.length&&op+n<=size,'LITERAL_BOUNDS');input.copy(output,op,ip,ip+n);ip+=n;op+=n}
 function backref(n,offset){assert(offset>0&&offset<=op&&op+n<=size,'BACK_REFERENCE_BOUNDS');for(let i=0;i<n;i++)output[op+i]=output[op+i-offset];op+=n}
 while(ip<input.length){const c=input[ip++];if(c<0x80){assert(ip<input.length);const b=input[ip++];literals(c&3);backref(((c>>2)&7)+3,((c&0x60)<<3)+b+1)}else if(c<0xc0){assert(ip+2<=input.length);const b=input[ip++],d=input[ip++];literals(b>>6);backref((c&0x3f)+4,((b&0x3f)<<8)+d+1)}else if(c<0xe0){assert(ip+3<=input.length);const b=input[ip++],d=input[ip++],e=input[ip++];literals(c&3);backref(((c&0x0c)<<6)+e+5,((c&0x10)<<12)+(b<<8)+d+1)}else if(c<0xfc){literals((c&0x1f)*4+4)}else{literals(c&3);terminated=true;break}}
 assert(terminated,'MISSING_END_MARKER');assert.equal(op,size,'DECOMPRESSED_SIZE_MISMATCH');assert.equal(ip,input.length,'TRAILING_COMPRESSED_DATA');assert.equal(output.subarray(0,4).toString('hex'),'44420008','DATABASE_SIGNATURE')
 return output
}
