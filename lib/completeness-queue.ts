export async function runCompletenessChecks<T>(
 keys: readonly T[], signal: AbortSignal, run: (key:T,signal:AbortSignal)=>Promise<unknown>
): Promise<void> {
 let index=0;
 async function worker(){
   while(!signal.aborted && index<keys.length){
      const key=keys[index++];
      try{await run(key,signal)}catch{/* the section loader owns error rendering */}
   }
 }
 await Promise.all([worker(), worker()]);
}

