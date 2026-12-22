import {NextResponse} from 'next/server';
export async function POST(){return NextResponse.json({error:'Pencatatan kunjungan publik dinonaktifkan.'},{status:410,headers:{'Cache-Control':'no-store'}});}
