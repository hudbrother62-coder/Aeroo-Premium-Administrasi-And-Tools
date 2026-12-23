import './globals.css';
import './navigation.css';
import './mobile-compact.css';
import './design-polish.css';
import './database-responsive.css';
import './simpul-refinement.css';
import './theme-contrast.css';
import {headers} from 'next/headers';
import type {Metadata} from 'next';
import AppShell from '@/components/AppShell';

export const metadata:Metadata={
  title:{default:'Simpul — Kelompok Pengorgan',template:'%s · Simpul'},
  description:'Administrasi Kelompok Pengorgan yang terhubung dan tertata.',
  applicationName:'Simpul',
  robots:{index:false,follow:false,noarchive:true},
  icons:{icon:'/simpul-logo.webp',apple:'/simpul-logo.webp'},
};

export default async function RootLayout({children}:{children:React.ReactNode}){
  await headers(); // Request-specific rendering allows Next.js to apply the CSP nonce.
  return <html lang="id"><body><AppShell>{children}</AppShell></body></html>;
}
