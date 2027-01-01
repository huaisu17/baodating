// Only the live service owns pending work. A saved "queued" receipt alone
// never authorizes an automatic launch after service restart.
export class ResearchQueue {
  #lanes=new Map();
  #writes=Promise.resolve();
  #closed=false;

  #mutate(fn){
    const op=this.#writes.then(fn);
    this.#writes=op.catch(()=>{});
    return op;
  }
  ids(key){
    return (this.#lanes.get(key)||[]).map(item=>item.id);
  }
  submit(key,item){
    return this.#mutate(async()=>{
      const lane=this.#lanes.get(key)||[];
      if(this.#closed) throw Error('服务正在关闭');
      if(lane.some(t=>t.id===item.id)) throw Error('任务已在队列中');
      await item.accept();
      if(this.#closed) throw Error('服务已断开，请在任务中心核对');
      // The previous lane can finish while the receipt is being saved.
      const current=this.#lanes.get(key)||[];
      this.#lanes.set(key,current);
      current.push(item);
      if(current.length===1) this.#drain(key,current);
      return {phase:'queued',position:current.length};
    });
  }
  cancel(key,id,onMissing){
    return this.#mutate(async()=>{
      const lane=this.#lanes.get(key);
      const item=lane?.find(t=>t.id===id);
      if(!item) return onMissing();
      if(lane[0]===item) item.controller.abort();
      else{
        lane.splice(lane.indexOf(item),1);
        await item.discard();
      }
      return {requested:true};
    });
  }
  async #drain(key,lane){
    while(lane.length&&!this.#closed){
      const item=lane[0];
      try {await item.start(item.controller.signal)}
      catch(e){
        try {await item.failed(e)} catch {break}
      }
      lane.shift();
    }
    this.#lanes.delete(key);
  }
  close(){
    this.#closed=true;
    // Do not send a stop command to an already accepted Mira task on exit.
    // The original receipt is needed to reconnect to it later.
  }
}
