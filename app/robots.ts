import type { MetadataRoute } from 'next';
export default function robots():MetadataRoute.Robots{
 // Crawlers must be able to read the noindex response; robots.txt is not access control.
 return {rules:{userAgent:'*',allow:'/'}};
}
