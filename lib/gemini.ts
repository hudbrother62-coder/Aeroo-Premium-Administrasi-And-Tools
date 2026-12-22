import 'server-only';
// Gemini is intentionally disabled pending an approved data-flow audit.
// Manual mappings and built-in reports do not require AI.
export async function analyzeJson<T>(_instruction:string,_payload:unknown):Promise<T|null>{
  return null;
}
