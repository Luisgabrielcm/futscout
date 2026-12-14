// Opt-in observer used only by the owned synthetic rehearsal; no SQL interception.
import http from 'node:http'
import { appendFileSync } from 'node:fs'
import { performance, monitorEventLoopDelay } from 'node:perf_hooks'
const output=process.env.SESSION_RUNTIME_METRICS
if (output) {
  const original=http.Server.prototype.emit, delay=monitorEventLoopDelay({resolution:10})
  delay.enable()
  http.Server.prototype.emit=function(event,...args){
    if(event==='request'){
      const [request,response]=args
      if(/^\/(pt|en)(?:[/?]|$)/.test(request.url??'')){
        const started=performance.now(),cpu=process.cpuUsage()
        response.once('close',()=>{
          const used=process.cpuUsage(cpu)
          appendFileSync(output,JSON.stringify({pid:process.pid,route:request.url,ms:performance.now()-started,
            cpuMs:(used.user+used.system)/1000,complete:response.writableFinished,status:response.statusCode,
            rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed,eventLoopP95Ms:delay.percentile(95)/1e6,eventLoopMaxMs:delay.max/1e6})+'\n')
          delay.reset()
        })
      }
    }
    return original.call(this,event,...args)
  }
}
